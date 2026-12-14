import { useEffect } from 'react'
import { useQueryClient } from '@tanstack/react-query'
import { Link, NavLink, Outlet, useLocation, useNavigate, useOutletContext, useParams } from 'react-router-dom'
import type { BudgetLine, ProjectView } from '@atelier/shared'
import { euro0, pct } from '../lib/format'
import { ApiError } from '../lib/api'
import { keys, useProject, useProjectCommand } from '../lib/queries'
import { useToast } from '../lib/toast'
import { ErrorNote, Icon, Skeleton } from './ui'

export interface ProjectContext {
  project: ProjectView
  command: ReturnType<typeof useProjectCommand>
}

/** Vue du projet et commandes, partagées par tous les écrans du projet. */
export const useProjectContext = () => useOutletContext<ProjectContext>()

/** Coquille d'un projet : en-tête, budget toujours visible, entonnoir besoin → postes → courses, fil d'Ariane. */
export function ProjectLayout() {
  const { projectId } = useParams()
  const query = useProject(projectId)
  const command = useProjectCommand(projectId ?? '')
  const location = useLocation()

  const qc = useQueryClient()
  const navigate = useNavigate()
  const toast = useToast()
  const gone = query.error instanceof ApiError && query.error.status === 404
  // Lien vers un projet supprimé (ou données réinitialisées) : on rafraîchit la liste et on renvoie à l'accueil.
  useEffect(() => {
    if (!gone) return
    // On attend la liste à jour avant de rediriger, sinon l'accueil renverrait vers le projet disparu.
    void qc.refetchQueries({ queryKey: keys.projects }).then(() => {
      toast('Ce projet n’existe plus : retour à vos projets', 'info')
      navigate('/', { replace: true })
    })
  }, [gone]) // eslint-disable-line react-hooks/exhaustive-deps

  if (query.error && !gone) return <div className="page"><ErrorNote message={(query.error as Error).message} /></div>
  if (!query.data)
    return (
      <div className="page stack">
        <Skeleton h={36} w="40%" />
        <Skeleton h={64} />
        <Skeleton h={240} />
      </div>
    )
  const p = query.data
  const base = `/p/${p.id}`
  const openNeeds = p.needs.filter((n) => n.required && !n.chosenProductId).length

  const atProducts = location.pathname.includes('/produits/')
  const stops = [
    { to: `${base}/besoin`, n: 1, label: 'Besoin', sub: `${euro0(p.requirement.budgetEur)} · ${p.requirement.objectives.length} objectifs`, done: !!p.requirement.description.trim() },
    { to: `${base}/postes`, n: 2, label: 'Postes', sub: `${p.packages.length} postes · ${openNeeds ? `${openNeeds} à arbitrer` : 'tout arbitré'}`, done: p.packages.length > 0 && openNeeds === 0, force: atProducts },
    { to: `${base}/courses`, n: 3, label: 'Courses', sub: p.progress.toBuyCount ? `${p.progress.toBuyCount} à acheter` : `${p.progress.boughtCount} acquis`, done: p.progress.chosenCount > 0 && p.progress.toBuyCount === 0 && openNeeds === 0 },
  ]

  return (
    <div className="project">
      <header className="project-head">
        <div className="project-top">
          <div className="project-title">
            <NavLink end to={base} className="overview-link">
              <Icon name="overview" size={14} /> Vue d’ensemble
            </NavLink>
            <h1>{p.name}</h1>
          </div>
          <BoardingPass b={p.budget} completion={p.progress.completion} />
        </div>
        <nav className="itinerary" aria-label="Étapes du projet">
          {stops.map((s) => (
            <NavLink key={s.n} to={s.to} className={({ isActive }) => `stop ${isActive || s.force ? 'active' : ''} ${s.done ? 'done' : ''}`}>
              <span className="stop-dot">{s.done ? <Icon name="check" size={13} /> : s.n}</span>
              <span className="stop-text">
                <b>{s.label}</b>
                <small>{s.sub}</small>
              </span>
            </NavLink>
          ))}
        </nav>
      </header>

      <div className="page">
        <Outlet context={{ project: p, command } satisfies ProjectContext} />
      </div>
    </div>
  )
}

/** Le budget comme un billet : les chiffres à gauche, le talon « reste » détachable à droite. */
function BoardingPass({ b, completion }: { b: BudgetLine; completion: number }) {
  const max = Math.max(b.initialEur, b.committedEur + b.forecastEur, b.plannedEur, 1)
  const w = (n: number) => `${(Math.max(0, n) / max) * 100}%`
  const over = b.projectedRemainingEur < 0
  return (
    <div className={`pass ${over ? 'pass-over' : ''}`}>
      <div className="pass-main">
        <div className="budget-figures">
          <Figure label="Budget" value={euro0(b.initialEur)} />
          <Figure label="Enveloppes" value={euro0(b.plannedEur)} tone={b.plannedEur > b.initialEur ? 'warn' : undefined} />
          <Figure label="Retenu" value={euro0(b.committedEur)} hint={b.unknownCostCount ? `${b.unknownCostCount} sans prix` : undefined} />
          <Figure label="Dépensé" value={euro0(b.spentEur)} />
          <Figure
            label="À prévoir"
            value={euro0(b.forecastEur)}
            hint={`${b.forecastCount} besoin${b.forecastCount > 1 ? 's' : ''} à couvrir${b.forecastUnknownCount ? ` · ${b.forecastUnknownCount} sans prix` : ''}`}
          />
        </div>
        <div className="budget-bar" aria-hidden="true">
          <i className="seg-spent" style={{ width: w(b.spentEur) }} />
          <i className="seg-tospend" style={{ width: w(b.toSpendEur) }} />
          <i className="seg-forecast" style={{ width: w(b.forecastEur) }} />
          <b className="mark-budget" style={{ left: w(b.initialEur) }} title="Budget" />
          <b className="mark-planned" style={{ left: w(b.plannedEur) }} title="Enveloppes" />
        </div>
      </div>
      <div className="pass-stub">
        <span>{over ? 'Dépassement' : 'Reste'}</span>
        <b className="mono">{euro0(Math.abs(b.projectedRemainingEur))}</b>
        <small title={`Sans la prévision : ${euro0(b.remainingEur)}`}>une fois tout acheté · {pct(completion)} du projet</small>
      </div>
    </div>
  )
}

function Figure({ label, value, tone, hint, strong }: { label: string; value: string; tone?: 'ok' | 'warn' | 'bad'; hint?: string; strong?: boolean }) {
  return (
    <div className={`figure ${tone ? `tone-text-${tone}` : ''} ${strong ? 'strong' : ''}`}>
      <span>{label}</span>
      <b className="mono">{value}</b>
      {hint && <small>{hint}</small>}
    </div>
  )
}

/** Fil d'Ariane : garde le contexte en descendant dans l'entonnoir. */
export function Crumbs({ items }: { items: { label: string; to?: string }[] }) {
  return (
    <nav className="crumbs" aria-label="Fil d’Ariane">
      {items.map((it, i) => (
        <span key={i}>
          {i > 0 && <Icon name="chevron" size={12} />}
          {it.to ? <Link to={it.to}>{it.label}</Link> : <b>{it.label}</b>}
        </span>
      ))}
    </nav>
  )
}
