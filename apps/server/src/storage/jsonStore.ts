import { mkdir, readFile, rename, writeFile } from 'node:fs/promises'
import { dirname } from 'node:path'

/**
 * Stockage JSON sur disque, avec cache mémoire et écritures sérialisées.
 * Suffisant pour un usage local ; remplaçable par une base via l'interface `Store`.
 */
export interface Store<T> {
  read(): Promise<T>
  update<R>(fn: (data: T) => R): Promise<R>
}

export class JsonStore<T> implements Store<T> {
  private cache: T | null = null
  private queue: Promise<unknown> = Promise.resolve()

  constructor(
    private readonly file: string,
    private readonly empty: () => T,
  ) {}

  async read(): Promise<T> {
    if (this.cache) return this.cache
    try {
      this.cache = JSON.parse(await readFile(this.file, 'utf8')) as T
    } catch (err) {
      if ((err as NodeJS.ErrnoException).code !== 'ENOENT') throw err
      this.cache = this.empty()
    }
    return this.cache
  }

  update<R>(fn: (data: T) => R): Promise<R> {
    const run = async () => {
      const data = await this.read()
      const result = fn(data)
      await this.persist(data)
      return result
    }
    const next = this.queue.then(run, run)
    this.queue = next.catch(() => undefined)
    return next
  }

  private async persist(data: T) {
    await mkdir(dirname(this.file), { recursive: true })
    const tmp = `${this.file}.tmp`
    await writeFile(tmp, JSON.stringify(data, null, 2))
    await rename(tmp, this.file)
  }
}
