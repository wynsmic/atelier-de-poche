export const euro = (n: number | null | undefined, digits?: number) => {
  if (n == null) return '—'
  const d = digits ?? (Number.isInteger(n) ? 0 : 2)
  return n.toLocaleString('fr-FR', { minimumFractionDigits: d, maximumFractionDigits: d }) + ' €'
}
export const euro0 = (n: number | null | undefined) => (n == null ? '—' : euro(Math.round(n), 0))
export const pct = (x: number) => `${Math.round(x * 100)} %`
export const score = (n: number | null) => (n == null ? '—' : n.toLocaleString('fr-FR', { maximumFractionDigits: 1 }))
export const shortDate = (iso: string) => new Date(iso).toLocaleDateString('fr-FR', { day: 'numeric', month: 'short', year: 'numeric' })
export const today = () => new Date().toISOString().slice(0, 10)
export const plural = (n: number, one: string, many = `${one}s`) => `${n} ${n > 1 ? many : one}`
