import { useState } from 'react'
import { Link } from 'react-router-dom'
import type { Need, Product } from '@atelier/shared'
import { RoleBadge } from '../../components/bits'
import { useProjectContext } from '../../components/ProjectLayout'
import { Badge, Button, EmptyState, Icon, Stamp } from '../../components/ui'
import { euro, plural, shortDate } from '../../lib/format'
import { links } from '../../lib/links'
import { useStored } from '../../lib/useStored'
import { PurchaseDialog } from '../products/PurchaseDialog'
import { OwnedDialog } from '../needs/OwnedDialog'

interface Line {
  need: Need
  product: Product
}

/** Niveau 3, consolidé : ce qu'il reste à acheter (par poste ou par vendeur), ce qui est acheté, ce qui manque. */
export function ShoppingPage() {
  const { project: p, command } = useProjectContext()
  const [owning, setOwning] = useState<Need | null>(null)
  const [byMerchant, setByMerchant] = useStored('adp.shopping.byMerchant', false)
  const [buying, setBuying] = useState<Product | null>(null)

  const lines: Line[] = p.needs.flatMap((need) => {
    const product = need.products.find((x) => x.id === need.chosenProductId)
    return product ? [{ need, product }] : []
  })
  const toBuy = lines.filter((l) => l.product.status === 'selected')
  const bought = lines.filter((l) => l.product.status === 'bought')
  const owned = lines.filter((l) => l.product.status === 'owned')
  const missing = p.needs.filter((n) => n.required && !n.chosenProductId)
  const pkgName = (n: Need) => p.packages.find((x) => x.id === n.packageIds[0])?.name ?? '—'
  const pkgOrder = new Map(p.packages.map((x, i) => [x.id, i]))

  const groups: { key: string; title: string; lines: Line[] }[] = byMerchant
    ? Object.entries(
        toBuy.reduce<Record<string, Line[]>>((acc, l) => {
          const best = l.product.offers.find((o) => o.id === l.product.bestOfferId)
          const k = best?.merchant ?? 'Sans offre accessible'
          ;(acc[k] ??= []).push(l)
          return acc
        }, {}),
      )
        .map(([k, ls]) => ({ key: k, title: k, lines: ls }))
        .sort((a, b) => b.lines.length - a.lines.length)
    : p.packages
        .map((pkg) => ({ key: pkg.id, title: pkg.name, lines: toBuy.filter((l) => l.need.packageIds[0] === pkg.id) }))
        .filter((g) => g.lines.length)
  const sum = (ls: Line[]) => ls.reduce((t, l) => t + (l.product.costEur ?? 0), 0)

  return (
    <div className="shopping">
      <div className="page-head">
        <div>
          <span className="eyebrow">Niveau 3</span>
          <h2>Liste de courses</h2>
          <p className="muted">Les produits retenus, avec leur meilleure offre accessible. Le coût affiché est toujours le coût livré.</p>
        </div>
        <div className="segmented">
          <button type="button" className={byMerchant ? '' : 'on'} onClick={() => setByMerchant(false)}>
            Par poste
          </button>
          <button type="button" className={byMerchant ? 'on' : ''} onClick={() => setByMerchant(true)}>
            Par vendeur
          </button>
        </div>
      </div>

      <section className="card">
        <div className="card-head">
          <h3>À acheter · {plural(toBuy.length, 'article')}</h3>
          <b className="mono">{euro(sum(toBuy), 2)}</b>
        </div>
        {!toBuy.length ? (
          <p className="muted small">Rien à acheter pour l’instant : retenez des produits dans les postes.</p>
        ) : (
          groups.map((g) => (
            <div key={g.key} className="shop-group">
              <div className="shop-group-head">
                <b>{g.title}</b>
                <span className="muted small mono">{euro(sum(g.lines), 2)}</span>
              </div>
              <table className="table shop">
                <tbody>
                  {g.lines.map(({ need, product: x }) => {
                    const best = x.offers.find((o) => o.id === x.bestOfferId)
                    return (
                      <tr key={x.id}>
                        <td>
                          <Link to={links.product(p.id, x.id)} className="product-cell">
                            <b>
                              {x.brand} {x.name}
                              {need.quantity > 1 && <span className="muted"> ×{need.quantity}</span>}
                            </b>
                            <small className="muted">
                              {need.label}
                              {byMerchant && ` · ${pkgName(need)}`}
                              {x.reference && ` · réf. ${x.reference}`}
                            </small>
                          </Link>
                        </td>
                        <td className="small">
                          {best ? (
                            <>
                              {best.url ? (
                                <a href={best.url} target="_blank" rel="noreferrer">
                                  {best.merchant} <Icon name="external" size={12} />
                                </a>
                              ) : (
                                best.merchant
                              )}
                              {best.country !== p.requirement.country && <Badge tone="info">{best.country}</Badge>}
                              <small className="block muted">
                                {euro(best.priceEur)}
                                {best.shippingEur + best.feesEur > 0 ? ` + ${euro(best.shippingEur + best.feesEur)} de frais` : ' · livraison offerte'}
                              </small>
                            </>
                          ) : (
                            <span className="tone-text-warn">Aucune offre accessible · prix cible</span>
                          )}
                        </td>
                        <td className="num mono">
                          <b>{euro(x.costEur)}</b>
                        </td>
                        <td className="row-actions">
                          <Button size="sm" variant="ghost" onClick={() => command.run((api) => api.setStatus(x.id, 'owned'), `${x.name} : déjà possédé`)}>
                            Je l’ai déjà
                          </Button>
                          <Button size="sm" icon="check" onClick={() => setBuying(x)}>
                            Acheté
                          </Button>
                        </td>
                      </tr>
                    )
                  })}
                </tbody>
              </table>
            </div>
          ))
        )}
      </section>

      {missing.length > 0 && (
        <section className="card">
          <div className="card-head">
            <h3>À trouver · {plural(missing.length, 'besoin requis', 'besoins requis')}</h3>
          </div>
          <ul className="missing">
            {[...missing]
              .sort((a, b) => (pkgOrder.get(a.packageIds[0]!) ?? 0) - (pkgOrder.get(b.packageIds[0]!) ?? 0))
              .map((n) => (
                <li key={n.id}>
                  <Link to={links.pkg(p.id, n.packageIds[0]!, n.id)}>{n.label}</Link>
                  <RoleBadge role={n.role} mandatory={n.mandatory} />
                  <Button size="sm" variant="ghost" icon="check" onClick={() => setOwning(n)}>
                    Je l’ai déjà
                  </Button>
                  <span className="muted small">
                    {pkgName(n)} · {n.products.filter((x) => x.status === 'candidate').length ? `${plural(n.products.filter((x) => x.status === 'candidate').length, 'alternative')} à arbitrer` : 'aucun candidat'}
                  </span>
                </li>
              ))}
          </ul>
        </section>
      )}

      <div className="shopping-bottom">
        <section className="card">
          <div className="card-head">
            <h3>Achetés · {plural(bought.length, 'article')}</h3>
            <b className="mono">{euro(p.budget.spentEur, 2)}</b>
          </div>
          {bought.length ? (
            <ul className="done-list">
              {bought.map(({ need, product: x }) => (
                <li key={x.id}>
                  <Link to={links.product(p.id, x.id)}>
                    {x.brand} {x.name}
                  </Link>
                  <span className="muted small">
                    {need.label} · {x.purchase?.merchant} · {x.purchase && shortDate(x.purchase.date)}
                  </span>
                  <b className="mono">{euro(x.purchase?.paidEur)}</b>
                  <Stamp>Acheté</Stamp>
                </li>
              ))}
            </ul>
          ) : (
            <p className="muted small">Aucun achat enregistré.</p>
          )}
        </section>
        <section className="card">
          <div className="card-head">
            <h3>Déjà possédés · {owned.length}</h3>
          </div>
          {owned.length ? (
            <ul className="done-list">
              {owned.map(({ need, product: x }) => (
                <li key={x.id}>
                  <span>{x.brand !== '—' ? `${x.brand} ${x.name}` : x.name}</span>
                  <span className="muted small">{need.label}</span>
                  <Stamp tone="accent">Déjà là</Stamp>
                </li>
              ))}
            </ul>
          ) : (
            <p className="muted small">« Je l’ai déjà » sur un besoin ou un produit le sort des achats.</p>
          )}
        </section>
      </div>

      {!lines.length && !missing.length && (
        <EmptyState icon="cart" title="Liste vide">
          Ajoutez des postes et des besoins, puis retenez des produits.
        </EmptyState>
      )}

      {owning && <OwnedDialog need={owning} onClose={() => setOwning(null)} />}
      {buying && <PurchaseDialog product={buying} onClose={() => setBuying(null)} />}
    </div>
  )
}
