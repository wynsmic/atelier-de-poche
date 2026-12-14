import type { Id, Insight, NextStep, ProjectView } from '@atelier/shared'

/** Liens internes : une seule façon de pointer un niveau de l'entonnoir. */
export const links = {
  overview: (pid: Id) => `/p/${pid}`,
  requirement: (pid: Id) => `/p/${pid}/besoin`,
  packages: (pid: Id) => `/p/${pid}/postes`,
  pkg: (pid: Id, pkgId: Id, needId?: Id) => `/p/${pid}/postes/${pkgId}${needId ? `#need-${needId}` : ''}`,
  product: (pid: Id, productId: Id) => `/p/${pid}/produits/${productId}`,
  shopping: (pid: Id) => `/p/${pid}/courses`,
  study: (pid: Id, productId: Id) => `/p/${pid}/produits/${productId}/enquete`,
}

export function linkForStep(p: ProjectView, t: NextStep['target']) {
  switch (t.level) {
    case 'requirement':
      return links.requirement(p.id)
    case 'packages':
      return links.packages(p.id)
    case 'shopping':
      return links.shopping(p.id)
    default:
      return t.packageId ? links.pkg(p.id, t.packageId, t.needId) : links.packages(p.id)
  }
}

export function linkForInsight(p: ProjectView, i: Insight): string | null {
  if (i.productId && !i.needId) return links.product(p.id, i.productId)
  const need = i.needId ? p.needs.find((n) => n.id === i.needId) : undefined
  const pkg = i.packageId ?? need?.packageIds[0]
  if (pkg) return links.pkg(p.id, pkg, need?.id)
  if (i.productId) return links.product(p.id, i.productId)
  if (i.kind === 'budget_over' || i.kind === 'envelopes_over') return links.packages(p.id)
  if (i.kind === 'deadline') return links.shopping(p.id)
  return null
}

/** Retrouve un produit et son besoin dans la vue. */
export function findProduct(p: ProjectView, productId: Id) {
  for (const need of p.needs) {
    const product = need.products.find((x) => x.id === productId)
    if (product) return { need, product }
  }
  return null
}
