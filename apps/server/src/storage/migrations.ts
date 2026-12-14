import { GSR_OFFERS, GSR_REFERENCE, GSR_STUDY } from '../fixtures/gsrStudy'
import type { Store } from './jsonStore'
import { DB_VERSION, newId, type Db } from './repositories'

/** Date des offres fictives de la démonstration, remplacées par les relevés réels. */
const DEMO_OFFER_DATE = '2026-11-24'

/** Met à niveau les données existantes sans rien perdre de ce que l'utilisateur a saisi. */
export async function migrate(store: Store<Db>) {
  const db = await store.read()
  const needsStudy = db.products.some((p) => p.reference === GSR_REFERENCE && !(db.studies ?? []).some((s) => s.productId === p.id))
  if (db.version >= DB_VERSION && !needsStudy) return
  await store.update((data) => {
    // v2 : table des enquêtes prix, note libre sur les offres.
    data.studies ??= []
    data.usedAds ??= []
    for (const o of data.offers) o.note ??= ''
    installGsrStudy(data)
    // v3 : enquête refaite autour du package « batterie légère + 5,0 Ah » (contenu mis à jour, identifiant conservé).
    if (data.version < 3) refreshGsrStudy(data)
    // v4 : annonces d'occasion à comparer (liens fournis par l'utilisateur).
    for (const st of data.studies) st.candidateUrls ??= []
    if (data.version < 4) for (const st of data.studies) if (GSR_STUDY.candidateUrls.length && !st.candidateUrls.length && isGsr(data, st.productId)) st.candidateUrls = [...GSR_STUDY.candidateUrls]
    // v5 : catalogue de prix neufs de référence (comparaison au lot identique) ; la liste d'annonces est conservée.
    if (data.version < 5)
      for (const st of data.studies) if (isGsr(data, st.productId)) Object.assign(st, { ...structuredClone(GSR_STUDY), candidateUrls: st.candidateUrls })
    for (const st of data.studies) st.catalog ??= []
    for (const a of data.usedAds) a.extraction.otherTools ??= []
    // v6 : photo et repère de prix d'occasion par produit.
    for (const p of data.products) {
      p.imageUrl ??= null
      p.usedPrice ??= null
    }
    data.version = DB_VERSION
  })
  console.log(`Données mises à niveau (v${DB_VERSION})`)
}

/** Rattache l'enquête GSR 18V-65 au produit correspondant et remplace ses offres fictives par les relevés réels. */
export function installGsrStudy(db: Db) {
  for (const product of db.products.filter((p) => p.reference === GSR_REFERENCE)) {
    if (db.studies.some((s) => s.productId === product.id)) continue
    const demo = db.offers.filter((o) => o.productId === product.id && o.checkedAt === DEMO_OFFER_DATE)
    db.offers = db.offers.filter((o) => !demo.includes(o))
    for (const p of db.purchases) if (demo.some((o) => o.id === p.offerId)) p.offerId = null
    for (const offer of GSR_OFFERS) db.offers.push({ ...offer, id: newId(), projectId: product.projectId, productId: product.id })
    db.studies.push({ ...structuredClone(GSR_STUDY), id: newId(), projectId: product.projectId, productId: product.id })
  }
}

export function refreshGsrStudy(db: Db) {
  for (const study of db.studies) {
    const product = db.products.find((p) => p.id === study.productId)
    if (product?.reference === GSR_REFERENCE) Object.assign(study, structuredClone(GSR_STUDY))
  }
}

const isGsr = (db: Db, productId: string) => db.products.find((p) => p.id === productId)?.reference === GSR_REFERENCE
