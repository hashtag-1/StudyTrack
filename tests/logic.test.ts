import { describe, expect, it } from 'vitest'
import { computeReadiness } from '../src/lib/readiness'
import { defaultProgress, eventTypeFor, isDue, isOverdue, nextRevisionDate } from '../src/lib/progress'
import { addDays, diffDays, toDateStr, weekStart } from '../src/lib/dates'
import { activityByDate, computeStreak, countStages, detectNeglected } from '../src/lib/stats'
import { matchesFilters, NO_FILTERS } from '../src/lib/filters'
import { BACKUP_FORMAT, planProgressMerge, validateBackup } from '../src/lib/backup'
import type { HistoryRow, PlanItemRow, ProgressRow } from '../src/database/types'
import type { SubtopicRef } from '../src/types/syllabus'

const sub = (id: string): SubtopicRef => ({ id, title: id, implicit: true, topicId: id, topicTitle: id, unitId: 'u', unitNumber: 1, unitTitle: null, subjectId: 's', subjectCode: 'S1', subjectName: 'S', semesterId: 'sem' })
const row = (id: string, o: Partial<ProgressRow> = {}): ProgressRow => ({ ...defaultProgress({ id, semesterId: 'sem', subjectId: 's', unitId: 'u', topicId: id }), ...o })

describe('readiness', () => {
  it('is 0 when nothing is started and never counts unstarted topics as prepared', () => {
    expect(computeReadiness([row('a'), row('b')]).score).toBe(0)
  })
  it('is 100 only when everything is fully revised with strong confidence', () => {
    const r = computeReadiness([row('a', { stage: 4, confidence: 'strong' }), row('b', { stage: 4, confidence: 'strong' })])
    expect(Math.round(r.score)).toBe(100)
  })
  it('does not treat a single study as fully prepared', () => {
    const r = computeReadiness([row('a', { stage: 1, confidence: 'strong' })])
    expect(r.completion).toBe(100); expect(r.revision).toBe(0); expect(r.score).toBeCloseTo(40 + 25)
  })
  it('weights by priority and keeps the 40/35/25 split', () => {
    const r = computeReadiness([row('a', { stage: 2, priority: 'high', confidence: 'average' }), row('b', { priority: 'low' })])
    expect(r.completion).toBeCloseTo(75)           // 3 / (3+1)
    expect(r.revision).toBeCloseTo((3 * (1 / 3) / 4) * 100)
    expect(r.score).toBeCloseTo(0.4 * r.completion + 0.35 * r.revision + 0.25 * r.confidence)
  })
})

describe('revision scheduling', () => {
  it('uses configurable intervals per stage and none for stage 0 or 4', () => {
    expect(nextRevisionDate(1, [2, 5, 9], '2026-01-01')).toBe('2026-01-03')
    expect(nextRevisionDate(2, [2, 5, 9], '2026-01-01')).toBe('2026-01-06')
    expect(nextRevisionDate(3, [2, 5, 9], '2026-01-01')).toBe('2026-01-10')
    expect(nextRevisionDate(4, [2, 5, 9], '2026-01-01')).toBeNull()
    expect(nextRevisionDate(0, [2, 5, 9], '2026-01-01')).toBeNull()
  })
  it('classifies event types', () => {
    expect(eventTypeFor(1, 2)).toBe('advance'); expect(eventTypeFor(3, 1)).toBe('backward')
    expect(eventTypeFor(0, 3)).toBe('manual'); expect(eventTypeFor(2, 0)).toBe('reset')
  })
  it('detects due and overdue revisions', () => {
    const p = row('a', { stage: 1, next_revision_date: '2026-03-10' })
    expect(isDue(p, '2026-03-10')).toBe(true); expect(isOverdue(p, '2026-03-10')).toBe(false)
    expect(isOverdue(p, '2026-03-11')).toBe(true); expect(isDue(row('a', { stage: 4, next_revision_date: '2026-03-01' }), '2026-03-11')).toBe(false)
  })
})

describe('dates (local calendar)', () => {
  it('adds days across month and DST boundaries', () => {
    expect(addDays('2026-02-27', 2)).toBe('2026-03-01'); expect(addDays('2026-03-08', 1)).toBe('2026-03-09')
    expect(diffDays('2026-03-10', '2026-03-01')).toBe(9); expect(toDateStr(new Date(2026, 0, 5))).toBe('2026-01-05')
    expect(weekStart('2026-03-12')).toBe('2026-03-09')
  })
})

describe('stats', () => {
  it('counts cumulative revision stages', () => {
    const c = countStages([{ stage: 0 }, { stage: 1 }, { stage: 2 }, { stage: 4 }])
    expect(c).toEqual({ total: 4, completed: 3, pending: 1, rev1: 2, rev2: 1, rev3: 1 })
  })
  it('computes activity and streaks from stored records only', () => {
    const at = (d: string) => new Date(`${d}T12:00:00`).toISOString()
    const h = (d: string, from: number, to: number): HistoryRow => ({ id: d + to, client_event_id: d + to, subtopic_id: 'a', subject_id: 's', semester_id: 'sem', from_stage: from as 0, to_stage: to as 1, event_type: 'advance', occurred_at: at(d) })
    const items: PlanItemRow[] = [{ id: '1', plan_id: 'p', semester_id: 'sem', plan_date: '2026-03-09', subject_id: 's', unit_id: 'u', topic_id: 't', subtopic_id: 'a', status: 'studied', studied_at: at('2026-03-09'), sort_order: 0 }]
    const act = activityByDate([h('2026-03-10', 0, 1), h('2026-03-11', 1, 2)], items, [])
    expect(act.get('2026-03-10')?.completed).toBe(1); expect(act.get('2026-03-11')?.revised).toBe(1); expect(act.get('2026-03-09')?.studied).toBe(1)
    expect(computeStreak(act, '2026-03-11')).toBe(3)
    expect(computeStreak(act, '2026-03-12')).toBe(3)   // today not yet active: streak is still alive
    expect(computeStreak(act, '2026-03-14')).toBe(0)
  })
  it('detects neglected topics', () => {
    const old = new Date(Date.now() - 20 * 86400000).toISOString()
    const rows = new Map([['a', row('a', { stage: 1, last_studied_at: old, confidence: 'weak' })], ['b', row('b', { priority: 'high' })]])
    const n = detectNeglected([sub('a'), sub('b')], (s) => rows.get(s.id)!, toDateStr(new Date()))
    expect(n.stale.map((x) => x.ref.id)).toEqual(['a']); expect(n.weak).toHaveLength(1); expect(n.highPriority.map((x) => x.ref.id)).toEqual(['b'])
  })
})

describe('filters', () => {
  it('combines completion, stage, priority and confidence', () => {
    const p = row('a', { stage: 2, priority: 'high', confidence: 'strong' })
    expect(matchesFilters(p, NO_FILTERS)).toBe(true)
    expect(matchesFilters(p, { ...NO_FILTERS, completion: 'not-completed' })).toBe(false)
    expect(matchesFilters(p, { completion: 'completed', stage: 2, priority: 'high', confidence: 'strong' })).toBe(true)
    expect(matchesFilters(p, { ...NO_FILTERS, stage: 3 })).toBe(false)
  })
})

describe('backup validation', () => {
  const good = { format: BACKUP_FORMAT, version: 1, exportedAt: new Date().toISOString(), progress: [], revisionHistory: [], planItems: [], sessions: [], settings: null }
  it('accepts a well-formed backup', () => expect(validateBackup(good).ok).toBe(true))
  it('rejects wrong format, bad stages and bad ids', () => {
    expect(validateBackup({ ...good, format: 'x' }).ok).toBe(false)
    expect(validateBackup({ ...good, progress: [{ ...row('a'), stage: 9 }] }).ok).toBe(false)
    expect(validateBackup({ ...good, revisionHistory: [{ semester_id: 's', subject_id: 's', subtopic_id: 'a', from_stage: 0, to_stage: 1, event_type: 'advance', client_event_id: 'nope', occurred_at: new Date().toISOString() }] }).ok).toBe(false)
    expect(validateBackup(null).ok).toBe(false)
  })
  it('does not overwrite newer server records', () => {
    const server = new Map([['a', row('a', { updated_at: '2026-03-02T00:00:00Z' })], ['b', row('b', { updated_at: '2026-03-01T00:00:00Z' })]])
    const m = planProgressMerge([row('a', { updated_at: '2026-03-01T00:00:00Z' }), row('b', { updated_at: '2026-03-05T00:00:00Z' }), row('c', { updated_at: '2026-01-01T00:00:00Z' })], server)
    expect(m.apply.map((r) => r.subtopic_id).sort()).toEqual(['b', 'c']); expect(m.skipped.map((r) => r.subtopic_id)).toEqual(['a'])
  })
})
