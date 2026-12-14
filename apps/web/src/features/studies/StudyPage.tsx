import { useState } from 'react'
import { Link, useParams } from 'react-router-dom'
import type { MerchantOffer, PriceStudyView } from '@atelier/shared'
import { Crumbs, useProjectContext } from '../../components/ProjectLayout'
import { Badge, Button, EmptyState, Icon } from '../../components/ui'
import { euro, euro0, shortDate } from '../../lib/format'
import { findProduct, links } from '../../lib/links'
import { PurchaseDialog } from '../products/PurchaseDialog'
import { UsedAdsSection } from './UsedAdsSection'

/**
 * Page de présentation d'une enquête prix : verdict, façons d'acheter, classement des offres,
 * pièges, pistes, méthode. Tout est calculé par le serveur ; ici on met en scène.
 */
export function StudyPage() {
  const { project: p, command } = useProjectContext()
  const { productId } = useParams()
  const [buying, setBuying] = useState(false)
  const study = (p.studies ?? []).find((s) => s.productId === productId)
  const found = productId ? findProduct(p, productId) : null

  if (!study || !found)
    return (
      <EmptyState icon="search" title="Pas d’enquête pour ce produit" action={<Link to={links.packages(p.id)}>Retour aux postes</Link>}>
        Les enquêtes prix sont rattachées à un produit précis.
      </EmptyState>
    )

  const { need, product } = found
  const pkg = p.packages.find((k) => k.id === need.packageIds[0])
  const canSelect = product.status === 'candidate'
  const canBuy = product.status === 'selected'

  return (
    <article className="study">
      <Crumbs
        items={[
          { label: 'Postes', to: links.packages(p.id) },
          { label: pkg?.name ?? '—', to: pkg && links.pkg(p.id, pkg.id) },
          { label: product.name, to: links.product(p.id, product.id) },
          { label: 'Enquête prix' },
        ]}
      />

      <header className="study-hero">
        <div className="study-hero-main">
          <span className="hero-tag">Enquête prix · {shortDate(study.conductedAt)}</span>
          <h1>{study.title}</h1>
          <p className="study-question">{study.question}</p>
          {study.decision && (
            <div className="study-decision">
              <span className="stamp stamp-ok">Acheté</span>
              <div>
                <span className="eyebrow">Ta décision · {shortDate(study.decision.date)}</span>
                <b>{study.decision.label}</b>
                <span>
                  <span className="mono">{euro(study.decision.paidEur)}</span> · {study.decision.merchant}
                </span>
                {study.decisionSavings && (
                  <small>
                    {study.decisionSavings.vsIdenticalEur != null && `${euro0(study.decisionSavings.vsIdenticalEur)} de moins que le même lot neuf`}
                    {study.decisionSavings.vsIdenticalEur != null && study.decisionSavings.vsPackageEur != null && ' · '}
                    {study.decisionSavings.vsPackageEur != null && `${euro0(study.decisionSavings.vsPackageEur)} de moins que le meilleur package neuf, une fois complété`}
                  </small>
                )}
                {study.decision.note && <small className="decision-note">{study.decision.note}</small>}
              </div>
            </div>
          )}
          <div className="study-verdict">
            <span className="eyebrow">{study.decision ? "Verdict de l’enquête (neuf)" : "Notre verdict"}</span>
            <b>{study.verdict.headline}</b>
            <span className="study-price mono">{euro(study.verdict.landedEur)}</span>
            <small>livré en France, frais de port compris</small>
          </div>
          <div className="row">
            {canSelect && (
              <Button variant="primary" icon="check" onClick={() => command.run((api) => api.setStatus(product.id, 'selected'), `${product.name} retenu`)}>
                Retenir ce produit
              </Button>
            )}
            {canBuy && (
              <Button variant="primary" icon="cart" onClick={() => setBuying(true)}>
                J’ai acheté
              </Button>
            )}
            {product.status === 'bought' && <span className="stamp stamp-ok">Acheté</span>}
            <Link to={links.product(p.id, product.id)} className="hero-link">
              Fiche produit et offres <Icon name="chevron" size={14} />
            </Link>
          </div>
        </div>
        <dl className="study-stats">
          <Stat label="d’économie" value={study.stats.routeSavingsEur != null ? `−${euro0(study.stats.routeSavingsEur)}` : '—'} hint="par rapport au package suivant" />
          <Stat label="façons d’acheter" value={String(study.routes.length)} hint="comparées au coût livré" />
          <Stat label="offres relevées" value={String(study.stats.offerCount)} hint={`${study.stats.accessibleCount} livrables en France`} />
        </dl>
      </header>

      <section className="study-section">
        <SectionTitle n={1} title="Pourquoi ce choix" />
        <ul className="study-reasons">
          {study.verdict.reasons.map((r) => (
            <li key={r}>
              <Icon name="ok" size={18} />
              <span>{r}</span>
            </li>
          ))}
        </ul>
      </section>

      <section className="study-section">
        <SectionTitle n={2} title={`${study.routes.length === 2 ? 'Deux' : study.routes.length === 3 ? 'Trois' : study.routes.length} façons d’acheter`} />
        <Routes study={study} />
      </section>

      <section className="study-section">
        <SectionTitle n={3} title={`Les offres du kit ${study.reference}`} />
        <Ranking study={study} />
      </section>

      <UsedAdsSection study={study} n={4} />

      <div className="study-duo">
        <section className="study-section">
          <SectionTitle n={5} title="Les pièges à éviter" />
          <div className="pitfalls">
            {study.pitfalls.map((x) => (
              <div key={x.reference} className="pitfall">
                <span className="mono pitfall-ref">{x.reference}</span>
                <b>{x.title}</b>
                <p>{x.detail}</p>
              </div>
            ))}
          </div>
        </section>
        <section className="study-section">
          <SectionTitle n={6} title="Pour payer encore moins" />
          <div className="leads">
            {study.leads.map((l) => (
              <div key={l.title} className="lead">
                <Icon name={l.estimateEur ? 'globe' : 'spark'} size={20} />
                <div>
                  <b>
                    {l.title}
                    {l.estimateEur != null && <span className="mono"> ≈ {euro0(l.estimateEur)}</span>}
                  </b>
                  <p>{l.detail}</p>
                </div>
              </div>
            ))}
          </div>
        </section>
      </div>

      <footer className="study-foot">
        <div>
          <h3>Méthode</h3>
          <p>{study.method}</p>
        </div>
        <div>
          <h3>Sources</h3>
          <ul>
            {study.sources.map((s) => (
              <li key={s.url}>
                <a href={s.url} target="_blank" rel="noreferrer">
                  {s.label} <Icon name="external" size={12} />
                </a>
              </li>
            ))}
          </ul>
        </div>
      </footer>

      {buying && <PurchaseDialog product={product} onClose={() => setBuying(false)} />}
    </article>
  )
}

const SectionTitle = ({ n, title }: { n: number; title: string }) => (
  <h2 className="study-h2">
    <span className="study-n">{n}</span>
    {title}
  </h2>
)

const Stat = ({ label, value, hint }: { label: string; value: string; hint: string }) => (
  <div>
    <dd className="mono">{value}</dd>
    <dt>
      {label}
      <small>{hint}</small>
    </dt>
  </div>
)

/** Les façons d'acheter, côte à côte, avec une barre de coût commune pour comparer d'un coup d'œil. */
function Routes({ study }: { study: PriceStudyView }) {
  const max = Math.max(1, ...study.routeTotals.map((t) => t.maxEur ?? t.minEur ?? 0))
  const order = [...study.routes].sort((a, b) => {
    const ta = study.routeTotals.find((x) => x.key === a.key)?.minEur ?? Infinity
    const tb = study.routeTotals.find((x) => x.key === b.key)?.minEur ?? Infinity
    return ta - tb
  })
  return (
    <div className={`routes routes-${order.length}`}>
      {order.map((r) => {
        const t = study.routeTotals.find((x) => x.key === r.key)!
        return (
          <div key={r.key} className={`route ${t.cheapest ? 'is-cheapest' : ''}`}>
            {t.cheapest && <span className="route-ribbon">Le moins cher</span>}
            <h3>{r.label}</h3>
            <p className="muted small">{r.description}</p>
            <ul>
              {r.items.map((i) => (
                <li key={i.label}>
                  <span>
                    {i.label}
                    <small className="mono muted">{i.reference}</small>
                    {i.note && <small className="muted">{i.note}</small>}
                  </span>
                  <b className="mono">{i.fromOffers ? 'classement ↓' : i.maxEur ? `${euro0(i.minEur)}–${euro0(i.maxEur)}` : euro(i.minEur)}</b>
                </li>
              ))}
            </ul>
            {(r.pros.length > 0 || r.cons.length > 0) && (
              <ul className="route-points">
                {r.pros.map((x) => (
                  <li key={x} className="pro">
                    <Icon name="plus" size={14} /> {x}
                  </li>
                ))}
                {r.cons.map((x) => (
                  <li key={x} className="con">
                    <Icon name="minus" size={14} /> {x}
                  </li>
                ))}
              </ul>
            )}
            <div className="route-total">
              <span className="eyebrow">{r.merchant ? `Chez ${r.merchant}` : 'Total estimé'}</span>
              <b className="mono">
                {euro(t.minEur)}
                {t.maxEur != null && <span className="muted"> – {euro0(t.maxEur)}</span>}
              </b>
              <span className="route-bar" aria-hidden="true">
                <i style={{ left: 0, width: `${((t.minEur ?? 0) / max) * 100}%` }} />
                {t.maxEur != null && <em style={{ left: `${((t.minEur ?? 0) / max) * 100}%`, width: `${((t.maxEur - (t.minEur ?? 0)) / max) * 100}%` }} />}
              </span>
            </div>
          </div>
        )
      })}
    </div>
  )
}

/**
 * Classement horizontal : une barre par offre, découpée en prix du produit + frais de port.
 * Axe commun commençant à 0 ; la médiane est repérée ; une offre non comptée est hachurée et étiquetée.
 */
function Ranking({ study }: { study: PriceStudyView }) {
  const [hover, setHover] = useState<string | null>(null)
  const max = Math.max(...study.ranking.map((o) => o.landedEur)) * 1.04
  const pctOf = (n: number) => `${(n / max) * 100}%`
  const tip = (o: MerchantOffer) =>
    `${o.merchant} (${o.country}) : produit ${euro(o.priceEur)} + port ${euro(o.shippingEur + o.feesEur)} = ${euro(o.landedEur)}${o.accessible ? '' : ' · non comptée'}`

  return (
    <div className="ranking card">
      <div className="ranking-legend" aria-hidden="true">
        <span>
          <i className="sw sw-price" /> Prix du produit
        </span>
        <span>
          <i className="sw sw-ship" /> Livraison et frais
        </span>
        <span>
          <i className="sw sw-blocked" /> Livraison en France non vérifiée
        </span>
        {study.stats.medianEur != null && (
          <span>
            <i className="sw sw-median" /> Médiane {euro0(study.stats.medianEur)}
          </span>
        )}
      </div>
      <ol className="ranking-list">
        {study.ranking.map((o, i) => {
          const extra = o.shippingEur + o.feesEur
          return (
            <li
              key={o.id}
              className={`${o.isBest ? 'is-best' : ''} ${o.accessible ? '' : 'is-blocked'} ${hover === o.id ? 'is-hover' : ''}`}
              onMouseEnter={() => setHover(o.id)}
              onMouseLeave={() => setHover(null)}
              title={tip(o)}
            >
              <span className="rank mono">{o.accessible ? i + 1 : '—'}</span>
              <span className="who">
                {o.url ? (
                  <a href={o.url} target="_blank" rel="noreferrer">
                    {o.merchant}
                  </a>
                ) : (
                  o.merchant
                )}
                {o.country !== 'FR' && <Badge tone="info">{o.country}</Badge>}
                {o.isBest && <Badge tone="ok">Meilleure</Badge>}
                {!o.accessible && <Badge tone="warn">Non comptée</Badge>}
              </span>
              <span className="track">
                <i className="seg-price" style={{ width: pctOf(o.priceEur) }} />
                {extra > 0 && <i className="seg-ship" style={{ width: pctOf(extra) }} />}
                {study.stats.medianEur != null && <b className="median" style={{ left: pctOf(study.stats.medianEur) }} />}
              </span>
              <span className="val mono">
                <b>{euro(o.landedEur)}</b>
                {extra > 0 && <small>dont {euro(extra)} de port</small>}
              </span>
              {hover === o.id && o.note && <span className="ranking-note">{o.note}</span>}
            </li>
          )
        })}
      </ol>
    </div>
  )
}
