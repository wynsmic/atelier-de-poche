import { useEffect, useState } from 'react'
import type { PriceStudyView, UsedAdView } from '@atelier/shared'
import { useProjectContext } from '../../components/ProjectLayout'
import { Badge, Button, Icon, IconButton, type IconName, type Tone } from '../../components/ui'
import { api } from '../../lib/api'
import { extensionVersion, readLeboncoinAd } from '../../lib/extension'
import { euro, euro0, shortDate } from '../../lib/format'
import { useStoreProject } from '../../lib/queries'

type Step = { url: string; state: 'waiting' | 'reading' | 'analysing' | 'done' | 'error'; message?: string }

const INV_ICON: Record<UsedAdView['computed']['contents'][number]['kind'], IconName> = {
  tool: 'drill',
  battery: 'bolt',
  charger: 'plug',
  case: 'toolbox',
  other_tool: 'saw',
  accessory: 'plus',
}

const VERDICT_TONE: Record<UsedAdView['computed']['verdict'], Tone> = { good: 'ok', fair: 'info', bad: 'warn', off: 'neutral', unknown: 'neutral' }
/** Pause entre deux annonces : on lit Leboncoin à un rythme humain. */
const PACE_MS = 2500

/**
 * Occasions Leboncoin : l'extension La Bonne Pioche lit chaque annonce dans le navigateur,
 * le serveur en extrait la composition (IA) et la compare au package neuf.
 */
export function UsedAdsSection({ study, n }: { study: PriceStudyView; n: number }) {
  const { project: p, command } = useProjectContext()
  const store = useStoreProject()
  const [ext, setExt] = useState<string | null | undefined>(undefined)
  const read = new Set(study.usedAds.map((a) => a.raw.url))
  const [text, setText] = useState(() => study.candidateUrls.filter((u) => !read.has(u)).join('\n'))
  const [steps, setSteps] = useState<Step[]>([])
  const running = steps.some((s) => s.state === 'reading' || s.state === 'analysing' || s.state === 'waiting')

  useEffect(() => {
    void extensionVersion().then(setExt)
  }, [])

  const urls = [...new Set(text.split(/\s+/).map((u) => u.trim()).filter((u) => /^https:\/\/www\.leboncoin\.fr\/ad\//.test(u)))]

  const run = async () => {
    const list = urls
    setSteps(list.map((url) => ({ url, state: 'waiting' })))
    const set = (url: string, patch: Partial<Step>) => setSteps((all) => all.map((s) => (s.url === url ? { ...s, ...patch } : s)))
    // Garde la liste à examiner côté serveur.
    await command.run((a) => a.setCandidateUrls(study.id, [...new Set([...study.candidateUrls, ...list])]))
    for (const [i, url] of list.entries()) {
      if (i > 0) await new Promise((r) => setTimeout(r, PACE_MS))
      try {
        set(url, { state: 'reading' })
        const raw = await readLeboncoinAd(url)
        set(url, { state: 'analysing' })
        const view = await api.forProject(p.id).addUsedAd(study.id, raw)
        store(view)
        set(url, { state: 'done' })
      } catch (err) {
        set(url, { state: 'error', message: (err as Error).message })
      }
    }
    setText('')
  }

  return (
    <section className="study-section">
      <h2 className="study-h2">
        <span className="study-n">{n}</span>
        Et en occasion ?
      </h2>
      <div className="card used-intake">
        <div className="used-intake-head">
          <span className="lbp-logo" aria-hidden="true">
            <Icon name="search" size={18} />
          </span>
          <div>
            <b>Lecture via l’extension La Bonne Pioche</b>
            <small className="muted">
              Chaque annonce s’ouvre un instant dans un onglet de ton Chrome, puis l’IA en extrait la composition et la compare au package neuf ({euro(study.verdict.landedEur)}).
            </small>
          </div>
          <span className="spacer" />
          {ext === undefined ? null : ext ? <Badge tone="ok">Extension {ext} prête</Badge> : <Badge tone="warn">Extension absente</Badge>}
        </div>
        {ext === null && (
          <p className="small note-warn-inline">
            Ouvre cette page dans Chrome avec l’extension La Bonne Pioche chargée (chrome://extensions → Mode développeur → Charger l’extension non empaquetée → <code>~/Perso/affaires/extension</code>).
          </p>
        )}
        <textarea rows={Math.min(6, Math.max(2, urls.length + 1))} value={text} onChange={(e) => setText(e.target.value)} placeholder="Colle un ou plusieurs liens d’annonces Leboncoin, un par ligne" />
        <div className="row">
          <span className="muted small">{urls.length ? `${urls.length} annonce${urls.length > 1 ? 's' : ''} à lire` : 'Aucun lien Leboncoin valide'}</span>
          <span className="spacer" />
          <Button variant="primary" icon="search" disabled={!ext || !urls.length || running} onClick={run}>
            {running ? 'Lecture en cours…' : 'Lire et analyser'}
          </Button>
        </div>
        {steps.length > 0 && (
          <ol className="used-steps">
            {steps.map((s) => (
              <li key={s.url} className={`step-${s.state}`}>
                <span className="used-step-mark">{s.state === 'done' ? <Icon name="check" size={12} /> : s.state === 'error' ? <Icon name="close" size={12} /> : s.state === 'waiting' ? '·' : <span className="spinner" />}</span>
                <span className="mono small">{s.url.replace('https://www.leboncoin.fr/ad/', '')}</span>
                <span className="small muted">
                  {s.state === 'waiting' && 'en attente'}
                  {s.state === 'reading' && 'lecture dans ton navigateur…'}
                  {s.state === 'analysing' && 'analyse par l’IA…'}
                  {s.state === 'done' && 'analysée'}
                  {s.state === 'error' && s.message}
                </span>
              </li>
            ))}
          </ol>
        )}
      </div>

      <CatalogTable study={study} />

      {study.usedAds.length > 0 && (
        <div className="used-list">
          {study.usedAds.map((a) => (
            <UsedAdCard key={a.id} ad={a} studyId={study.id} bought={study.decision?.usedAdId === a.id} onRemove={() => command.run((x) => x.removeUsedAd(study.id, a.id), 'Annonce retirée')} />
          ))}
        </div>
      )}
    </section>
  )
}

function UsedAdCard({ ad, studyId, bought, onRemove }: { ad: UsedAdView; studyId: string; bought: boolean; onRemove: () => void }) {
  const { raw, extraction: x, computed: c } = ad
  // Même échelle pour les deux comparaisons : les barres se lisent d'un bloc à l'autre.
  const scale = Math.max(c.newEur ?? 0, c.equivalentEur ?? 0, c.identical.newEur ?? 0, raw.price ?? 0, 1)
  return (
    <article className={`card used-card verdict-${c.verdict} ${bought ? 'is-bought' : ''}`}>
      {bought && <span className="stamp stamp-ok used-bought">Acheté</span>}
      <div className="used-top">
        {raw.image ? <img src={raw.image} alt="" className="used-thumb" loading="lazy" referrerPolicy="no-referrer" /> : <span className="used-thumb empty" />}
        <div className="used-head">
          <div className="row">
            <Badge tone={VERDICT_TONE[c.verdict]}>{c.verdictLabel}</Badge>
            {x.isTargetModel && c.identical.discountPct != null && <Delta label="vs même lot neuf" d={c.identical.discountPct} />}
            {x.isTargetModel && c.discountPct != null && <Delta label="vs ton package neuf" d={c.discountPct} />}
          </div>
          <a href={raw.url} target="_blank" rel="noreferrer" className="used-title">
            {raw.title || 'Annonce Leboncoin'} <Icon name="external" size={12} />
          </a>
          <small className="muted">
            {[raw.city, raw.seller === 'pro' ? 'professionnel' : raw.seller === 'private' ? 'particulier' : null, raw.date ? `publiée le ${shortDate(raw.date)}` : null].filter(Boolean).join(' · ')}
          </small>
        </div>
        <div className="used-price">
          <b className="mono">{euro(raw.price)}</b>
          <small className="muted">prix affiché</small>
        </div>
        <IconButton icon="trash" label="Retirer l’annonce" onClick={onRemove} />
      </div>

      <p className="small">{x.summary}</p>

      <div className="inventory">
        <div className="inventory-head">
          <b>Ce que contient l’annonce</b>
          <span className="muted small">prix neuf de référence</span>
        </div>
        <ul>
          {c.contents.map((it, i) => (
            <li key={i} className={`inv-${it.kind} ${it.quantity === 0 ? 'is-absent' : ''} ${it.toConfirm ? 'is-doubt' : ''}`}>
              <span className="inv-icon">
                <Icon name={INV_ICON[it.kind]} size={15} />
              </span>
              <span className="inv-label">
                {it.quantity > 1 && <b className="mono">{it.quantity} × </b>}
                {it.label}
                {it.detail && <small className="muted"> · {it.detail}</small>}
                {it.toConfirm && <small className="inv-doubt"> à confirmer</small>}
              </span>
              <span className="mono small inv-price">
                {it.unitNewEur != null && it.quantity > 0
                  ? `${it.quantity > 1 ? `${it.quantity} × ` : ''}${euro0(it.unitNewEur)}${it.estimate ? ' (estimé)' : ''}`
                  : it.quantity === 0
                    ? '—'
                    : it.kind === 'case' || it.kind === 'accessory'
                      ? 'inclus'
                      : 'non chiffré'}
              </span>
            </li>
          ))}
        </ul>
        <div className="inventory-meta">
          <span>
            <Icon name="info" size={13} /> {x.condition}
          </span>
          <span>
            <Icon name="box" size={13} /> {x.delivery === 'shipping' ? 'Livraison possible' : x.delivery === 'hand' ? 'Main propre uniquement' : 'Remise non précisée'}
          </span>
          {x.invoice != null && (
            <span>
              <Icon name={x.invoice ? 'check' : 'close'} size={13} /> {x.invoice ? 'Facture' : 'Sans facture'}
            </span>
          )}
          {x.ageHint && (
            <span>
              <Icon name="spark" size={13} /> {x.ageHint}
            </span>
          )}
        </div>
        <NotesEditor ad={ad} studyId={studyId} />
        {raw.body && (
          <details className="ad-text">
            <summary>Texte complet de l’annonce</summary>
            <p className="small pre">{raw.body}</p>
          </details>
        )}
      </div>

      {x.isTargetModel && raw.price != null && (
        <div className="used-compare">
          <Comparison
            n={1}
            scale={scale}
            title="Le même lot, neuf"
            subtitle={c.identical.newEur != null ? c.identical.basis : c.identical.unpriced ?? ''}
            discount={c.identical.discountPct}
            rows={
              c.identical.newEur != null
                ? [
                    { label: 'Annonce', eur: raw.price, segs: [{ cls: 'seg-used', eur: raw.price }] },
                    { label: 'Neuf identique', eur: c.identical.newEur, segs: [{ cls: 'seg-new', eur: c.identical.newEur }] },
                  ]
                : []
            }
            note={
              c.identical.parts.length > 1
                ? c.identical.parts.map((p) => `${p.label} ${euro0(p.eur)}${p.estimate ? ' (estimé)' : ''}`).join(' + ')
                : null
            }
          />
          {c.equivalentEur != null && c.newEur != null && (
            <Comparison
              n={2}
              scale={scale}
              title="Pour ton package (légère + 5 Ah)"
              subtitle={c.missing.length ? `À racheter neuf : ${c.missing.map((m) => `${m.label} (${euro0(m.eur)})`).join(', ')}` : 'Rien à racheter : le lot couvre déjà ton package'}
              discount={c.discountPct}
              rows={[
                {
                  label: 'Occasion complétée',
                  eur: c.equivalentEur,
                  segs: [
                    { cls: 'seg-used', eur: raw.price },
                    { cls: 'seg-missing', eur: c.equivalentEur - raw.price },
                  ],
                },
                { label: 'Package neuf', eur: c.newEur, segs: [{ cls: 'seg-new', eur: c.newEur }] },
              ]}
              note={null}
            />
          )}
        </div>
      )}

      {(c.reasons.length > 0 || x.warnings.length > 0) && (
        <ul className="used-reasons small">
          {c.reasons.map((r) => (
            <li key={r}>{r}</li>
          ))}
          {x.warnings.map((w) => (
            <li key={w} className="warn">
              <Icon name="alert" size={12} /> {w}
            </li>
          ))}
        </ul>
      )}
    </article>
  )
}

interface Row {
  label: string
  eur: number
  segs: { cls: string; eur: number }[]
}

/** Une comparaison : deux barres sur la même échelle, l'écart en pourcentage, et d'où vient le prix neuf. */
function Comparison({ n, scale, title, subtitle, discount, rows, note }: { n: number; scale: number; title: string; subtitle: string; discount: number | null; rows: Row[]; note: string | null }) {
  return (
    <div className="cmp">
      <div className="cmp-head">
        <span className="cmp-n">{n}</span>
        <b>{title}</b>
        <span className="spacer" />
        {discount != null && <span className={`mono small cmp-delta ${discount >= 0.1 ? 'tone-text-ok' : discount >= 0 ? '' : 'tone-text-warn'}`}>{discount >= 0 ? `−${Math.round(discount * 100)} %` : `+${Math.round(-discount * 100)} %`}</span>}
      </div>
      {subtitle && <small className="muted">{subtitle}</small>}
      {rows.map((r) => (
        <div key={r.label} className="used-bar-row">
          <span className="small">{r.label}</span>
          <span className="used-bar">
            {r.segs
              .filter((s) => s.eur > 0)
              .map((s) => (
                <i key={s.cls} className={s.cls} style={{ width: `${(s.eur / scale) * 100}%` }} />
              ))}
          </span>
          <b className="mono small">{euro(r.eur)}</b>
        </div>
      ))}
      {note && <small className="muted">{note}</small>}
    </div>
  )
}

/** Prix neufs servant aux deux comparaisons, pour que chacun puisse vérifier le calcul. */
export function CatalogTable({ study }: { study: PriceStudyView }) {
  if (!study.catalog.length) return null
  return (
    <details className="catalog">
      <summary>Prix neufs de référence utilisés pour les comparaisons ({study.catalog.length})</summary>
      <table className="table">
        <tbody>
          {study.catalog.map((c) => (
            <tr key={c.reference}>
              <td>
                {c.label}
                <small className="block muted mono">{c.reference}</small>
              </td>
              <td className="small muted">{c.note}</td>
              <td className="num mono">
                {euro(c.priceEur)}
                {c.estimate && <small className="block muted">estimé</small>}
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </details>
  )
}

const Delta = ({ label, d }: { label: string; d: number }) => (
  <span className={`delta-chip ${d >= 0.1 ? 'pos' : d >= 0 ? '' : 'neg'}`}>
    <b className="mono">{d >= 0 ? `−${Math.round(d * 100)} %` : `+${Math.round(-d * 100)} %`}</b> {label}
  </span>
)

/** Précisions de l'acheteur (contenu d'une photo, réponse du vendeur) : réinjectées dans l'analyse IA. */
function NotesEditor({ ad, studyId }: { ad: UsedAdView; studyId: string }) {
  const { command } = useProjectContext()
  const [open, setOpen] = useState(false)
  const [text, setText] = useState(ad.userNotes)
  const [busy, setBusy] = useState(false)
  const save = async () => {
    setBusy(true)
    const ok = await command.run((x) => x.setUsedAdNotes(studyId, ad.id, text.trim()), 'Précision enregistrée, annonce réanalysée')
    setBusy(false)
    if (ok) setOpen(false)
  }
  if (!open)
    return ad.userNotes ? (
      <div className="user-note">
        <Icon name="edit" size={13} />
        <span>
          <b>Ta précision :</b> {ad.userNotes}
        </span>
        <button type="button" className="link-btn" onClick={() => (setText(ad.userNotes), setOpen(true))}>
          Modifier
        </button>
      </div>
    ) : (
      <button type="button" className="link-btn add-note" onClick={() => setOpen(true)}>
        <Icon name="plus" size={13} /> Ajouter une précision (photo, réponse du vendeur…)
      </button>
    )
  return (
    <div className="note-editor">
      <textarea rows={3} autoFocus value={text} onChange={(e) => setText(e.target.value)} placeholder="Ex. Sur la photo : 2 × GBA 18V 5.0Ah, 1 × GAL 18V-40, 1 × L-BOXX 102, 1 × L-BOXX 136" />
      <div className="row">
        <small className="muted">L’IA réanalyse l’annonce en tenant ta précision pour vraie.</small>
        <span className="spacer" />
        <Button size="sm" variant="ghost" onClick={() => setOpen(false)}>
          Annuler
        </Button>
        <Button size="sm" variant="primary" disabled={busy} onClick={save}>
          {busy ? 'Réanalyse…' : 'Enregistrer et réanalyser'}
        </Button>
      </div>
    </div>
  )
}
