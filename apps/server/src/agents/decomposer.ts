import { NEED_ROLE_LABELS, PRIORITY_LABELS, QUALITY_LABELS, type Proposal, type ProjectView } from '@atelier/shared'
import { z } from 'zod'
import { llm } from '../ai/provider'

/**
 * Assistant « chef de projet équipement » : découpe le besoin global en postes et en besoins.
 * Il ne cherche aucun produit ni prix en ligne (périmètre du MVP) ; il propose, l'utilisateur retient.
 */

const SYSTEM = `Tu es un chef de projet équipement expérimenté (outillage, menuiserie, aménagement).
Tu aides un particulier exigeant à transformer un besoin global en postes d'équipement cohérents.

Règles :
- Un poste = une famille d'usage (ex. « Perçage et vissage », « Découpe », « Mesure et précision »), 4 à 8 postes en tout.
- Chaque poste liste ses besoins (ce qu'il faut, pas encore un produit précis) avec un rôle : essential (indispensable), optional, accessory, consumable.
- Respecte le budget : la somme des enveloppes ne dépasse pas le budget global ; priorité haute uniquement pour ce qui bloque le projet.
- Ne propose pas ce que l'utilisateur possède déjà ; réutilise ses plateformes de batteries ; préfère le filaire quand le sans-fil n'apporte rien.
- Évite les achats inutiles : optionnel = vraiment optionnel, et dis pourquoi dans les notes.
- Si un poste existe déjà (même nom), tu peux le reprendre avec existing=true pour y ajouter UNIQUEMENT des besoins absents. Ne répète jamais un besoin existant, même reformulé ou précisé.
- Français, concis, concret.`

const proposalSchema = z.object({
  summary: z.string().describe('Logique du découpage en 2 phrases'),
  packages: z.array(
    z.object({
      name: z.string(),
      description: z.string(),
      goal: z.string().describe('À quoi sert ce poste dans le projet, une phrase'),
      budgetEur: z.number().describe('Enveloppe estimée en euros TTC'),
      priority: z.enum(['high', 'medium', 'low']),
      existing: z.boolean(),
      needs: z.array(
        z.object({
          label: z.string().describe('Besoin, ex. « Scie plongeante avec rail »'),
          role: z.enum(['essential', 'optional', 'accessory', 'consumable']),
          quantity: z.number().int(),
          notes: z.string().describe('Pourquoi ce besoin, critère de choix clé, une phrase'),
        }),
      ),
    }),
  ),
})

function brief(v: ProjectView, instruction?: string) {
  const r = v.requirement
  const lines = [
    `# Projet : ${v.name}`,
    `Besoin : ${r.description || 'n.c.'}`,
    `Budget global : ${r.budgetEur} € · Niveau de qualité : ${QUALITY_LABELS[r.qualityLevel]} · Pays : ${r.country}${r.deadline ? ` · Échéance : ${r.deadline}` : ''}`,
    r.objectives.length ? `Objectifs :\n${r.objectives.map((o) => `- ${o}`).join('\n')}` : '',
    r.constraints.length ? `Contraintes :\n${r.constraints.map((o) => `- ${o}`).join('\n')}` : '',
    r.brandPreferences.length ? `Marques préférées : ${r.brandPreferences.join(', ')}` : '',
    r.alreadyOwned ? `Déjà possédé : ${r.alreadyOwned}` : '',
  ]
  if (v.packages.length) {
    lines.push('# Postes existants')
    for (const p of v.packages) {
      const needs = v.needs.filter((n) => n.packageIds.includes(p.id))
      lines.push(
        `- ${p.name} (${p.budgetEur} €, priorité ${PRIORITY_LABELS[p.priority]}) : ${needs.map((n) => `${n.label} [${NEED_ROLE_LABELS[n.role]}]`).join(' ; ') || 'aucun besoin'}`,
      )
    }
  }
  const owned = v.needs.flatMap((n) => n.products.filter((p) => p.status === 'owned' || p.status === 'bought' || p.status === 'selected'))
  if (owned.length) lines.push(`# Produits déjà retenus ou possédés\n${owned.map((p) => `- ${p.brand} ${p.name}${p.platform ? ` (plateforme ${p.platform})` : ''}`).join('\n')}`)
  if (instruction) lines.push(`# Consigne de l'utilisateur\n${instruction}`)
  return lines.filter(Boolean).join('\n')
}

export async function runDecomposer(view: ProjectView, onStatus: (t: string) => void, instruction?: string): Promise<Proposal> {
  onStatus('Lecture du besoin et des postes existants…')
  const out = await llm.runStructured({
    label: 'Chef de projet',
    system: SYSTEM,
    prompt: brief(view, instruction),
    effort: 'medium',
    output: { name: 'submit_packages', description: 'Rend la proposition de postes et de besoins.', schema: proposalSchema },
    onStatus,
  })
  onStatus('Proposition prête')
  const packages = out.packages
    .map((p, i) => {
      const existing = view.packages.find((x) => norm(x.name) === norm(p.name))
      return {
        ...p,
        key: `p${i + 1}`,
        existing: !!existing,
        budgetEur: Math.max(0, Math.round(p.budgetEur)),
        needs: p.needs.filter((n) => !alreadyListed(view, n.label)).map((n) => ({ ...n, quantity: Math.max(1, n.quantity) })),
      }
    })
    .filter((p) => p.needs.length)
  return { generatedAt: new Date().toISOString(), summary: out.summary, packages }
}

const norm = (s: string) =>
  s
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-z0-9]+/g, ' ')
    .trim()

/** Le modèle reformule parfois un besoin existant (« scie sauteuse filaire pendulaire ») : on l'écarte. */
function alreadyListed(view: ProjectView, label: string) {
  const l = norm(label)
  return view.needs.some((n) => {
    const e = norm(n.label)
    return e === l || l.includes(e) || e.includes(l)
  })
}
