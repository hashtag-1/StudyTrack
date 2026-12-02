import type { Confidence, EventType, Priority, ProgressRow, Stage } from '../database/types'
import { addDays } from './dates'

export const STAGES: { id: Stage; label: string; short: string; action: string }[] = [
  { id: 0, label: 'Not Started', short: 'Not started', action: 'Mark completed' },
  { id: 1, label: 'Completed', short: 'Completed', action: 'First revision done' },
  { id: 2, label: 'First Revision', short: '1st revision', action: 'Second revision done' },
  { id: 3, label: 'Second Revision', short: '2nd revision', action: 'Third revision done' },
  { id: 4, label: 'Third Revision', short: '3rd revision', action: 'Fully revised' },
]
export const DEFAULT_STAGE_COLORS: Record<string, string> = { '0': '#9ca3af', '1': '#3b82f6', '2': '#eab308', '3': '#f97316', '4': '#22c55e' }
export const DEFAULT_INTERVALS = [1, 3, 7]
export const PRIORITIES: Priority[] = ['high', 'medium', 'low']
export const CONFIDENCES: Confidence[] = ['weak', 'average', 'strong']
export const NEGLECT_DAYS = 14

export const defaultProgress = (sub: { id: string; semesterId: string; subjectId: string; unitId: string; topicId: string }): ProgressRow => ({
  semester_id: sub.semesterId, subject_id: sub.subjectId, unit_id: sub.unitId, topic_id: sub.topicId, subtopic_id: sub.id,
  stage: 0, priority: 'medium', confidence: 'weak', last_studied_at: null, next_revision_date: null, completed_at: null,
  version: 0, updated_at: null,
})

/** Date of the next revision after reaching `stage`, or null when none is due. */
export function nextRevisionDate(stage: Stage, intervals: number[], from: string): string | null {
  if (stage < 1 || stage > 3) return null
  const days = intervals[stage - 1] ?? DEFAULT_INTERVALS[stage - 1]
  return addDays(from, Math.max(0, days))
}
export const eventTypeFor = (from: Stage, to: Stage): EventType => (to === 0 ? 'reset' : to === from + 1 ? 'advance' : to < from ? 'backward' : 'manual')
export const isRevisionPending = (p: ProgressRow) => p.stage >= 1 && p.stage <= 3
export const isDue = (p: ProgressRow, today: string) => isRevisionPending(p) && !!p.next_revision_date && p.next_revision_date <= today
export const isOverdue = (p: ProgressRow, today: string) => isRevisionPending(p) && !!p.next_revision_date && p.next_revision_date < today
