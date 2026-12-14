import { useEffect, useState } from 'react'
import { useLocation, useNavigate, useParams } from 'react-router-dom'
import { NEED_ROLE_LABELS, type Need, type NeedRole } from '@atelier/shared'
import { InsightList, PackageStateBadge, PriorityBadge } from '../../components/bits'
import { Crumbs, useProjectContext } from '../../components/ProjectLayout'
import { Button, EmptyState, Icon, IconButton, Meter } from '../../components/ui'
import { hueAt, iconFor } from '../../lib/look'
import { euro0 } from '../../lib/format'
import { links } from '../../lib/links'
import { NeedCard } from '../needs/NeedCard'
import { NeedDialog } from '../needs/NeedDialog'
import { DeletePackageDialog, PackageDialog } from './PackageDialogs'

const ROLE_ORDER: NeedRole[] = ['essential', 'accessory', 'consumable', 'optional']

/** Détail d'un poste : ses besoins, leurs alternatives et le budget du poste. */
export function PackagePage() {
  const { project: p } = useProjectContext()
  const { packageId } = useParams()
  const navigate = useNavigate()
  const { hash } = useLocation()
  const [dialog, setDialog] = useState<'edit' | 'delete' | 'need' | null>(null)
  const pkg = p.packages.find((x) => x.id === packageId)

  // Arrivée depuis une alerte ou la prochaine étape : on fait défiler jusqu'au besoin visé.
  useEffect(() => {
    if (!hash) return
    const el = document.getElementById(hash.slice(1))
    if (el) {
      el.scrollIntoView({ behavior: 'smooth', block: 'start' })
      el.classList.add('flash')
      setTimeout(() => el.classList.remove('flash'), 1600)
    }
  }, [hash, packageId])

  if (!pkg)
    return (
      <EmptyState icon="layers" title="Poste introuvable" action={<Button onClick={() => navigate(links.packages(p.id))}>Retour aux postes</Button>}>
        Il a peut-être été supprimé ou fusionné.
      </EmptyState>
    )

  const own = p.needs.filter((n) => n.packageIds[0] === pkg.id)
  const shared = p.needs.filter((n) => n.packageIds.slice(1).includes(pkg.id))
  const needIds = new Set([...own, ...shared].map((n) => n.id))
  const insights = p.insights.filter((i) => i.packageId === pkg.id || (i.needId && needIds.has(i.needId)))
  const over = pkg.committedEur > pkg.budgetEur
  const groups = ROLE_ORDER.map((role) => ({ role, needs: own.filter((n) => n.role === role) })).filter((g) => g.needs.length)
  const idx = p.packages.findIndex((x) => x.id === pkg.id)

  return (
    <div className="package-page">
      <Crumbs items={[{ label: 'Postes', to: links.packages(p.id) }, { label: pkg.name }]} />

      <div className="page-head">
        <div>
          <div className="row">
            <span className={`tile-icon hue-${hueAt(idx)}`}>
              <Icon name={iconFor(pkg.name)} size={22} />
            </span>
            <h2>{pkg.name}</h2>
            <PackageStateBadge state={pkg.state} />
            <PriorityBadge priority={pkg.priority} />
          </div>
          {pkg.goal && <p>{pkg.goal}</p>}
          {pkg.description && <p className="muted small pre">{pkg.description}</p>}
          {pkg.dependsOn.length > 0 && (
            <p className="small muted">S’appuie sur : {pkg.dependsOn.map((id) => p.packages.find((x) => x.id === id)?.name).join(', ')}</p>
          )}
        </div>
        <div className="package-side">
          <div className="row">
            <b className={`mono big ${over ? 'tone-text-warn' : ''}`}>{euro0(pkg.committedEur)}</b>
            <span className="muted">/ {euro0(pkg.budgetEur)}</span>
          </div>
          <Meter value={pkg.committedEur} max={Math.max(pkg.budgetEur, pkg.committedEur, 1)} mark={pkg.budgetEur} tone={over ? 'warn' : 'accent'} />
          <span className="small muted">
            {pkg.essentialCovered}/{pkg.essentialCount} indispensables couverts · {euro0(pkg.spentEur)} dépensés
          </span>
          <div className="row">
            <IconButton icon="back" label="Poste précédent" disabled={idx <= 0} onClick={() => navigate(links.pkg(p.id, p.packages[idx - 1]!.id))} />
            <IconButton icon="chevron" label="Poste suivant" disabled={idx >= p.packages.length - 1} onClick={() => navigate(links.pkg(p.id, p.packages[idx + 1]!.id))} />
            <span className="spacer" />
            <IconButton icon="edit" label="Modifier le poste" onClick={() => setDialog('edit')} />
            <IconButton icon="trash" label="Supprimer le poste" onClick={() => setDialog('delete')} />
          </div>
        </div>
      </div>

      {insights.length > 0 && (
        <section className="card compact">
          <InsightList project={p} insights={insights} />
        </section>
      )}

      <div className="row section-bar">
        <h3>Liste de courses du poste</h3>
        <span className="spacer" />
        <Button variant="primary" icon="plus" onClick={() => setDialog('need')}>
          Ajouter un besoin
        </Button>
      </div>

      {!own.length && !shared.length && (
        <EmptyState icon="cart" title="Aucun besoin">
          Listez ce qu’il faut pour ce poste, puis comparez des produits pour chaque besoin.
        </EmptyState>
      )}

      {groups.map((g) => (
        <section key={g.role} className="need-group">
          <h4 className="eyebrow">{NEED_ROLE_LABELS[g.role]}s</h4>
          {g.needs.map((n) => (
            <NeedCard key={n.id} need={n} packageId={pkg.id} />
          ))}
        </section>
      ))}

      {shared.length > 0 && (
        <section className="need-group">
          <h4 className="eyebrow">Partagés avec d’autres postes</h4>
          {shared.map((n: Need) => (
            <NeedCard key={n.id} need={n} packageId={pkg.id} />
          ))}
        </section>
      )}

      {dialog === 'edit' && <PackageDialog pkg={pkg} onClose={() => setDialog(null)} />}
      {dialog === 'delete' && <DeletePackageDialog pkg={pkg} onClose={() => setDialog(null)} onDeleted={() => navigate(links.packages(p.id))} />}
      {dialog === 'need' && <NeedDialog need={null} packageId={pkg.id} onClose={() => setDialog(null)} />}
    </div>
  )
}
