import { CRITERIA, CRITERIA_LABELS, type Criterion, type Product, type QualityLevel, type Recommendation, type Requirement, type Scores } from '@atelier/shared'
import { round2 } from './num'

/**
 * Arbitrage entre produits concurrents d'un même besoin.
 * Les poids des critères découlent du niveau de qualité recherché ; le prix pèse à part,
 * via l'indice qualité/prix, d'autant plus que le projet est orienté économie.
 */

const WEIGHTS: Record<QualityLevel, Record<Criterion, number>> = {
  eco: { quality: 1, durability: 1, performance: 1, compatibility: 1.5, availability: 1 },
  balanced: { quality: 1.5, durability: 1.5, performance: 1, compatibility: 1.5, availability: 1 },
  pro: { quality: 2, durability: 2, performance: 1.5, compatibility: 1.5, availability: 0.5 },
}
/** Part de la note pure (le reste revient au rapport qualité/prix). */
const SCORE_SHARE: Record<QualityLevel, number> = { eco: 0.5, balanced: 0.65, pro: 0.8 }

export function weightedScore(scores: Scores, level: QualityLevel): number | null {
  let sum = 0
  let weights = 0
  for (const c of CRITERIA) {
    const s = scores[c]
    if (s == null) continue
    sum += s * WEIGHTS[level][c]
    weights += WEIGHTS[level][c]
  }
  return weights ? round2(sum / weights) : null
}

const fmtScore = (n: number) => n.toLocaleString('fr-FR', { maximumFractionDigits: 1 })
const fmtEur = (n: number) => `${Math.round(n).toLocaleString('fr-FR')} €`

interface Context {
  req: Requirement
  /** Plateformes de batteries déjà en place (possédées ou retenues ailleurs dans le projet). */
  platformsInUse: Set<string>
  /** Plateformes réellement possédées (achetées ou déjà là) : la règle « sans-fil = ma plateforme, sinon filaire » s'appuie dessus. */
  ownedPlatforms: Set<string>
}

/** Règle d'achat : dès qu'on possède une plateforme, un outil sans fil d'une autre plateforme est écarté. */
export const offPlatform = (p: Product, owned: Set<string>) => p.powerSource === 'cordless' && !!p.platform && owned.size > 0 && !owned.has(p.platform)

/** Recommande un produit parmi les alternatives encore en lice, et dit pourquoi. */
export function recommend(products: Product[], ctx: Context): Recommendation | null {
  if (products.some((p) => p.status === 'owned')) return null
  const live = products.filter((p) => p.status === 'candidate' || p.status === 'selected' || p.status === 'bought')
  // Les outils d'une autre plateforme de batteries sortent de la course (sauf s'il ne reste qu'eux).
  const inRule = live.filter((p) => !offPlatform(p, ctx.ownedPlatforms))
  const pool = inRule.length ? inRule : live
  const excluded = live.length - pool.length
  const scored = pool.filter((p) => p.weightedScore != null)
  if (scored.length < 2) return null

  const maxScore = Math.max(...scored.map((p) => p.weightedScore!))
  const valued = scored.filter((p) => p.valueIndex != null)
  const maxValue = Math.max(0, ...valued.map((p) => p.valueIndex!))
  const share = SCORE_SHARE[ctx.req.qualityLevel]
  const composite = (p: Product) =>
    share * (p.weightedScore! / maxScore) + (1 - share) * (p.valueIndex != null && maxValue ? p.valueIndex / maxValue : 0.5)

  const ranked = [...scored].sort((a, b) => composite(b) - composite(a))
  const best = ranked[0]!
  const reasons: string[] = []

  if (best.weightedScore === maxScore) reasons.push(`Meilleure note pondérée (${fmtScore(best.weightedScore!)}/5)`)
  else {
    // Écart calculé sur les notes affichées (1 décimale) pour rester cohérent avec le tableau.
    const gap = Math.round(maxScore * 10) / 10 - Math.round(best.weightedScore! * 10) / 10
    reasons.push(`Note pondérée ${fmtScore(best.weightedScore!)}/5, à ${fmtScore(gap)} pt du mieux noté`)
  }
  if (best.valueIndex != null && best.valueIndex === maxValue && valued.length > 1) reasons.push('Meilleur rapport qualité/prix')

  const priced = scored.filter((p) => p.costEur != null)
  if (best.costEur != null && priced.length > 1) {
    const cheapest = priced.reduce((a, b) => (b.costEur! < a.costEur! ? b : a))
    if (cheapest.id === best.id) reasons.push('Le moins cher des alternatives notées')
    else reasons.push(`${fmtEur(best.costEur - cheapest.costEur!)} de plus que ${cheapest.brand} ${cheapest.name}`)
  }

  const strengths = CRITERIA.filter((c) => {
    const mine = best.scores[c]
    const others = scored.filter((p) => p.id !== best.id).map((p) => p.scores[c]).filter((s): s is number => s != null)
    return mine != null && others.length > 0 && mine > Math.max(...others)
  })
  if (strengths.length) reasons.push(`Supérieur en ${strengths.map((c) => CRITERIA_LABELS[c].toLowerCase()).join(', ')}`)

  if (best.platform) {
    // Conseil « version solo » pour un outil seulement (une batterie vendue seule contient forcément une batterie).
    if (ctx.ownedPlatforms.has(best.platform) && best.bundledBatteries + Number(best.bundledCharger) > 0 && !/batterie|chargeur/i.test(best.category))
      reasons.push(`Tu as déjà des batteries ${best.platform} : vise la version solo (sans batterie ni chargeur), moins chère`)
    else if (ctx.ownedPlatforms.has(best.platform)) reasons.push(`Utilise tes batteries ${best.platform} : rien d’autre à acheter`)
    else if (ctx.platformsInUse.has(best.platform)) reasons.push(`Compatible avec votre plateforme ${best.platform}`)
    else if (ctx.platformsInUse.size) reasons.push(`Attention : ajoute une plateforme de batteries (${best.platform})`)
  } else if (best.powerSource === 'corded') {
    reasons.push('Filaire : aucune batterie à acheter')
  }
  if (ctx.req.brandPreferences.some((b) => b.trim() && best.brand.toLowerCase().includes(b.trim().toLowerCase())))
    reasons.push(`Marque préférée (${best.brand})`)
  if (excluded) reasons.push(`${excluded} alternative${excluded > 1 ? 's' : ''} écartée${excluded > 1 ? 's' : ''} : autre plateforme de batteries que la tienne`)

  return { productId: best.id, headline: `${best.brand} ${best.name}`.trim(), reasons }
}
