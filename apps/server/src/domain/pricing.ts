import type { MerchantOffer, Product, Purchase, Requirement } from '@atelier/shared'
import type { NeedRecord, OfferRecord, ProductRecord, PurchaseRecord } from '../storage/repositories'
import { round2 } from './num'
import { weightedScore } from './scoring'

/**
 * Prix et accessibilité des offres.
 * Règle cardinale : on distingue toujours le prix du produit de son coût total livré,
 * et une offre étrangère n'est jamais tenue pour accessible tant que la livraison n'est pas vérifiée.
 */

export { round2 }

/** Statuts qui « retiennent » un produit pour son besoin. */
export const CHOSEN = new Set<Product['status']>(['selected', 'bought', 'owned'])

export function offerAccessibility(offer: OfferRecord, country: string): { accessible: boolean; note: string | null } {
  if (offer.shipsToUser === false) return { accessible: false, note: `Ne livre pas en ${country}` }
  if (offer.country.toUpperCase() === country.toUpperCase()) return { accessible: true, note: null }
  if (offer.shipsToUser === true) return { accessible: true, note: `Expédié depuis ${offer.country}, livraison ${country} vérifiée` }
  return { accessible: false, note: `Expédié depuis ${offer.country} : livraison vers ${country} à vérifier` }
}

export function landed(offer: OfferRecord, quantity: number) {
  return round2(offer.priceEur * quantity + offer.shippingEur + offer.feesEur)
}

export function buildOffers(offers: OfferRecord[], need: NeedRecord, req: Requirement): MerchantOffer[] {
  const views = offers.map((o) => {
    const { accessible, note } = offerAccessibility(o, req.country)
    const { projectId: _p, ...rest } = o
    return { ...rest, landedEur: landed(o, need.quantity), accessible, accessibilityNote: note, isBest: false }
  })
  const best = views
    .filter((o) => o.accessible && o.availability !== 'out_of_stock')
    .sort((a, b) => a.landedEur - b.landedEur)[0]
  if (best) best.isBest = true
  return views.sort((a, b) => Number(b.accessible) - Number(a.accessible) || a.landedEur - b.landedEur)
}

export function buildProduct(
  p: ProductRecord,
  need: NeedRecord,
  offers: OfferRecord[],
  purchases: PurchaseRecord[],
  req: Requirement,
): Product {
  const offerViews = buildOffers(
    offers.filter((o) => o.productId === p.id),
    need,
    req,
  )
  const best = offerViews.find((o) => o.isBest) ?? null
  const rec = purchases.find((x) => x.productId === p.id)
  const purchase: Purchase | null = rec ? { id: rec.id, productId: rec.productId, offerId: rec.offerId, merchant: rec.merchant, paidEur: rec.paidEur, date: rec.date } : null

  let costEur: number | null = null
  let costSource: Product['costSource'] = 'unknown'
  if (p.status === 'owned') {
    costEur = 0
    costSource = 'owned'
  } else if (p.status === 'bought' && purchase) {
    costEur = purchase.paidEur
    costSource = 'purchase'
  } else if (best) {
    costEur = best.landedEur
    costSource = 'offer'
  } else if (p.targetPriceEur != null) {
    costEur = round2(p.targetPriceEur * need.quantity)
    costSource = 'target'
  }

  const score = weightedScore(p.scores, req.qualityLevel)
  const { projectId: _p, createdAt: _c, ...rest } = p
  const usedPrice = p.usedPrice ?? null
  // Référence neuve : meilleure offre livrée, sinon prix cible (pour la quantité du besoin).
  const newEur = best ? best.landedEur : p.targetPriceEur != null ? round2(p.targetPriceEur * need.quantity) : null
  const usedEur = usedPrice ? round2(usedPrice.targetEur * need.quantity) : null
  return {
    ...rest,
    imageUrl: p.imageUrl ?? null,
    usedPrice,
    usedSaving:
      newEur != null && usedEur != null && newEur > 0
        ? { newEur, targetEur: usedEur, savingEur: round2(newEur - usedEur), pct: Math.round(((newEur - usedEur) / newEur) * 100) }
        : null,
    offers: offerViews,
    purchase,
    bestOfferId: best?.id ?? null,
    observedPriceEur: best?.priceEur ?? null,
    costEur,
    costSource,
    weightedScore: score,
    valueIndex: score != null && costEur ? round2((score / costEur) * 100) : null,
  }
}
