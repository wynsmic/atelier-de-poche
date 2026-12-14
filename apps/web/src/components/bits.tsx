import { Link } from 'react-router-dom'
import {
  NEED_ROLE_LABELS,
  PACKAGE_STATE_LABELS,
  PRIORITY_LABELS,
  PRODUCT_STATUS_LABELS,
  type Insight,
  type NeedRole,
  type PackageState,
  type Priority,
  type ProductStatus,
  type ProjectView,
} from '@atelier/shared'
import { linkForInsight } from '../lib/links'
import { Badge, Icon, type IconName, type Tone } from './ui'

/** Petits composants métier partagés entre les écrans (affichage seulement). */

const STATE_TONE: Record<PackageState, Tone> = { empty: 'neutral', researching: 'warn', decided: 'info', purchased: 'ok' }
export const PackageStateBadge = ({ state }: { state: PackageState }) => <Badge tone={STATE_TONE[state]}>{PACKAGE_STATE_LABELS[state]}</Badge>

const PRIORITY_TONE: Record<Priority, Tone> = { high: 'accent', medium: 'neutral', low: 'neutral' }
export const PriorityBadge = ({ priority }: { priority: Priority }) => (
  <Badge tone={PRIORITY_TONE[priority]}>Priorité {PRIORITY_LABELS[priority].toLowerCase()}</Badge>
)

const STATUS_TONE: Record<ProductStatus, Tone> = { candidate: 'neutral', selected: 'accent', bought: 'ok', dropped: 'neutral', owned: 'ok' }
export const StatusBadge = ({ status }: { status: ProductStatus }) => <Badge tone={STATUS_TONE[status]}>{PRODUCT_STATUS_LABELS[status]}</Badge>

const ROLE_TONE: Record<NeedRole, Tone> = { essential: 'accent', optional: 'neutral', accessory: 'info', consumable: 'neutral' }
export const RoleBadge = ({ role, mandatory }: { role: NeedRole; mandatory?: boolean }) => (
  <Badge tone={ROLE_TONE[role]} title={mandatory ? 'Obligatoire si le besoin parent est retenu' : undefined}>
    {NEED_ROLE_LABELS[role]}
    {mandatory && role !== 'essential' ? ' · requis' : ''}
  </Badge>
)

const INSIGHT_ICON: Record<Insight['tone'], IconName> = { bad: 'alert', warn: 'alert', info: 'info', ok: 'ok' }

/** Alertes et opportunités calculées par le serveur, chacune menant à l'endroit où agir. */
export function InsightList({ project, insights, empty }: { project: ProjectView; insights: Insight[]; empty?: string }) {
  if (!insights.length) return empty ? <p className="muted small">{empty}</p> : null
  return (
    <ul className="insights">
      {insights.map((i) => {
        const to = linkForInsight(project, i)
        const body = (
          <>
            <span className={`insight-icon tone-text-${i.tone}`}>
              <Icon name={INSIGHT_ICON[i.tone]} size={16} />
            </span>
            <span>
              <b>{i.title}</b>
              <small>{i.detail}</small>
            </span>
          </>
        )
        return (
          <li key={i.id} className={`insight insight-${i.tone}`}>
            {to ? (
              <Link to={to} className="insight-body">
                {body}
              </Link>
            ) : (
              <div className="insight-body">{body}</div>
            )}
          </li>
        )
      })}
    </ul>
  )
}
