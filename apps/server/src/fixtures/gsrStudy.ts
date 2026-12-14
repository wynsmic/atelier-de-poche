import type { MerchantOfferInput, PriceStudyInput } from '@atelier/shared'

/**
 * Enquête prix réelle du 28/11/2026 : Bosch GSR 18V-65 + 2 batteries 5,0 Ah.
 * Relevés faits sur 123comparer (prix datés du jour) et sur les pages marchands lisibles ;
 * idealo, Leroy Merlin, ledenicheur et les comparateurs allemands bloquaient la lecture automatique.
 */

export const GSR_REFERENCE = '06019N3203'
const DAY = '2026-11-28'
const CMP = 'https://www.123comparer.fr/perceuses/goadkc3wge3ugcttgw5u1.html'

const fr = (merchant: string, priceEur: number, shippingEur: number, note = '', o: Partial<MerchantOfferInput> = {}): MerchantOfferInput => ({
  merchant,
  url: CMP,
  priceEur,
  shippingEur,
  feesEur: 0,
  country: 'FR',
  shipsToUser: true,
  availability: 'unknown',
  returnPolicy: '',
  warrantyMonths: 36,
  checkedAt: DAY,
  note,
  ...o,
})

export const GSR_OFFERS: MerchantOfferInput[] = [
  fr('Amazon', 266.5, 0, 'Frais de port non affichés par le comparateur : vérifier que le vendeur est Amazon (livraison offerte).'),
  fr('ManoMano', 258.53, 14.9, 'Livraison en France confirmée par le comparateur.'),
  fr('Leroy Merlin', 287.02, 0, 'Prix vu dans les résultats de recherche, page non lisible : à confirmer.', {
    url: 'https://www.leroymerlin.fr/produits/perceuse-visseuse-sans-fil-bosch-gsr-18v-65-06019n3203-avec-2-batteries-gba18v-5-0ah-en-l-box-95569191.html',
  }),
  fr('Docteur Marteau', 293.14, 0, 'Frais de port non affichés. En stock chez le fournisseur.', {
    url: 'https://www.docteurmarteau.fr/perceuse-visseuse-sans-fil-bosch-gsr-18v-65-06019n3203-p107115/',
    availability: 'delay',
  }),
  fr('Kaufland', 296.07, 0, 'Livraison offerte.'),
  fr('Kamody', 297.31, 12.9, 'Chronopost 12,90 € (livraison estimée 3 à 4 jours). Plus de 10 en stock.', {
    url: 'https://www.kamody.fr/bosch-gsr-18v-65-professional-perceuse-visseuse-sans-fil-2xgba-50ah-l-boxx-06019n3203-38784',
    availability: 'in_stock',
  }),
  fr('Rue du Commerce', 299.99, 0, 'Capacité des batteries lue dans le titre seulement.'),
  fr('Cdiscount', 308, 0, 'Livraison offerte.'),
  fr('Fnac', 300.32, 8, ''),
  fr('Galaxus', 335.99, 0, 'Livraison offerte.'),
  {
    ...fr('Galaxus.de', 245, 0, 'Prix constaté sur les comparateurs allemands. Livraison vers la France non vérifiée : offre non comptée.'),
    country: 'DE',
    shipsToUser: null,
    url: 'https://www.testbericht.de/produkte/bosch-gsr-18v-65-06019n3203',
    warrantyMonths: 24,
  },
]

const kit = (reference: string, label: string, batteries: { count: number; capacityAh: number; type: string }[], charger: string, priceEur: number, note: string, o: { fromOffers?: boolean; estimate?: boolean } = {}) => ({
  reference, label, kind: 'kit' as const, batteries, charger, hasCase: true, priceEur, fromOffers: !!o.fromOffers, estimate: !!o.estimate, note,
})
const part = (kind: 'tool' | 'battery' | 'charger', reference: string, label: string, priceEur: number, note: string, o: { capacityAh?: number; type?: string; charger?: string; estimate?: boolean } = {}) => ({
  reference, label, kind, batteries: o.capacityAh ? [{ count: 1, capacityAh: o.capacityAh, type: o.type ?? 'GBA' }] : [], charger: o.charger ?? null, hasCase: false, priceEur, fromOffers: false, estimate: !!o.estimate, note,
})

/** Prix neufs de référence relevés le 28/11/2026 (France sauf mention). */
export const GSR_CATALOG = [
  kit('06019N3203', 'Kit GSR 18V-65 + 2 × GBA 5,0 Ah + GAL 18V-40 + L-BOXX', [{ count: 2, capacityAh: 5, type: 'GBA' }], 'GAL 18V-40', 266.5, 'Meilleure offre du classement', { fromOffers: true }),
  kit('06019N3207', 'Kit GSR 18V-65 + 2 × GBA 4,0 Ah + GAL 18V-40 + L-BOXX', [{ count: 2, capacityAh: 4, type: 'GBA' }], 'GAL 18V-40', 273.54, 'ManoMano via ledenicheur (une offre à 220,90 € sans lien direct, non retenue)'),
  kit('06019N3000', 'Kit GSR 18V-65 + 2 × GBA 2,0 Ah + GAL 18V-20 + coffret', [{ count: 2, capacityAh: 2, type: 'GBA' }], 'GAL 18V-20', 189.8, 'Alternate 179,90 € + port dès 9,90 €'),
  part('tool', '06019N3200', 'GSR 18V-65 solo (sans batterie ni chargeur)', 130, 'Estimation : pas de prix ferme trouvé en France', { estimate: true }),
  part('battery', '1600Z00036', 'Batterie GBA 18V 2,0 Ah', 32.82, 'Kamody (Touslesprix)', { capacityAh: 2 }),
  part('battery', '1600Z00038', 'Batterie GBA 18V 4,0 Ah', 78.51, 'Klium (Pays-Bas), indicatif ; 102 € chez Bosch France', { capacityAh: 4 }),
  part('battery', '1600A002U5', 'Batterie GBA 18V 5,0 Ah', 62.24, 'Outils-pro.fr', { capacityAh: 5 }),
  part('battery', '1600A016GB', 'Batterie ProCORE18V 4,0 Ah', 130.68, 'Bosch Belgique', { capacityAh: 4, type: 'ProCORE' }),
  part('charger', '1600A019RJ', 'Chargeur GAL 18V-40', 49, 'Brico Dépôt', { charger: 'GAL 18V-40' }),
]

const item = (label: string, reference: string, minEur: number, maxEur: number | null, note: string, fromOffers = false) => ({ label, reference, minEur, maxEur, note, fromOffers })

/**
 * Enquête refaite le 28/11/2026 autour du package voulu : une batterie légère pour visser en hauteur
 * et une 5,0 Ah pour les gros perçages. Le kit 2 × 2,0 Ah d'Alternate (lien trouvé par l'utilisateur) entre dans la comparaison.
 */
export const GSR_STUDY: PriceStudyInput = {
  title: 'Bosch GSR 18V-65 : une batterie légère et une batterie 5,0 Ah',
  question:
    'Quel package pour avoir une batterie légère (2,0 Ah) pour le vissage en hauteur et une 5,0 Ah pour les gros travaux, au meilleur coût livré en France ?',
  conductedAt: DAY,
  method:
    'Trois façons d’obtenir le package, chiffrées au coût livré. Le kit 2 × 5,0 Ah est chiffré à partir des 11 offres relevées sur 123comparer et les pages marchands lisibles (classement ci-dessous) ; le kit 2 × 2,0 Ah vient de la page Alternate ; les batteries seules viennent de Touslesprix, Outils-pro.fr et Kamody. idealo, Leroy Merlin, ledenicheur et les comparateurs allemands bloquent la lecture automatique. Le temps de charge du GAL 18V-20 est une estimation (chargeur 2 A). Les prix bougent vite en période de Black Friday.',
  routes: [
    {
      key: 'kit2-plus5',
      label: 'Kit 2 × 2,0 Ah + une 5,0 Ah',
      description: 'Le kit 06019N3000 d’Alternate (perceuse, 2 batteries GBA 2,0 Ah, chargeur GAL 18V-20, coffret), complété par une batterie GBA 5,0 Ah achetée seule.',
      merchant: 'Alternate + Outils-pro.fr',
      items: [
        item('Kit GSR 18V-65 + 2 × GBA 2,0 Ah + GAL 18V-20 + coffret', '06019N3000', 189.8, null, 'Alternate : 179,90 € en promotion (2 jours, 2 par foyer) + port dès 9,90 €'),
        item('Batterie GBA 18V 5,0 Ah', '1600A002U5', 62.24, 64.9, 'Outils-pro.fr 62,24 € · Kamody 64,90 € (port non vérifié)'),
      ],
      pros: [
        'Trois batteries : deux légères pour visser en hauteur, une 5,0 Ah pour les perçages lourds',
        'Le package le moins cher, même face au kit 2 × 5,0 Ah seul',
      ],
      cons: [
        'Chargeur GAL 18V-20 lent (2 A) : environ 2 h 30 à 3 h pour recharger la 5,0 Ah (estimation)',
        'Promotion Alternate limitée dans le temps ; frais de port exacts à confirmer au panier',
        'Alternate annonce 76 Nm alors que Bosch donne 65 Nm pour la GSR 18V-65 : vérifier la référence 06019N3000 avant de commander',
      ],
    },
    {
      key: 'kit5-plus2',
      label: 'Kit 2 × 5,0 Ah + une 2,0 Ah',
      description: 'Le kit 06019N3203 (perceuse, 2 batteries GBA 5,0 Ah, chargeur GAL 18V-40, L-BOXX) chez le moins cher, plus une batterie GBA 2,0 Ah seule.',
      merchant: null,
      items: [
        item('Kit GSR 18V-65 + 2 × GBA 5,0 Ah + GAL 18V-40 + L-BOXX', '06019N3203', 266.5, null, 'Meilleure offre → médiane du classement', true),
        item('Batterie GBA 18V 2,0 Ah', '1600Z00036', 32.82, 43, 'Kamody dès 32,82 € (Touslesprix), 36 à 43 € ailleurs'),
      ],
      pros: ['Chargeur GAL 18V-40 deux fois plus rapide', '12 Ah au total : la plus grande autonomie'],
      cons: ['Environ 45 € de plus', 'Deux batteries lourdes pour une seule légère'],
    },
    {
      key: 'separate',
      label: 'Machine nue + batteries à la carte',
      description: 'La perceuse seule, puis exactement les batteries voulues et un chargeur GAL 18V-40.',
      merchant: null,
      items: [
        item('GSR 18V-65 solo (sans batterie ni chargeur)', '06019N3200', 130, 160, 'Estimation : pas de prix ferme trouvé en France'),
        item('Batterie GBA 18V 2,0 Ah', '1600Z00036', 32.82, 43, 'Kamody dès 32,82 €'),
        item('Batterie GBA 18V 5,0 Ah', '1600A002U5', 62.24, 64.9, 'Outils-pro.fr / Kamody'),
        item('Chargeur GAL 18V-40', '1600A019RJ', 49, null, 'Brico Dépôt'),
      ],
      pros: ['Exactement le package voulu, avec le chargeur rapide'],
      cons: ['Prix de la machine nue non confirmé en France', 'Pas de coffret'],
    },
  ],
  pitfalls: [
    { reference: '06019N3000', title: 'Kit 2 × 2,0 Ah, pas 5,0 Ah', detail: 'Le kit d’Alternate contient deux batteries 2,0 Ah et le chargeur lent GAL 18V-20 : il faut bien ajouter une 5,0 Ah pour les gros travaux.' },
    { reference: '1600A019S0', title: 'Lot de batteries 4,0 Ah', detail: 'Souvent présenté comme le « starter set » : ce sont deux batteries de 4,0 Ah, pas de 5,0 Ah.' },
    { reference: '06019N3207', title: 'Kit avec batteries 4,0 Ah', detail: 'Même perceuse, mais batteries de 4,0 Ah : à ne pas confondre avec le kit 06019N3203.' },
    { reference: 'Prix conseillé', title: 'Prix barré trompeur', detail: 'Le prix conseillé de 438 € affiché par certains sites n’est pas un prix de vente réel.' },
  ],
  leads: [
    {
      title: 'Batterie légère mais puissante',
      detail: 'La ProCORE18V 4,0 Ah compacte pèse 515 g et garde la puissance d’une 4,0 Ah : idéale en hauteur sans perdre de couple. Plus chère (environ 130 € chez Bosch Belgique).',
      estimateEur: 130,
    },
    {
      title: 'Kit 2 × 5,0 Ah en Allemagne',
      detail: 'Le kit 06019N3203 est affiché autour de 245 € livré en Allemagne. À vérifier : livraison vers la France, frais de port et garantie.',
      estimateEur: 245,
    },
  ],
  catalog: GSR_CATALOG,
  candidateUrls: [
    'https://www.leboncoin.fr/ad/bricolage/3304159271',
    'https://www.leboncoin.fr/ad/bricolage/3317612142',
    'https://www.leboncoin.fr/ad/btp_chantier_gros_oeuvre/3318603289',
    'https://www.leboncoin.fr/ad/bricolage/3304195890',
    'https://www.leboncoin.fr/ad/bricolage/3304024685',
  ],
  sources: [
    { label: 'Alternate : kit GSR 18V-65 2 × 2,0 Ah (06019N3000)', url: 'https://www.alternate.fr/Bosch-Professional/Perceuse-visseuse-sans-fil-GSR-18V-65-Professional-18-Volts-Perceuse-visseuse/html/product/100218597' },
    { label: '123comparer : kit 2 × 5 Ah', url: CMP },
    { label: 'Touslesprix : GBA 18V 2,0 Ah', url: 'https://www.touslesprix.com/comparer/fiche2217189.html' },
    { label: 'Outils-pro.fr : GBA 18V 5,0 Ah', url: 'https://outils-pro.fr/chargeurs-batteries/batterie-gba-18v-50ah-bosch-3989.html' },
    { label: 'Kamody : GBA 18V 5,0 Ah', url: 'https://www.kamody.fr/bosch-gba-li-ion-18-v-50-ah-1600a002u5-6355' },
    { label: 'Bosch : ProCORE18V 4,0 Ah', url: 'https://www.bosch-professional.com/be/fr/products/procore18v-4-0ah-1600A016GB' },
    { label: 'Bosch : GAL 18V-20, temps de charge', url: 'https://www.bosch-professional.com/gb/en/service/downloads/user-manuals/200438579/en-GB/12626118667.html' },
    { label: 'Kamody : kit 2 × 5 Ah', url: 'https://www.kamody.fr/bosch-gsr-18v-65-professional-perceuse-visseuse-sans-fil-2xgba-50ah-l-boxx-06019n3203-38784' },
    { label: 'Testbericht.de', url: 'https://www.testbericht.de/produkte/bosch-gsr-18v-65-06019n3203' },
    { label: 'Bosch : 1600A019S0 (2 × 4,0 Ah)', url: 'https://www.bosch-professional.com/be/fr/products/2-batteries-gba-18v-4-0ah-gal-18v-40-1600A019S0' },
  ],
}
