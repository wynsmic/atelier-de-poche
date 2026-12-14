import assert from 'node:assert/strict'
import { test } from 'node:test'
import { seedDemo } from '../seed'
import { installGsrStudy } from '../storage/migrations'
import { emptyDb, finder, projectData, type Db } from '../storage/repositories'
import * as cmd from './commands'
import { buildView } from './view'

const setup = () => {
  const db: Db = emptyDb()
  const id = seedDemo(db)
  return { db, id, find: finder(db, id), view: () => buildView(projectData(db, id)) }
}
const needBy = (v: ReturnType<ReturnType<typeof setup>['view']>, label: string) => v.needs.find((n) => n.label === label)!
const productBy = (v: ReturnType<ReturnType<typeof setup>['view']>, name: string) => v.needs.flatMap((n) => n.products).find((p) => p.name === name)!

test('coût livré = prix × quantité + livraison, et le budget suit', () => {
  const { view } = setup()
  const v = view()
  const clamps = needBy(v, 'Serre-joints à vis 300 mm')
  const bessey = clamps.products.find((p) => p.reference === 'GZ30-8')!
  assert.equal(bessey.offers[0]!.landedEur, 21.5 * 4 + 6.9)
  // Non retenu : n'entre pas dans le budget engagé.
  assert.equal(clamps.chosenProductId, null)
})

test('une offre étrangère non vérifiée n’est jamais la meilleure offre', () => {
  const { view } = setup()
  const gsr = productBy(view(), 'GSR 18V-65')
  const de = gsr.offers.find((o) => o.merchant === 'Amazon.de')!
  assert.equal(de.accessible, false)
  assert.equal(de.isBest, false)
  const nl = gsr.offers.find((o) => o.merchant === 'Toolnation')!
  assert.equal(nl.accessible, true)
  assert.equal(gsr.bestOfferId, nl.id) // 224,50 + 9,95 < 239,90
  assert.ok(view().insights.some((i) => i.kind === 'foreign_unverified' && i.productId === gsr.id))
})

test('un besoin mutualisé est compté une seule fois', () => {
  const { db, find, id, view } = setup()
  const vac = needBy(view(), 'Aspirateur d’atelier avec prise asservie')
  assert.equal(vac.packageIds.length, 3)
  const before = view().budget.committedEur
  const bosch = vac.products.find((p) => p.name === 'GAS 12-25 PL')!
  cmd.setStatus(db, find, bosch.id, 'selected')
  const v = view()
  assert.equal(v.budget.committedEur, Math.round((before + 179) * 100) / 100)
  const sum = v.packages.reduce((t, p) => t + p.committedEur, 0)
  assert.equal(Math.round(sum * 100) / 100, v.budget.committedEur)
  void id
})

test('sélectionner une alternative désélectionne l’autre ; un produit acheté bloque', () => {
  const { db, find, view } = setup()
  const makita = productBy(view(), 'DDF485RTJ')
  cmd.setStatus(db, find, makita.id, 'selected')
  const v = view()
  assert.equal(productBy(v, 'GSR 18V-65').status, 'candidate')
  assert.equal(needBy(v, 'Perceuse-visseuse 18 V').chosenProductId, makita.id)
  assert.ok(v.insights.some((i) => i.kind === 'platforms') === false, 'une seule plateforme retenue')
  const tape = needBy(v, 'Mètre ruban 5 m')
  cmd.createProduct(db, find, v.id, tape.id, { ...productBy(v, 'Mètre ruban FatMax 5 m'), name: 'Autre mètre' })
  const other = productBy(view(), 'Autre mètre')
  assert.throws(() => cmd.setStatus(db, find, other.id, 'selected'), /déjà acheté/)
})

test('deux plateformes de batteries sont signalées', () => {
  const { db, find, view } = setup()
  cmd.setStatus(db, find, productBy(view(), 'Optime I').id, 'selected')
  const laser = productBy(view(), 'GLL 3-80')
  cmd.patchProduct(find, laser.id, { platform: 'Makita LXT 18V', bundledBatteries: 0 })
  cmd.setStatus(db, find, laser.id, 'selected')
  const kinds = view().insights.map((i) => i.kind)
  assert.ok(kinds.includes('platforms'))
  assert.ok(kinds.includes('battery_missing'))
})

test('accessoire obligatoire manquant quand le parent est retenu', () => {
  const { db, find, view } = setup()
  cmd.setStatus(db, find, productBy(view(), 'SP6000J').id, 'selected')
  const v = view()
  assert.ok(v.insights.some((i) => i.kind === 'accessory_missing' && i.needId === needBy(v, 'Rail de guidage 1,4 à 1,5 m').id))
})

test('achat : statut acheté, dépense réelle, annulation', () => {
  const { db, find, id, view } = setup()
  const gsr = productBy(view(), 'GSR 18V-65')
  cmd.recordPurchase(db, find, id, gsr.id, { offerId: null, merchant: 'Amazon.fr', paidEur: 235, date: '2026-11-25' })
  let v = view()
  assert.equal(productBy(v, 'GSR 18V-65').status, 'bought')
  assert.equal(v.budget.spentEur, 19.9 + 235)
  cmd.cancelPurchase(db, find, gsr.id)
  v = view()
  assert.equal(productBy(v, 'GSR 18V-65').status, 'selected')
  assert.equal(v.budget.spentEur, 19.9)
})

test('fusion de postes : besoins, enveloppe et dépendances suivent', () => {
  const { db, find, id, view } = setup()
  const v = view()
  const versatile = v.packages.find((p) => p.name === 'Outils complémentaires')!
  const drilling = v.packages.find((p) => p.name === 'Perçage et vissage')!
  cmd.mergePackages(db, find, id, versatile.id, drilling.id)
  const after = view()
  assert.equal(after.packages.length, v.packages.length - 1)
  const merged = after.packages.find((p) => p.id === drilling.id)!
  assert.equal(merged.budgetEur, drilling.budgetEur + versatile.budgetEur)
  assert.ok(merged.needIds.includes(needBy(after, 'Multitool oscillant').id))
  assert.ok(!after.dependencies.some((d) => d.fromPackageId === d.toPackageId), 'pas de dépendance sur soi-même')
})

test('suppression d’un poste : besoins propres supprimés, besoins partagés conservés', () => {
  const { db, find, id, view } = setup()
  const v = view()
  const cutting = v.packages.find((p) => p.name === 'Découpe')!
  cmd.deletePackage(db, find, id, cutting.id, null)
  const after = view()
  assert.equal(after.needs.find((n) => n.label === 'Scie plongeante'), undefined)
  assert.equal(db.products.some((p) => p.name === 'SP6000J'), false)
  const vac = needBy(after, 'Aspirateur d’atelier avec prise asservie')
  assert.ok(!vac.packageIds.includes(cutting.id))
})

test('recommandation justifiée et enveloppes au-dessus du budget signalées', () => {
  const { view } = setup()
  const v = view()
  const sander = needBy(v, 'Ponceuse excentrique 125 mm filaire')
  assert.ok(sander.recommendation)
  assert.ok(sander.recommendation!.reasons.length >= 2)
  assert.ok(v.insights.some((i) => i.kind === 'envelopes_over'))
  assert.ok(v.insights.some((i) => i.kind === 'battery_reuse'))
})

test('enquête prix : offres réelles, offre étrangère exclue, package le moins cher retenu', () => {
  const db: Db = emptyDb()
  const id = seedDemo(db)
  installGsrStudy(db)
  const v = buildView(projectData(db, id))
  const study = v.studies[0]!
  assert.equal(study.reference, '06019N3203')
  assert.equal(study.stats.bestEur, 266.5)
  // Package « légère + 5,0 Ah » : le kit 2 × 2,0 Ah + une 5,0 Ah l'emporte (189,80 + 62,24).
  assert.equal(study.routeTotals.find((r) => r.cheapest)!.key, 'kit2-plus5')
  assert.equal(study.verdict.landedEur, 252.04)
  // Le kit 2 × 5,0 Ah suit les offres réelles : meilleure offre + batterie 2,0 Ah.
  assert.equal(study.routeTotals.find((r) => r.key === 'kit5-plus2')!.minEur, 266.5 + 32.82)
  assert.ok(study.ranking.find((o) => o.merchant === 'Galaxus.de')!.accessible === false)
  // Les offres fictives ont disparu, l'achat de la démo n'est pas touché.
  assert.ok(!study.ranking.some((o) => o.merchant === 'Toolnation'))
  installGsrStudy(db)
  assert.equal(buildView(projectData(db, id)).studies.length, 1, 'installation idempotente')
})

test('occasion : pièces manquantes ajoutées au prix, verdict face au package neuf', () => {
  const db: Db = emptyDb()
  const id = seedDemo(db)
  installGsrStudy(db)
  const study = db.studies[0]!
  const raw = { url: 'https://www.leboncoin.fr/ad/bricolage/1', title: 'GSR 18V-65', body: '', price: 150, city: 'Rennes', zipcode: '35000', date: null, seller: 'private' as const, sellerName: null, image: null, attributes: {} }
  const base = { isTargetModel: true, model: 'Bosch GSR 18V-65', condition: 'très bon état', charger: 'GAL 18V-40', hasCase: true, extras: [], otherTools: [], delivery: 'hand' as const, invoice: true, ageHint: null, warnings: [], summary: '' }
  db.usedAds.push(
    { id: 'a', projectId: id, studyId: study.id, raw, readAt: '', extraction: { ...base, batteries: [{ count: 2, capacityAh: 5, type: 'GBA' }] } },
    { id: 'b', projectId: id, studyId: study.id, raw: { ...raw, url: 'https://www.leboncoin.fr/ad/x/2', price: 120 }, readAt: '', extraction: { ...base, batteries: [], charger: null } },
    { id: 'c', projectId: id, studyId: study.id, raw: { ...raw, url: 'https://www.leboncoin.fr/ad/x/3' }, readAt: '', extraction: { ...base, isTargetModel: false, model: 'GSR 18V-60', batteries: [] } },
  )
  const ads = buildView(projectData(db, id)).studies[0]!.usedAds
  const a = ads.find((x) => x.id === 'a')!
  // 2 × 5 Ah + chargeur : il manque seulement la batterie légère (32,82 €).
  assert.deepEqual(a.computed.missing.map((m) => m.reference), ['1600Z00036'])
  assert.equal(a.computed.equivalentEur, 182.82)
  assert.equal(a.computed.verdict, 'good') // 182,82 vs 252,04 → −27 %
  // Même lot neuf : le kit 06019N3203 (266,50 €) est moins cher que les mêmes pièces à la carte.
  assert.equal(a.computed.identical.newEur, 266.5)
  assert.equal(a.computed.identical.discountPct, 0.44)
  const b = ads.find((x) => x.id === 'b')!
  assert.equal(b.computed.missing.length, 3) // machine nue : lourde + légère + chargeur
  assert.equal(b.computed.verdict, 'bad')
  // Machine nue : même lot neuf = la machine nue seule (prix estimé).
  assert.equal(b.computed.identical.newEur, 130)
  assert.ok(b.computed.identical.parts[0]!.estimate)
  assert.equal(ads.find((x) => x.id === 'c')!.computed.verdict, 'off')
  assert.equal(ads.at(-1)!.id, 'c', 'les autres modèles en dernier')
})

test('occasion : un lot multi-outils n’est pas comparé à la seule perceuse neuve', () => {
  const db: Db = emptyDb()
  const id = seedDemo(db)
  installGsrStudy(db)
  const study = db.studies[0]!
  db.usedAds.push({
    id: 'lot', projectId: id, studyId: study.id, readAt: '',
    raw: { url: 'https://www.leboncoin.fr/ad/x/9', title: 'Lot', body: '', price: 280, city: null, zipcode: null, date: null, seller: null, sellerName: null, image: null, attributes: {} },
    extraction: { isTargetModel: true, model: 'GSR 18V-65', condition: 'bon', batteries: [{ count: 2, capacityAh: 4, type: 'GBA' }], charger: 'chargeur', hasCase: false, extras: [], otherTools: ['Perforateur GBH 18V-22'], delivery: 'shipping', invoice: null, ageHint: null, warnings: [], summary: '' },
  })
  const ad = buildView(projectData(db, id)).studies[0]!.usedAds[0]!
  assert.equal(ad.computed.identical.newEur, null)
  assert.match(ad.computed.identical.unpriced!, /Perforateur/)
  assert.match(ad.computed.verdictLabel, /Lot multi-outils/)
})

test('règle batteries : une fois une plateforme possédée, le sans-fil d’une autre plateforme est écarté', () => {
  const db: Db = emptyDb()
  const id = seedDemo(db)
  const find = finder(db, id)
  const v0 = buildView(projectData(db, id))
  const multitool = v0.needs.find((n) => n.label === 'Multitool oscillant')!
  const gsr = v0.needs.flatMap((n) => n.products).find((p) => p.name === 'GSR 18V-65')!
  // Un multitool Makita sans fil, très bien noté et pas cher, entre en lice.
  cmd.createProduct(db, find, id, multitool.id, { ...multitool.products[0]!, name: 'Makita sans fil', brand: 'Makita', platform: 'Makita LXT 18V', targetPriceEur: 90, scores: { quality: 5, durability: 5, performance: 5, compatibility: 5, availability: 5 } })
  cmd.recordPurchase(db, find, id, gsr.id, { offerId: null, merchant: 'x', paidEur: 179, date: '2026-11-30' })
  const rec = buildView(projectData(db, id)).needs.find((n) => n.id === multitool.id)!.recommendation!
  assert.equal(rec.headline, 'Bosch Professional GOP 18V-28 (solo)')
  assert.ok(rec.reasons.some((r) => /écartée/.test(r)))
  assert.ok(rec.reasons.some((r) => /Utilise tes batteries/.test(r)))
})

test('« je l’ai déjà » : autre chose que les candidats couvre le besoin sans coût', () => {
  const { db, find, id, view } = setup()
  const clamps = needBy(view(), 'Serre-joints à vis 300 mm')
  cmd.declareOwned(db, find, id, clamps.id, { productId: null, name: 'Serre-joints du grand-père', brand: '', reference: '', note: '' })
  const v = view()
  const n = needBy(v, 'Serre-joints à vis 300 mm')
  const mine = n.products.find((p) => p.name === 'Serre-joints du grand-père')!
  assert.equal(mine.status, 'owned')
  assert.equal(n.chosenProductId, mine.id)
  assert.equal(n.costEur, 0)
  assert.equal(n.recommendation, null)
})

test('« je l’ai déjà » sur un candidat le marque possédé ; refusé pour un produit d’un autre besoin', () => {
  const { db, find, id, view } = setup()
  const vac = needBy(view(), 'Aspirateur d’atelier avec prise asservie')
  const karcher = vac.products[0]!
  cmd.declareOwned(db, find, id, vac.id, { productId: karcher.id, name: '', brand: '', reference: '', note: '' })
  assert.equal(productBy(view(), karcher.name).status, 'owned')
  const clamps = needBy(view(), 'Serre-joints à vis 300 mm')
  assert.throws(() => cmd.declareOwned(db, find, id, clamps.id, { productId: karcher.id, name: '', brand: '', reference: '', note: '' }))
})

test('supprimer un poste qui contient un achat ou un outil possédé exige de déplacer ses besoins', () => {
  const { db, find, id, view } = setup()
  const v = view()
  const drillNeed = needBy(v, 'Perceuse-visseuse 18 V')
  const gsr = drillNeed.products.find((p) => p.name === 'GSR 18V-65')!
  cmd.setStatus(db, find, gsr.id, 'owned')
  const pkg = drillNeed.packageIds[0]!
  assert.throws(() => cmd.deletePackage(db, find, id, pkg, null), /déplacez/)
  const other = v.packages.find((p) => p.id !== pkg)!
  cmd.deletePackage(db, find, id, pkg, other.id)
  assert.equal(productBy(view(), 'GSR 18V-65').status, 'owned')
})
