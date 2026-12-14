import type { UsedAdRaw } from '@atelier/shared'

/**
 * Pont vers l'extension Chrome de La Bonne Pioche (~/Perso/affaires/extension), réutilisée telle quelle :
 * elle ouvre l'annonce Leboncoin dans un onglet de TON navigateur, la lit, puis ferme l'onglet.
 * Le serveur de l'Atelier ne va jamais sur Leboncoin.
 */
export const LBP_EXTENSION_ID = 'figojglbgmoolbifomkgeomeaonmffjb'

interface ChromeRuntime {
  sendMessage: (id: string, message: unknown, cb: (response: unknown) => void) => void
  lastError?: { message?: string }
}
const runtime = (): ChromeRuntime | null => (globalThis as { chrome?: { runtime?: ChromeRuntime } }).chrome?.runtime ?? null

function send<T>(message: unknown): Promise<T> {
  return new Promise((resolve, reject) => {
    const rt = runtime()
    if (!rt?.sendMessage) return reject(new Error('no-extension'))
    rt.sendMessage(LBP_EXTENSION_ID, message, (response) => {
      const err = rt.lastError
      if (err || response === undefined) reject(new Error(err?.message ?? 'no-extension'))
      else resolve(response as T)
    })
  })
}

/** Version de l'extension si elle est installée dans ce Chrome, sinon null. */
export async function extensionVersion(): Promise<string | null> {
  try {
    const r = await send<{ ok: boolean; version?: string }>({ type: 'ping' })
    return r.ok ? (r.version ?? '?') : null
  } catch {
    return null
  }
}

interface DetailAd {
  url: string
  title: string
  body: string
  price: number | null
  date: string | null
  city: string | null
  zipcode: string | null
  image: string | null
  seller: 'pro' | 'private' | null
  sellerName?: string | null
  attributes: Record<string, string>
}
type DetailResult = { ok: true; body: string; price: number | null; attributes: Record<string, string>; ad?: DetailAd } | { ok: false; reason: string }

const REASONS: Record<string, string> = {
  captcha: 'Leboncoin demande une vérification : résous-la dans l’onglet ouvert puis relance.',
  'no-data': 'Page vide ou annonce supprimée.',
  'no-ad': 'Annonce introuvable (supprimée ?).',
  'not-a-listing': 'Ce lien n’est pas une annonce Leboncoin.',
  timeout: 'Leboncoin a mis trop de temps à répondre.',
}

/** Lit une annonce Leboncoin via l'extension et la met au format attendu par l'API. */
export async function readLeboncoinAd(url: string): Promise<UsedAdRaw> {
  const r = await send<DetailResult>({ type: 'detail', url })
  if (!r.ok) throw new Error(REASONS[r.reason] ?? `Lecture impossible (${r.reason})`)
  const ad = r.ad
  return {
    url: ad?.url ?? url,
    title: ad?.title ?? '',
    body: ad?.body ?? r.body,
    price: ad?.price ?? r.price,
    city: ad?.city ?? null,
    zipcode: ad?.zipcode ?? null,
    date: ad?.date ?? null,
    seller: ad?.seller ?? null,
    sellerName: ad?.sellerName ?? null,
    image: ad?.image ?? null,
    attributes: ad?.attributes ?? r.attributes ?? {},
  }
}
