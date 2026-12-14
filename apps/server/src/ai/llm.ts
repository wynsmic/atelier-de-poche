import type { z } from 'zod'

/**
 * Port LLM : ce que les agents attendent d'un fournisseur de modèles.
 * Chaque fournisseur (Anthropic, OpenAI…) l'implémente dans ai/providers/.
 */

export type ProviderId = 'anthropic' | 'openai'
export type Effort = 'low' | 'medium' | 'high'

export interface Attachment {
  mediaType: string
  base64: string
  filename: string
}

/** Tâche « à livrable » : l'agent travaille (éventuellement avec recherche web) puis rend un objet validé. */
export interface StructuredTask<S extends z.ZodType> {
  label: string
  system: string
  prompt: string
  attachments?: Attachment[]
  effort: Effort
  output: { name: string; description: string; schema: S }
  webSearch?: { allowedDomains: string[]; maxSearches: number }
  onStatus?: (text: string) => void
}

/** Conversation en streaming avec un outil que le modèle peut appeler en cours de réponse. */
export interface ChatTask<S extends z.ZodType> {
  system: string
  context: string
  history: { role: 'user' | 'assistant'; content: string }[]
  effort: Effort
  tool: { name: string; description: string; schema: S; run: (input: z.infer<S>) => Promise<string> }
  onDelta: (text: string) => void
}

export interface LlmProvider {
  id: ProviderId
  model: string
  runStructured<S extends z.ZodType>(task: StructuredTask<S>): Promise<z.infer<S>>
  runChat<S extends z.ZodType>(task: ChatTask<S>): Promise<string>
  /** Traduit une erreur propre au SDK en message lisible, ou null si l'erreur ne le concerne pas. */
  describeError(err: unknown): string | null
}

/** Erreur fonctionnelle d'un agent, affichée telle quelle à l'utilisateur. */
export class AgentError extends Error {}
