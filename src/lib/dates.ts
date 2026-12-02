// All "dates" are local calendar dates formatted YYYY-MM-DD, derived in the user's own timezone.
const pad = (n: number) => String(n).padStart(2, '0')
export const toDateStr = (d: Date) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`
export const todayStr = () => toDateStr(new Date())
export const parseDate = (s: string) => { const [y, m, d] = s.split('-').map(Number); return new Date(y, m - 1, d) }
export const addDays = (s: string, n: number) => { const d = parseDate(s); d.setDate(d.getDate() + n); return toDateStr(d) }
export const diffDays = (a: string, b: string) => Math.round((parseDate(a).getTime() - parseDate(b).getTime()) / 86_400_000)
/** Local calendar date of an ISO timestamp. */
export const localDateOf = (iso: string) => toDateStr(new Date(iso))
export const weekStart = (s: string) => { const d = parseDate(s); const dow = (d.getDay() + 6) % 7; d.setDate(d.getDate() - dow); return toDateStr(d) }
export const formatDate = (s: string | null | undefined) => {
  if (!s) return '—'
  const d = s.length > 10 ? new Date(s) : parseDate(s)
  return d.toLocaleDateString(undefined, { day: 'numeric', month: 'short', year: d.getFullYear() === new Date().getFullYear() ? undefined : 'numeric' })
}
export const formatDuration = (sec: number) => {
  const h = Math.floor(sec / 3600), m = Math.floor((sec % 3600) / 60), s = sec % 60
  return h ? `${h}h ${pad(m)}m` : m ? `${m}m` : `${s}s`
}
export const clock = (sec: number) => { const h = Math.floor(sec / 3600), m = Math.floor((sec % 3600) / 60), s = sec % 60; return `${pad(h)}:${pad(m)}:${pad(s)}` }
export const timezone = () => Intl.DateTimeFormat().resolvedOptions().timeZone
