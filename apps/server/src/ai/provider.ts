import { config } from '../config'
import { AgentError, type LlmProvider } from './llm'
import { createAnthropicProvider } from './providers/anthropic'
import { createOpenAiProvider } from './providers/openai'

/** Fournisseur actif, choisi par la configuration (voir config.ts). */
export const llm: LlmProvider =
  config.provider === 'openai' ? createOpenAiProvider(config.openaiModel) : createAnthropicProvider(config.anthropicModel)

export function describeAiError(err: unknown): string {
  if (err instanceof AgentError) return err.message
  const known = llm.describeError(err)
  if (known) return known
  if (err instanceof Error && /api key|apiKey|authentication|credentials/i.test(err.message))
    return `Aucune clé API configurée pour ${llm.id === 'openai' ? 'OpenAI (OPENAI_API_KEY)' : 'Anthropic (ANTHROPIC_API_KEY)'} dans apps/server/.env.`
  return err instanceof Error ? err.message : String(err)
}
