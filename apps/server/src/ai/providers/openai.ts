import OpenAI from 'openai'
import { zodResponsesFunction, zodTextFormat } from 'openai/helpers/zod'
import type { ResponseInputContent, ResponseInputItem } from 'openai/resources/responses/responses'
import type { z } from 'zod'
import { AgentError, type Attachment, type ChatTask, type LlmProvider, type StructuredTask } from '../llm'

const MAX_TOOL_ROUNDS = 6

export function createOpenAiProvider(model: string): LlmProvider {
  let client: OpenAI | null = null
  const openai = () => (client ??= new OpenAI())

  return {
    id: 'openai',
    model,

    async runStructured<S extends z.ZodType>(task: StructuredTask<S>) {
      const response = await openai().responses.parse({
        model,
        instructions: task.system,
        reasoning: { effort: task.effort },
        input: [{ role: 'user', content: [...(task.attachments ?? []).map(toInput), { type: 'input_text', text: task.prompt }] }],
        tools: task.webSearch
          ? [
              {
                type: 'web_search',
                filters: { allowed_domains: task.webSearch.allowedDomains },
                user_location: { type: 'approximate', country: 'FR' },
              },
            ]
          : [],
        text: { format: zodTextFormat(task.output.schema, task.output.name) },
      })

      for (const item of response.output) {
        if (item.type === 'web_search_call' && item.action?.type === 'search') {
          const queries = item.action.queries ?? (item.action.query ? [item.action.query] : [])
          for (const q of queries) task.onStatus?.(`Recherche : « ${q} »`)
        }
        if (item.type === 'message' && item.content.some((c) => c.type === 'refusal'))
          throw new AgentError(`${task.label} : la demande a été déclinée par le modèle.`)
      }
      if (response.status === 'incomplete') throw new AgentError(`${task.label} : réponse incomplète, réessaie.`)
      if (response.output_parsed == null) throw new AgentError(`${task.label} n’a pas rendu de livrable.`)
      return response.output_parsed as z.infer<S>
    },

    async runChat<S extends z.ZodType>(task: ChatTask<S>) {
      const tool = zodResponsesFunction({ name: task.tool.name, description: task.tool.description, parameters: task.tool.schema })
      let input: ResponseInputItem[] = task.history.map((m) => ({ role: m.role, content: m.content }))
      let previousResponseId: string | undefined
      let full = ''

      for (let round = 0; round < MAX_TOOL_ROUNDS; round++) {
        const stream = openai().responses.stream({
          model,
          instructions: `${task.system}\n\n${task.context}`,
          reasoning: { effort: task.effort },
          input,
          previous_response_id: previousResponseId,
          tools: [tool],
        })
        for await (const event of stream) {
          if (event.type === 'response.output_text.delta') {
            full += event.delta
            task.onDelta(event.delta)
          }
        }
        const response = await stream.finalResponse()
        const calls = response.output.filter((o) => o.type === 'function_call')
        if (!calls.length) break

        // Exécute les appels d'outil puis relance le modèle sur la même réponse.
        input = []
        for (const call of calls) {
          const parsed = task.tool.schema.safeParse(safeJson(call.arguments))
          const output = parsed.success ? await task.tool.run(parsed.data) : `Arguments invalides : ${parsed.error.message}`
          input.push({ type: 'function_call_output', call_id: call.call_id, output })
        }
        previousResponseId = response.id
        if (full && !full.endsWith('\n')) {
          full += '\n\n'
          task.onDelta('\n\n')
        }
      }
      return full.trim()
    },

    describeError(err) {
      if (err instanceof OpenAI.AuthenticationError) return 'Clé API OpenAI invalide (apps/server/.env).'
      if (err instanceof OpenAI.RateLimitError) return 'Limite de débit ou crédit OpenAI atteint, vérifie ton compte.'
      if (err instanceof OpenAI.NotFoundError) return `Modèle OpenAI « ${model} » introuvable : change OPENAI_MODEL dans apps/server/.env.`
      if (err instanceof OpenAI.APIError) return `Erreur de l’API OpenAI (${err.status ?? 'réseau'}) : ${err.message}`
      return null
    },
  }
}

function toInput(a: Attachment): ResponseInputContent {
  const dataUrl = `data:${a.mediaType};base64,${a.base64}`
  if (a.mediaType === 'application/pdf') return { type: 'input_file', filename: a.filename, file_data: dataUrl }
  if (a.mediaType.startsWith('image/')) return { type: 'input_image', image_url: dataUrl, detail: 'auto' }
  throw new AgentError('Format non pris en charge : envoie un PDF ou une photo (JPEG, PNG, WebP).')
}

function safeJson(s: string): unknown {
  try {
    return JSON.parse(s)
  } catch {
    return undefined
  }
}
