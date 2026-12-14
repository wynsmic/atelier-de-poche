import type { Need, PriceStudyView } from '@atelier/shared'
import type { StudyRecord, UsedAdRecord } from '../storage/repositories'
import { buildUsedAds } from './usedAds'
import { round2 } from './num'

/**
 * Vue d'une enquête prix : classement des offres réelles (coût livré, accessibilité),
 * statistiques, coût de chaque façon d'acheter, et verdict argumenté.
 */

const eur = (n: number) => `${n.toLocaleString('fr-FR', { minimumFractionDigits: n % 1 ? 2 : 0, maximumFractionDigits: 2 })} €`

function median(values: number[]) {
  if (!values.length) return null
  const v = [...values].sort((a, b) => a - b)
  const mid = Math.floor(v.length / 2)
  return round2(v.length % 2 ? v[mid]! : (v[mid - 1]! + v[mid]!) / 2)
}

export function buildStudies(records: StudyRecord[], needs: Need[], usedAds: UsedAdRecord[] = []): PriceStudyView[] {
  return records.flatMap((r) => {
    const need = needs.find((n) => n.products.some((p) => p.id === r.productId))
    const product = need?.products.find((p) => p.id === r.productId)
    if (!need || !product) return []

    const ranking = [...product.offers].sort((a, b) => Number(b.accessible) - Number(a.accessible) || a.landedEur - b.landedEur)
    const accessible = ranking.filter((o) => o.accessible && o.availability !== 'out_of_stock').map((o) => o.landedEur)
    const best = accessible.length ? Math.min(...accessible) : null
    const med = median(accessible)
    const max = accessible.length ? Math.max(...accessible) : null

    // Coût de chaque façon d'acheter : les lignes « offres » prennent meilleure offre → médiane, les autres leur fourchette.
    const routeTotals = r.routes.map((route) => {
      const offerItems = route.items.filter((i) => i.fromOffers)
      if (offerItems.length && best == null) return { key: route.key, minEur: null, maxEur: null, cheapest: false }
      const min = round2(route.items.reduce((t, i) => t + (i.fromOffers ? best! : i.minEur), 0))
      const max = round2(route.items.reduce((t, i) => t + (i.fromOffers ? (med ?? best!) : (i.maxEur ?? i.minEur)), 0))
      return { key: route.key, minEur: min, maxEur: max !== min ? max : null, cheapest: false }
    })
    const priced = routeTotals.filter((t) => t.minEur != null).sort((x, y) => x.minEur! - y.minEur!)
    const cheapestTotal = priced[0] ?? null
    const nextTotal = priced[1] ?? null
    if (cheapestTotal) cheapestTotal.cheapest = true
    const cheapestRoute = r.routes.find((x) => x.key === cheapestTotal?.key) ?? null
    const routeUsesOffers = !!cheapestRoute?.items.some((i) => i.fromOffers)

    const top = ranking.find((o) => o.isBest) ?? null
    const runnerUp = ranking.filter((o) => o.accessible && o.id !== top?.id)[0]
    const foreignCheaper = ranking.filter((o) => !o.accessible && o.shipsToUser === null && best != null && o.landedEur < best)
    const merchant = routeUsesOffers ? (top?.merchant ?? null) : (cheapestRoute?.merchant ?? null)

    const reasons: string[] = []
    for (const other of priced.slice(1)) {
      const label = r.routes.find((x) => x.key === other.key)?.label
      reasons.push(
        `${cheapestRoute!.label} : ${eur(cheapestTotal!.minEur!)} contre au moins ${eur(other.minEur!)} pour « ${label} », soit ${eur(round2(other.minEur! - cheapestTotal!.minEur!))} d’écart.`,
      )
    }
    if (cheapestRoute) reasons.push(...cheapestRoute.pros)
    if (routeUsesOffers && top && runnerUp) reasons.push(`${top.merchant} devance ${runnerUp.merchant} de ${eur(round2(runnerUp.landedEur - top.landedEur))}, frais de port compris.`)
    if (foreignCheaper.length)
      reasons.push(`${foreignCheaper[0]!.merchant} affiche le kit ${product.reference} à ${eur(foreignCheaper[0]!.landedEur)} mais la livraison en France n’est pas confirmée : offre non comptée.`)

    const ads = buildUsedAds(
      usedAds.filter((a) => a.studyId === r.id),
      r,
      cheapestTotal?.minEur ?? null,
    )
    const decision = r.decision ?? null

    return [
      {
        ...r,
        id: r.id,
        productId: r.productId,
        needId: need.id,
        productLabel: `${product.brand} ${product.name}`.trim(),
        reference: product.reference,
        ranking,
        stats: {
          offerCount: ranking.length,
          accessibleCount: accessible.length,
          bestEur: best,
          medianEur: med,
          maxEur: max,
          savingsVsMedianEur: best != null && med != null ? round2(med - best) : null,
          spreadEur: best != null && max != null ? round2(max - best) : null,
          routeSavingsEur: cheapestTotal && nextTotal ? round2(nextTotal.minEur! - cheapestTotal.minEur!) : null,
        },
        routeTotals,
        verdict: {
          headline: cheapestRoute ? `${cheapestRoute.label}${merchant ? `, chez ${merchant}` : ''}` : 'Aucune offre accessible relevée',
          merchant,
          landedEur: cheapestTotal?.minEur ?? null,
          reasons,
        },
        usedAds: ads,
        decision,
        decisionSavings: decision
          ? {
              // Face au package neuf : on ajoute ce qu'il reste à racheter pour le compléter (ex. la batterie légère).
              vsPackageEur:
                cheapestTotal?.minEur != null
                  ? round2(cheapestTotal.minEur - decision.paidEur - (ads.find((a) => a.id === decision.usedAdId)?.computed.missing.reduce((t, m) => t + m.eur, 0) ?? 0))
                  : null,
              vsIdenticalEur: (() => {
                const n = ads.find((a) => a.id === decision.usedAdId)?.computed.identical.newEur
                return n != null ? round2(n - decision.paidEur) : null
              })(),
            }
          : null,
      },
    ]
  })
}
