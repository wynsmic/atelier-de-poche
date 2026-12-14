import type { BudgetLine, Id, Insight, Need, PackageView, Product, Requirement } from '@atelier/shared'

/**
 * Détecteur de cohérence : incohérences (budget, batteries, accessoires, doublons)
 * et opportunités (mutualisation, réemploi de batteries). Règles déterministes, expliquées.
 */

interface Ctx {
  req: Requirement
  packages: PackageView[]
  needs: Need[]
  byId: Map<Id, Need>
  budget: BudgetLine
  inUse: Set<string>
}

const eur = (n: number) => `${Math.round(n).toLocaleString('fr-FR')} €`
const TONE_ORDER = { bad: 0, warn: 1, info: 2, ok: 3 } as const

export function computeInsights(ctx: Ctx): Insight[] {
  const out: Insight[] = []
  const add = (i: Omit<Insight, 'packageId' | 'needId' | 'productId'> & Partial<Pick<Insight, 'packageId' | 'needId' | 'productId'>>) =>
    out.push({ packageId: null, needId: null, productId: null, ...i })
  const { req, packages, needs, byId, budget } = ctx
  const pkgName = (id: Id | undefined) => packages.find((p) => p.id === id)?.name ?? '—'
  const chosen = (n: Need) => n.products.find((p) => p.id === n.chosenProductId) ?? null
  const chosenProducts: { need: Need; product: Product }[] = needs.flatMap((n) => {
    const p = chosen(n)
    return p ? [{ need: n, product: p }] : []
  })

  /* ---------- Budget ---------- */
  if (budget.remainingEur < 0)
    add({
      id: 'budget_over',
      kind: 'budget_over',
      tone: 'bad',
      title: `Budget dépassé de ${eur(-budget.remainingEur)}`,
      detail: `Les produits retenus coûtent ${eur(budget.committedEur)} pour un budget de ${eur(budget.initialEur)}.`,
    })
  if (budget.plannedEur > budget.initialEur)
    add({
      id: 'envelopes_over',
      kind: 'envelopes_over',
      tone: 'warn',
      title: `Enveloppes des postes : ${eur(budget.plannedEur)} pour ${eur(budget.initialEur)}`,
      detail: `La somme des budgets estimés dépasse le budget global de ${eur(budget.plannedEur - budget.initialEur)}. Arbitrez entre postes ou revoyez le budget.`,
    })
  for (const p of packages)
    if (p.budgetEur > 0 && p.committedEur > p.budgetEur)
      add({
        id: `package_over:${p.id}`,
        kind: 'package_over',
        tone: 'warn',
        title: `${p.name} : ${eur(p.committedEur - p.budgetEur)} au-dessus de l’enveloppe`,
        detail: `${eur(p.committedEur)} retenus pour ${eur(p.budgetEur)} prévus.`,
        packageId: p.id,
      })

  /* ---------- Postes sous-équipés ---------- */
  for (const p of packages) {
    const missing = p.essentialCount - p.essentialCovered
    if (p.state === 'empty')
      add({ id: `under:${p.id}`, kind: 'under_equipped', tone: 'info', title: `${p.name} : aucun besoin défini`, detail: 'Listez ce qu’il faut pour ce poste.', packageId: p.id })
    else if (missing > 0 && p.priority === 'high')
      add({
        id: `under:${p.id}`,
        kind: 'under_equipped',
        tone: 'warn',
        title: `${p.name} sous-équipé`,
        detail: `${missing} besoin${missing > 1 ? 's' : ''} indispensable${missing > 1 ? 's' : ''} sans produit retenu sur un poste prioritaire.`,
        packageId: p.id,
      })
  }

  /* ---------- Batteries et chargeurs ---------- */
  const platforms = new Map<string, { need: Need; product: Product }[]>()
  for (const cp of chosenProducts)
    if (cp.product.platform) platforms.set(cp.product.platform, [...(platforms.get(cp.product.platform) ?? []), cp])
  if (platforms.size > 1)
    add({
      id: 'platforms',
      kind: 'platforms',
      tone: 'warn',
      title: `${platforms.size} plateformes de batteries`,
      detail: `${[...platforms.keys()].join(', ')} : batteries et chargeurs non interchangeables. Préférez une plateforme unique ou une alternative filaire.`,
    })
  for (const [platform, items] of platforms) {
    const chargers = items.filter((i) => i.product.bundledCharger)
    if (chargers.length > 1)
      add({
        id: `charger:${platform}`,
        kind: 'charger_duplicate',
        tone: 'info',
        title: `${chargers.length} chargeurs ${platform}`,
        detail: `${chargers.map((c) => c.product.name).join(', ')} incluent chacun un chargeur. Une version « solo » (machine nue) suffit pour les suivantes.`,
        productId: chargers[1]!.product.id,
      })
    const batteries = items.reduce((t, i) => t + i.product.bundledBatteries, 0)
    const tools = items.filter((i) => i.product.powerSource === 'cordless')
    if (tools.length && batteries === 0)
      add({
        id: `battery_missing:${platform}`,
        kind: 'battery_missing',
        tone: 'bad',
        title: `Aucune batterie ${platform}`,
        detail: `${tools.map((t) => t.product.name).join(', ')} ${tools.length > 1 ? 'sont vendus' : 'est vendu'} sans batterie et rien d’autre ne les fournit.`,
        productId: tools[0]!.product.id,
      })
  }
  // Opportunité : un candidat compatible avec une plateforme déjà en place, vendu nu.
  for (const n of needs) {
    if (n.chosenProductId) continue
    const reuse = n.products.find((p) => p.status === 'candidate' && p.platform && ctx.inUse.has(p.platform) && p.bundledBatteries === 0)
    if (reuse)
      add({
        id: `battery_reuse:${reuse.id}`,
        kind: 'battery_reuse',
        tone: 'ok',
        title: `${reuse.name} réutilise vos batteries`,
        detail: `Version nue compatible ${reuse.platform} : pas de batterie ni de chargeur à racheter.`,
        needId: n.id,
        productId: reuse.id,
        packageId: n.packageIds[0],
      })
  }

  /* ---------- Accessoires ---------- */
  for (const n of needs) {
    if (!n.parentNeedId) continue
    const parent = byId.get(n.parentNeedId)
    if (!parent) continue
    if (n.mandatory && parent.chosenProductId && !n.chosenProductId)
      add({
        id: `accessory_missing:${n.id}`,
        kind: 'accessory_missing',
        tone: 'warn',
        title: `Accessoire manquant : ${n.label}`,
        detail: `Indispensable pour « ${parent.label} », qui est retenu.`,
        needId: n.id,
        packageId: n.packageIds[0],
      })
    if (n.chosenProductId && !parent.chosenProductId && parent.products.every((p) => p.status === 'dropped'))
      add({
        id: `accessory_orphan:${n.id}`,
        kind: 'accessory_orphan',
        tone: 'warn',
        title: `Accessoire sans usage : ${n.label}`,
        detail: `« ${parent.label} » a été abandonné.`,
        needId: n.id,
        packageId: n.packageIds[0],
      })
  }

  /* ---------- Doublons ---------- */
  const byRef = new Map<string, { need: Need; product: Product }[]>()
  for (const cp of chosenProducts) {
    const key = cp.product.reference.trim().toLowerCase()
    if (key) byRef.set(key, [...(byRef.get(key) ?? []), cp])
  }
  for (const [, items] of byRef)
    if (items.length > 1)
      add({
        id: `redundant:${items.map((i) => i.need.id).join('+')}`,
        kind: 'redundant',
        tone: 'warn',
        title: `${items[0]!.product.name} retenu ${items.length} fois`,
        detail: `Présent dans ${items.map((i) => `« ${i.need.label} » (${pkgName(i.need.packageIds[0])})`).join(' et ')}. Mutualisez-le en partageant un seul besoin entre ces postes.`,
        needId: items[1]!.need.id,
      })
  const byCategory = new Map<string, { need: Need; product: Product }[]>()
  for (const cp of chosenProducts) {
    if (cp.need.role === 'consumable' || cp.need.role === 'accessory') continue
    const key = cp.product.category.trim().toLowerCase()
    if (key) byCategory.set(key, [...(byCategory.get(key) ?? []), cp])
  }
  for (const [, items] of byCategory) {
    const distinctRefs = new Set(items.map((i) => i.product.reference.trim().toLowerCase()))
    if (items.length > 1 && distinctRefs.size > 1)
      add({
        id: `redundant_cat:${items.map((i) => i.need.id).join('+')}`,
        kind: 'redundant',
        tone: 'info',
        title: `Deux ${items[0]!.product.category.toLowerCase()} retenus`,
        detail: `${items.map((i) => `${i.product.brand} ${i.product.name}`).join(' et ')} : vérifiez qu’ils couvrent des usages vraiment différents.`,
        needId: items[1]!.need.id,
      })
  }

  /* ---------- Mutualisation ---------- */
  for (const n of needs)
    if (n.packageIds.length > 1)
      add({
        id: `shared:${n.id}`,
        kind: 'shared',
        tone: 'ok',
        title: `${n.label} mutualisé`,
        detail: `Sert ${n.packageIds.map(pkgName).join(', ')} ; compté une seule fois dans le budget (sur ${pkgName(n.packageIds[0])}).`,
        needId: n.id,
        packageId: n.packageIds[0],
      })

  /* ---------- Offres ---------- */
  for (const { need, product } of chosenProducts) {
    if (product.status !== 'selected') continue
    const unverified = product.offers.filter((o) => !o.accessible && o.shipsToUser === null)
    const cheaper = unverified.filter((o) => o.landedEur < (product.costEur ?? Infinity))
    if (cheaper.length)
      add({
        id: `foreign:${product.id}`,
        kind: 'foreign_unverified',
        tone: 'info',
        title: `Offre étrangère à vérifier : ${product.name}`,
        detail: `${cheaper[0]!.merchant} (${cheaper[0]!.country}) affiche ${eur(cheaper[0]!.landedEur)} mais la livraison vers ${req.country} n’est pas confirmée ; elle n’est pas comptée.`,
        needId: need.id,
        productId: product.id,
        packageId: need.packageIds[0],
      })
    if (!product.bestOfferId)
      add({
        id: `no_offer:${product.id}`,
        kind: 'no_offer',
        tone: 'info',
        title: `Pas d’offre accessible : ${product.name}`,
        detail: product.targetPriceEur != null ? 'Le budget utilise le prix cible en attendant.' : 'Ni offre ni prix cible : son coût n’est pas compté.',
        needId: need.id,
        productId: product.id,
        packageId: need.packageIds[0],
      })
  }

  /* ---------- À arbitrer ---------- */
  for (const n of needs)
    if (!n.chosenProductId && n.recommendation && (n.role === 'essential' || n.mandatory))
      add({
        id: `arbitrate:${n.id}`,
        kind: 'to_arbitrate',
        tone: 'info',
        title: `À arbitrer : ${n.label}`,
        detail: `${n.products.filter((p) => p.status === 'candidate').length} alternatives ; recommandé : ${n.recommendation.headline}.`,
        needId: n.id,
        packageId: n.packageIds[0],
      })

  /* ---------- Échéance ---------- */
  if (req.deadline) {
    const days = Math.ceil((new Date(req.deadline).getTime() - Date.now()) / 86_400_000)
    const pending = chosenProducts.filter((c) => c.product.status === 'selected').length
    if (pending && days <= 14)
      add({
        id: 'deadline',
        kind: 'deadline',
        tone: days < 0 ? 'bad' : 'warn',
        title: days < 0 ? `Échéance dépassée de ${-days} j` : `Échéance dans ${days} j`,
        detail: `${pending} article${pending > 1 ? 's' : ''} retenu${pending > 1 ? 's' : ''} pas encore acheté${pending > 1 ? 's' : ''} : tenez compte des délais de livraison.`,
      })
  }

  return out.sort((a, b) => TONE_ORDER[a.tone] - TONE_ORDER[b.tone])
}

