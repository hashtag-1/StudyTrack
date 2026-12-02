import type { HistoryRow, PlanItemRow, ProgressRow, SessionRow } from '../database/types'
import type { SubtopicRef } from '../types/syllabus'
import { addDays, diffDays, localDateOf, weekStart } from './dates'
import { NEGLECT_DAYS } from './progress'

export interface Counts { total: number; completed: number; pending: number; rev1: number; rev2: number; rev3: number }
export function countStages(items: { stage: number }[]): Counts {
  const c: Counts = { total: items.length, completed: 0, pending: 0, rev1: 0, rev2: 0, rev3: 0 }
  for (const i of items) {
    if (i.stage >= 1) c.completed++
    if (i.stage >= 2) c.rev1++
    if (i.stage >= 3) c.rev2++
    if (i.stage >= 4) c.rev3++
  }
  c.pending = c.total - c.completed
  return c
}
export const pct = (a: number, b: number) => (b ? Math.round((a / b) * 100) : 0)

export interface DayActivity { date: string; studied: number; completed: number; revised: number; seconds: number }
const blank = (date: string): DayActivity => ({ date, studied: 0, completed: 0, revised: 0, seconds: 0 })
/** Per-day activity map built from stored records only. */
export function activityByDate(history: HistoryRow[], items: PlanItemRow[], sessions: SessionRow[]): Map<string, DayActivity> {
  const m = new Map<string, DayActivity>()
  const get = (d: string) => { let x = m.get(d); if (!x) { x = blank(d); m.set(d, x) } return x }
  for (const h of history) {
    if (h.to_stage <= h.from_stage) continue
    const a = get(localDateOf(h.occurred_at))
    if (h.to_stage === 1) a.completed++
    else if (h.to_stage >= 2) a.revised++
  }
  for (const i of items) if (i.status === 'studied' && i.studied_at) get(localDateOf(i.studied_at)).studied++
  for (const s of sessions) get(s.session_date).seconds += s.duration_seconds
  return m
}
export const hasActivity = (a: DayActivity) => a.studied + a.completed + a.revised > 0 || a.seconds > 0

export function computeStreak(act: Map<string, DayActivity>, today: string): number {
  const active = (d: string) => { const a = act.get(d); return !!a && hasActivity(a) }
  let day = active(today) ? today : addDays(today, -1)
  let n = 0
  while (active(day)) { n++; day = addDays(day, -1) }
  return n
}
export function lastDays(act: Map<string, DayActivity>, today: string, n: number): DayActivity[] {
  return Array.from({ length: n }, (_, i) => { const d = addDays(today, i - n + 1); return act.get(d) ?? blank(d) })
}
export function lastWeeks(act: Map<string, DayActivity>, today: string, n: number) {
  const start = weekStart(today)
  return Array.from({ length: n }, (_, i) => {
    const ws = addDays(start, (i - n + 1) * 7)
    const w = { weekStart: ws, studied: 0, completed: 0, revised: 0, seconds: 0 }
    for (let d = 0; d < 7; d++) { const a = act.get(addDays(ws, d)); if (a) { w.studied += a.studied; w.completed += a.completed; w.revised += a.revised; w.seconds += a.seconds } }
    return w
  })
}
/** Last forward move to a revision stage (≥2) per subtopic. */
export function lastRevisionDates(history: HistoryRow[]): Map<string, string> {
  const m = new Map<string, string>()
  for (const h of history) if (h.to_stage >= 2 && h.to_stage > h.from_stage) { const cur = m.get(h.subtopic_id); if (!cur || h.occurred_at > cur) m.set(h.subtopic_id, h.occurred_at) }
  return m
}
export interface Neglected { ref: SubtopicRef; progress: ProgressRow; reason: string }
export function detectNeglected(subs: SubtopicRef[], get: (s: SubtopicRef) => ProgressRow, today: string) {
  const stale: Neglected[] = [], weak: Neglected[] = [], highPriority: Neglected[] = []
  for (const ref of subs) {
    const p = get(ref)
    if (p.stage >= 1 && p.last_studied_at) {
      const days = diffDays(today, localDateOf(p.last_studied_at))
      if (days >= NEGLECT_DAYS) stale.push({ ref, progress: p, reason: `Not studied for ${days} days` })
    }
    if (p.stage >= 1 && p.confidence === 'weak') weak.push({ ref, progress: p, reason: 'Weak confidence' })
    if (p.priority === 'high' && p.stage < 4) highPriority.push({ ref, progress: p, reason: p.stage === 0 ? 'High priority, not started' : 'High priority, revision incomplete' })
  }
  highPriority.sort((a, b) => a.progress.stage - b.progress.stage)
  return { stale, weak, highPriority }
}
