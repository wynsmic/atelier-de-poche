/**
 * Contrat d'API entre le serveur et l'interface : types uniquement, aucune logique métier.
 * Les champs « calculés » (totaux, recommandations, alertes…) sont produits par le serveur.
 */

export type Id = string

/* ====================================================================== */
/* Niveau 1 — Le besoin global                                             */
/* ====================================================================== */

export type QualityLevel = 'eco' | 'balanced' | 'pro'
export const QUALITY_LABELS: Record<QualityLevel, string> = {
  eco: 'Économique',
  balanced: 'Équilibré',
  pro: 'Professionnel',
}

export interface Requirement {
  description: string
  objectives: string[]
  budgetEur: number
  constraints: string[]
  brandPreferences: string[]
  qualityLevel: QualityLevel
  /** Ce que l'utilisateur possède déjà, en texte libre (les équipements possédés suivis sont des produits « possédé »). */
  alreadyOwned: string
  deadline: string | null
  /** Pays de livraison de l'utilisateur (ISO 3166-1 alpha-2). */
  country: string
}

export interface ProjectInput {
  name: string
  requirement: Requirement
}
export type ProjectPatch = Partial<{ name: string; requirement: Partial<Requirement> }>

export interface ProjectSummary {
  id: Id
  name: string
  budgetEur: number
  committedEur: number
  completion: number
  updatedAt: string
}

/* ====================================================================== */
/* Niveau 2 — Les postes d'équipement                                      */
/* ====================================================================== */

export type Priority = 'high' | 'medium' | 'low'
export const PRIORITY_LABELS: Record<Priority, string> = { high: 'Haute', medium: 'Moyenne', low: 'Basse' }

export interface PackageInput {
  name: string
  description: string
  goal: string
  budgetEur: number
  priority: Priority
}

/** État d'avancement d'un poste, déduit de ses besoins (jamais saisi à la main). */
export type PackageState = 'empty' | 'researching' | 'decided' | 'purchased'
export const PACKAGE_STATE_LABELS: Record<PackageState, string> = {
  empty: 'À définir',
  researching: 'En recherche',
  decided: 'Arbitré',
  purchased: 'Équipé',
}

export interface Dependency {
  id: Id
  fromPackageId: Id
  toPackageId: Id
  note: string
}

/* ====================================================================== */
/* Niveau 3 — Besoins, produits, offres, achats                            */
/* ====================================================================== */

/**
 * Un besoin est une ligne de la liste de courses (« Scie plongeante », « Serre-joints ×4 »).
 * Il appartient à un ou plusieurs postes (mutualisation) et reçoit des produits concurrents.
 */
export type NeedRole = 'essential' | 'optional' | 'accessory' | 'consumable'
export const NEED_ROLE_LABELS: Record<NeedRole, string> = {
  essential: 'Indispensable',
  optional: 'Optionnel',
  accessory: 'Accessoire',
  consumable: 'Consommable',
}

export interface NeedInput {
  label: string
  role: NeedRole
  quantity: number
  notes: string
  /** Pour un accessoire : le besoin qu'il complète (le rail pour la scie plongeante). */
  parentNeedId: Id | null
  /** Accessoire ou consommable dont on ne peut pas se passer si le parent est retenu. */
  mandatory: boolean
}
export type NeedPatch = Partial<NeedInput> & { packageIds?: Id[] }

export type ProductStatus = 'candidate' | 'selected' | 'bought' | 'dropped' | 'owned'
export const PRODUCT_STATUS_LABELS: Record<ProductStatus, string> = {
  candidate: 'À rechercher',
  selected: 'Sélectionné',
  bought: 'Acheté',
  dropped: 'Abandonné',
  owned: 'Déjà possédé',
}

export type PowerSource = 'corded' | 'cordless' | 'manual' | 'none'
export const POWER_LABELS: Record<PowerSource, string> = {
  corded: 'Filaire',
  cordless: 'Sans fil',
  manual: 'Manuel',
  none: '—',
}

export const CRITERIA = ['quality', 'durability', 'performance', 'compatibility', 'availability'] as const
export type Criterion = (typeof CRITERIA)[number]
export const CRITERIA_LABELS: Record<Criterion, string> = {
  quality: 'Qualité',
  durability: 'Durabilité',
  performance: 'Performance',
  compatibility: 'Compatibilité',
  availability: 'Disponibilité',
}
/** Notes de 1 à 5 ; null = pas encore évalué. */
export type Scores = Record<Criterion, number | null>

export interface Spec {
  label: string
  value: string
}

export interface ProductInput {
  name: string
  brand: string
  reference: string
  category: string
  description: string
  targetPriceEur: number | null
  specs: Spec[]
  powerSource: PowerSource
  /** Plateforme de batteries (« Bosch Professional 18V »), pour les outils et batteries sans fil. */
  platform: string | null
  /** Batteries et chargeur fournis dans le coffret. */
  bundledBatteries: number
  bundledCharger: boolean
  scores: Scores
  rationale: string
  /** Photo du produit (chemin local `/products/…` ou URL). */
  imageUrl: string | null
  /** Repère de prix d'occasion, pour arbitrer neuf / occasion. */
  usedPrice: UsedPriceRef | null
}

/** Prix d'occasion observés (ou estimés) pour ce modèle, en France. */
export interface UsedPriceRef {
  lowEur: number
  highEur: number
  /** Prix « bonne affaire » à viser. */
  targetEur: number
  /** true : estimation faute d'annonces relevées. */
  estimate: boolean
  source: string
  checkedAt: string | null
}

export interface MerchantOfferInput {
  merchant: string
  url: string
  priceEur: number
  shippingEur: number
  feesEur: number
  /** Pays d'expédition (ISO alpha-2). */
  country: string
  /** Livraison vers le pays de l'utilisateur vérifiée : true / false / null = non vérifiée. */
  shipsToUser: boolean | null
  availability: 'in_stock' | 'delay' | 'out_of_stock' | 'unknown'
  returnPolicy: string
  warrantyMonths: number | null
  checkedAt: string | null
  /** Précision libre : frais de port non affichés, prix relevé sur un comparateur… */
  note: string
}
export const AVAILABILITY_LABELS: Record<MerchantOfferInput['availability'], string> = {
  in_stock: 'En stock',
  delay: 'Sous délai',
  out_of_stock: 'Rupture',
  unknown: 'Inconnue',
}

export interface MerchantOffer extends MerchantOfferInput {
  id: Id
  productId: Id
  /** Calculés : coût total livré pour la quantité du besoin, et accessibilité réelle. */
  landedEur: number
  accessible: boolean
  accessibilityNote: string | null
  isBest: boolean
}

export interface PurchaseInput {
  offerId: Id | null
  merchant: string
  paidEur: number
  date: string
}
export interface Purchase extends PurchaseInput {
  id: Id
  productId: Id
}

export interface Product extends ProductInput {
  id: Id
  needId: Id
  status: ProductStatus
  offers: MerchantOffer[]
  purchase: Purchase | null
  /** Calculés */
  bestOfferId: Id | null
  observedPriceEur: number | null
  /** Coût retenu pour le budget (achat réel, meilleure offre livrée, sinon prix cible × quantité). */
  costEur: number | null
  costSource: 'purchase' | 'offer' | 'target' | 'owned' | 'unknown'
  weightedScore: number | null
  valueIndex: number | null
  /** Calculé : économie visée en occasion face au meilleur prix neuf livré (ou au prix cible). */
  usedSaving: { newEur: number; targetEur: number; savingEur: number; pct: number } | null
}

export interface Need extends NeedInput {
  id: Id
  /** Premier = poste principal (celui qui porte le coût) ; les suivants le partagent. */
  packageIds: Id[]
  products: Product[]
  /** Calculés */
  chosenProductId: Id | null
  /** Indispensable, ou accessoire requis dont le parent est retenu. */
  required: boolean
  recommendation: Recommendation | null
  costEur: number | null
}

export interface Recommendation {
  productId: Id
  headline: string
  reasons: string[]
}

/* ====================================================================== */
/* Vues calculées                                                          */
/* ====================================================================== */

export interface BudgetLine {
  initialEur: number
  /** Somme des enveloppes des postes. */
  plannedEur: number
  /** Coût des produits retenus (sélectionnés + achetés), besoins partagés comptés une fois. */
  committedEur: number
  spentEur: number
  /** Retenu mais pas encore payé. */
  toSpendEur: number
  remainingEur: number
  unknownCostCount: number
  /** Estimation de ce qu'il reste à acheter pour les besoins prévus (hors optionnels) encore non couverts. */
  forecastEur: number
  forecastCount: number
  /** Besoins prévus sans aucun prix connu (non comptés dans la prévision). */
  forecastUnknownCount: number
  /** Budget − retenu − prévision : ce qui restera une fois tout acheté. */
  projectedRemainingEur: number
}

export interface PackageView extends PackageInput {
  id: Id
  position: number
  state: PackageState
  needIds: Id[]
  sharedNeedIds: Id[]
  committedEur: number
  spentEur: number
  /** Part des besoins indispensables couverts (0–1). */
  coverage: number
  essentialCount: number
  essentialCovered: number
  dependsOn: Id[]
}

export type InsightKind =
  | 'budget_over'
  | 'envelopes_over'
  | 'package_over'
  | 'under_equipped'
  | 'platforms'
  | 'charger_duplicate'
  | 'battery_missing'
  | 'battery_reuse'
  | 'accessory_missing'
  | 'accessory_orphan'
  | 'redundant'
  | 'shared'
  | 'foreign_unverified'
  | 'no_offer'
  | 'to_arbitrate'
  | 'deadline'

export interface Insight {
  id: string
  kind: InsightKind
  tone: 'bad' | 'warn' | 'info' | 'ok'
  title: string
  detail: string
  packageId: Id | null
  needId: Id | null
  productId: Id | null
}

export interface NextStep {
  label: string
  hint: string
  target: { level: 'requirement' | 'packages' | 'package' | 'need' | 'shopping'; packageId?: Id; needId?: Id }
}

export interface ProjectView {
  id: Id
  name: string
  requirement: Requirement
  createdAt: string
  updatedAt: string
  budget: BudgetLine
  packages: PackageView[]
  needs: Need[]
  dependencies: Dependency[]
  insights: Insight[]
  progress: { completion: number; boughtCount: number; toBuyCount: number; chosenCount: number; needCount: number }
  next: NextStep
  proposal: Proposal | null
  studies: PriceStudyView[]
}

/* ====================================================================== */
/* Assistant IA (optionnel) : proposition de postes à partir du besoin     */
/* ====================================================================== */

export interface ProposedNeed {
  label: string
  role: NeedRole
  quantity: number
  notes: string
}
export interface ProposedPackage {
  key: string
  name: string
  description: string
  goal: string
  budgetEur: number
  priority: Priority
  needs: ProposedNeed[]
  existing: boolean
}
export interface Proposal {
  generatedAt: string
  summary: string
  packages: ProposedPackage[]
}

export type AgentEvent =
  | { type: 'status'; text: string }
  | { type: 'error'; message: string }
  | { type: 'done'; project: ProjectView }

export interface Health {
  ai: boolean
  provider: string
  model: string
}

/* ====================================================================== */
/* Enquête prix : où et sous quelle forme acheter un produit au meilleur coût */
/* ====================================================================== */

export interface StudyItem {
  label: string
  reference: string
  minEur: number
  maxEur: number | null
  note: string
  /** Prix tiré des offres réelles du produit étudié (meilleure offre → médiane) plutôt que fixé. */
  fromOffers: boolean
}
/** Une façon d'obtenir le besoin : kit complet, machine nue + batteries… */
export interface StudyRoute {
  key: string
  label: string
  description: string
  /** Où acheter quand le coût ne vient pas des offres du produit. */
  merchant: string | null
  items: StudyItem[]
  pros: string[]
  cons: string[]
}
export interface StudyPitfall {
  reference: string
  title: string
  detail: string
}
export interface StudyLead {
  title: string
  detail: string
  estimateEur: number | null
}
export interface StudySource {
  label: string
  url: string
}
export interface PriceStudyInput {
  title: string
  question: string
  conductedAt: string
  method: string
  routes: StudyRoute[]
  pitfalls: StudyPitfall[]
  leads: StudyLead[]
  sources: StudySource[]
  /** Annonces d'occasion que l'utilisateur veut comparer (lues ensuite via l'extension). */
  candidateUrls: string[]
  /** Prix neufs de référence (kits et pièces) servant à chiffrer n'importe quel lot. */
  catalog: CatalogEntry[]
}

export interface CatalogBattery {
  count: number
  capacityAh: number
  /** GBA ou ProCORE. */
  type: string
}
export interface CatalogEntry {
  reference: string
  label: string
  kind: 'kit' | 'tool' | 'battery' | 'charger'
  batteries: CatalogBattery[]
  /** Modèle de chargeur fourni (kits) ou vendu (chargeur seul). */
  charger: string | null
  hasCase: boolean
  priceEur: number
  /** Prix tiré des offres réelles du produit étudié (meilleure offre). */
  fromOffers: boolean
  /** Prix estimé, non confirmé chez un marchand. */
  estimate: boolean
  note: string
}

/** Vue calculée par le serveur : classement des offres, statistiques, verdict. */
/** Ce qui a finalement été acheté à l'issue de l'enquête. */
export interface StudyDecision {
  date: string
  label: string
  merchant: string
  paidEur: number
  /** Annonce d'occasion retenue, le cas échéant. */
  usedAdId: Id | null
  note: string
}

export interface PriceStudyView extends PriceStudyInput {
  id: Id
  decision: StudyDecision | null
  /** Calculé : économie de la décision face au package neuf le moins cher et au même lot neuf. */
  decisionSavings: { vsPackageEur: number | null; vsIdenticalEur: number | null } | null
  productId: Id
  needId: Id
  productLabel: string
  reference: string
  ranking: MerchantOffer[]
  stats: {
    offerCount: number
    accessibleCount: number
    bestEur: number | null
    medianEur: number | null
    maxEur: number | null
    /** Économie de la meilleure offre par rapport à la médiane des offres accessibles. */
    savingsVsMedianEur: number | null
    spreadEur: number | null
    /** Économie de la façon d'acheter retenue par rapport à la suivante. */
    routeSavingsEur: number | null
  }
  routeTotals: { key: string; minEur: number | null; maxEur: number | null; cheapest: boolean }[]
  verdict: { headline: string; merchant: string | null; landedEur: number | null; reasons: string[] }
  usedAds: UsedAdView[]
}

/* ---------- Occasions (annonces lues dans le navigateur de l'utilisateur) ---------- */

/** Annonce telle que l'extension La Bonne Pioche la lit sur Leboncoin. */
export interface UsedAdRaw {
  url: string
  title: string
  body: string
  price: number | null
  city: string | null
  zipcode: string | null
  date: string | null
  seller: 'pro' | 'private' | null
  sellerName: string | null
  image: string | null
  attributes: Record<string, string>
}

/** Ce que l'IA comprend de l'annonce. */
export interface UsedAdExtraction {
  isTargetModel: boolean
  model: string
  condition: string
  batteries: { count: number; capacityAh: number | null; type: string }[]
  charger: string | null
  hasCase: boolean
  extras: string[]
  /** Autres outils électroportatifs vendus dans le même lot. */
  otherTools: string[]
  delivery: 'shipping' | 'hand' | 'unknown'
  invoice: boolean | null
  ageHint: string | null
  warnings: string[]
  summary: string
}

export interface UsedAdItem {
  kind: 'tool' | 'battery' | 'charger' | 'case' | 'other_tool' | 'accessory'
  label: string
  quantity: number
  detail: string | null
  /** Prix neuf unitaire de référence, si connu. */
  unitNewEur: number | null
  estimate: boolean
  /** Élément manquant ou imprécis à faire confirmer par le vendeur. */
  toConfirm: boolean
}

export type UsedAdVerdict = 'good' | 'fair' | 'bad' | 'off' | 'unknown'

export interface UsedAdView {
  id: Id
  raw: UsedAdRaw
  extraction: UsedAdExtraction
  readAt: string
  /** Précisions ajoutées par l'utilisateur (photo, réponse du vendeur…), prioritaires sur le texte de l'annonce. */
  userNotes: string
  /** Calculés par le serveur : ce qu'il manque pour égaler le package, coût équivalent, comparaison au neuf. */
  computed: {
    /** Inventaire de ce que vend l'annonce, ligne par ligne, avec le prix neuf de chaque élément quand il est connu. */
    contents: UsedAdItem[]
    /** Comparaison 1 : le même lot, acheté neuf (kit identique ou pièces à la carte). */
    identical: {
      newEur: number | null
      basis: string
      parts: { label: string; reference: string; eur: number; estimate: boolean }[]
      discountPct: number | null
      unpriced: string | null
    }
    /** Comparaison 2 : l'occasion complétée pour atteindre le package voulu, face au package neuf. */
    missing: { label: string; reference: string; eur: number }[]
    equivalentEur: number | null
    newEur: number | null
    discountPct: number | null
    verdict: UsedAdVerdict
    verdictLabel: string
    reasons: string[]
  }
}
