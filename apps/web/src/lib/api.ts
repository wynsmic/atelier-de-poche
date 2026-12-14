import type {
  AgentEvent,
  Health,
  Id,
  MerchantOfferInput,
  NeedInput,
  NeedPatch,
  PackageInput,
  ProductInput,
  ProductStatus,
  ProjectInput,
  ProjectPatch,
  ProjectSummary,
  ProjectView,
  PurchaseInput,
  UsedAdRaw,
} from '@atelier/shared'

export class ApiError extends Error {
  constructor(message: string, readonly status = 0) {
    super(message)
  }
}

async function request<T>(path: string, init?: RequestInit): Promise<T> {
  const res = await fetch(`/api${path}`, { ...init, headers: { 'content-type': 'application/json', ...init?.headers } })
  if (res.status === 204) return undefined as T
  const body = await res.json().catch(() => ({}))
  if (!res.ok) throw new ApiError(body.error ?? `Erreur ${res.status}`, res.status)
  return body as T
}

const send = <T = ProjectView>(method: string, path: string, body?: unknown) =>
  request<T>(path, { method, body: body === undefined ? undefined : JSON.stringify(body) })

/** Client typé de l'API : le seul endroit qui connaît les URLs. Chaque mutation renvoie la vue recalculée. */
export const api = {
  health: () => request<Health>('/health'),
  projects: {
    list: () => request<ProjectSummary[]>('/projects'),
    get: (id: Id) => request<ProjectView>(`/projects/${id}`),
    create: (input: ProjectInput) => send('POST', '/projects', input),
    patch: (id: Id, patch: ProjectPatch) => send('PATCH', `/projects/${id}`, patch),
    remove: (id: Id) => send<void>('DELETE', `/projects/${id}`),
  },
  forProject: (pid: Id) => {
    const p = `/projects/${pid}`
    return {
      createPackage: (input: PackageInput) => send('POST', `${p}/packages`, input),
      updatePackage: (id: Id, input: PackageInput) => send('PUT', `${p}/packages/${id}`, input),
      deletePackage: (id: Id, moveTo: Id | null) => send('POST', `${p}/packages/${id}/delete`, { moveTo }),
      mergePackage: (id: Id, into: Id) => send('POST', `${p}/packages/${id}/merge`, { into }),
      reorderPackages: (ids: Id[]) => send('POST', `${p}/packages-order`, { ids }),
      addDependency: (fromPackageId: Id, toPackageId: Id, note: string) => send('POST', `${p}/dependencies`, { fromPackageId, toPackageId, note }),
      removeDependency: (id: Id) => send('DELETE', `${p}/dependencies/${id}`),
      createNeed: (packageId: Id, input: NeedInput) => send('POST', `${p}/packages/${packageId}/needs`, input),
      patchNeed: (id: Id, patch: NeedPatch) => send('PATCH', `${p}/needs/${id}`, patch),
      deleteNeed: (id: Id) => send('DELETE', `${p}/needs/${id}`),
      createProduct: (needId: Id, input: ProductInput) => send('POST', `${p}/needs/${needId}/products`, input),
      updateProduct: (id: Id, input: ProductInput) => send('PUT', `${p}/products/${id}`, input),
      declareOwned: (needId: Id, input: { productId: Id | null; name?: string; brand?: string; reference?: string; note?: string }) =>
        send('POST', `${p}/needs/${needId}/owned`, input),
      setStatus: (id: Id, status: ProductStatus) => send('POST', `${p}/products/${id}/status`, { status }),
      deleteProduct: (id: Id) => send('DELETE', `${p}/products/${id}`),
      createOffer: (productId: Id, input: MerchantOfferInput) => send('POST', `${p}/products/${productId}/offers`, input),
      updateOffer: (id: Id, input: MerchantOfferInput) => send('PUT', `${p}/offers/${id}`, input),
      deleteOffer: (id: Id) => send('DELETE', `${p}/offers/${id}`),
      purchase: (productId: Id, input: PurchaseInput) => send('PUT', `${p}/products/${productId}/purchase`, input),
      cancelPurchase: (productId: Id) => send('DELETE', `${p}/products/${productId}/purchase`),
      addUsedAd: (studyId: Id, raw: UsedAdRaw) => send('POST', `${p}/studies/${studyId}/used-ads`, { raw }),
      setUsedAdNotes: (studyId: Id, adId: Id, userNotes: string) => send('PATCH', `${p}/studies/${studyId}/used-ads/${adId}`, { userNotes }),
      removeUsedAd: (studyId: Id, adId: Id) => send('DELETE', `${p}/studies/${studyId}/used-ads/${adId}`),
      setCandidateUrls: (studyId: Id, urls: string[]) => send('PUT', `${p}/studies/${studyId}/candidate-urls`, { urls }),
      applyProposal: (keys: string[]) => send('POST', `${p}/proposal/apply`, { keys }),
      discardProposal: () => send('DELETE', `${p}/proposal`),
    }
  },
}

/** POST + lecture d'un flux SSE d'événements d'agent. */
export async function streamAgent(path: string, body: unknown, onEvent: (e: AgentEvent) => void) {
  const res = await fetch(`/api${path}`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body ?? {}) })
  if (!res.ok || !res.body) {
    const err = await res.json().catch(() => ({}))
    throw new ApiError(err.error ?? `Erreur ${res.status}`)
  }
  const reader = res.body.pipeThrough(new TextDecoderStream()).getReader()
  let buffer = ''
  for (;;) {
    const { value, done } = await reader.read()
    if (done) break
    buffer += value
    let sep: number
    while ((sep = buffer.indexOf('\n\n')) >= 0) {
      const chunk = buffer.slice(0, sep)
      buffer = buffer.slice(sep + 2)
      const data = chunk
        .split('\n')
        .filter((l) => l.startsWith('data:'))
        .map((l) => l.slice(5).trimStart())
        .join('\n')
      if (data) onEvent(JSON.parse(data) as AgentEvent)
    }
  }
}
