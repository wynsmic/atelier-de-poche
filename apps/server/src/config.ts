import 'dotenv/config'
import { fileURLToPath } from 'node:url'
import type { ProviderId } from './ai/llm'

const hasOpenAi = Boolean(process.env.OPENAI_API_KEY)
const hasAnthropic = Boolean(process.env.ANTHROPIC_API_KEY || process.env.ANTHROPIC_AUTH_TOKEN)

/** LLM_PROVIDER force le choix ; sinon on prend le fournisseur dont la clé est présente (Anthropic en priorité). */
function pickProvider(): ProviderId {
  const forced = process.env.LLM_PROVIDER
  if (forced === 'openai' || forced === 'anthropic') return forced
  return hasOpenAi && !hasAnthropic ? 'openai' : 'anthropic'
}

const provider = pickProvider()

export const config = {
  port: Number(process.env.PORT ?? 8788),
  dataFile: process.env.DATA_FILE ?? fileURLToPath(new URL('../data/db.json', import.meta.url)),
  provider,
  anthropicModel: process.env.CLAUDE_MODEL ?? 'claude-opus-5-5',
  openaiModel: process.env.OPENAI_MODEL ?? 'gpt-5.5',
}

/** Indique si la clé du fournisseur actif est présente dans l'environnement. */
export const hasAiCredentials = () => (provider === 'openai' ? hasOpenAi : hasAnthropic)
