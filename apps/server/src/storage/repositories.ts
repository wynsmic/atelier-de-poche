import { randomUUID } from 'node:crypto'
import type {
  Dependency,
  Id,
  MerchantOfferInput,
  NeedInput,
  PackageInput,
  ProductInput,
  ProductStatus,
  Proposal,
  PriceStudyInput,
  StudyDecision,
  PurchaseInput,
  Requirement,
  UsedAdExtraction,
  UsedAdRaw,
} from '@atelier/shared'
import type { Store } from './jsonStore'

/**
 * Formes stockées : tables plates et normalisées (aucun champ calculé, aucune duplication).
 * Chaque ligne porte son projectId pour qu'une base relationnelle puisse prendre le relais sans remodelage.
 */
export interface ProjectRecord {
  id: Id
  name: string
  requirement: Requirement
  proposal: Proposal | null
  createdAt: string
  updatedAt: string
}
export interface PackageRecord extends PackageInput {
  id: Id
  projectId: Id
  position: number
}
export interface NeedRecord extends NeedInput {
  id: Id
  projectId: Id
  /** Premier = poste principal ; les suivants partagent le besoin (ressource mutualisée). */
  packageIds: Id[]
  position: number
}
export interface ProductRecord extends ProductInput {
  id: Id
  projectId: Id
  needId: Id
  status: ProductStatus
  createdAt: string
}
export interface OfferRecord extends MerchantOfferInput {
  id: Id
  projectId: Id
  productId: Id
}
export interface PurchaseRecord extends PurchaseInput {
  id: Id
  projectId: Id
  productId: Id
}
export interface DependencyRecord extends Dependency {
  projectId: Id
}
export interface StudyRecord extends PriceStudyInput {
  id: Id
  projectId: Id
  productId: Id
  decision?: StudyDecision | null
}
export interface UsedAdRecord {
  id: Id
  projectId: Id
  studyId: Id
  raw: UsedAdRaw
  extraction: UsedAdExtraction
  readAt: string
  userNotes?: string
}

export interface Db {
  version: number
  projects: ProjectRecord[]
  packages: PackageRecord[]
  needs: NeedRecord[]
  products: ProductRecord[]
  offers: OfferRecord[]
  purchases: PurchaseRecord[]
  dependencies: DependencyRecord[]
  studies: StudyRecord[]
  usedAds: UsedAdRecord[]
}

export const DB_VERSION = 6
export const emptyDb = (): Db => ({
  version: DB_VERSION,
  projects: [],
  packages: [],
  needs: [],
  products: [],
  offers: [],
  purchases: [],
  dependencies: [],
  studies: [],
  usedAds: [],
})

export class NotFoundError extends Error {}

export const now = () => new Date().toISOString()
export const newId = () => randomUUID()

/** Toutes les lignes d'un projet, prêtes à être assemblées en vue. */
export interface ProjectData {
  project: ProjectRecord
  packages: PackageRecord[]
  needs: NeedRecord[]
  products: ProductRecord[]
  offers: OfferRecord[]
  purchases: PurchaseRecord[]
  dependencies: DependencyRecord[]
  studies: StudyRecord[]
  usedAds: UsedAdRecord[]
}

export function projectData(db: Db, id: Id): ProjectData {
  const project = db.projects.find((p) => p.id === id)
  if (!project) throw new NotFoundError(`Projet ${id} introuvable`)
  const mine = <T extends { projectId: Id }>(rows: T[]) => rows.filter((r) => r.projectId === id)
  return {
    project,
    packages: mine(db.packages).sort((a, b) => a.position - b.position),
    needs: mine(db.needs).sort((a, b) => a.position - b.position),
    products: mine(db.products),
    offers: mine(db.offers),
    purchases: mine(db.purchases),
    dependencies: mine(db.dependencies),
    studies: mine(db.studies ?? []),
    usedAds: mine(db.usedAds ?? []),
  }
}

/** Accès à une ligne d'un projet par identifiant, avec erreur 404 explicite. */
export function finder(db: Db, projectId: Id) {
  const find = <T extends { id: Id; projectId: Id }>(rows: T[], id: Id, what: string): T => {
    const row = rows.find((r) => r.id === id && r.projectId === projectId)
    if (!row) throw new NotFoundError(`${what} ${id} introuvable`)
    return row
  }
  return {
    pkg: (id: Id) => find(db.packages, id, 'Poste'),
    need: (id: Id) => find(db.needs, id, 'Besoin'),
    product: (id: Id) => find(db.products, id, 'Produit'),
    offer: (id: Id) => find(db.offers, id, 'Offre'),
    purchase: (id: Id) => find(db.purchases, id, 'Achat'),
    dependency: (id: Id) => find(db.dependencies, id, 'Dépendance'),
    study: (id: Id) => find(db.studies, id, 'Enquête'),
    usedAd: (id: Id) => find(db.usedAds, id, 'Annonce'),
  }
}

export function createRepository(store: Store<Db>) {
  return {
    async listProjects() {
      const db = await store.read()
      return db.projects.map((p) => projectData(db, p.id))
    },
    async load(id: Id) {
      return projectData(await store.read(), id)
    },
    /** Applique une mutation dans un projet (écriture sérialisée), date le projet et renvoie ses données à jour. */
    mutate(id: Id, fn: (db: Db, find: ReturnType<typeof finder>) => void): Promise<ProjectData> {
      return store.update((db) => {
        const data = projectData(db, id)
        fn(db, finder(db, id))
        data.project.updatedAt = now()
        return projectData(db, id)
      })
    },
    insert(fn: (db: Db) => Id): Promise<ProjectData> {
      return store.update((db) => projectData(db, fn(db)))
    },
    removeProject(id: Id) {
      return store.update((db) => {
        projectData(db, id)
        const keep = <T extends { projectId: Id }>(rows: T[]) => rows.filter((r) => r.projectId !== id)
        db.projects = db.projects.filter((p) => p.id !== id)
        db.packages = keep(db.packages)
        db.needs = keep(db.needs)
        db.products = keep(db.products)
        db.offers = keep(db.offers)
        db.purchases = keep(db.purchases)
        db.dependencies = keep(db.dependencies)
        db.studies = keep(db.studies)
        db.usedAds = keep(db.usedAds)
      })
    },
  }
}

export type Repository = ReturnType<typeof createRepository>
