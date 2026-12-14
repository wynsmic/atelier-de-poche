import { useState } from 'react'
import { Link } from 'react-router-dom'
import { CRITERIA, CRITERIA_LABELS, POWER_LABELS, type Id, type Need, type Product } from '@atelier/shared'
import { RoleBadge, StatusBadge } from '../../components/bits'
import { useProjectContext } from '../../components/ProjectLayout'
import { Badge, Button, Icon, IconButton, Modal, ScoreDots } from '../../components/ui'
import { euro, euro0, score } from '../../lib/format'
import { links } from '../../lib/links'
import { ProductDialog } from '../products/ProductDialog'
import { NeedDialog } from './NeedDialog'
import { OwnedDialog } from './OwnedDialog'
import { NewVsUsed, ProductThumb } from '../products/NewVsUsed'

/** Un besoin et ses alternatives : recommandation justifiée, tableau comparatif, actions de choix. */
export function NeedCard({ need, packageId }: { need: Need; packageId: Id }) {
  const { project: p, command } = useProjectContext()
  const [dialog, setDialog] = useState<'edit' | 'product' | 'delete' | 'owned' | null>(null)
  const [showDropped, setShowDropped] = useState(false)
  const [matrix, setMatrix] = useState(false)

  const chosen = need.products.find((x) => x.id === need.chosenProductId) ?? null
  const live = need.products.filter((x) => x.status !== 'dropped')
  const dropped = need.products.filter((x) => x.status === 'dropped')
  const rows = showDropped ? need.products : live
  const rec = need.recommendation
  const parent = need.parentNeedId ? p.needs.find((n) => n.id === need.parentNeedId) : null
  const sharedWith = need.packageIds.filter((id) => id !== packageId).map((id) => p.packages.find((x) => x.id === id)?.name)
  const recProduct = rec ? need.products.find((x) => x.id === rec.productId) : null
  const studied = new Set((p.studies ?? []).map((st) => st.productId))

  const setStatus = (product: Product, status: Product['status'], ok: string) => command.run((api) => api.setStatus(product.id, status), ok)

  return (
    <article id={`need-${need.id}`} className={`card need-card ${chosen ? 'is-chosen' : ''}`}>
      <header className="need-head">
        <div>
          <div className="row">
            <h3>
              {need.label}
              {need.quantity > 1 && <span className="muted"> ×{need.quantity}</span>}
            </h3>
            <RoleBadge role={need.role} mandatory={need.mandatory} />
            {sharedWith.length > 0 && (
              <Badge tone="info" title={`Aussi utilisé par : ${sharedWith.join(', ')}`}>
                <Icon name="share" size={12} /> Partagé · {need.packageIds[0] === packageId ? `${sharedWith.length} autre${sharedWith.length > 1 ? 's' : ''} poste${sharedWith.length > 1 ? 's' : ''}` : `porté par ${sharedWith[0]}`}
              </Badge>
            )}
          </div>
          {parent && <p className="small muted">Complète : {parent.label}</p>}
          {need.notes && <p className="small muted">{need.notes}</p>}
        </div>
        <div className="need-cost">
          {chosen ? (
            <>
              <b className="mono">{euro(need.costEur)}</b>
              <small className="muted">
                {chosen.costSource === 'purchase' ? 'payé' : chosen.costSource === 'offer' ? 'meilleure offre livrée' : chosen.costSource === 'owned' ? 'déjà possédé' : chosen.costSource === 'target' ? 'prix cible' : 'prix inconnu'}
              </small>
            </>
          ) : (
            <small className="muted">Rien de retenu</small>
          )}
        </div>
        <div className="need-actions">
          {!need.products.some((x) => x.status === 'owned' || x.status === 'bought') && (
            <Button size="sm" variant="ghost" icon="check" onClick={() => setDialog('owned')}>
              Je l’ai déjà
            </Button>
          )}
          <IconButton icon="edit" label="Modifier le besoin" onClick={() => setDialog('edit')} />
          <IconButton icon="trash" label="Supprimer le besoin" onClick={() => setDialog('delete')} />
        </div>
      </header>

      {rec && recProduct && (
        <div className={`recommendation ${need.chosenProductId === rec.productId ? 'agreed' : ''}`}>
          <Icon name={need.chosenProductId === rec.productId ? 'ok' : 'spark'} size={16} />
          <div>
            <b>
              {need.chosenProductId === rec.productId ? 'Votre choix est aussi le recommandé : ' : 'Recommandé : '}
              {rec.headline}
            </b>
            <ul>
              {rec.reasons.map((r) => (
                <li key={r}>{r}</li>
              ))}
            </ul>
          </div>
          {need.chosenProductId !== rec.productId && recProduct.status === 'candidate' && (
            <Button size="sm" variant="primary" onClick={() => setStatus(recProduct, 'selected', `${recProduct.name} retenu`)}>
              Retenir
            </Button>
          )}
        </div>
      )}

      {rows.length > 0 ? (
        <div className="table-wrap">
          <table className="table compare">
            <thead>
              <tr>
                <th>Produit</th>
                <th>Statut</th>
                <th>Alimentation</th>
                <th className="num" title="Prix du produit → coût total livré pour la quantité du besoin">
                  Neuf
                </th>
                <th className="num" title="Bonne affaire à viser en occasion (fourchette des annonces)">
                  Occasion
                </th>
                <th className="num">Note</th>
                <th className="num" title="Points de note pour 100 € de coût livré">
                  Q/P
                </th>
                <th />
              </tr>
            </thead>
            <tbody>
              {rows.map((x) => {
                const best = x.offers.find((o) => o.id === x.bestOfferId)
                return (
                  <tr key={x.id} className={`${x.status === 'dropped' ? 'is-dropped' : ''} ${x.id === need.chosenProductId ? 'is-chosen' : ''}`}>
                    <td>
                      <Link to={links.product(p.id, x.id)} className="product-cell has-thumb">
                        <ProductThumb product={x} />
                        <span>
                          <b>{x.name}</b>
                          <small className="muted block">
                            {x.brand}
                            {x.reference && ` · ${x.reference}`}
                          </small>
                        </span>
                      </Link>
                      {studied.has(x.id) && (
                        <Link to={links.study(p.id, x.id)} className="study-chip">
                          <Icon name="search" size={12} /> Enquête prix
                        </Link>
                      )}
                    </td>
                    <td>
                      <StatusBadge status={x.status} />
                      {rec?.productId === x.id && x.id !== need.chosenProductId && (
                        <Badge tone="accent" title="Recommandé">
                          <Icon name="spark" size={12} />
                        </Badge>
                      )}
                    </td>
                    <td className="small">
                      {POWER_LABELS[x.powerSource]}
                      {x.platform && <small className="muted block">{x.platform}{x.bundledBatteries ? ` · ${x.bundledBatteries} batt.` : ' · nu'}</small>}
                    </td>
                    <td className="num mono">
                      {best ? (
                        <>
                          <b>{euro(best.landedEur)}</b>
                          <small className="muted block">{best.merchant}</small>
                        </>
                      ) : x.targetPriceEur != null ? (
                        <>
                          {euro0(x.targetPriceEur)}
                          <small className="muted block">prix cible</small>
                        </>
                      ) : (
                        <span className="muted" title={x.offers.length ? 'Aucune offre accessible' : 'Aucune offre saisie'}>
                          {x.offers.length ? 'non accessible' : '—'}
                        </span>
                      )}
                    </td>
                    <td className="num mono">
                      <NewVsUsed product={x} compact />
                    </td>
                    <td className="num mono">{score(x.weightedScore)}</td>
                    <td className="num mono">{score(x.valueIndex)}</td>
                    <td className="row-actions">
                      {x.status === 'candidate' && (
                        <>
                          <Button size="sm" onClick={() => setStatus(x, 'selected', `${x.name} retenu`)}>
                            Retenir
                          </Button>
                          <IconButton icon="check" label="Je l’ai déjà" onClick={() => setStatus(x, 'owned', `${x.name} : déjà possédé`)} />
                          <IconButton icon="close" label="Abandonner" onClick={() => setStatus(x, 'dropped', `${x.name} abandonné`)} />
                        </>
                      )}
                      {(x.status === 'selected' || x.status === 'owned') && (
                        <Button size="sm" variant="ghost" onClick={() => setStatus(x, 'candidate', `${x.name} remis en lice`)}>
                          Retirer
                        </Button>
                      )}
                      {x.status === 'dropped' && (
                        <Button size="sm" variant="ghost" onClick={() => setStatus(x, 'candidate', `${x.name} remis en lice`)}>
                          Remettre
                        </Button>
                      )}
                    </td>
                  </tr>
                )
              })}
            </tbody>
          </table>
        </div>
      ) : (
        <p className="muted small">Aucun produit pour ce besoin : ajoutez les modèles envisagés pour les comparer.</p>
      )}

      {matrix && live.length > 1 && (
        <div className="table-wrap">
          <table className="table matrix">
            <thead>
              <tr>
                <th>Critère</th>
                {live.map((x) => (
                  <th key={x.id}>{x.name}</th>
                ))}
              </tr>
            </thead>
            <tbody>
              {CRITERIA.map((c) => (
                <tr key={c}>
                  <td>{CRITERIA_LABELS[c]}</td>
                  {live.map((x) => (
                    <td key={x.id}>
                      <ScoreDots value={x.scores[c]} />
                    </td>
                  ))}
                </tr>
              ))}
              <tr>
                <td>Coût retenu</td>
                {live.map((x) => (
                  <td key={x.id} className="mono">
                    {euro(x.costEur)}
                  </td>
                ))}
              </tr>
              {[...new Set(live.flatMap((x) => x.specs.map((s) => s.label)))].map((label) => (
                <tr key={label}>
                  <td className="muted">{label}</td>
                  {live.map((x) => (
                    <td key={x.id} className="small">
                      {x.specs.find((s) => s.label === label)?.value ?? '—'}
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      <footer className="need-foot">
        <Button size="sm" variant="ghost" icon="plus" onClick={() => setDialog('product')}>
          Ajouter une alternative
        </Button>
        {live.length > 1 && (
          <Button size="sm" variant="ghost" onClick={() => setMatrix((m) => !m)}>
            {matrix ? 'Masquer la comparaison' : 'Comparer critères et caractéristiques'}
          </Button>
        )}
        {dropped.length > 0 && (
          <Button size="sm" variant="ghost" onClick={() => setShowDropped((s) => !s)}>
            {showDropped ? 'Masquer' : 'Afficher'} {dropped.length} abandonné{dropped.length > 1 ? 's' : ''}
          </Button>
        )}
      </footer>

      {dialog === 'owned' && <OwnedDialog need={need} onClose={() => setDialog(null)} />}
      {dialog === 'edit' && <NeedDialog need={need} packageId={packageId} onClose={() => setDialog(null)} />}
      {dialog === 'product' && <ProductDialog product={null} needId={need.id} defaults={{ category: need.products[0]?.category ?? '' }} onClose={() => setDialog(null)} />}
      {dialog === 'delete' && (
        <Modal
          title={`Supprimer « ${need.label} » ?`}
          onClose={() => setDialog(null)}
          footer={
            <>
              <Button variant="ghost" onClick={() => setDialog(null)}>
                Annuler
              </Button>
              <Button variant="danger" onClick={() => command.run((api) => api.deleteNeed(need.id), 'Besoin supprimé').then((ok) => ok && setDialog(null))}>
                Supprimer
              </Button>
            </>
          }
        >
          <p>
            Ses {need.products.length} produit{need.products.length > 1 ? 's' : ''}, leurs offres et achats seront supprimés
            {need.packageIds.length > 1 ? ', pour tous les postes qui le partagent' : ''}.
          </p>
        </Modal>
      )}
    </article>
  )
}
