import type { Product } from '@atelier/shared'
import { euro0, shortDate } from '../../lib/format'

/** Vignette produit : photo si connue, sinon rien (la ligne garde sa hauteur). */
export function ProductThumb({ product, size = 44 }: { product: Product; size?: number }) {
  if (!product.imageUrl) return <span className="thumb is-empty" style={{ width: size, height: size }} aria-hidden />
  return <img className="thumb" src={product.imageUrl} alt="" width={size} height={size} loading="lazy" />
}

/** Neuf ou occasion : meilleur prix neuf livré face au prix d'occasion à viser, sur une même échelle. */
export function NewVsUsed({ product, compact = false }: { product: Product; compact?: boolean }) {
  const used = product.usedPrice
  const s = product.usedSaving
  if (!used) return compact ? <span className="muted">—</span> : null
  if (compact)
    return (
      <>
        <b>{euro0(used.targetEur)}</b>
        <small className="muted block">
          {euro0(used.lowEur)}–{euro0(used.highEur)}
          {s && s.savingEur > 0 ? ` · −${s.pct} %` : ''}
          {used.estimate ? ' · estim.' : ''}
        </small>
      </>
    )

  const max = Math.max(used.highEur, s?.newEur ?? 0) || 1
  const pct = (n: number) => `${Math.min(100, (n / max) * 100)}%`
  return (
    <section className="card nvu">
      <span className="eyebrow">Neuf ou occasion</span>
      <div className="nvu-row">
        <span>Neuf</span>
        <span className="nvu-track">
          {s && <span className="nvu-bar is-new" style={{ width: pct(s.newEur) }} />}
        </span>
        <b className="mono">{s ? euro0(s.newEur) : '—'}</b>
      </div>
      <div className="nvu-row">
        <span>Occasion</span>
        <span className="nvu-track">
          <span className="nvu-range" style={{ left: pct(used.lowEur), width: `calc(${pct(used.highEur)} - ${pct(used.lowEur)})` }} />
          <span className="nvu-target" style={{ left: pct(used.targetEur) }} />
        </span>
        <b className="mono">{euro0(used.targetEur)}</b>
      </div>
      <p className="small">
        {s && s.savingEur > 0 ? (
          <>
            Une occasion à <b>{euro0(used.targetEur)}</b> fait économiser <b>{euro0(s.savingEur)}</b> ({s.pct} %). {used.estimate ? 'Fourchette estimée' : 'Annonces vues'} de {euro0(used.lowEur)} à {euro0(used.highEur)}.
          </>
        ) : s ? (
          <>L’occasion n’apporte rien ici : le neuf est au même prix ou moins cher.</>
        ) : (
          <>{used.estimate ? 'Fourchette estimée' : 'Annonces vues'} de {euro0(used.lowEur)} à {euro0(used.highEur)}.</>
        )}
      </p>
      <small className="muted">
        {used.estimate ? `Estimation${used.source ? ` : ${used.source}` : ''}` : used.source}
        {used.checkedAt ? ` · ${shortDate(used.checkedAt)}` : ''}
      </small>
    </section>
  )
}
