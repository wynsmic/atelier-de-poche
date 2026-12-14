import type { Id, Need, NextStep, PackageState, PackageView, Product, ProjectSummary, ProjectView } from '@atelier/shared'
import type { ProjectData } from '../storage/repositories'
import { computeInsights } from './insights'
import { round2 } from './num'
import { buildProduct, CHOSEN } from './pricing'
import { recommend } from './scoring'
import { buildStudies } from './studies'

/**
 * Assemble la vue complète d'un projet : produits chiffrés, besoins arbitrés, postes avancés,
 * budget, alertes et prochaine étape. Tout est calculé ici ; le front affiche.
 */

export const chosenOf = (need: Pick<Need, 'products'>) =>
  need.products.find((p) => p.status === 'bought') ??
  need.products.find((p) => p.status === 'owned') ??
  need.products.find((p) => p.status === 'selected') ??
  null

/** Plateformes de batteries possédées ou retenues dans le projet. */
export function platformsInUse(products: Product[]) {
  return new Set(products.filter((p) => CHOSEN.has(p.status) && p.platform).map((p) => p.platform!))
}

/** Un accessoire obligatoire compte comme indispensable dès que son parent est retenu. */
export function isRequired(need: Need, byId: Map<Id, Need>) {
  if (need.role === 'essential') return true
  if (!need.mandatory || !need.parentNeedId) return false
  const parent = byId.get(need.parentNeedId)
  return !!parent && !!parent.chosenProductId
}

export function buildView(data: ProjectData): ProjectView {
  const { project, packages, offers, purchases, dependencies } = data
  const req = project.requirement

  // 1. Produits chiffrés, puis besoins.
  const needs: Need[] = data.needs.map((n) => {
    const products = data.products.filter((p) => p.needId === n.id).map((p) => buildProduct(p, n, offers, purchases, req))
    const chosen = chosenOf({ products })
    const { projectId: _p, position: _pos, ...rest } = n
    return { ...rest, products, chosenProductId: chosen?.id ?? null, costEur: chosen ? chosen.costEur : null, recommendation: null, required: false }
  })
  const allProducts = needs.flatMap((n) => n.products)
  const inUse = platformsInUse(allProducts)
  // Plateformes apportées par les autres besoins : un produit ne se recommande pas par sa propre compatibilité.
  const ownedPlatforms = new Set(allProducts.filter((p) => (p.status === 'bought' || p.status === 'owned') && p.platform).map((p) => p.platform!))
  for (const n of needs)
    n.recommendation = recommend(n.products, { req, ownedPlatforms, platformsInUse: platformsInUse(allProducts.filter((p) => p.needId !== n.id)) })
  const byId = new Map(needs.map((n) => [n.id, n]))
  for (const n of needs) n.required = isRequired(n, byId)

  // 2. Postes.
  const packageViews: PackageView[] = packages.map((pkg) => {
    const own = needs.filter((n) => n.packageIds[0] === pkg.id)
    const shared = needs.filter((n) => n.packageIds.slice(1).includes(pkg.id))
    const all = [...own, ...shared]
    const required = all.filter((n) => isRequired(n, byId))
    const covered = required.filter((n) => n.chosenProductId)
    const chosen = all.filter((n) => n.chosenProductId)
    const done = (n: Need) => ['bought', 'owned'].includes(n.products.find((p) => p.id === n.chosenProductId)?.status ?? '')

    let state: PackageState = 'researching'
    if (!all.length) state = 'empty'
    else if (covered.length === required.length && chosen.length && chosen.every(done)) state = 'purchased'
    else if (covered.length === required.length && chosen.length) state = 'decided'

    const { projectId: _p, ...rest } = pkg
    return {
      ...rest,
      state,
      needIds: own.map((n) => n.id),
      sharedNeedIds: shared.map((n) => n.id),
      committedEur: round2(own.reduce((t, n) => t + (n.costEur ?? 0), 0)),
      spentEur: round2(own.reduce((t, n) => t + (n.products.find((p) => p.id === n.chosenProductId)?.purchase?.paidEur ?? 0), 0)),
      coverage: required.length ? covered.length / required.length : chosen.length ? 1 : 0,
      essentialCount: required.length,
      essentialCovered: covered.length,
      dependsOn: dependencies.filter((d) => d.fromPackageId === pkg.id).map((d) => d.toPackageId),
    }
  })

  // 3. Budget : chaque besoin compté une seule fois (sur son poste principal).
  const chosenNeeds = needs.filter((n) => n.chosenProductId)
  const committed = round2(chosenNeeds.reduce((t, n) => t + (n.costEur ?? 0), 0))
  const spent = round2(purchases.reduce((t, p) => t + p.paidEur, 0))
  // Prévision : ce qu'il reste à acheter pour les besoins prévus (hors optionnels) que rien ne couvre encore,
  // au prix du produit recommandé, sinon du moins cher encore en lice. Un « je l'ai déjà » la fait baisser.
  const planned = (n: Need): boolean => {
    if (n.role === 'optional') return false
    const parent = n.parentNeedId ? byId.get(n.parentNeedId) : null
    return !parent || planned(parent)
  }
  const forecastLines = needs
    .filter((n) => !n.chosenProductId && planned(n))
    .map((n) => {
      const live = n.products.filter((p) => p.status === 'candidate')
      const rec = live.find((p) => p.id === n.recommendation?.productId)
      const priced = live.filter((p) => p.costEur != null)
      return rec?.costEur ?? (priced.length ? Math.min(...priced.map((p) => p.costEur!)) : null)
    })
  const forecast = round2(forecastLines.reduce<number>((t, c) => t + (c ?? 0), 0))
  const budget = {
    initialEur: req.budgetEur,
    plannedEur: round2(packages.reduce((t, p) => t + p.budgetEur, 0)),
    committedEur: committed,
    spentEur: spent,
    toSpendEur: round2(committed - spent),
    remainingEur: round2(req.budgetEur - committed),
    unknownCostCount: chosenNeeds.filter((n) => n.costEur == null).length,
    forecastEur: forecast,
    forecastCount: forecastLines.length,
    forecastUnknownCount: forecastLines.filter((c) => c == null).length,
    projectedRemainingEur: round2(req.budgetEur - committed - forecast),
  }

  // 4. Avancement.
  const required = needs.filter((n) => isRequired(n, byId))
  const coveredShare = required.length ? required.filter((n) => n.chosenProductId).length / required.length : 0
  const chosenProducts = chosenNeeds.map((n) => n.products.find((p) => p.id === n.chosenProductId)!)
  const boughtCount = chosenProducts.filter((p) => p.status === 'bought' || p.status === 'owned').length
  const toBuyCount = chosenProducts.filter((p) => p.status === 'selected').length
  const boughtShare = chosenProducts.length ? boughtCount / chosenProducts.length : 0
  const progress = {
    completion: Math.round((coveredShare * 0.6 + boughtShare * coveredShare * 0.4) * 100) / 100,
    boughtCount,
    toBuyCount,
    chosenCount: chosenNeeds.length,
    needCount: needs.length,
  }

  const insights = computeInsights({ req, packages: packageViews, needs, byId, budget, inUse })

  const view: ProjectView = {
    id: project.id,
    name: project.name,
    requirement: req,
    createdAt: project.createdAt,
    updatedAt: project.updatedAt,
    budget,
    packages: packageViews,
    needs,
    dependencies: dependencies.map(({ projectId: _p, ...d }) => d),
    insights,
    progress,
    next: { label: '', hint: '', target: { level: 'requirement' } },
    proposal: project.proposal,
    studies: buildStudies(data.studies, needs, data.usedAds),
  }
  view.next = nextStep(view, byId)
  return view
}

/** Une seule prochaine action : la plus utile maintenant. */
function nextStep(v: ProjectView, byId: Map<Id, Need>): NextStep {
  if (!v.requirement.description.trim())
    return { label: 'Décrire le besoin', hint: 'Ce que vous voulez réaliser, le budget et vos contraintes.', target: { level: 'requirement' } }
  if (!v.packages.length)
    return { label: 'Découper le besoin en postes', hint: 'Perçage, découpe, ponçage… un poste par famille d’usage.', target: { level: 'packages' } }
  if (v.budget.remainingEur < 0)
    return { label: 'Revenir dans le budget', hint: 'Abandonnez un optionnel ou choisissez une alternative moins chère.', target: { level: 'packages' } }

  const order = new Map(v.packages.map((p, i) => [p.id, (p.priority === 'high' ? 0 : p.priority === 'medium' ? 100 : 200) + i]))
  const ranked = [...v.needs].sort((a, b) => (order.get(a.packageIds[0]!) ?? 999) - (order.get(b.packageIds[0]!) ?? 999))
  const open = ranked.filter((n) => isRequired(n, byId) && !n.chosenProductId)

  const empty = open.find((n) => !n.products.some((p) => p.status !== 'dropped'))
  const toArbitrate = open.find((n) => n.products.some((p) => p.status !== 'dropped'))
  const first = toArbitrate && (!empty || (order.get(toArbitrate.packageIds[0]!) ?? 0) <= (order.get(empty.packageIds[0]!) ?? 0)) ? toArbitrate : empty
  if (first) {
    const pkg = v.packages.find((p) => p.id === first.packageIds[0])
    return first === toArbitrate
      ? {
          label: `Arbitrer : ${first.label}`,
          hint: first.recommendation ? `Recommandé : ${first.recommendation.headline}.` : `${pkg?.name ?? ''} · comparez les alternatives.`,
          target: { level: 'need', packageId: pkg?.id, needId: first.id },
        }
      : { label: `Trouver un produit : ${first.label}`, hint: `${pkg?.name ?? ''} · besoin indispensable sans candidat.`, target: { level: 'need', packageId: pkg?.id, needId: first.id } }
  }

  const noOffer = ranked.find((n) => {
    const p = n.products.find((x) => x.id === n.chosenProductId)
    return p?.status === 'selected' && !p.bestOfferId
  })
  if (noOffer)
    return {
      label: `Trouver une offre : ${noOffer.label}`,
      hint: 'Produit retenu sans offre accessible : ajoutez un vendeur et son coût livré.',
      target: { level: 'need', packageId: noOffer.packageIds[0], needId: noOffer.id },
    }
  if (v.progress.toBuyCount)
    return {
      label: `Acheter ${v.progress.toBuyCount} article${v.progress.toBuyCount > 1 ? 's' : ''}`,
      hint: `${Math.round(v.budget.toSpendEur).toLocaleString('fr-FR')} € restant à régler sur la liste de courses.`,
      target: { level: 'shopping' },
    }
  return { label: 'Projet équipé', hint: 'Tous les besoins retenus sont achetés ou déjà possédés.', target: { level: 'packages' } }
}

export function toSummary(data: ProjectData): ProjectSummary {
  const v = buildView(data)
  return { id: v.id, name: v.name, budgetEur: v.budget.initialEur, committedEur: v.budget.committedEur, completion: v.progress.completion, updatedAt: v.updatedAt }
}
