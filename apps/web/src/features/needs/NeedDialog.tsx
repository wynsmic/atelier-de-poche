import { useState } from 'react'
import { NEED_ROLE_LABELS, type Id, type Need, type NeedInput, type NeedRole } from '@atelier/shared'
import { useProjectContext } from '../../components/ProjectLayout'
import { Button, Field, Modal, NumberInput } from '../../components/ui'

/** Création / édition d'un besoin, y compris son partage entre postes (mutualisation). */
export function NeedDialog({ need, packageId, onClose }: { need: Need | null; packageId: Id; onClose: () => void }) {
  const { project: p, command } = useProjectContext()
  const [v, setV] = useState<NeedInput>(
    need
      ? { label: need.label, role: need.role, quantity: need.quantity, notes: need.notes, parentNeedId: need.parentNeedId, mandatory: need.mandatory }
      : { label: '', role: 'essential', quantity: 1, notes: '', parentNeedId: null, mandatory: false },
  )
  const [primary, setPrimary] = useState<Id>(need?.packageIds[0] ?? packageId)
  const [shared, setShared] = useState<Id[]>(need?.packageIds.slice(1) ?? [])
  const set = <K extends keyof NeedInput>(k: K, x: NeedInput[K]) => setV((o) => ({ ...o, [k]: x }))
  const parents = p.needs.filter((n) => n.id !== need?.id && !n.parentNeedId)

  const save = async () => {
    const packageIds = [primary, ...shared.filter((id) => id !== primary)]
    const ok = await command.run(
      (api) => (need ? api.patchNeed(need.id, { ...v, packageIds }) : api.createNeed(primary, v).then((view) => (shared.length ? api.patchNeed(view.needs[view.needs.length - 1]!.id, { packageIds }) : view))),
      need ? 'Besoin modifié' : 'Besoin ajouté',
    )
    if (ok) onClose()
  }

  return (
    <Modal
      title={need ? 'Modifier le besoin' : 'Nouveau besoin'}
      onClose={onClose}
      footer={
        <>
          <Button variant="ghost" onClick={onClose}>
            Annuler
          </Button>
          <Button variant="primary" disabled={!v.label.trim() || command.pending} onClick={save}>
            Enregistrer
          </Button>
        </>
      }
    >
      <div className="form-grid">
        <Field label="Besoin" span={2} hint="Ce qu’il faut, pas encore un produit précis.">
          <input autoFocus value={v.label} onChange={(e) => set('label', e.target.value)} placeholder="Scie plongeante, serre-joints 300 mm…" />
        </Field>
        <Field label="Rôle">
          <select value={v.role} onChange={(e) => set('role', e.target.value as NeedRole)}>
            {(Object.keys(NEED_ROLE_LABELS) as NeedRole[]).map((r) => (
              <option key={r} value={r}>
                {NEED_ROLE_LABELS[r]}
              </option>
            ))}
          </select>
        </Field>
        <Field label="Quantité">
          <NumberInput value={v.quantity} onChange={(n) => set('quantity', Math.max(1, Math.round(n ?? 1)))} />
        </Field>
        {(v.role === 'accessory' || v.role === 'consumable') && (
          <>
            <Field label="Complète le besoin">
              <select value={v.parentNeedId ?? ''} onChange={(e) => set('parentNeedId', e.target.value || null)}>
                <option value="">—</option>
                {parents.map((n) => (
                  <option key={n.id} value={n.id}>
                    {n.label}
                  </option>
                ))}
              </select>
            </Field>
            <label className="check align-end">
              <input type="checkbox" checked={v.mandatory} onChange={(e) => set('mandatory', e.target.checked)} />
              <span>Requis dès que ce besoin est retenu</span>
            </label>
          </>
        )}
        <Field label="Notes" span={2}>
          <textarea rows={2} value={v.notes} onChange={(e) => set('notes', e.target.value)} placeholder="Critère clé, usage, pourquoi optionnel…" />
        </Field>
        <Field label="Poste principal" hint="Porte le coût dans le budget.">
          <select value={primary} onChange={(e) => setPrimary(e.target.value)}>
            {p.packages.map((x) => (
              <option key={x.id} value={x.id}>
                {x.name}
              </option>
            ))}
          </select>
        </Field>
        <div className="field span-2">
          <span className="field-label">Aussi utilisé par</span>
          <div className="check-grid">
            {p.packages
              .filter((x) => x.id !== primary)
              .map((x) => (
                <label key={x.id} className="check">
                  <input type="checkbox" checked={shared.includes(x.id)} onChange={(e) => setShared((s) => (e.target.checked ? [...s, x.id] : s.filter((id) => id !== x.id)))} />
                  <span>{x.name}</span>
                </label>
              ))}
          </div>
          <span className="field-hint">Un équipement partagé n’est acheté et compté qu’une fois.</span>
        </div>
      </div>
    </Modal>
  )
}
