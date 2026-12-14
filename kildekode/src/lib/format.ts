const nf = new Intl.NumberFormat('en-US')
export const fmt = (x: number | null | undefined, d = 0) =>
  x == null || Number.isNaN(x) ? '–' : new Intl.NumberFormat('en-US', { minimumFractionDigits: d, maximumFractionDigits: d }).format(x)
export const compact = (x: number | null | undefined) =>
  x == null ? '–' : x >= 1e6 ? fmt(x / 1e6, 1) + 'M' : x >= 1e4 ? fmt(x / 1e3, 1) + 'K' : nf.format(Math.round(x))
export const kr = (x: number) => new Intl.NumberFormat('nb-NO', { style: 'currency', currency: 'NOK', maximumFractionDigits: 0 }).format(x)
export const pct = (x: number | null | undefined, d = 1) => (x == null ? '–' : (x > 0 ? '+' : '') + fmt(x, d) + '%')
export const isoDay = (d: Date) =>
  `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
export const duration = (sec: number | null | undefined) => {
  if (sec == null) return '–'
  const m = Math.floor(sec / 60), s = Math.round(sec % 60)
  return m ? `${m}m ${String(s).padStart(2, '0')}s` : `${s}s`
}
export function ago(ts: number) {
  const s = Date.now() / 1000 - ts
  if (s < 60) return 'now'
  if (s < 3600) return Math.round(s / 60) + 'm'
  if (s < 86400) return Math.round(s / 3600) + 'h'
  return new Date(ts * 1000).toLocaleDateString('en-GB', { day: 'numeric', month: 'short' })
}
export function tzParts(tz: string, d = new Date()) {
  const o: Record<string, string> = {}
  new Intl.DateTimeFormat('en-GB', { timeZone: tz, hourCycle: 'h23', year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', second: '2-digit', weekday: 'short' })
    .formatToParts(d).forEach((p) => (o[p.type] = p.value))
  return { y: +o.year, mo: +o.month, d: +o.day, h: +o.hour, m: +o.minute, s: +o.second, wd: o.weekday }
}
export function marketOpen(tz: string, open: number, close: number) {
  const p = tzParts(tz)
  if (p.wd === 'Sat' || p.wd === 'Sun') return false
  const m = p.h * 60 + p.m
  return m >= open && m < close
}
