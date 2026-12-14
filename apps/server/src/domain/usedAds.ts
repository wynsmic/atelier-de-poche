import type { CatalogEntry, PriceStudyInput, UsedAdExtraction, UsedAdItem, UsedAdView } from '@atelier/shared'
import type { UsedAdRecord } from '../storage/repositories'
import { round2 } from './num'

/**
 * Deux comparaisons pour chaque annonce d'occasion, à partir du catalogue de prix neufs de l'enquête :
 *  1. le MÊME lot acheté neuf (kit identique s'il existe, sinon pièces à la carte) : l'annonce est-elle un bon prix pour ce qu'elle vend ?
 *  2. l'occasion COMPLÉTÉE pour atteindre le package voulu (une batterie légère, une lourde, un chargeur), face au package neuf le moins cher.
 * Sans garantie, une occasion doit être nettement moins chère que le neuf.
 */

/** Seuils : à partir de −25 % une occasion vaut le coup ; entre −10 et −25 % c'est correct ; au-delà, mieux vaut le neuf. */
const GOOD_DISCOUNT = 0.25
const FAIR_DISCOUNT = 0.1
/** Package voulu : une batterie « lourde » (gros travaux) et une « légère » (vissage en hauteur). */
const HEAVY_MIN_AH = 4
const LIGHT_MAX_AH = 3

const eur = (n: number) => `${Math.round(n).toLocaleString('fr-FR')} €`
const pct = (d: number) => (d >= 0 ? `${Math.round(d * 100)} % moins cher` : `${Math.round(-d * 100)} % plus cher`)

type Battery = { capacityAh: number | null; type: string }
const family = (type: string) => (/procore/i.test(type) ? 'ProCORE' : 'GBA')
const batteryKey = (b: Battery) => `${b.capacityAh}|${family(b.type)}`

function units(x: UsedAdExtraction): Battery[] {
  return x.batteries.flatMap((b) => Array.from({ length: b.count }, () => ({ capacityAh: b.capacityAh, type: b.type })))
}

/** Prix neuf d'une batterie : même capacité et même gamme dans le catalogue. */
function batteryPrice(catalog: CatalogEntry[], b: Battery) {
  return catalog.find((c) => c.kind === 'battery' && c.batteries[0] && batteryKey(c.batteries[0]) === batteryKey(b)) ?? null
}

/** Comparaison 1 : combien coûte neuf exactement ce que vend l'annonce. */
function identicalLot(x: UsedAdExtraction, catalog: CatalogEntry[], price: number | null): UsedAdView['computed']['identical'] {
  const none = (unpriced: string) => ({ newEur: null, basis: '', parts: [], discountPct: null, unpriced })
  if (!x.isTargetModel) return none('Autre modèle : pas de prix neuf de référence')
  const others = x.otherTools ?? []
  if (others.length) return none(`Lot avec d’autres outils (${others.join(', ')}) : pas de prix neuf de référence pour eux`)
  const bats = units(x)
  if (bats.some((b) => b.capacityAh == null)) return none('Capacité d’une batterie non précisée')

  // a) Un kit neuf identique : mêmes batteries, chargeur du même modèle (ou modèle non précisé dans l'annonce).
  const signature = bats.map(batteryKey).sort().join(',')
  const chargerModel = x.charger && /GAL\s*\d/i.test(x.charger) ? x.charger.replace(/\s+/g, ' ').toUpperCase() : null
  const kit = catalog.find(
    (c) =>
      c.kind === 'kit' &&
      !!x.charger &&
      c.batteries
        .flatMap((b) => Array.from({ length: b.count }, () => batteryKey(b)))
        .sort()
        .join(',') === signature &&
      (!chargerModel || chargerModel.includes((c.charger ?? '').toUpperCase())),
  )

  // b) Les mêmes pièces à la carte : machine nue + chaque batterie + le chargeur.
  const parts: UsedAdView['computed']['identical']['parts'] = []
  let unpriced: string | null = null
  const tool = catalog.find((c) => c.kind === 'tool')
  if (tool) parts.push({ label: tool.label, reference: tool.reference, eur: tool.priceEur, estimate: tool.estimate })
  else unpriced = 'Prix de la machine nue inconnu'
  for (const b of bats) {
    const c = batteryPrice(catalog, b)
    if (c) parts.push({ label: c.label, reference: c.reference, eur: c.priceEur, estimate: c.estimate })
    else unpriced ??= `Pas de prix neuf pour une batterie ${family(b.type)} ${b.capacityAh} Ah`
  }
  if (x.charger) {
    // Chargeur de modèle inconnu ou absent du catalogue : on compte le GAL 18V-40 (équivalent courant).
    const c = catalog.find((e) => e.kind === 'charger' && !!chargerModel && chargerModel.includes((e.charger ?? '').toUpperCase())) ?? catalog.find((e) => e.kind === 'charger')
    if (c) parts.push({ label: c.label, reference: c.reference, eur: c.priceEur, estimate: c.estimate })
    else unpriced ??= 'Prix du chargeur inconnu'
  }
  const aLaCarte = unpriced ? null : round2(parts.reduce((t, p) => t + p.eur, 0))

  const useKit = !!kit && (aLaCarte == null || kit.priceEur <= aLaCarte)
  const newEur = useKit ? kit!.priceEur : aLaCarte
  if (newEur == null) return none(unpriced ?? 'Lot non chiffrable')
  return {
    newEur,
    basis: useKit ? `${kit!.label} (${kit!.reference}) neuf` : `les mêmes pièces neuves à la carte${parts.some((p) => p.estimate) ? ' (machine nue estimée)' : ''}`,
    parts: useKit ? [{ label: kit!.label, reference: kit!.reference, eur: kit!.priceEur, estimate: kit!.estimate }] : parts,
    discountPct: price != null ? round2(1 - price / newEur) : null,
    unpriced: null,
  }
}

/** Inventaire lisible du lot : chaque élément, sa quantité et son prix neuf de référence. */
function inventory(x: UsedAdExtraction, catalog: CatalogEntry[]): UsedAdItem[] {
  const items: UsedAdItem[] = []
  const tool = catalog.find((c) => c.kind === 'tool')
  items.push({
    kind: 'tool',
    label: x.model,
    quantity: 1,
    detail: x.isTargetModel ? null : 'Pas le modèle recherché',
    unitNewEur: x.isTargetModel && tool ? tool.priceEur : null,
    estimate: !!tool?.estimate,
    toConfirm: !x.isTargetModel,
  })
  if (!x.batteries.length)
    items.push({ kind: 'battery', label: 'Aucune batterie', quantity: 0, detail: 'Machine vendue nue', unitNewEur: null, estimate: false, toConfirm: false })
  for (const b of x.batteries) {
    const known = b.capacityAh != null
    const c = known ? batteryPrice(catalog, { capacityAh: b.capacityAh, type: b.type }) : null
    const type = /inconnu|unknown/i.test(b.type) || !b.type ? 'GBA (type non précisé)' : b.type
    items.push({
      kind: 'battery',
      label: `Batterie ${known ? `${String(b.capacityAh).replace('.', ',')} Ah` : 'capacité non précisée'}`,
      quantity: b.count,
      detail: type,
      unitNewEur: c?.priceEur ?? null,
      estimate: !!c?.estimate,
      toConfirm: !known,
    })
  }
  if (x.charger) {
    const model = /GAL\s*\d/i.test(x.charger) ? x.charger.toUpperCase() : null
    const c = catalog.find((e) => e.kind === 'charger' && !!model && model.includes((e.charger ?? '').toUpperCase())) ?? catalog.find((e) => e.kind === 'charger')
    items.push({ kind: 'charger', label: model ? `Chargeur ${x.charger.replace(/^chargeur\s*/i, '')}` : 'Chargeur', quantity: 1, detail: model ? null : 'Modèle non précisé', unitNewEur: c?.priceEur ?? null, estimate: !!c?.estimate, toConfirm: !model })
  } else items.push({ kind: 'charger', label: 'Pas de chargeur', quantity: 0, detail: null, unitNewEur: null, estimate: false, toConfirm: false })
  // Coffrets : chaque coffret nommé dans les extras devient une ligne « coffret » ; sinon un coffret générique.
  const isCase = (e: string) => /coffret|l-?boxx|valise|mallette|sac de transport/i.test(e)
  const cases = x.extras.filter(isCase)
  const cap = (e: string) => e.charAt(0).toUpperCase() + e.slice(1)
  // Coffret principal (hasCase) + coffrets supplémentaires listés dans les extras.
  const extraCase = (e: string) => /suppl|2e|second|deuxi|autre/i.test(e)
  const main = cases.find((e) => !extraCase(e))
  if (x.hasCase || main) items.push({ kind: 'case', label: main ? cap(main) : 'Coffret de transport', quantity: 1, detail: null, unitNewEur: null, estimate: false, toConfirm: false })
  for (const e of cases.filter((e) => e !== main)) items.push({ kind: 'case', label: cap(e), quantity: 1, detail: 'en plus', unitNewEur: null, estimate: false, toConfirm: false })
  for (const t of x.otherTools ?? []) items.push({ kind: 'other_tool', label: t, quantity: 1, detail: 'Autre outil du lot', unitNewEur: null, estimate: false, toConfirm: false })
  for (const e of x.extras.filter((e) => !isCase(e)))
    items.push({ kind: 'accessory', label: cap(e), quantity: 1, detail: null, unitNewEur: null, estimate: false, toConfirm: false })
  return items
}

function grade(discount: number) {
  if (discount >= GOOD_DISCOUNT) return { verdict: 'good' as const, label: 'Bonne affaire' }
  if (discount >= FAIR_DISCOUNT) return { verdict: 'fair' as const, label: 'Correct, sans garantie' }
  return { verdict: 'bad' as const, label: 'Mieux vaut le neuf' }
}

export function buildUsedAds(records: UsedAdRecord[], study: PriceStudyInput, packageNewEur: number | null): UsedAdView[] {
  const catalog = study.catalog ?? []
  return records
    .map((r) => {
      const x = r.extraction
      const price = r.raw.price
      const bats = units(x)

      // Comparaison 2 : ce qu'il faut racheter neuf pour atteindre le package voulu.
      const missing: UsedAdView['computed']['missing'] = []
      const add = (entry: CatalogEntry | undefined) => entry && missing.push({ label: entry.label, reference: entry.reference, eur: entry.priceEur })
      const cheapestBattery = (ok: (ah: number) => boolean) =>
        catalog.filter((c) => c.kind === 'battery' && c.batteries[0] && ok(c.batteries[0].capacityAh)).sort((a, b) => a.priceEur - b.priceEur)[0]
      if (!bats.some((b) => b.capacityAh != null && b.capacityAh >= HEAVY_MIN_AH)) add(cheapestBattery((ah) => ah >= HEAVY_MIN_AH))
      if (!bats.some((b) => b.capacityAh != null && b.capacityAh <= LIGHT_MAX_AH)) add(cheapestBattery((ah) => ah <= LIGHT_MAX_AH))
      if (!x.charger) add(catalog.find((c) => c.kind === 'charger'))
      const equivalent = price != null ? round2(price + missing.reduce((t, m) => t + m.eur, 0)) : null
      const discount = equivalent != null && packageNewEur ? round2(1 - equivalent / packageNewEur) : null

      const identical = identicalLot(x, catalog, price)

      const reasons: string[] = []
      let verdict: UsedAdView['computed']['verdict'] = 'unknown'
      let verdictLabel = 'Prix inconnu'
      if (!x.isTargetModel) {
        verdict = 'off'
        verdictLabel = 'Autre modèle'
        reasons.push(`L’annonce porte sur « ${x.model} », pas sur le modèle recherché.`)
      } else if (discount != null) {
        // Le verdict retient la moins bonne des deux comparaisons : une occasion doit battre le même lot neuf ET ton package neuf.
        const g = grade(identical.discountPct != null ? Math.min(discount, identical.discountPct) : discount)
        verdict = g.verdict
        verdictLabel = g.label
        const others = x.otherTools ?? []
        if (others.length) {
          // Le prix payé couvre aussi d'autres outils : pour ton package le calcul tient, mais le lot vaut plus que la seule perceuse.
          verdict = verdict === 'bad' ? 'fair' : verdict
          verdictLabel = `Lot multi-outils, ${verdict === 'good' ? 'intéressant' : 'à évaluer'}`
          reasons.push(`Le lot comprend aussi : ${others.join(', ')}. Utile si tu en as l’usage, sinon tu paies des outils en trop.`)
        }
        if (bats.some((b) => b.capacityAh == null) && verdict !== 'bad') verdictLabel += ' · à vérifier'
        if (identical.newEur != null && identical.discountPct != null)
          reasons.push(`Même lot neuf : ${eur(identical.newEur)} (${identical.basis}) ; l’annonce est ${pct(identical.discountPct)}.`)
        else if (identical.unpriced) reasons.push(`Même lot neuf non chiffrable : ${identical.unpriced.charAt(0).toLowerCase()}${identical.unpriced.slice(1)}.`)
        reasons.push(
          `Pour ton package : ${eur(equivalent!)} (annonce${missing.length ? ` + ${missing.map((m) => m.label).join(' + ')}` : ''}) contre ${eur(packageNewEur!)} en neuf, soit ${pct(discount)}.`,
        )
        const bonus = x.extras.filter((e) => !/^coffret de transport$/i.test(e.trim()))
        if (bonus.length && !others.length)
          reasons.push(`En plus du kit : ${bonus.join(', ')}. Non chiffrés : l’écart réel en ta faveur est un peu plus grand.`)
        reasons.push('Occasion : pas de garantie Bosch, contre 3 ans en neuf après enregistrement.')
      }
      if (x.isTargetModel && bats.some((b) => b.capacityAh == null)) reasons.push('Capacité d’au moins une batterie non précisée : à demander au vendeur.')
      if (x.delivery === 'hand') reasons.push(`Remise en main propre uniquement${r.raw.city ? ` (${r.raw.city})` : ''}.`)
      if (x.delivery === 'shipping') reasons.push('Livraison possible : préférer le paiement sécurisé Leboncoin.')

      const { projectId: _p, studyId: _s, ...rest } = r
      return {
        ...rest,
        userNotes: r.userNotes ?? '',
        raw: { ...r.raw, title: decodeEntities(r.raw.title), body: decodeEntities(r.raw.body) },
        computed: { contents: inventory(x, catalog), identical, missing, equivalentEur: equivalent, newEur: packageNewEur, discountPct: discount, verdict, verdictLabel, reasons },
      }
    })
    .sort((a, b) => rank(a) - rank(b) || (b.computed.discountPct ?? -9) - (a.computed.discountPct ?? -9))
}

const rank = (a: UsedAdView) => ({ good: 0, fair: 1, bad: 2, unknown: 3, off: 4 })[a.computed.verdict]

/** Leboncoin renvoie parfois des entités HTML brutes (« Syst&232me », « &#233; ») : on les décode. */
export function decodeEntities(s: string) {
  return s
    .replace(/&#?x([0-9a-f]+);?/gi, (_, h: string) => String.fromCodePoint(parseInt(h, 16)))
    .replace(/&#?(\d{2,6});?/g, (_, d: string) => String.fromCodePoint(Number(d)))
    .replace(/&amp;/g, '&')
    .replace(/&quot;/g, '"')
    .replace(/&apos;|&#39;/g, "'")
}
