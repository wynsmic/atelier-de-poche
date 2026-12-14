import { useEffect, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { QUALITY_LABELS, type QualityLevel, type Requirement } from '@atelier/shared'
import { useProjectContext } from '../../components/ProjectLayout'
import { Button, ChipsInput, Field, Modal, NumberInput } from '../../components/ui'
import { api } from '../../lib/api'
import { useToast } from '../../lib/toast'
import { useQueryClient } from '@tanstack/react-query'
import { keys } from '../../lib/queries'

/** Niveau 1 : le besoin global, éditable à tout moment. */
export function RequirementPage() {
  const { project, command } = useProjectContext()
  const [name, setName] = useState(project.name)
  const [req, setReq] = useState<Requirement>(project.requirement)
  const [confirmDelete, setConfirmDelete] = useState(false)
  const navigate = useNavigate()
  const qc = useQueryClient()
  const toast = useToast()

  // Si la vue serveur change (autre onglet, autre écran), on repart d'elle.
  useEffect(() => {
    setName(project.name)
    setReq(project.requirement)
  }, [project.id, project.updatedAt]) // eslint-disable-line react-hooks/exhaustive-deps

  const dirty = name !== project.name || JSON.stringify(req) !== JSON.stringify(project.requirement)
  const set = <K extends keyof Requirement>(k: K, v: Requirement[K]) => setReq((r) => ({ ...r, [k]: v }))

  const save = () => command.run(() => api.projects.patch(project.id, { name: name.trim(), requirement: req }), 'Besoin enregistré')

  const remove = async () => {
    await api.projects.remove(project.id)
    qc.removeQueries({ queryKey: keys.project(project.id) })
    await qc.invalidateQueries({ queryKey: keys.projects })
    toast('Projet supprimé')
    navigate('/')
  }

  return (
    <div className="requirement">
      <div className="page-head">
        <div>
          <span className="eyebrow">Niveau 1</span>
          <h2>Le besoin global</h2>
          <p className="muted">Ce que vous voulez réaliser, avec quel budget et quelles exigences. Tout le reste en découle.</p>
        </div>
        <div className="row">
          <Button variant="ghost" disabled={!dirty} onClick={() => (setName(project.name), setReq(project.requirement))}>
            Annuler
          </Button>
          <Button variant="primary" icon="check" disabled={!dirty || !name.trim() || command.pending} onClick={save}>
            Enregistrer
          </Button>
        </div>
      </div>

      <section className="card form-grid">
        <Field label="Nom du projet" span={2}>
          <input value={name} onChange={(e) => setName(e.target.value)} />
        </Field>
        <Field label="Description du besoin" span={2}>
          <textarea rows={4} value={req.description} onChange={(e) => set('description', e.target.value)} />
        </Field>
        <Field label="Budget global" hint="TTC, livraison comprise">
          <NumberInput value={req.budgetEur} onChange={(n) => set('budgetEur', n ?? 0)} suffix="€" />
        </Field>
        <Field label="Niveau de qualité recherché" hint="Pondère les critères d’arbitrage et le poids du prix">
          <div className="segmented">
            {(Object.keys(QUALITY_LABELS) as QualityLevel[]).map((q) => (
              <button key={q} type="button" className={req.qualityLevel === q ? 'on' : ''} onClick={() => set('qualityLevel', q)}>
                {QUALITY_LABELS[q]}
              </button>
            ))}
          </div>
        </Field>
        <Field label="Objectifs" span={2}>
          <ChipsInput value={req.objectives} onChange={(v) => set('objectives', v)} placeholder="Ajouter un objectif puis Entrée" />
        </Field>
        <Field label="Contraintes" span={2}>
          <ChipsInput value={req.constraints} onChange={(v) => set('constraints', v)} placeholder="Ex. limiter les plateformes de batteries" />
        </Field>
        <Field label="Marques préférées" hint="Signalées dans les recommandations">
          <ChipsInput value={req.brandPreferences} onChange={(v) => set('brandPreferences', v)} placeholder="Ex. Bosch Professional" />
        </Field>
        <Field label="Échéance">
          <input type="date" value={req.deadline ?? ''} onChange={(e) => set('deadline', e.target.value || null)} />
        </Field>
        <Field label="Déjà possédé" hint="Les équipements suivis se déclarent « déjà possédé » dans chaque besoin." span={2}>
          <textarea rows={2} value={req.alreadyOwned} onChange={(e) => set('alreadyOwned', e.target.value)} />
        </Field>
        <Field label="Pays de livraison" hint="Code ISO : une offre étrangère n’est comptée que si elle livre ce pays.">
          <input value={req.country} maxLength={2} onChange={(e) => set('country', e.target.value.toUpperCase())} />
        </Field>
      </section>

      <div className="danger-zone">
        <Button variant="danger" icon="trash" size="sm" onClick={() => setConfirmDelete(true)}>
          Supprimer le projet
        </Button>
      </div>

      {confirmDelete && (
        <Modal
          title="Supprimer le projet ?"
          onClose={() => setConfirmDelete(false)}
          footer={
            <>
              <Button variant="ghost" onClick={() => setConfirmDelete(false)}>
                Annuler
              </Button>
              <Button variant="danger" onClick={remove}>
                Supprimer définitivement
              </Button>
            </>
          }
        >
          <p>
            « {project.name} », ses {project.packages.length} postes, ses produits, offres et achats seront supprimés.
          </p>
        </Modal>
      )}
    </div>
  )
}
