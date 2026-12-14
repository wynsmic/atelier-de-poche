import Anthropic from '@anthropic-ai/sdk'
import { betaZodTool } from '@anthropic-ai/sdk/helpers/beta/zod'
import type { z } from 'zod'
import { AgentError, type Attachment, type ChatTask, type LlmProvider, type StructuredTask } from '../llm'

const IMAGE_TYPES = ['image/jpeg', 'image/png', 'image/gif', 'image/webp'] as const
type ImageType = (typeof IMAGE_TYPES)[number]

/** Repli automatique côté serveur si le modèle principal décline une requête. */
const FALLBACK: Pick<Anthropic.Beta.MessageCreateParams, 'betas' | 'fallbacks'> = {
  betas: ['server-side-fallback-2026-07-01'],
  fallbacks: 'default',
}

export function createAnthropicProvider(model: string): LlmProvider {
  let client: Anthropic | null = null
  const anthropic = () => (client ??= new Anthropic())

  return {
    id: 'anthropic',
    model,

    async runStructured<S extends z.ZodType>(task: StructuredTask<S>) {
      let result: z.infer<S> | undefined
      const submit = betaZodTool({
        name: task.output.name,
        description: task.output.description,
        inputSchema: task.output.schema,
        run: (input) => {
          result = input
          return 'Livrable enregistré. Termine en une phrase.'
        },
      })
      const tools: Anthropic.Beta.BetaToolUnion[] = task.webSearch
        ? [
            {
              type: 'web_search_20260209',
              name: 'web_search',
              max_uses: task.webSearch.maxSearches,
              allowed_domains: task.webSearch.allowedDomains,
              user_location: { type: 'approximate', country: 'FR' },
            },
          ]
        : []

      const runner = anthropic().beta.messages.toolRunner({
        ...FALLBACK,
        model,
        max_tokens: 64000,
        thinking: { type: 'adaptive' },
        output_config: { effort: task.effort },
        system: task.system,
        tools: [...tools, submit],
        messages: [{ role: 'user', content: [...(task.attachments ?? []).map(toBlock), { type: 'text', text: task.prompt }] }],
        stream: true,
      })

      for await (const stream of runner) {
        const message = await stream.finalMessage()
        for (const block of message.content) {
          if (block.type === 'server_tool_use' && block.name === 'web_search') {
            const query = (block.input as { query?: string }).query
            if (query) task.onStatus?.(`Recherche : « ${query} »`)
          }
        }
        if (message.stop_reason === 'refusal') throw new AgentError(`${task.label} : la demande a été déclinée par le modèle.`)
        if (message.stop_reason === 'max_tokens' && message.content.some((b) => b.type === 'tool_use'))
          throw new AgentError(`${task.label} : réponse tronquée, réessaie.`)
        if (result !== undefined) break
      }
      if (result === undefined) throw new AgentError(`${task.label} n’a pas rendu de livrable.`)
      return result
    },

    async runChat<S extends z.ZodType>(task: ChatTask<S>) {
      const tool = betaZodTool({
        name: task.tool.name,
        description: task.tool.description,
        inputSchema: task.tool.schema,
        run: (input) => task.tool.run(input),
      })
      const runner = anthropic().beta.messages.toolRunner({
        ...FALLBACK,
        model,
        max_tokens: 32000,
        thinking: { type: 'adaptive' },
        output_config: { effort: task.effort },
        system: [
          { type: 'text', text: task.system, cache_control: { type: 'ephemeral' } },
          { type: 'text', text: task.context },
        ],
        tools: [tool],
        messages: task.history.map((m) => ({ role: m.role, content: m.content })),
        stream: true,
      })

      let full = ''
      for await (const stream of runner) {
        for await (const event of stream) {
          if (event.type === 'content_block_delta' && event.delta.type === 'text_delta') {
            full += event.delta.text
            task.onDelta(event.delta.text)
          }
        }
        const message = await stream.finalMessage()
        if (message.stop_reason === 'refusal') throw new AgentError('Le conseiller a décliné cette demande.')
        if (message.stop_reason === 'tool_use' && full && !full.endsWith('\n')) {
          full += '\n\n'
          task.onDelta('\n\n')
        }
      }
      return full.trim()
    },

    describeError(err) {
      if (err instanceof Anthropic.AuthenticationError) return 'Clé API Anthropic invalide (apps/server/.env).'
      if (err instanceof Anthropic.RateLimitError) return 'Limite de débit Anthropic atteinte, réessaie dans une minute.'
      if (err instanceof Anthropic.APIError) return `Erreur de l’API Anthropic (${err.status ?? 'réseau'}) : ${err.message}`
      return null
    },
  }
}

function toBlock(a: Attachment): Anthropic.Beta.BetaContentBlockParam {
  if (a.mediaType === 'application/pdf') return { type: 'document', source: { type: 'base64', media_type: 'application/pdf', data: a.base64 } }
  if ((IMAGE_TYPES as readonly string[]).includes(a.mediaType))
    return { type: 'image', source: { type: 'base64', media_type: a.mediaType as ImageType, data: a.base64 } }
  throw new AgentError('Format non pris en charge : envoie un PDF ou une photo (JPEG, PNG, WebP).')
}
