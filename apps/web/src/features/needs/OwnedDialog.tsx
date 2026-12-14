import { useState } from 'react'
import type { Id, Need } from '@atelier/shared'
import { useProjectContext } from '../../components/ProjectLayout'
import { Button, Field, Modal } from '../../components/ui'
import { ProductThumb } from '../products/NewVsUsed'

/** « Je l'ai déjà » : l'un des produits envisagés, ou autre chose qu'on décrit en deux mots. */
export function OwnedDialog({ need, onClose }: { need: Need; onClose: () => void }) {
  const { command } = useProjectContext()
  const candidates = need.products.filter((x) => x.status !== 'bought' && x.status !== 'owned')
  const [choice, setChoice] = useState<Id | 'other'>(candidates[0]?.id ?? 'other')
  const [name, setName] = useState('')
  const [brand, setBrand] = useState('')
  const [reference, setReference] = useState('')

  const save = async () => {
    const input = choice === 'other' ? { productId: null, name, brand, reference } : { productId: choice }
    if (await command.run((api) => api.declareOwned(need.id, input), `${need.label} : déjà possédé`)) onClose()
  }

  return (
    <Modal
      title={`Tu as déjà : ${need.label} ?`}
      onClose={onClose}
      footer={
        <>
          <Button variant="ghost" onClick={onClose}>
            Annuler
          </Button>
          <Button variant="primary" disabled={command.pending} onClick={save}>
            C’est noté
          </Button>
        </>
      }
    >
      <p className="muted small">Le besoin est couvert sans rien dépenser et sort de la liste de courses.</p>
      <div className="owned-choices">
        {candidates.map((x) => (
          <label key={x.id} className={`owned-choice ${choice === x.id ? 'on' : ''}`}>
            <input type="radio" name="owned" checked={choice === x.id} onChange={() => setChoice(x.id)} />
            <ProductThumb product={x} size={36} />
            <span>
              <b>{x.name}</b>
              <small className="muted block">{x.brand}</small>
            </span>
          </label>
        ))}
        <label className={`owned-choice ${choice === 'other' ? 'on' : ''}`}>
          <input type="radio" name="owned" checked={choice === 'other'} onChange={() => setChoice('other')} />
          <span>
            <b>Autre chose</b>
            <small className="muted block">Un autre modèle, de la récup, un prêt…</small>
          </span>
        </label>
      </div>
      {choice === 'other' && (
        <div className="form-grid cols-3">
          <Field label="Quoi" hint="Facultatif">
            <input autoFocus value={name} onChange={(e) => setName(e.target.value)} placeholder={need.label} />
          </Field>
          <Field label="Marque">
            <input value={brand} onChange={(e) => setBrand(e.target.value)} />
          </Field>
          <Field label="Référence">
            <input value={reference} onChange={(e) => setReference(e.target.value)} />
          </Field>
        </div>
      )}
    </Modal>
  )
}
