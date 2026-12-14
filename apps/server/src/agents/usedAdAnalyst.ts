import type { UsedAdExtraction, UsedAdRaw } from '@atelier/shared'
import { z } from 'zod'
import { llm } from '../ai/provider'

/**
 * Analyste d'occasions : lit une annonce (texte brut lu par l'extension dans le navigateur de l'utilisateur)
 * et en extrait une composition structurée. Il ne juge pas le prix : la comparaison au neuf est calculée par le serveur.
 */

const SYSTEM = `Tu es un expert en outillage électroportatif d'occasion (Bosch Professional, Makita, DeWalt…).
On te donne une annonce Leboncoin et le produit recherché. Extrais fidèlement ce qui est vendu, sans rien inventer.

Règles :
- isTargetModel : vrai seulement si l'outil principal est exactement le modèle recherché (une GSR 18V-60, GSR 18V-55 ou GSB 18V-65 n'est PAS une GSR 18V-65).
- batteries : une ligne par capacité ; count = nombre de batteries de cette capacité ; capacityAh = null si non précisé ; type = GBA, ProCORE, autre ou inconnu. Aucune batterie mentionnée = tableau vide (machine nue).
- charger : modèle du chargeur s'il est cité (« GAL 18V-40 »), « chargeur (modèle non précisé) » s'il est fourni sans modèle, null s'il n'est pas fourni.
- delivery : « shipping » si la livraison/l'envoi est proposé ou si les attributs indiquent un envoi possible, « hand » si remise en main propre uniquement, sinon « unknown ».
- otherTools : chaque autre outil électroportatif du lot (« Perforateur GBH 18V-22 »). Les accessoires et outils à main vont dans extras.
- invoice : vrai si facture mentionnée, faux si « sans facture », null sinon.
- warnings : signaux d'alerte concrets (lot d'outils neufs à bas prix, batteries non testées, pièces manquantes, modèle ambigu, vendeur pro non déclaré…). Liste vide si rien.
- Coffrets : hasCase = vrai s'il y a au moins un coffret ; chaque coffret supplémentaire (ex. un 2e L-BOXX) va dans extras avec son modèle.
- summary : une phrase factuelle en français.`

const schema = z.object({
  isTargetModel: z.boolean(),
  model: z.string().describe('Modèle exact de l’outil principal tel que compris'),
  condition: z.string().describe('État : neuf, très bon état, bon état, usé, inconnu…'),
  batteries: z.array(z.object({ count: z.number().int(), capacityAh: z.number().nullable(), type: z.string() })),
  charger: z.string().nullable(),
  hasCase: z.boolean(),
  extras: z.array(z.string()).describe('Accessoires en plus (forets, embouts, coffret, outils à main…), hors outils électroportatifs'),
  otherTools: z.array(z.string()).describe('Autres outils électroportatifs vendus dans le même lot (perforateur, meuleuse…), avec leur modèle'),
  delivery: z.enum(['shipping', 'hand', 'unknown']),
  invoice: z.boolean().nullable(),
  ageHint: z.string().nullable().describe('Âge ou date d’achat si indiqué'),
  warnings: z.array(z.string()),
  summary: z.string(),
})

export async function analyseUsedAd(raw: UsedAdRaw, target: string, userNotes = ''): Promise<UsedAdExtraction> {
  const attributes = Object.entries(raw.attributes)
    .map(([k, v]) => `${k} : ${v}`)
    .join('\n')
  const prompt = [
    `# Produit recherché\n${target}`,
    `# Annonce\nTitre : ${raw.title}\nPrix : ${raw.price ?? 'n.c.'} €\nVendeur : ${raw.seller === 'pro' ? 'professionnel' : raw.seller === 'private' ? 'particulier' : 'n.c.'}\nLieu : ${raw.city ?? 'n.c.'} ${raw.zipcode ?? ''}`,
    `# Description\n${raw.body.slice(0, 6000)}`,
    attributes ? `# Attributs Leboncoin\n${attributes}` : '',
    userNotes.trim()
      ? `# Précisions vérifiées par l'acheteur (photos, réponse du vendeur…)\nElles sont fiables et PRIORITAIRES sur le texte de l'annonce : utilise-les pour compléter ou corriger la composition.\n${userNotes.trim()}`
      : '',
  ]
    .filter(Boolean)
    .join('\n\n')

  const out = await llm.runStructured({
    label: 'Analyste occasions',
    system: SYSTEM,
    prompt,
    effort: 'low',
    output: { name: 'submit_used_ad', description: 'Rend la composition extraite de l’annonce.', schema },
  })
  return {
    ...out,
    batteries: out.batteries.filter((b) => b.count > 0),
  }
}
