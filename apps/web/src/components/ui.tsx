import { useEffect, useRef, useState, type ButtonHTMLAttributes, type ReactNode } from 'react'

/* ---------- Icônes (trait 1.75, grille 24) ---------- */

const paths = {
  plus: 'M12 5v14M5 12h14',
  minus: 'M5 12h14',
  check: 'M5 12l5 5L20 7',
  close: 'M6 6l12 12M18 6L6 18',
  edit: 'M4 20h4L19 9l-4-4L4 16v4zM13.5 6.5l4 4',
  trash: 'M4 7h16M10 11v6M14 11v6M6 7l1 13h10l1-13M9 7V4h6v3',
  up: 'M12 19V5M6 11l6-6 6 6',
  down: 'M12 5v14M6 13l6 6 6-6',
  chevron: 'M9 6l6 6-6 6',
  back: 'M15 6l-6 6 6 6',
  external: 'M14 4h6v6M20 4l-9 9M18 14v6H4V6h6',
  alert: 'M12 4l9 16H3zM12 10v4M12 17h.01',
  info: 'M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18zM12 11v6M12 7.5h.01',
  ok: 'M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18zM8 12l3 3 5-6',
  overview: 'M4 4h7v7H4zM13 4h7v4h-7zM13 10h7v10h-7zM4 13h7v7H4z',
  target: 'M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18zM12 7a5 5 0 1 0 0 10 5 5 0 0 0 0-10zM12 11a1 1 0 1 0 0 2 1 1 0 0 0 0-2z',
  layers: 'M12 3l9 5-9 5-9-5zM3 13l9 5 9-5',
  cart: 'M3 4h3l2.4 11h10.2L21 8H7M10 20h.01M17 20h.01',
  merge: 'M6 4v4a6 6 0 0 0 6 6h0a6 6 0 0 1 6 6M18 4v4a6 6 0 0 1-6 6',
  link: 'M10 14a4 4 0 0 0 5.7 0l3-3a4 4 0 0 0-5.7-5.7l-1 1M14 10a4 4 0 0 0-5.7 0l-3 3a4 4 0 0 0 5.7 5.7l1-1',
  share: 'M6 12a2 2 0 1 0 0 .01M18 6a2 2 0 1 0 0 .01M18 18a2 2 0 1 0 0 .01M8 11l8-4M8 13l8 4',
  spark: 'M12 3l1.8 5.2L19 10l-5.2 1.8L12 17l-1.8-5.2L5 10l5.2-1.8z',
  bolt: 'M13 3L5 14h6l-1 7 8-11h-6z',
  plug: 'M9 3v5M15 3v5M7 8h10v3a5 5 0 0 1-10 0zM12 16v5',
  box: 'M3 7l9-4 9 4v10l-9 4-9-4zM3 7l9 4 9-4M12 11v10',
  sun: 'M12 3v2M12 19v2M3 12h2M19 12h2M5.6 5.6l1.4 1.4M17 17l1.4 1.4M5.6 18.4L7 17M17 7l1.4-1.4M12 8a4 4 0 1 0 0 8 4 4 0 0 0 0-8z',
  moon: 'M20 14.5A8 8 0 1 1 9.5 4a6.5 6.5 0 0 0 10.5 10.5z',
  auto: 'M12 3a9 9 0 1 0 0 18zM12 3a9 9 0 0 1 0 18',
  menu: 'M4 6h16M4 12h16M4 18h16',
  drill: 'M3 7h11v6H3zM14 9h4M18 9.5h3M6 13l-1.2 7h4.4L10 13',
  saw: 'M3 16L15 5l5 4L8 20zM6.5 17.5l1 1M9.5 15l1 1M12.5 12.5l1 1M15.5 10l1 1',
  sander: 'M4 15c0-2.2 3.6-4 8-4s8 1.8 8 4-3.6 4-8 4-8-1.8-8-4zM12 11V5M9 5h6',
  ruler: 'M3 17L17 3l4 4L7 21zM7 13l2 2M10 10l2 2M13 7l2 2',
  clamp: 'M5 4h12v5M5 4v16h12v-4M17 9v7M14 12.5h7',
  shield: 'M12 3l8 3v6c0 4.5-3.4 8-8 9-4.6-1-8-4.5-8-9V6z',
  toolbox: 'M3 9h18v10H3zM8 9V6h8v3M3 13h18M11 13v2h2v-2',
  stamp: 'M9 4h6l-1 7h-4zM5 15h14v3H5zM7 21h10',
  search: 'M11 4a7 7 0 1 0 0 14 7 7 0 0 0 0-14zM20 20l-4-4',
  globe: 'M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18zM3 12h18M12 3c2.5 2.6 3.8 5.6 3.8 9s-1.3 6.4-3.8 9c-2.5-2.6-3.8-5.6-3.8-9S9.5 5.6 12 3z',
} as const

export type IconName = keyof typeof paths

export function Icon({ name, size = 18 }: { name: IconName; size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={1.75} strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d={paths[name]} />
    </svg>
  )
}

/* ---------- Boutons ---------- */

type Variant = 'primary' | 'ghost' | 'subtle' | 'danger'

export function Button({
  variant = 'subtle',
  icon,
  size,
  children,
  className = '',
  ...rest
}: ButtonHTMLAttributes<HTMLButtonElement> & { variant?: Variant; icon?: IconName; size?: 'sm' }) {
  return (
    <button type="button" className={`btn btn-${variant} ${size === 'sm' ? 'btn-sm' : ''} ${className}`} {...rest}>
      {icon && <Icon name={icon} size={size === 'sm' ? 14 : 16} />}
      {children}
    </button>
  )
}

export function IconButton({ icon, label, ...rest }: ButtonHTMLAttributes<HTMLButtonElement> & { icon: IconName; label: string }) {
  return (
    <button type="button" className="icon-btn" aria-label={label} title={label} {...rest}>
      <Icon name={icon} size={16} />
    </button>
  )
}

/* ---------- Petits composants d'état ---------- */

export type Tone = 'neutral' | 'accent' | 'ok' | 'warn' | 'bad' | 'info'

export const Badge = ({ tone = 'neutral', children, title }: { tone?: Tone; children: ReactNode; title?: string }) => (
  <span className={`badge tone-${tone}`} title={title}>
    {children}
  </span>
)

/** Barre de progression ; `mark` place un repère (ex. enveloppe prévue). */
export function Meter({ value, max, tone = 'accent', mark, label }: { value: number; max: number; tone?: Tone; mark?: number; label?: string }) {
  const pct = max > 0 ? Math.min(100, (value / max) * 100) : 0
  return (
    <div className="meter" role="meter" aria-valuemin={0} aria-valuemax={max} aria-valuenow={value} aria-label={label}>
      <i className={`tone-${tone}`} style={{ width: `${pct}%` }} />
      {mark != null && max > 0 && <b style={{ left: `${Math.min(100, (mark / max) * 100)}%` }} />}
    </div>
  )
}

export const ErrorNote = ({ message }: { message: string }) => (
  <div className="note note-bad" role="alert">
    <Icon name="alert" />
    <span>{message}</span>
  </div>
)

export function EmptyState({ icon, title, children, action }: { icon: IconName; title: string; children?: ReactNode; action?: ReactNode }) {
  return (
    <div className="empty">
      <div className="empty-icon">
        <Icon name={icon} size={24} />
      </div>
      <h3>{title}</h3>
      {children && <p>{children}</p>}
      {action}
    </div>
  )
}

export const Skeleton = ({ h = 16, w = '100%' }: { h?: number; w?: number | string }) => <span className="skeleton" style={{ height: h, width: w }} />

/* ---------- Fenêtre modale (dialog natif : focus, Échap) ---------- */

export function Modal({ title, onClose, children, footer, wide }: { title: string; onClose: () => void; children: ReactNode; footer?: ReactNode; wide?: boolean }) {
  const ref = useRef<HTMLDialogElement>(null)
  useEffect(() => {
    const d = ref.current
    if (d && !d.open) d.showModal()
  }, [])
  return (
    <dialog ref={ref} className={`modal ${wide ? 'modal-wide' : ''}`} onClose={onClose} onCancel={onClose}>
      <header>
        <h3>{title}</h3>
        <IconButton icon="close" label="Fermer" onClick={onClose} />
      </header>
      <div className="modal-body">{children}</div>
      {footer && <footer>{footer}</footer>}
    </dialog>
  )
}

/* ---------- Champs ---------- */

export function Field({ label, hint, children, span }: { label: string; hint?: string; children: ReactNode; span?: 2 }) {
  return (
    <label className={`field ${span === 2 ? 'span-2' : ''}`}>
      <span className="field-label">{label}</span>
      {children}
      {hint && <span className="field-hint">{hint}</span>}
    </label>
  )
}

/** Champ numérique tolérant (virgule décimale) ; vide = null si `nullable`. */
export function NumberInput({
  value,
  onChange,
  nullable,
  min = 0,
  step = 'any',
  suffix,
}: {
  value: number | null
  onChange: (n: number | null) => void
  nullable?: boolean
  min?: number
  step?: number | 'any'
  suffix?: string
}) {
  const [raw, setRaw] = useState(value == null ? '' : String(value).replace('.', ','))
  useEffect(() => {
    const parsed = raw.trim() === '' ? null : Number(raw.replace(',', '.'))
    if (parsed !== value) setRaw(value == null ? '' : String(value).replace('.', ','))
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [value])
  return (
    <span className="input-suffix">
      <input
        inputMode="decimal"
        value={raw}
        data-step={step}
        onChange={(e) => {
          setRaw(e.target.value)
          const t = e.target.value.trim()
          if (t === '') return onChange(nullable ? null : 0)
          const n = Number(t.replace(',', '.'))
          if (Number.isFinite(n) && n >= min) onChange(n)
        }}
      />
      {suffix && <i>{suffix}</i>}
    </span>
  )
}

/** Liste de chaînes éditable sous forme de puces. */
export function ChipsInput({ value, onChange, placeholder }: { value: string[]; onChange: (v: string[]) => void; placeholder?: string }) {
  const [draft, setDraft] = useState('')
  const add = () => {
    const t = draft.trim()
    if (t && !value.includes(t)) onChange([...value, t])
    setDraft('')
  }
  return (
    <div className="chips">
      {value.map((v) => (
        <span key={v} className="chip">
          {v}
          <button type="button" aria-label={`Retirer ${v}`} onClick={() => onChange(value.filter((x) => x !== v))}>
            <Icon name="close" size={12} />
          </button>
        </span>
      ))}
      <input
        value={draft}
        placeholder={placeholder}
        onChange={(e) => setDraft(e.target.value)}
        onKeyDown={(e) => {
          if (e.key === 'Enter') {
            e.preventDefault()
            add()
          }
          if (e.key === 'Backspace' && !draft && value.length) onChange(value.slice(0, -1))
        }}
        onBlur={add}
      />
    </div>
  )
}

/** Note de 1 à 5 cliquable ; recliquer la note courante l'efface. */
export function ScoreInput({ value, onChange }: { value: number | null; onChange: (v: number | null) => void }) {
  return (
    <span className="score-input" role="radiogroup">
      {[1, 2, 3, 4, 5].map((n) => (
        <button key={n} type="button" role="radio" aria-checked={value === n} className={value != null && n <= value ? 'on' : ''} onClick={() => onChange(value === n ? null : n)}>
          {n}
        </button>
      ))}
    </span>
  )
}

export function ScoreDots({ value }: { value: number | null }) {
  if (value == null) return <span className="muted">—</span>
  return (
    <span className="score-dots" aria-label={`${value} sur 5`}>
      {[1, 2, 3, 4, 5].map((n) => (
        <i key={n} className={n <= value ? 'on' : ''} />
      ))}
    </span>
  )
}

/** Anneau de progression (0–1), lisible d'un coup d'œil. */
export function Ring({ value, size = 44, label }: { value: number; size?: number; label?: string }) {
  const stroke = 5
  const r = (size - stroke) / 2
  const c = 2 * Math.PI * r
  const v = Math.max(0, Math.min(1, value))
  return (
    <svg width={size} height={size} viewBox={`0 0 ${size} ${size}`} className="ring" role="img" aria-label={`${Math.round(v * 100)} %`}>
      <circle cx={size / 2} cy={size / 2} r={r} className="ring-track" strokeWidth={stroke} fill="none" />
      <circle cx={size / 2} cy={size / 2} r={r} className="ring-value" strokeWidth={stroke} fill="none" strokeLinecap="round" strokeDasharray={c} strokeDashoffset={c * (1 - v)} transform={`rotate(-90 ${size / 2} ${size / 2})`} />
      {label && (
        <text x="50%" y="50%" dominantBaseline="central" textAnchor="middle" className="ring-label">
          {label}
        </text>
      )}
    </svg>
  )
}

/** Tampon « acheté » / « déjà là » : la récompense visible d'une étape franchie. */
export const Stamp = ({ children, tone = 'ok' }: { children: ReactNode; tone?: 'ok' | 'accent' }) => <span className={`stamp stamp-${tone}`}>{children}</span>
