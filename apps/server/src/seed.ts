import type { Id, MerchantOfferInput, NeedInput, PackageInput, ProductInput, ProductStatus } from '@atelier/shared'
import * as cmd from './domain/commands'
import type { Store } from './storage/jsonStore'
import { type Db, finder } from './storage/repositories'

/**
 * Projet de démonstration : équiper une maison pour monter une cuisine IKEA et des dressings.
 * Les modèles cités par l'utilisateur sont réels ; vendeurs, prix et offres sont fictifs mais réalistes.
 * Les références non confirmées sont laissées vides (à compléter) plutôt qu'inventées.
 */

type P = Partial<ProductInput> & Pick<ProductInput, 'name' | 'brand' | 'category'>
const sc = (quality: number, durability: number, performance: number, compatibility: number, availability: number) => ({
  quality,
  durability,
  performance,
  compatibility,
  availability,
})
const product = (p: P): ProductInput => ({
  reference: '',
  description: '',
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
  ...p,
})
const specs = (...pairs: [string, string][]) => pairs.map(([label, value]) => ({ label, value }))
const offer = (merchant: string, priceEur: number, shippingEur = 0, o: Partial<MerchantOfferInput> = {}): MerchantOfferInput => ({
  merchant,
  url: '',
  priceEur,
  shippingEur,
  feesEur: 0,
  country: 'FR',
  shipsToUser: true,
  availability: 'in_stock',
  returnPolicy: '30 jours',
  warrantyMonths: 24,
  checkedAt: '2026-11-24',
  note: '',
  ...o,
})

export function seedDemo(db: Db): Id {
  const projectId = cmd.createProject(db, {
    name: 'Maison : cuisine IKEA et dressings',
    requirement: {
      description:
        'Équiper la maison pour monter une cuisine IKEA, plusieurs dressings et réaliser les travaux courants. Je veux du matériel durable, précis et de qualité.',
      objectives: [
        'Matériel durable',
        'Bonne précision de coupe et de perçage',
        'Bon rapport qualité/prix',
        'Éviter les achats inutiles',
      ],
      budgetEur: 1700,
      constraints: [
        'Limiter les plateformes de batteries (une seule si possible)',
        'Privilégier le filaire quand le sans-fil n’apporte pas de bénéfice important',
        'Livraison en France',
      ],
      brandPreferences: ['Bosch Professional', 'Makita'],
      qualityLevel: 'balanced',
      alreadyOwned: 'Tournevis, marteau, équerre aluminium 30 cm, lunettes de protection.',
      deadline: '2027-01-31',
      country: 'FR',
    },
  })
  const find = finder(db, projectId)
  const pkg = (input: PackageInput) => cmd.createPackage(db, projectId, input)
  const need = (packageId: Id, input: Partial<NeedInput> & Pick<NeedInput, 'label' | 'role'>) =>
    cmd.createNeed(db, find, projectId, packageId, { quantity: 1, notes: '', parentNeedId: null, mandatory: false, ...input })
  const prod = (needId: Id, p: P, offers: MerchantOfferInput[] = [], status: ProductStatus = 'candidate') => {
    const id = cmd.createProduct(db, find, projectId, needId, product(p), status)
    for (const o of offers) cmd.createOffer(db, find, projectId, id, o)
    return id
  }

  /* ---------- Postes ---------- */
  const drilling = pkg({ name: 'Perçage et vissage', description: 'Montage des caissons, fixations murales, quincaillerie.', goal: 'Percer et visser juste, toute la durée du projet.', budgetEur: 260, priority: 'high' })
  const cutting = pkg({ name: 'Découpe', description: 'Coupes droites des panneaux et plans de travail, découpes d’évier et de plaque.', goal: 'Des coupes droites nettes et des découpes courbes propres.', budgetEur: 650, priority: 'high' })
  const sanding = pkg({ name: 'Ponçage et finition', description: 'Reprise des chants, égrenage avant finition.', goal: 'Des surfaces propres avant huile ou vernis.', budgetEur: 180, priority: 'medium' })
  const measuring = pkg({ name: 'Mesure et précision', description: 'Traçage, mise à niveau des caissons et des fileurs.', goal: 'Mesurer et tracer juste du premier coup.', budgetEur: 140, priority: 'high' })
  const clamping = pkg({ name: 'Fixation et serrage', description: 'Maintien des pièces pendant la découpe, le collage et l’assemblage.', goal: 'Tenir les pièces sans troisième main.', budgetEur: 110, priority: 'medium' })
  const versatile = pkg({ name: 'Outils complémentaires', description: 'Multitool oscillant, perforateur SDS+ : utiles mais pas tous indispensables.', goal: 'Couvrir les cas particuliers (affleurage, béton) sans suréquiper.', budgetEur: 230, priority: 'low' })
  const protection = pkg({ name: 'Protection et aspiration', description: 'Poussière fine des panneaux, bruit des machines.', goal: 'Travailler propre et protégé.', budgetEur: 160, priority: 'medium' })

  cmd.addDependency(db, find, projectId, versatile, drilling, 'Plateforme Bosch Professional 18V : batteries partagées')
  cmd.addDependency(db, find, projectId, cutting, measuring, 'Traçage précis avant chaque coupe')

  /* ---------- Perçage et vissage ---------- */
  const drill = need(drilling, { label: 'Perceuse-visseuse 18 V', role: 'essential', notes: 'Une perceuse-visseuse suffit pour le projet initial.' })
  prod(
    drill,
    {
      name: 'GSR 18V-65',
      brand: 'Bosch Professional',
      reference: '06019N3203',
      category: 'Perceuse-visseuse',
      description: 'Perceuse-visseuse brushless, livrée en coffret L-BOXX.',
      targetPriceEur: 240,
      powerSource: 'cordless',
      platform: 'Bosch Professional 18V',
      bundledBatteries: 2,
      bundledCharger: true,
      specs: specs(['Moteur', 'Brushless'], ['Couple max.', '65 Nm'], ['Batteries', '2 × GBA 18V 5,0 Ah'], ['Chargeur', 'GAL 18V-40'], ['Coffret', 'L-BOXX']),
      scores: sc(5, 5, 4, 5, 5),
      rationale: 'Base commune de la plateforme Bosch Professional 18V : ses batteries serviront aux futurs outils sans fil.',
    },
    [
      offer('Amazon.fr', 239.9, 0, { returnPolicy: '30 jours', warrantyMonths: 36 }),
      offer('ManoMano', 246, 0),
      offer('Toolnation', 224.5, 9.95, { country: 'NL', availability: 'delay', returnPolicy: '14 jours', warrantyMonths: 24 }),
      offer('Amazon.de', 209, 12, { country: 'DE', shipsToUser: null, returnPolicy: '30 jours' }),
    ],
    'selected',
  )
  prod(drill, { name: 'DDF485RTJ', brand: 'Makita', reference: 'DDF485RTJ', category: 'Perceuse-visseuse', targetPriceEur: 299, powerSource: 'cordless', platform: 'Makita LXT 18V', bundledBatteries: 2, bundledCharger: true, specs: specs(['Moteur', 'Brushless'], ['Couple max.', '50 Nm'], ['Batteries', '2 × BL1850B 5,0 Ah']), scores: sc(5, 5, 4, 2, 5) }, [offer('ManoMano', 289, 0)])
  prod(drill, { name: 'DCD791P2', brand: 'DeWalt', reference: 'DCD791P2', category: 'Perceuse-visseuse', targetPriceEur: 279, powerSource: 'cordless', platform: 'DeWalt XR 18V', bundledBatteries: 2, bundledCharger: true, specs: specs(['Moteur', 'Brushless'], ['Couple max.', '70 Nm']), scores: sc(4, 4, 4, 2, 4) }, [offer('Leroy Merlin', 285, 0)])

  const impact = need(drilling, { label: 'Visseuse à chocs', role: 'optional', notes: 'Pas indispensable : la GSR 18V-65 couvre le vissage du projet initial.' })
  prod(impact, { name: 'GDX 18V-200 (solo)', brand: 'Bosch Professional', category: 'Visseuse à chocs', description: 'Version nue, sans batterie ni chargeur.', targetPriceEur: 150, powerSource: 'cordless', platform: 'Bosch Professional 18V', specs: specs(['Couple max.', '200 Nm'], ['Emmanchement', '¼" hex + ½" carré']), scores: sc(4, 5, 4, 5, 4), rationale: 'À reconsidérer si beaucoup de visserie longue (tirefonds, ossature).' }, [offer('Amazon.fr', 139.9, 0)])

  const bits = need(drilling, { label: 'Coffret forets et embouts', role: 'accessory', parentNeedId: drill, mandatory: true })
  prod(bits, { name: 'Coffret forets et embouts 35 pièces', brand: 'Bosch Professional', category: 'Accessoire perçage', targetPriceEur: 35, specs: specs(['Contenu', 'Forets bois, métal, béton + embouts PZ/PH/TX']), scores: sc(4, 4, 4, 5, 5) }, [offer('Amazon.fr', 32.9, 0)], 'selected')

  /* ---------- Découpe ---------- */
  const plunge = need(cutting, { label: 'Scie plongeante', role: 'essential', notes: 'Priorité : coupes droites précises des panneaux et plans de travail.' })
  prod(plunge, { name: 'SP6000J', brand: 'Makita', reference: 'SP6000J', category: 'Scie plongeante', description: 'Livrée en coffret Makpac, sans rail.', targetPriceEur: 330, powerSource: 'corded', specs: specs(['Puissance', '1 300 W'], ['Profondeur de coupe', '56 mm'], ['Lame', '165 mm'], ['Rail', 'Non inclus']), scores: sc(4, 5, 4, 4, 5) }, [
    offer('ManoMano', 319, 0),
    offer('Amazon.fr', 334, 0),
    offer('Toolnation', 289, 14.95, { country: 'NL', availability: 'delay', returnPolicy: '14 jours' }),
  ])
  prod(plunge, { name: 'GKT 55 GCE', brand: 'Bosch Professional', reference: '0601675001', category: 'Scie plongeante', description: 'Livrée en L-BOXX, sans rail.', targetPriceEur: 360, powerSource: 'corded', specs: specs(['Puissance', '1 400 W'], ['Profondeur de coupe', '57 mm'], ['Rail', 'Non inclus']), scores: sc(4, 4, 4, 4, 4) }, [offer('Amazon.fr', 359, 0)])
  prod(plunge, { name: 'TS 55 FEBQ-Plus', brand: 'Festool', category: 'Scie plongeante', description: 'Rail FS 1400 inclus. Haut de gamme.', targetPriceEur: 640, powerSource: 'corded', specs: specs(['Puissance', '1 200 W'], ['Profondeur de coupe', '55 mm'], ['Rail', 'FS 1400 inclus']), scores: sc(5, 5, 5, 3, 4), rationale: 'Excellente mais absorbe à elle seule le budget du poste.' }, [offer('Probois', 659, 0)])

  const rail = need(cutting, { label: 'Rail de guidage 1,4 à 1,5 m', role: 'accessory', parentNeedId: plunge, mandatory: true, notes: 'Indispensable avec la SP6000J ou la GKT 55 (rail non inclus).' })
  prod(rail, { name: 'Rail de guidage 1,5 m', brand: 'Makita', reference: '199140-0', category: 'Rail de guidage', targetPriceEur: 65, scores: sc(4, 5, 4, 4, 5) }, [offer('ManoMano', 62.9, 5.9)])

  const jigsaw = need(cutting, { label: 'Scie sauteuse filaire', role: 'essential', notes: 'Découpes courbes et ajustements : évier, plaque de cuisson.' })
  prod(jigsaw, { name: 'GST 150 BCE', brand: 'Bosch Professional', reference: '0601513000', category: 'Scie sauteuse', targetPriceEur: 190, powerSource: 'corded', specs: specs(['Puissance', '780 W'], ['Profondeur bois', '150 mm'], ['Poignée', 'Étrier']), scores: sc(5, 4, 4, 4, 4) }, [offer('Amazon.fr', 184.9, 0), offer('Leroy Merlin', 199, 0)])
  prod(jigsaw, { name: '4351FCTJ', brand: 'Makita', reference: '4351FCTJ', category: 'Scie sauteuse', targetPriceEur: 200, powerSource: 'corded', specs: specs(['Puissance', '720 W'], ['Profondeur bois', '135 mm'], ['Éclairage', 'LED'], ['Coffret', 'Makpac']), scores: sc(4, 5, 4, 4, 5) }, [offer('ManoMano', 205, 0)])

  const blades = need(cutting, { label: 'Lames de scie sauteuse', role: 'consumable', parentNeedId: jigsaw, mandatory: true })
  prod(blades, { name: 'Assortiment lames bois et stratifié', brand: 'Bosch Professional', category: 'Lames', targetPriceEur: 18, scores: sc(4, 3, 4, 5, 5) })

  /* ---------- Ponçage ---------- */
  const sander = need(sanding, { label: 'Ponceuse excentrique 125 mm filaire', role: 'essential', notes: 'À choisir selon le rapport qualité/prix.' })
  prod(sander, { name: 'GEX 125-1 AE', brand: 'Bosch Professional', reference: '0601387500', category: 'Ponceuse excentrique', targetPriceEur: 110, powerSource: 'corded', specs: specs(['Puissance', '250 W'], ['Orbite', '2,5 mm']), scores: sc(4, 4, 3, 4, 5) }, [offer('Amazon.fr', 104.9, 0)])
  prod(sander, { name: 'BO5041', brand: 'Makita', reference: 'BO5041', category: 'Ponceuse excentrique', targetPriceEur: 100, powerSource: 'corded', specs: specs(['Puissance', '300 W'], ['Orbite', '2,8 mm'], ['Poignée', 'Avant amovible']), scores: sc(4, 4, 4, 4, 4) }, [offer('ManoMano', 97, 0)])
  prod(sander, { name: 'ETS 125 REQ', brand: 'Festool', category: 'Ponceuse excentrique', targetPriceEur: 280, powerSource: 'corded', specs: specs(['Puissance', '250 W'], ['Orbite', '2 mm']), scores: sc(5, 5, 5, 4, 4) }, [offer('Probois', 289, 0)])
  const abrasives = need(sanding, { label: 'Abrasifs 125 mm assortis', role: 'consumable', parentNeedId: sander, mandatory: true, quantity: 1 })
  prod(abrasives, { name: 'Disques abrasifs 125 mm, grains 80 à 240 (50 pcs)', brand: 'Mirka', category: 'Abrasifs', targetPriceEur: 25, scores: sc(5, 4, 5, 5, 4) })

  /* ---------- Mesure ---------- */
  const tape = need(measuring, { label: 'Mètre ruban 5 m', role: 'essential' })
  const tapeId = prod(tape, { name: 'Mètre ruban FatMax 5 m', brand: 'Stanley', category: 'Mesure', targetPriceEur: 20, powerSource: 'manual', scores: sc(4, 4, 4, 5, 5) }, [offer('Leroy Merlin', 19.9, 0)])
  cmd.recordPurchase(db, find, projectId, tapeId, { offerId: null, merchant: 'Leroy Merlin', paidEur: 19.9, date: '2026-11-20' })
  const level = need(measuring, { label: 'Niveau à bulle 60 cm', role: 'essential' })
  prod(level, { name: 'Niveau type 70, 60 cm', brand: 'Stabila', category: 'Mesure', targetPriceEur: 35, powerSource: 'manual', scores: sc(5, 5, 4, 5, 5) }, [offer('Amazon.fr', 34.5, 0)], 'selected')
  const square = need(measuring, { label: 'Équerre de menuisier', role: 'essential' })
  prod(square, { name: 'Équerre aluminium 30 cm', brand: '—', category: 'Mesure', powerSource: 'manual' }, [], 'owned')
  const laser = need(measuring, { label: 'Laser lignes croisées', role: 'optional', notes: 'Confortable pour aligner les meubles hauts, pas indispensable.' })
  prod(laser, { name: 'GLL 3-80', brand: 'Bosch Professional', category: 'Laser', targetPriceEur: 330, powerSource: 'cordless', specs: specs(['Lignes', '3 plans à 360°'], ['Portée', '30 m']), scores: sc(5, 5, 5, 4, 4) })
  prod(laser, { name: 'Quigo Green', brand: 'Bosch', category: 'Laser', targetPriceEur: 65, powerSource: 'cordless', specs: specs(['Lignes', 'Croix'], ['Portée', '12 m']), scores: sc(3, 3, 3, 4, 5) }, [offer('Amazon.fr', 62.9, 0)])

  /* ---------- Serrage ---------- */
  const clamps = need(clamping, { label: 'Serre-joints à vis 300 mm', role: 'essential', quantity: 4 })
  prod(clamps, { name: 'Serre-joint à vis 300 × 80 mm', brand: 'Bessey', reference: 'GZ30-8', category: 'Serre-joint', targetPriceEur: 22, powerSource: 'manual', scores: sc(5, 5, 4, 5, 5) }, [offer('ManoMano', 21.5, 6.9)])
  prod(clamps, { name: 'Serre-joint rapide 300 mm', brand: 'Wolfcraft', category: 'Serre-joint', targetPriceEur: 13, powerSource: 'manual', scores: sc(3, 3, 3, 5, 5) }, [offer('Leroy Merlin', 12.9, 0)])
  need(clamping, { label: 'Serre-joints à une main', role: 'optional', quantity: 2, notes: 'Pratiques pour tenir une pièce d’une main pendant le vissage.' })

  /* ---------- Outils complémentaires ---------- */
  const multitool = need(versatile, { label: 'Multitool oscillant', role: 'optional', notes: 'Affleurage de plinthes, découpes en place.' })
  prod(multitool, { name: 'GOP 18V-28 (solo)', brand: 'Bosch Professional', category: 'Multitool', description: 'Version nue, sans batterie ni chargeur.', targetPriceEur: 150, powerSource: 'cordless', platform: 'Bosch Professional 18V', scores: sc(4, 4, 4, 5, 4) }, [offer('Amazon.fr', 147, 0)])
  prod(multitool, { name: 'TM3010CK', brand: 'Makita', reference: 'TM3010CK', category: 'Multitool', targetPriceEur: 160, powerSource: 'corded', specs: specs(['Puissance', '320 W']), scores: sc(4, 4, 4, 4, 4) }, [offer('ManoMano', 158, 0)])
  const hammer = need(versatile, { label: 'Perforateur SDS+', role: 'optional', notes: 'Seulement si fixations dans le béton (meubles hauts sur mur porteur).' })
  prod(hammer, { name: 'GBH 2-26 F', brand: 'Bosch Professional', category: 'Perforateur', targetPriceEur: 170, powerSource: 'corded', specs: specs(['Puissance', '830 W'], ['Énergie de frappe', '2,7 J']), scores: sc(5, 5, 4, 4, 4) }, [offer('Amazon.fr', 169, 0)])
  prod(hammer, { name: 'HR2470', brand: 'Makita', reference: 'HR2470', category: 'Perforateur', targetPriceEur: 140, powerSource: 'corded', specs: specs(['Puissance', '780 W'], ['Énergie de frappe', '2,4 J']), scores: sc(4, 5, 4, 4, 5) }, [offer('ManoMano', 129, 0)])

  /* ---------- Protection et aspiration (mutualisé) ---------- */
  const vac = need(protection, { label: 'Aspirateur d’atelier avec prise asservie', role: 'essential', notes: 'Branché sur la scie plongeante et la ponceuse.' })
  cmd.patchNeed(find, vac, { packageIds: [protection, cutting, sanding] })
  prod(vac, { name: 'WD 3 P V-17/4/20', brand: 'Kärcher', category: 'Aspirateur', targetPriceEur: 120, powerSource: 'corded', specs: specs(['Cuve', '17 L'], ['Prise asservie', 'Oui']), scores: sc(3, 3, 3, 4, 5) }, [offer('Leroy Merlin', 119, 0)])
  prod(vac, { name: 'GAS 12-25 PL', brand: 'Bosch Professional', category: 'Aspirateur', targetPriceEur: 185, powerSource: 'corded', specs: specs(['Cuve', '25 L'], ['Prise asservie', 'Oui'], ['Classe poussière', 'L']), scores: sc(4, 5, 4, 5, 4) }, [offer('Amazon.fr', 179, 0)])
  const ear = need(protection, { label: 'Casque antibruit', role: 'essential' })
  prod(ear, { name: 'Optime I', brand: '3M Peltor', category: 'Protection', targetPriceEur: 25, powerSource: 'none', scores: sc(4, 4, 4, 5, 5) }, [offer('Amazon.fr', 23.9, 0)], 'selected')
  const glasses = need(protection, { label: 'Lunettes de protection', role: 'essential' })
  prod(glasses, { name: 'Lunettes de protection', brand: '—', category: 'Protection' }, [], 'owned')
  need(protection, { label: 'Masques FFP2', role: 'consumable', quantity: 1, notes: 'Poussière de MDF et de stratifié.' })

  return projectId
}

export async function seedIfEmpty(store: Store<Db>) {
  const db = await store.read()
  if (db.projects.length) return
  await store.update((d) => void seedDemo(d))
  console.log('Projet de démonstration créé')
}
