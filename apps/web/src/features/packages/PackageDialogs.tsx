import { useState } from 'react'
import { PRIORITY_LABELS, type PackageInput, type PackageView, type Priority } from '@atelier/shared'
import { useProjectContext } from '../../components/ProjectLayout'
import { Button, Field, Modal, NumberInput } from '../../components/ui'
import { plural } from '../../lib/format'

const EMPTY: PackageInput = { name: '', description: '', goal: '', budgetEur: 0, priority: 'medium' }

export function PackageDialog({ pkg, onClose }: { pkg: PackageView | null; onClose: () => void }) {
  const { command } = useProjectContext()
  const [v, setV] = useState<PackageInput>(pkg ? { name: pkg.name, description: pkg.description, goal: pkg.goal, budgetEur: pkg.budgetEur, priority: pkg.priority } : EMPTY)
  const set = <K extends keyof PackageInput>(k: K, x: PackageInput[K]) => setV((o) => ({ ...o, [k]: x }))
  const save = async () => {
    const ok = await command.run((api) => (pkg ? api.updatePackage(pkg.id, v) : api.createPackage(v)), pkg ? 'Poste modifié' : 'Poste ajouté')
    if (ok) onClose()
  }
  return (
    <Modal
      title={pkg ? 'Modifier le poste' : 'Nouveau poste'}
      onClose={onClose}
      footer={
        <>
          <Button variant="ghost" onClick={onClose}>
            Annuler
          </Button>
          <Button variant="primary" disabled={!v.name.trim() || command.pending} onClick={save}>
            Enregistrer
          </Button>
        </>
      }
    >
      <div className="form-grid">
        <Field label="Nom" span={2}>
          <input autoFocus value={v.name} onChange={(e) => set('name', e.target.value)} placeholder="Découpe, Ponçage et finition…" />
        </Field>
        <Field label="Objectif" span={2}>
          <input value={v.goal} onChange={(e) => set('goal', e.target.value)} placeholder="À quoi sert ce poste dans le projet" />
        </Field>
        <Field label="Description" span={2}>
          <textarea rows={2} value={v.description} onChange={(e) => set('description', e.target.value)} />
        </Field>
        <Field label="Enveloppe estimée">
          <NumberInput value={v.budgetEur} onChange={(n) => set('budgetEur', n ?? 0)} suffix="€" />
        </Field>
        <Field label="Priorité">
          <div className="segmented">
            {(Object.keys(PRIORITY_LABELS) as Priority[]).map((p) => (
              <button key={p} type="button" className={v.priority === p ? 'on' : ''} onClick={() => set('priority', p)}>
                {PRIORITY_LABELS[p]}
              </button>
            ))}
          </div>
        </Field>
      </div>
    </Modal>
  )
}

export function MergeDialog({ pkg, onClose }: { pkg: PackageView; onClose: () => void }) {
  const { project, command } = useProjectContext()
  const targets = project.packages.filter((p) => p.id !== pkg.id)
  const [into, setInto] = useState(targets[0]?.id ?? '')
  const merge = async () => {
    const ok = await command.run((api) => api.mergePackage(pkg.id, into), `« ${pkg.name} » fusionné`)
    if (ok) onClose()
  }
  return (
    <Modal
      title={`Fusionner « ${pkg.name} »`}
      onClose={onClose}
      footer={
        <>
          <Button variant="ghost" onClick={onClose}>
            Annuler
          </Button>
          <Button variant="primary" icon="merge" disabled={!into || command.pending} onClick={merge}>
            Fusionner
          </Button>
        </>
      }
    >
      <p className="muted">Ses {plural(pkg.needIds.length + pkg.sharedNeedIds.length, 'besoin')}, son enveloppe et ses dépendances rejoignent le poste choisi ; « {pkg.name} » disparaît.</p>
      <Field label="Fusionner dans">
        <select value={into} onChange={(e) => setInto(e.target.value)}>
          {targets.map((t) => (
            <option key={t.id} value={t.id}>
              {t.name}
            </option>
          ))}
        </select>
      </Field>
    </Modal>
  )
}

export function DeletePackageDialog({ pkg, onClose, onDeleted }: { pkg: PackageView; onClose: () => void; onDeleted?: () => void }) {
  const { project, command } = useProjectContext()
  const others = project.packages.filter((p) => p.id !== pkg.id)
  const [moveTo, setMoveTo] = useState<string>('')
  const own = pkg.needIds.length
  const remove = async () => {
    const ok = await command.run((api) => api.deletePackage(pkg.id, moveTo || null), `« ${pkg.name} » supprimé`)
    if (ok) {
      onClose()
      onDeleted?.()
    }
  }
  return (
    <Modal
      title={`Supprimer « ${pkg.name} » ?`}
      onClose={onClose}
      footer={
        <>
          <Button variant="ghost" onClick={onClose}>
            Annuler
          </Button>
          <Button variant="danger" disabled={command.pending} onClick={remove}>
            Supprimer
          </Button>
        </>
      }
    >
      {own > 0 ? (
        <Field label={`Ses ${plural(own, 'besoin')}`} hint="Les besoins partagés avec d’autres postes sont conservés dans tous les cas.">
          <select value={moveTo} onChange={(e) => setMoveTo(e.target.value)}>
            <option value="">Supprimer avec leurs produits, offres et achats</option>
            {others.map((o) => (
              <option key={o.id} value={o.id}>
                Déplacer vers « {o.name} »
              </option>
            ))}
          </select>
        </Field>
      ) : (
        <p className="muted">Ce poste ne porte aucun besoin propre.</p>
      )}
    </Modal>
  )
}
