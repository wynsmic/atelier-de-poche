import { Link } from 'react-router-dom'
import { InsightList, PackageStateBadge } from '../../components/bits'
import { useProjectContext } from '../../components/ProjectLayout'
import { Icon, Ring } from '../../components/ui'
import { euro, euro0, plural } from '../../lib/format'
import { links, linkForStep } from '../../lib/links'
import { hueAt, iconFor } from '../../lib/look'

/** Vue d'ensemble : la prochaine étape en grand, les postes comme des cartes, les points d'attention. */
export function Overview() {
  const { project: p } = useProjectContext()
  const problems = p.insights.filter((i) => i.tone === 'bad' || i.tone === 'warn')
  const others = p.insights.filter((i) => i.tone === 'info' || i.tone === 'ok')

  return (
    <div className="overview">
      <Link to={linkForStep(p, p.next.target)} className="hero">
        <span className="hero-tag">Prochaine étape</span>
        <b>{p.next.label}</b>
        <span className="hero-hint">{p.next.hint}</span>
        <span className="hero-go">
          Y aller <Icon name="chevron" size={16} />
        </span>
      </Link>

      {(p.studies ?? []).length > 0 && (
        <div className="overview-studies">
          {(p.studies ?? []).map((st) => (
            <Link key={st.id} to={links.study(p.id, st.productId)} className="study-banner">
              <span className="study-banner-icon">
                <Icon name="search" size={20} />
              </span>
              <span>
                <b>Enquête prix : {st.productLabel}</b>
                <small>
                  {st.verdict.headline} · {euro(st.verdict.landedEur)} livré · {st.stats.savingsVsMedianEur ? `${euro0(st.stats.savingsVsMedianEur)} de moins que la médiane` : `${st.stats.offerCount} offres`}
                </small>
              </span>
              <span className="study-banner-go">
                Lire <Icon name="chevron" size={14} />
              </span>
            </Link>
          ))}
        </div>
      )}

      <section>
        <div className="section-head">
          <h2>Vos postes</h2>
          <span className="muted small">
            {plural(p.progress.chosenCount, 'besoin couvert', 'besoins couverts')} sur {p.progress.needCount} · {p.progress.boughtCount} acquis
          </span>
          <span className="spacer" />
          <Link to={links.packages(p.id)} className="small">
            Organiser les postes
          </Link>
        </div>
        <div className="tiles">
          {p.packages.map((pkg, i) => {
            const over = pkg.committedEur > pkg.budgetEur
            const needs = pkg.needIds.length + pkg.sharedNeedIds.length
            return (
              <Link key={pkg.id} to={links.pkg(p.id, pkg.id)} className={`tile hue-${hueAt(i)} ${pkg.state === 'purchased' ? 'is-complete' : ''}`}>
                <div className="tile-top">
                  <span className="tile-icon">
                    <Icon name={iconFor(pkg.name)} size={22} />
                  </span>
                  <Ring value={pkg.coverage} size={44} label={pkg.essentialCount ? `${pkg.essentialCovered}/${pkg.essentialCount}` : '—'} />
                </div>
                <b className="tile-name">{pkg.name}</b>
                <span className="tile-meta">
                  <PackageStateBadge state={pkg.state} />
                  <span className="muted small">{plural(needs, 'besoin')}</span>
                </span>
                <span className="tile-money">
                  <b className={`mono ${over ? 'tone-text-warn' : ''}`}>{euro0(pkg.committedEur)}</b>
                  <span className="muted small"> / {euro0(pkg.budgetEur)}</span>
                </span>
                <span className="tile-bar">
                  <i style={{ width: `${Math.min(100, (pkg.committedEur / Math.max(pkg.budgetEur, 1)) * 100)}%` }} className={over ? 'over' : ''} />
                </span>
              </Link>
            )
          })}
        </div>
      </section>

      <div className="overview-grid">
        <section className="card">
          <div className="card-head">
            <h2>Points d’attention</h2>
            <span className="count-pill">{problems.length}</span>
          </div>
          <InsightList project={p} insights={problems} empty="Rien à signaler : le projet est cohérent." />
        </section>
        <section className="card">
          <div className="card-head">
            <h2>Arbitrages et bonnes idées</h2>
            <span className="count-pill soft">{others.length}</span>
          </div>
          <InsightList project={p} insights={others} empty="Aucun arbitrage en attente." />
        </section>
      </div>

      {p.dependencies.length > 0 && (
        <section className="card">
          <div className="card-head">
            <h2>Liens entre postes</h2>
          </div>
          <ul className="deps">
            {p.dependencies.map((d) => {
              const from = p.packages.find((x) => x.id === d.fromPackageId)
              const to = p.packages.find((x) => x.id === d.toPackageId)
              return (
                <li key={d.id}>
                  <b>{from?.name}</b> <Icon name="chevron" size={12} /> <b>{to?.name}</b>
                  {d.note && <span className="muted small"> — {d.note}</span>}
                </li>
              )
            })}
          </ul>
        </section>
      )}
    </div>
  )
}
