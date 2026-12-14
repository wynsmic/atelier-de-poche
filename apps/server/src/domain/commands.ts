import type {
  Id,
  MerchantOfferInput,
  NeedInput,
  NeedPatch,
  PackageInput,
  ProductInput,
  ProductStatus,
  ProjectInput,
  ProjectPatch,
  PurchaseInput,
} from '@atelier/shared'
import { type Db, type finder, newId, now, type NeedRecord } from '../storage/repositories'
import { BadRequestError } from './errors'

/**
 * Mutations métier d'un projet. Chaque commande maintient les invariants :
 * un seul produit retenu par besoin, suppressions en cascade, mutualisation sans doublon,
 * dépendances sans boucle sur soi-même.
 */

type Find = ReturnType<typeof finder>

const nextPosition = (rows: { position: number }[]) => rows.reduce((m, r) => Math.max(m, r.position), -1) + 1

/* ---------- Projet ---------- */

export function createProject(db: Db, input: ProjectInput): Id {
  const id = newId()
  db.projects.push({ id, name: input.name, requirement: input.requirement, proposal: null, createdAt: now(), updatedAt: now() })
  return id
}

export function patchProject(db: Db, projectId: Id, patch: ProjectPatch) {
  const p = db.projects.find((x) => x.id === projectId)!
  if (patch.name !== undefined) p.name = patch.name
  if (patch.requirement) p.requirement = { ...p.requirement, ...patch.requirement }
}

/* ---------- Postes ---------- */

export function createPackage(db: Db, projectId: Id, input: PackageInput): Id {
  const id = newId()
  db.packages.push({ ...input, id, projectId, position: nextPosition(db.packages.filter((p) => p.projectId === projectId)) })
  return id
}

export function deletePackage(db: Db, find: Find, projectId: Id, packageId: Id, moveTo: Id | null) {
  find.pkg(packageId)
  if (moveTo) {
    if (moveTo === packageId) throw new BadRequestError('Choisissez un autre poste pour y déplacer les besoins.')
    find.pkg(moveTo)
  }
  // Un achat enregistré ou un outil possédé ne disparaît jamais avec un poste : il faut déplacer ses besoins.
  if (!moveTo) {
    const kept = db.needs
      .filter((n) => n.projectId === projectId && n.packageIds.length === 1 && n.packageIds[0] === packageId)
      .flatMap((n) => db.products.filter((p) => p.needId === n.id && (p.status === 'bought' || p.status === 'owned')))
    if (kept.length)
      throw new BadRequestError(
        `Ce poste contient ${kept.map((p) => `${p.brand} ${p.name}`.trim()).join(', ')} (acheté ou déjà possédé) : déplacez ses besoins vers un autre poste.`,
      )
  }
  for (const need of db.needs.filter((n) => n.projectId === projectId && n.packageIds.includes(packageId))) {
    if (need.packageIds[0] === packageId && !moveTo && need.packageIds.length === 1) deleteNeed(db, find, need.id)
    else replacePackage(need, packageId, moveTo)
  }
  db.dependencies = db.dependencies.filter((d) => d.fromPackageId !== packageId && d.toPackageId !== packageId)
  db.packages = db.packages.filter((p) => p.id !== packageId)
}

/** Remplace un poste par un autre dans un besoin (ou l'en retire), sans doublon. */
function replacePackage(need: NeedRecord, from: Id, to: Id | null) {
  const ids = need.packageIds.map((id) => (id === from ? to : id)).filter((id): id is Id => !!id)
  need.packageIds = [...new Set(ids)]
}

export function reorderPackages(db: Db, projectId: Id, ids: Id[]) {
  const mine = db.packages.filter((p) => p.projectId === projectId)
  if (ids.length !== mine.length || !mine.every((p) => ids.includes(p.id))) throw new BadRequestError('Ordre incomplet : renvoyez tous les postes du projet.')
  for (const p of mine) p.position = ids.indexOf(p.id)
}

/** Fusionne `sourceId` dans `targetId` : besoins, enveloppe et dépendances suivent ; le poste source disparaît. */
export function mergePackages(db: Db, find: Find, projectId: Id, sourceId: Id, targetId: Id) {
  if (sourceId === targetId) throw new BadRequestError('Impossible de fusionner un poste avec lui-même.')
  const source = find.pkg(sourceId)
  const target = find.pkg(targetId)
  for (const need of db.needs.filter((n) => n.projectId === projectId && n.packageIds.includes(sourceId))) replacePackage(need, sourceId, targetId)
  target.budgetEur += source.budgetEur
  if (source.description.trim()) target.description = [target.description, source.description].filter((s) => s.trim()).join('\n')
  if (source.priority === 'high' || (source.priority === 'medium' && target.priority === 'low')) target.priority = source.priority
  for (const d of db.dependencies.filter((x) => x.projectId === projectId)) {
    if (d.fromPackageId === sourceId) d.fromPackageId = targetId
    if (d.toPackageId === sourceId) d.toPackageId = targetId
  }
  const seen = new Set<string>()
  db.dependencies = db.dependencies.filter((d) => {
    if (d.projectId !== projectId) return true
    const key = `${d.fromPackageId}>${d.toPackageId}`
    if (d.fromPackageId === d.toPackageId || seen.has(key)) return false
    seen.add(key)
    return true
  })
  db.packages = db.packages.filter((p) => p.id !== sourceId)
}

export function addDependency(db: Db, find: Find, projectId: Id, fromPackageId: Id, toPackageId: Id, note: string): Id {
  if (fromPackageId === toPackageId) throw new BadRequestError('Un poste ne peut pas dépendre de lui-même.')
  find.pkg(fromPackageId)
  find.pkg(toPackageId)
  if (db.dependencies.some((d) => d.projectId === projectId && d.fromPackageId === fromPackageId && d.toPackageId === toPackageId))
    throw new BadRequestError('Cette dépendance existe déjà.')
  const id = newId()
  db.dependencies.push({ id, projectId, fromPackageId, toPackageId, note })
  return id
}

/* ---------- Besoins ---------- */

function checkParent(find: Find, needId: Id | null, parentNeedId: Id | null) {
  if (!parentNeedId) return
  if (parentNeedId === needId) throw new BadRequestError('Un besoin ne peut pas être son propre parent.')
  find.need(parentNeedId)
}

export function createNeed(db: Db, find: Find, projectId: Id, packageId: Id, input: NeedInput): Id {
  find.pkg(packageId)
  checkParent(find, null, input.parentNeedId)
  const id = newId()
  db.needs.push({ ...input, id, projectId, packageIds: [packageId], position: nextPosition(db.needs.filter((n) => n.projectId === projectId)) })
  return id
}

export function patchNeed(find: Find, needId: Id, patch: NeedPatch) {
  const need = find.need(needId)
  const { packageIds, ...rest } = patch
  if (rest.parentNeedId !== undefined) checkParent(find, needId, rest.parentNeedId)
  if (packageIds) {
    if (!packageIds.length) throw new BadRequestError('Un besoin doit appartenir à au moins un poste.')
    packageIds.forEach((id) => find.pkg(id))
    need.packageIds = [...new Set(packageIds)]
  }
  Object.assign(need, rest)
}

export function deleteNeed(db: Db, find: Find, needId: Id) {
  find.need(needId)
  for (const p of db.products.filter((x) => x.needId === needId)) deleteProduct(db, find, p.id)
  for (const child of db.needs.filter((n) => n.parentNeedId === needId)) child.parentNeedId = null
  db.needs = db.needs.filter((n) => n.id !== needId)
}

/* ---------- Produits ---------- */

export function createProduct(db: Db, find: Find, projectId: Id, needId: Id, input: ProductInput, status: ProductStatus = 'candidate'): Id {
  find.need(needId)
  const id = newId()
  db.products.push({ ...input, id, projectId, needId, status: 'candidate', createdAt: now() })
  if (status !== 'candidate') setStatus(db, find, id, status)
  return id
}

/**
 * « Je l'ai déjà » sur un besoin : soit l'un des produits envisagés, soit autre chose
 * (créé à la volée). Le besoin est alors couvert, sans coût, et sort des courses.
 */
export function declareOwned(db: Db, find: Find, projectId: Id, needId: Id, input: { productId: Id | null; name: string; brand: string; reference: string; note: string }) {
  const need = find.need(needId)
  if (input.productId) {
    const product = find.product(input.productId)
    if (product.needId !== need.id) throw new BadRequestError('Ce produit n’appartient pas à ce besoin.')
    if (product.status === 'bought') throw new BadRequestError('Déjà acheté dans le projet : rien à déclarer.')
    setStatus(db, find, product.id, 'owned')
    return
  }
  const sibling = db.products.find((p) => p.needId === need.id)
  return createProduct(
    db,
    find,
    projectId,
    need.id,
    {
      name: input.name.trim() || need.label,
      brand: input.brand.trim(),
      reference: input.reference.trim(),
      category: sibling?.category ?? need.label,
      description: input.note.trim() || 'Déjà possédé.',
      targetPriceEur: null,
      specs: [],
      powerSource: 'none',
      platform: null,
      bundledBatteries: 0,
      bundledCharger: false,
      scores: { quality: null, durability: null, performance: null, compatibility: null, availability: null },
      rationale: '',
      imageUrl: null,
      usedPrice: null,
    },
    'owned',
  )
}

export function patchProduct(find: Find, productId: Id, patch: Partial<ProductInput>) {
  Object.assign(find.product(productId), patch)
}

export function deleteProduct(db: Db, find: Find, productId: Id) {
  find.product(productId)
  db.offers = db.offers.filter((o) => o.productId !== productId)
  db.purchases = db.purchases.filter((p) => p.productId !== productId)
  const gone = new Set(db.studies.filter((x) => x.productId === productId).map((x) => x.id))
  db.usedAds = db.usedAds.filter((a) => !gone.has(a.studyId))
  db.studies = db.studies.filter((x) => x.productId !== productId)
  db.products = db.products.filter((p) => p.id !== productId)
}

/**
 * Change le statut d'un produit. Retenir (sélectionner, posséder) un produit
 * renvoie les autres alternatives sélectionnées du besoin en lice ; « acheté » passe par `purchase`.
 */
export function setStatus(db: Db, find: Find, productId: Id, status: ProductStatus) {
  const product = find.product(productId)
  if (status === 'bought') throw new BadRequestError('Enregistrez l’achat (montant payé, vendeur) pour marquer un produit acheté.')
  if (status === 'selected' || status === 'owned') {
    const siblings = db.products.filter((p) => p.needId === product.needId && p.id !== productId)
    const bought = siblings.find((p) => p.status === 'bought' || p.status === 'owned')
    if (bought)
      throw new BadRequestError(`« ${bought.name} » est déjà ${bought.status === 'bought' ? 'acheté' : 'possédé'} pour ce besoin : changez d’abord son statut.`)
    for (const s of siblings) if (s.status === 'selected') s.status = 'candidate'
  }
  if (product.status === 'bought') db.purchases = db.purchases.filter((p) => p.productId !== productId)
  product.status = status
}

/* ---------- Offres ---------- */

export function createOffer(db: Db, find: Find, projectId: Id, productId: Id, input: MerchantOfferInput): Id {
  find.product(productId)
  const id = newId()
  db.offers.push({ ...input, id, projectId, productId })
  return id
}

export function deleteOffer(db: Db, find: Find, offerId: Id) {
  find.offer(offerId)
  db.offers = db.offers.filter((o) => o.id !== offerId)
  for (const p of db.purchases) if (p.offerId === offerId) p.offerId = null
}

/* ---------- Achats ---------- */

export function recordPurchase(db: Db, find: Find, projectId: Id, productId: Id, input: PurchaseInput) {
  if (input.offerId) find.offer(input.offerId)
  const product = find.product(productId)
  if (product.status !== 'bought') {
    setStatus(db, find, productId, 'selected')
    product.status = 'bought'
  }
  const existing = db.purchases.find((p) => p.productId === productId)
  if (existing) Object.assign(existing, input)
  else db.purchases.push({ ...input, id: newId(), projectId, productId })
}

export function cancelPurchase(db: Db, find: Find, productId: Id) {
  const product = find.product(productId)
  if (product.status !== 'bought') throw new BadRequestError('Ce produit n’est pas marqué acheté.')
  db.purchases = db.purchases.filter((p) => p.productId !== productId)
  product.status = 'selected'
}

/* ---------- Proposition de l'assistant ---------- */

/** Crée les postes retenus de la proposition (ou complète ceux qui existent déjà), puis la retire. */
export function applyProposal(db: Db, find: Find, projectId: Id, keys: Id[]) {
  const project = db.projects.find((p) => p.id === projectId)!
  const proposal = project.proposal
  if (!proposal) throw new BadRequestError('Aucune proposition en attente.')
  const norm = (s: string) => s.trim().toLowerCase()
  for (const pp of proposal.packages.filter((p) => keys.includes(p.key))) {
    const existing = db.packages.find((p) => p.projectId === projectId && norm(p.name) === norm(pp.name))
    const packageId =
      existing?.id ??
      createPackage(db, projectId, { name: pp.name, description: pp.description, goal: pp.goal, budgetEur: pp.budgetEur, priority: pp.priority })
    const labels = new Set(db.needs.filter((n) => n.projectId === projectId && n.packageIds.includes(packageId)).map((n) => norm(n.label)))
    for (const n of pp.needs) {
      if (labels.has(norm(n.label))) continue
      createNeed(db, find, projectId, packageId, { label: n.label, role: n.role, quantity: n.quantity, notes: n.notes, parentNeedId: null, mandatory: false })
    }
  }
  project.proposal = null
}
