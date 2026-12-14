import { useState } from 'react'
import { Link } from 'react-router-dom'
import type { PackageView } from '@atelier/shared'
import { PackageStateBadge, PriorityBadge } from '../../components/bits'
import { useProjectContext } from '../../components/ProjectLayout'
import { Button, EmptyState, Field, Icon, IconButton, Meter } from '../../components/ui'
import { hueAt, iconFor } from '../../lib/look'
import { euro0, plural } from '../../lib/format'
import { links } from '../../lib/links'
import { AssistantPanel } from './AssistantPanel'
import { DeletePackageDialog, MergeDialog, PackageDialog } from './PackageDialogs'

type Dialog = { kind: 'edit'; pkg: PackageView | null } | { kind: 'merge'; pkg: PackageView } | { kind: 'delete'; pkg: PackageView } | null

/** Niveau 2 : les postes d'équipement — ajout, édition, fusion, ordre, dépendances. */
export function PackagesPage() {
  const { project: p, command } = useProjectContext()
  const [dialog, setDialog] = useState<Dialog>(null)

  const move = (index: number, delta: number) => {
    const ids = p.packages.map((x) => x.id)
    const [id] = ids.splice(index, 1)
    ids.splice(index + delta, 0, id!)
    void command.run((api) => api.reorderPackages(ids))
  }

  return (
    <div className="packages">
      <div className="page-head">
        <div>
          <span className="eyebrow">Niveau 2</span>
          <h2>Postes d’équipement</h2>
          <p className="muted">Une famille d’usage par poste. Un besoin peut être partagé entre plusieurs postes : il n’est compté qu’une fois.</p>
        </div>
        <Button variant="primary" icon="plus" onClick={() => setDialog({ kind: 'edit', pkg: null })}>
          Nouveau poste
        </Button>
      </div>

      <AssistantPanel />

      {!p.packages.length ? (
        <EmptyState icon="layers" title="Aucun poste">
          Découpez le besoin en familles d’usage : perçage, découpe, mesure…
        </EmptyState>
      ) : (
        <ol className="package-list">
          {p.packages.map((pkg, i) => {
            const needs = p.needs.filter((n) => n.packageIds.includes(pkg.id))
            const deps = pkg.dependsOn.map((id) => p.packages.find((x) => x.id === id)?.name).filter(Boolean)
            const over = pkg.committedEur > pkg.budgetEur
            return (
              <li key={pkg.id} className="card package-card">
                <div className="package-order">
                  <IconButton icon="up" label="Monter" disabled={i === 0 || command.pending} onClick={() => move(i, -1)} />
                  <span className="mono muted">{i + 1}</span>
                  <IconButton icon="down" label="Descendre" disabled={i === p.packages.length - 1 || command.pending} onClick={() => move(i, 1)} />
                </div>
                <div className="package-main">
                  <div className="row">
                    <span className={`tile-icon sm hue-${hueAt(i)}`}>
                      <Icon name={iconFor(pkg.name)} size={18} />
                    </span>
                    <Link to={links.pkg(p.id, pkg.id)} className="package-name">
                      {pkg.name}
                    </Link>
                    <PackageStateBadge state={pkg.state} />
                    <PriorityBadge priority={pkg.priority} />
                  </div>
                  {pkg.goal && <p className="muted small">{pkg.goal}</p>}
                  <div className="need-chips">
                    {needs.map((n) => (
                      <Link key={n.id} to={links.pkg(p.id, pkg.id, n.id)} className={`need-chip ${n.chosenProductId ? 'done' : ''} ${n.packageIds[0] !== pkg.id ? 'shared' : ''}`} title={n.packageIds[0] !== pkg.id ? 'Partagé : porté par un autre poste' : undefined}>
                        {n.label}
                        {n.quantity > 1 && ` ×${n.quantity}`}
                      </Link>
                    ))}
                  </div>
                  {deps.length > 0 && <p className="small muted">S’appuie sur : {deps.join(', ')}</p>}
                </div>
                <div className="package-figures">
                  <div className="row">
                    <b className={`mono ${over ? 'tone-text-warn' : ''}`}>{euro0(pkg.committedEur)}</b>
                    <span className="muted small">/ {euro0(pkg.budgetEur)}</span>
                  </div>
                  <Meter value={pkg.committedEur} max={Math.max(pkg.budgetEur, pkg.committedEur, 1)} mark={pkg.budgetEur} tone={over ? 'warn' : 'accent'} />
                  <span className="small muted">
                    {pkg.essentialCount ? `${pkg.essentialCovered}/${plural(pkg.essentialCount, 'indispensable')} couvert${pkg.essentialCovered > 1 ? 's' : ''}` : 'Aucun indispensable'}
                  </span>
                </div>
                <div className="package-actions">
                  <IconButton icon="edit" label="Modifier" onClick={() => setDialog({ kind: 'edit', pkg })} />
                  <IconButton icon="merge" label="Fusionner" disabled={p.packages.length < 2} onClick={() => setDialog({ kind: 'merge', pkg })} />
                  <IconButton icon="trash" label="Supprimer" onClick={() => setDialog({ kind: 'delete', pkg })} />
                </div>
              </li>
            )
          })}
        </ol>
      )}

      {p.packages.length > 1 && <Dependencies />}

      {dialog?.kind === 'edit' && <PackageDialog pkg={dialog.pkg} onClose={() => setDialog(null)} />}
      {dialog?.kind === 'merge' && <MergeDialog pkg={dialog.pkg} onClose={() => setDialog(null)} />}
      {dialog?.kind === 'delete' && <DeletePackageDialog pkg={dialog.pkg} onClose={() => setDialog(null)} />}
    </div>
  )
}

function Dependencies() {
  const { project: p, command } = useProjectContext()
  const [from, setFrom] = useState(p.packages[0]!.id)
  const [to, setTo] = useState(p.packages[1]!.id)
  const [note, setNote] = useState('')
  const name = (id: string) => p.packages.find((x) => x.id === id)?.name ?? '—'
  const add = async () => {
    if (await command.run((api) => api.addDependency(from, to, note.trim()), 'Dépendance ajoutée')) setNote('')
  }
  return (
    <section className="card">
      <div className="card-head">
        <h2>Dépendances et ressources partagées</h2>
      </div>
      <p className="muted small">Un poste qui s’appuie sur un autre (plateforme de batteries commune, mesure avant découpe…). Pour partager un équipement, ouvrez le besoin et cochez les postes qui l’utilisent.</p>
      {p.dependencies.length > 0 && (
        <ul className="deps">
          {p.dependencies.map((d) => (
            <li key={d.id}>
              <b>{name(d.fromPackageId)}</b> <span className="muted">s’appuie sur</span> <b>{name(d.toPackageId)}</b>
              {d.note && <span className="muted small"> — {d.note}</span>}
              <IconButton icon="close" label="Retirer" onClick={() => command.run((api) => api.removeDependency(d.id))} />
            </li>
          ))}
        </ul>
      )}
      <div className="dep-form">
        <Field label="Le poste">
          <select value={from} onChange={(e) => setFrom(e.target.value)}>
            {p.packages.map((x) => (
              <option key={x.id} value={x.id}>
                {x.name}
              </option>
            ))}
          </select>
        </Field>
        <Field label="s’appuie sur">
          <select value={to} onChange={(e) => setTo(e.target.value)}>
            {p.packages.map((x) => (
              <option key={x.id} value={x.id}>
                {x.name}
              </option>
            ))}
          </select>
        </Field>
        <Field label="Pourquoi">
          <input value={note} onChange={(e) => setNote(e.target.value)} placeholder="Batteries partagées…" />
        </Field>
        <Button icon="link" disabled={from === to || command.pending} onClick={add}>
          Lier
        </Button>
      </div>
    </section>
  )
}
