import { useEffect, useState } from 'react'
import { NEED_ROLE_LABELS, PRIORITY_LABELS } from '@atelier/shared'
import { useProjectContext } from '../../components/ProjectLayout'
import { Button, ErrorNote, Icon } from '../../components/ui'
import { streamAgent } from '../../lib/api'
import { euro0 } from '../../lib/format'
import { useHealth, useStoreProject } from '../../lib/queries'

/**
 * Assistant facultatif : propose un découpage en postes et besoins à partir du besoin global.
 * Rien n'est ajouté sans validation ; aucun produit ni prix n'est cherché en ligne.
 */
export function AssistantPanel() {
  const { project: p, command } = useProjectContext()
  const health = useHealth()
  const store = useStoreProject()
  const [instruction, setInstruction] = useState('')
  const [running, setRunning] = useState(false)
  const [log, setLog] = useState<string[]>([])
  const [error, setError] = useState<string | null>(null)
  const [picked, setPicked] = useState<string[]>([])

  useEffect(() => setPicked(p.proposal?.packages.map((x) => x.key) ?? []), [p.proposal?.generatedAt]) // eslint-disable-line react-hooks/exhaustive-deps

  if (!health.data?.ai && !p.proposal) return null

  const run = async () => {
    setRunning(true)
    setLog([])
    setError(null)
    try {
      await streamAgent(`/projects/${p.id}/proposal`, { instruction: instruction.trim() || undefined }, (e) => {
        if (e.type === 'status') setLog((l) => [...l, e.text])
        if (e.type === 'error') setError(e.message)
        if (e.type === 'done') store(e.project)
      })
    } catch (err) {
      setError((err as Error).message)
    } finally {
      setRunning(false)
    }
  }

  const proposal = p.proposal
  return (
    <section className="card assistant">
      <div className="card-head">
        <h2>
          <Icon name="spark" size={16} /> Assistant de découpage
        </h2>
        {proposal && (
          <Button size="sm" variant="ghost" onClick={() => command.run((api) => api.discardProposal())}>
            Écarter la proposition
          </Button>
        )}
      </div>
      {!proposal && (
        <>
          <p className="muted small">Propose des postes et des besoins à partir de votre besoin global, en tenant compte du budget et de ce que vous possédez. Vous choisissez ce que vous gardez.</p>
          <div className="row">
            <input className="grow" value={instruction} onChange={(e) => setInstruction(e.target.value)} placeholder="Consigne facultative : « ajoute un poste finition », « reste sous 1 500 € »…" />
            <Button variant="primary" icon="spark" disabled={running} onClick={run}>
              {running ? 'Réflexion…' : 'Proposer des postes'}
            </Button>
          </div>
          {running && log.length > 0 && <p className="small muted">{log[log.length - 1]}</p>}
        </>
      )}
      {error && <ErrorNote message={error} />}
      {proposal && (
        <>
          <p className="small">{proposal.summary}</p>
          <ul className="proposal">
            {proposal.packages.map((pp) => (
              <li key={pp.key}>
                <label className="check">
                  <input type="checkbox" checked={picked.includes(pp.key)} onChange={(e) => setPicked((k) => (e.target.checked ? [...k, pp.key] : k.filter((x) => x !== pp.key)))} />
                  <span>
                    <b>{pp.name}</b>
                    {pp.existing && <em className="muted"> · complète le poste existant</em>}
                    <span className="muted small">
                      {' '}
                      · {euro0(pp.budgetEur)} · priorité {PRIORITY_LABELS[pp.priority].toLowerCase()}
                    </span>
                    <small className="muted">{pp.goal}</small>
                    <small>{pp.needs.map((n) => `${n.label}${n.quantity > 1 ? ` ×${n.quantity}` : ''} (${NEED_ROLE_LABELS[n.role].toLowerCase()})`).join(' · ')}</small>
                  </span>
                </label>
              </li>
            ))}
          </ul>
          <div className="row">
            <span className="spacer" />
            <Button variant="primary" icon="check" disabled={!picked.length || command.pending} onClick={() => command.run((api) => api.applyProposal(picked), 'Postes ajoutés')}>
              Ajouter {picked.length} poste{picked.length > 1 ? 's' : ''}
            </Button>
          </div>
        </>
      )}
    </section>
  )
}
