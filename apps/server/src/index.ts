import { serve } from '@hono/node-server'
import { Hono } from 'hono'
import { logger } from 'hono/logger'
import type { Health } from '@atelier/shared'
import { describeAiError, llm } from './ai/provider'
import { config, hasAiCredentials } from './config'
import { BadRequestError } from './domain/errors'
import { projectRoutes } from './routes/projects'
import { seedIfEmpty } from './seed'
import { migrate } from './storage/migrations'
import { JsonStore } from './storage/jsonStore'
import { createRepository, emptyDb, NotFoundError, type Db } from './storage/repositories'

const store = new JsonStore<Db>(config.dataFile, emptyDb)
await seedIfEmpty(store)
await migrate(store)
const repo = createRepository(store)

const app = new Hono()
  .use(logger())
  .get('/api/health', (c) => c.json<Health>({ ai: hasAiCredentials(), provider: llm.id, model: llm.model }))
  .route('/api/projects', projectRoutes(repo))

app.onError((err, c) => {
  if (err instanceof NotFoundError) return c.json({ error: err.message }, 404)
  if (err instanceof BadRequestError) return c.json({ error: err.message }, 400)
  console.error(err)
  // Erreur de l'IA (clé, quota, modèle) : message lisible plutôt qu'une erreur générique.
  const ai = describeAiError(err)
  return c.json({ error: ai && !/^Erreur interne/.test(ai) ? ai : 'Erreur interne du serveur' }, 500)
})

serve({ fetch: app.fetch, port: config.port }, ({ port }) => {
  console.log(`L’Atelier de Poche · API sur http://localhost:${port} · assistant ${llm.id} ${llm.model}${hasAiCredentials() ? '' : ' (clé absente : assistant désactivé)'}`)
})
