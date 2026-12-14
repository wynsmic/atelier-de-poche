import { useState } from 'react'
import { useQueryClient } from '@tanstack/react-query'
import { api } from '../lib/api'
import { keys } from '../lib/queries'
import { useToast } from '../lib/toast'
import { Button, Field, Modal, NumberInput } from './ui'

/** Création rapide : un nom, un budget, une phrase. Le reste du besoin se complète ensuite. */
export function NewProjectDialog({ onClose, onCreated }: { onClose: () => void; onCreated: (id: string) => void }) {
  const [name, setName] = useState('')
  const [budget, setBudget] = useState<number | null>(null)
  const [description, setDescription] = useState('')
  const [busy, setBusy] = useState(false)
  const qc = useQueryClient()
  const toast = useToast()

  const submit = async () => {
    setBusy(true)
    try {
      const view = await api.projects.create({
        name: name.trim(),
        requirement: {
          description: description.trim(),
          objectives: [],
          budgetEur: budget ?? 0,
          constraints: [],
          brandPreferences: [],
          qualityLevel: 'balanced',
          alreadyOwned: '',
          deadline: null,
          country: 'FR',
        },
      })
      qc.setQueryData(keys.project(view.id), view)
      await qc.invalidateQueries({ queryKey: keys.projects })
      toast('Projet créé')
      onClose()
      onCreated(view.id)
    } catch (e) {
      toast((e as Error).message, 'bad')
    } finally {
      setBusy(false)
    }
  }

  return (
    <Modal
      title="Nouveau projet"
      onClose={onClose}
      footer={
        <>
          <Button variant="ghost" onClick={onClose}>
            Annuler
          </Button>
          <Button variant="primary" disabled={!name.trim() || busy} onClick={submit}>
            Créer le projet
          </Button>
        </>
      }
    >
      <div className="form-grid">
        <Field label="Nom du projet" span={2}>
          <input autoFocus value={name} onChange={(e) => setName(e.target.value)} placeholder="Atelier du garage, rénovation salle de bain…" />
        </Field>
        <Field label="Budget global">
          <NumberInput value={budget} onChange={setBudget} nullable suffix="€" />
        </Field>
        <Field label="Le besoin en une phrase" span={2}>
          <textarea rows={3} value={description} onChange={(e) => setDescription(e.target.value)} placeholder="Ce que vous voulez réaliser, et comment." />
        </Field>
      </div>
    </Modal>
  )
}
