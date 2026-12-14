import { useState } from 'react'
import { Link, useNavigate, useParams } from 'react-router-dom'
import { AVAILABILITY_LABELS, CRITERIA, CRITERIA_LABELS, POWER_LABELS, type MerchantOffer } from '@atelier/shared'
import { InsightList, RoleBadge, StatusBadge } from '../../components/bits'
import { Crumbs, useProjectContext } from '../../components/ProjectLayout'
import { Badge, Button, EmptyState, Icon, IconButton, Modal, ScoreDots, Stamp } from '../../components/ui'
import { euro, score, shortDate } from '../../lib/format'
import { findProduct, links } from '../../lib/links'
import { OfferDialog } from './OfferDialog'
import { ProductDialog } from './ProductDialog'
import { PurchaseDialog } from './PurchaseDialog'
import { NewVsUsed } from './NewVsUsed'

type Dialog = { kind: 'edit' } | { kind: 'offer'; offer: MerchantOffer | null } | { kind: 'purchase' } | { kind: 'delete' } | null

/** Niveau 3, détail : un produit, ses offres comparées (prix vs coût livré), son statut et son achat. */
export function ProductPage() {
  const { project: p, command } = useProjectContext()
  const { productId } = useParams()
  const navigate = useNavigate()
  const [dialog, setDialog] = useState<Dialog>(null)
  const found = productId ? findProduct(p, productId) : null

  if (!found)
    return (
      <EmptyState icon="box" title="Produit introuvable" action={<Button onClick={() => navigate(links.packages(p.id))}>Retour aux postes</Button>}>
        Il a peut-être été supprimé.
      </EmptyState>
    )

  const { need, product: x } = found
  const pkg = p.packages.find((k) => k.id === need.packageIds[0])
  const siblings = need.products.filter((s) => s.id !== x.id)
  const insights = p.insights.filter((i) => i.productId === x.id)
  const isRec = need.recommendation?.productId === x.id
  const study = (p.studies ?? []).find((st) => st.productId === x.id)
  const setStatus = (status: typeof x.status, ok: string) => command.run((api) => api.setStatus(x.id, status), ok)

  return (
    <div className="product-page">
      <Crumbs
        items={[
          { label: 'Postes', to: links.packages(p.id) },
          { label: pkg?.name ?? '—', to: pkg && links.pkg(p.id, pkg.id) },
          { label: need.label, to: pkg && links.pkg(p.id, pkg.id, need.id) },
          { label: x.name },
        ]}
      />

      <div className="page-head">
        <div>
          <span className="eyebrow">
            {x.brand}
            {x.reference && ` · réf. ${x.reference}`}
            {x.category && ` · ${x.category}`}
          </span>
          <div className="row">
            <h2>{x.name}</h2>
            {x.status === 'bought' ? <Stamp>Acheté</Stamp> : x.status === 'owned' ? <Stamp tone="accent">Déjà là</Stamp> : <StatusBadge status={x.status} />}
            <RoleBadge role={need.role} mandatory={need.mandatory} />
            {isRec && (
              <Badge tone="accent">
                <Icon name="spark" size={12} /> Recommandé
              </Badge>
            )}
          </div>
          {x.description && <p className="muted">{x.description}</p>}
        </div>
        <div className="row">
          {x.status === 'candidate' && (
            <>
              <Button variant="primary" onClick={() => setStatus('selected', `${x.name} retenu`)}>
                Retenir
              </Button>
              <Button onClick={() => setStatus('owned', `${x.name} marqué possédé`)}>Je l’ai déjà</Button>
              <Button variant="ghost" onClick={() => setStatus('dropped', `${x.name} abandonné`)}>
                Abandonner
              </Button>
            </>
          )}
          {x.status === 'selected' && (
            <>
              <Button variant="primary" icon="cart" onClick={() => setDialog({ kind: 'purchase' })}>
                Enregistrer l’achat
              </Button>
              <Button variant="ghost" onClick={() => setStatus('candidate', `${x.name} remis en lice`)}>
                Retirer
              </Button>
            </>
          )}
          {x.status === 'bought' && (
            <>
              <Button onClick={() => setDialog({ kind: 'purchase' })}>Modifier l’achat</Button>
              <Button variant="ghost" onClick={() => command.run((api) => api.cancelPurchase(x.id), 'Achat annulé')}>
                Annuler l’achat
              </Button>
            </>
          )}
          {(x.status === 'owned' || x.status === 'dropped') && (
            <Button variant="ghost" onClick={() => setStatus('candidate', `${x.name} remis en lice`)}>
              Remettre en lice
            </Button>
          )}
          <IconButton icon="edit" label="Modifier" onClick={() => setDialog({ kind: 'edit' })} />
          <IconButton icon="trash" label="Supprimer" onClick={() => setDialog({ kind: 'delete' })} />
        </div>
      </div>

      {study && (
        <Link to={links.study(p.id, x.id)} className="study-banner">
          <span className="study-banner-icon">
            <Icon name="search" size={20} />
          </span>
          <span>
            <b>Enquête prix du {shortDate(study.conductedAt)}</b>
            <small>
              {study.verdict.headline} · {euro(study.verdict.landedEur)} livré · {study.stats.offerCount} offres comparées
            </small>
          </span>
          <span className="study-banner-go">
            Voir l’enquête <Icon name="chevron" size={14} />
          </span>
        </Link>
      )}

      {insights.length > 0 && (
        <section className="card compact">
          <InsightList project={p} insights={insights} />
        </section>
      )}

      <div className="product-grid">
        <div className="stack">
          <section className="card">
            <div className="card-head">
              <h3>Offres</h3>
              <Button size="sm" icon="plus" onClick={() => setDialog({ kind: 'offer', offer: null })}>
                Ajouter une offre
              </Button>
            </div>
            <p className="muted small">
              Coût livré pour {need.quantity} unité{need.quantity > 1 ? 's' : ''}. Une offre étrangère n’est comptée qu’une fois la livraison vers {p.requirement.country} vérifiée.
            </p>
            {x.offers.length ? (
              <div className="table-wrap">
                <table className="table offers">
                  <thead>
                    <tr>
                      <th>Vendeur</th>
                      <th className="num">Prix TTC</th>
                      <th className="num">Livraison + frais</th>
                      <th className="num">Coût livré</th>
                      <th>Disponibilité</th>
                      <th>Retour · garantie</th>
                      <th />
                    </tr>
                  </thead>
                  <tbody>
                    {x.offers.map((o) => (
                      <tr key={o.id} className={`${o.isBest ? 'is-best' : ''} ${o.accessible ? '' : 'is-blocked'}`}>
                        <td>
                          <span className="row">
                            {o.url ? (
                              <a href={o.url} target="_blank" rel="noreferrer">
                                {o.merchant} <Icon name="external" size={12} />
                              </a>
                            ) : (
                              <b>{o.merchant}</b>
                            )}
                            <Badge tone={o.country === p.requirement.country ? 'neutral' : 'info'}>{o.country}</Badge>
                            {o.isBest && <Badge tone="ok">Meilleure</Badge>}
                          </span>
                          {o.accessibilityNote && <small className={`block ${o.accessible ? 'muted' : 'tone-text-warn'}`}>{o.accessibilityNote}</small>}
                          {o.note && <small className="block muted">{o.note}</small>}
                          {o.checkedAt && <small className="block muted">Relevé le {shortDate(o.checkedAt)}</small>}
                        </td>
                        <td className="num mono">{euro(o.priceEur)}</td>
                        <td className="num mono muted">{euro(o.shippingEur + o.feesEur)}</td>
                        <td className="num mono">
                          <b>{euro(o.landedEur)}</b>
                        </td>
                        <td>{AVAILABILITY_LABELS[o.availability]}</td>
                        <td className="small">
                          {o.returnPolicy || '—'} · {o.warrantyMonths != null ? `${o.warrantyMonths} mois` : '—'}
                        </td>
                        <td className="row-actions">
                          <IconButton icon="edit" label="Modifier l’offre" onClick={() => setDialog({ kind: 'offer', offer: o })} />
                          <IconButton icon="trash" label="Supprimer l’offre" onClick={() => command.run((api) => api.deleteOffer(o.id), 'Offre supprimée')} />
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            ) : (
              <p className="muted small">Aucune offre. Le budget utilise le prix cible en attendant.</p>
            )}
          </section>

          {x.specs.length > 0 && (
            <section className="card">
              <h3>Caractéristiques</h3>
              <dl className="specs">
                {x.specs.map((s) => (
                  <div key={s.label}>
                    <dt>{s.label}</dt>
                    <dd>{s.value}</dd>
                  </div>
                ))}
              </dl>
            </section>
          )}
        </div>

        <aside className="stack">
          {x.imageUrl && (
            <figure className="card product-photo">
              <img src={x.imageUrl} alt={`${x.brand} ${x.name}`} />
            </figure>
          )}
          <section className="card cost-card">
            <span className="eyebrow">Coût retenu pour le budget</span>
            <b className="mono big">{euro(x.costEur)}</b>
            <small className="muted">
              {x.costSource === 'purchase' && `Payé ${euro(x.purchase!.paidEur)} chez ${x.purchase!.merchant} le ${shortDate(x.purchase!.date)}`}
              {x.costSource === 'offer' && `Meilleure offre livrée (produit ${euro(x.observedPriceEur)} × ${need.quantity})`}
              {x.costSource === 'target' && `Prix cible ${euro(x.targetPriceEur)} × ${need.quantity}, faute d’offre accessible`}
              {x.costSource === 'owned' && 'Déjà possédé : rien à acheter'}
              {x.costSource === 'unknown' && 'Ni offre ni prix cible'}
            </small>
            <dl className="mini-dl">
              <div>
                <dt>Alimentation</dt>
                <dd>{POWER_LABELS[x.powerSource]}</dd>
              </div>
              {x.platform && (
                <div>
                  <dt>Plateforme</dt>
                  <dd>
                    {x.platform} · {x.bundledBatteries ? `${x.bundledBatteries} batt.` : 'nu'}
                    {x.bundledCharger ? ' + chargeur' : ''}
                  </dd>
                </div>
              )}
            </dl>
          </section>

          <NewVsUsed product={x} />

          <section className="card">
            <div className="card-head">
              <h3>Évaluation</h3>
              <span className="mono">
                {score(x.weightedScore)}
                <span className="muted">/5</span>
              </span>
            </div>
            <dl className="scores">
              {CRITERIA.map((c) => (
                <div key={c}>
                  <dt>{CRITERIA_LABELS[c]}</dt>
                  <dd>
                    <ScoreDots value={x.scores[c]} />
                  </dd>
                </div>
              ))}
            </dl>
            {x.rationale && <p className="small rationale">{x.rationale}</p>}
            {isRec && need.recommendation && (
              <ul className="small reasons">
                {need.recommendation.reasons.map((r) => (
                  <li key={r}>{r}</li>
                ))}
              </ul>
            )}
          </section>

          {siblings.length > 0 && (
            <section className="card">
              <h3>Alternatives pour « {need.label} »</h3>
              <ul className="siblings">
                {siblings.map((s) => (
                  <li key={s.id}>
                    <Link to={links.product(p.id, s.id)}>
                      {s.brand} {s.name}
                    </Link>
                    <span className="muted small mono">
                      {euro(s.costEur)} · {score(s.weightedScore)}/5
                    </span>
                    <StatusBadge status={s.status} />
                  </li>
                ))}
              </ul>
            </section>
          )}
        </aside>
      </div>

      {dialog?.kind === 'edit' && <ProductDialog product={x} needId={need.id} onClose={() => setDialog(null)} />}
      {dialog?.kind === 'offer' && <OfferDialog offer={dialog.offer} productId={x.id} quantity={need.quantity} onClose={() => setDialog(null)} />}
      {dialog?.kind === 'purchase' && <PurchaseDialog product={x} onClose={() => setDialog(null)} />}
      {dialog?.kind === 'delete' && (
        <Modal
          title={`Supprimer ${x.name} ?`}
          onClose={() => setDialog(null)}
          footer={
            <>
              <Button variant="ghost" onClick={() => setDialog(null)}>
                Annuler
              </Button>
              <Button
                variant="danger"
                onClick={async () => {
                  if (await command.run((api) => api.deleteProduct(x.id), 'Produit supprimé')) navigate(pkg ? links.pkg(p.id, pkg.id, need.id) : links.packages(p.id))
                }}
              >
                Supprimer
              </Button>
            </>
          }
        >
          <p>Ses offres et son éventuel achat seront supprimés.</p>
        </Modal>
      )}
    </div>
  )
}
