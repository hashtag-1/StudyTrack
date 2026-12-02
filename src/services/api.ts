import type { User } from '@supabase/supabase-js'
import type { BackupFile } from '../lib/backup'
import { db } from '../lib/supabase'
import { toAppError } from '../lib/errors'
import type {
  HistoryRow, PlanItemRow, PlanStatus, ProfileRow, ProgressRow, SessionRow, SettingsRow, Stage, EventType, Priority, Confidence,
} from '../database/types'
import type { SubtopicRef } from '../types/syllabus'

// The only module that talks to Supabase. Every call throws an AppError on failure.
async function run<T>(p: PromiseLike<{ data: T | null; error: unknown }>): Promise<T> {
  try {
    const { data, error } = await p
    if (error) throw error
    return data as T
  } catch (e) { throw toAppError(e) }
}
const one = <T>(rows: T[] | null) => (rows && rows.length ? rows[0] : null)
const planRef = (s: SubtopicRef) => ({ subject_id: s.subjectId, unit_id: s.unitId, topic_id: s.topicId, subtopic_id: s.id })

// ── profile & enrollment ──
export async function ensureProfile(user: User): Promise<ProfileRow> {
  const existing = one(await run<ProfileRow[]>(db().from('profiles').select('*').eq('id', user.id).limit(1)))
  if (existing) return existing
  const m = user.user_metadata ?? {}
  return run<ProfileRow>(db().from('profiles').upsert({
    id: user.id, email: user.email ?? null, display_name: m.full_name ?? m.name ?? null, avatar_url: m.avatar_url ?? m.picture ?? null,
  }, { onConflict: 'id' }).select().single())
}
export async function saveAcademicSelection(userId: string, sel: { facultyId: string; programId: string; semesterId: string }): Promise<ProfileRow> {
  await run(db().from('user_enrollments').upsert(
    { user_id: userId, faculty_id: sel.facultyId, program_id: sel.programId, semester_id: sel.semesterId }, { onConflict: 'user_id,semester_id' }))
  return run<ProfileRow>(db().from('profiles').update({ faculty_id: sel.facultyId, program_id: sel.programId, semester_id: sel.semesterId })
    .eq('id', userId).select().single())
}

// ── settings ──
export async function fetchSettings(userId: string): Promise<SettingsRow> {
  const row = one(await run<SettingsRow[]>(db().from('user_settings').select('*').eq('user_id', userId).limit(1)))
  if (row) return row
  return run<SettingsRow>(db().from('user_settings').upsert({ user_id: userId }, { onConflict: 'user_id' }).select().single())
}
export const saveSettings = (userId: string, patch: Partial<Omit<SettingsRow, 'user_id'>>) =>
  run<SettingsRow>(db().from('user_settings').upsert({ user_id: userId, ...patch }, { onConflict: 'user_id' }).select().single())

// ── study data ──
export const fetchProgress = (semesterId: string) => run<ProgressRow[]>(db().from('topic_progress').select('*').eq('semester_id', semesterId))
export const fetchHistory = (semesterId: string) =>
  run<HistoryRow[]>(db().from('revision_history').select('*').eq('semester_id', semesterId).order('occurred_at', { ascending: true }))
export const fetchPlanItems = (semesterId: string) =>
  run<PlanItemRow[]>(db().from('daily_study_plan_items').select('*').eq('semester_id', semesterId).order('plan_date').order('sort_order'))
export const fetchSessions = (semesterId: string) =>
  run<SessionRow[]>(db().from('study_sessions').select('*').eq('semester_id', semesterId).order('started_at'))

export const setTopicStage = (a: {
  sub: SubtopicRef; target: Stage; eventType: EventType; eventId: string; nextDate: string | null; expectedVersion: number | null
}) => run<ProgressRow>(db().rpc('set_topic_stage', {
  p_semester_id: a.sub.semesterId, p_subject_id: a.sub.subjectId, p_unit_id: a.sub.unitId, p_topic_id: a.sub.topicId,
  p_subtopic_id: a.sub.id, p_target_stage: a.target, p_event_type: a.eventType, p_client_event_id: a.eventId,
  p_next_revision_date: a.nextDate, p_expected_version: a.expectedVersion,
}))
export const setTopicMeta = (userId: string, sub: SubtopicRef, patch: { priority?: Priority; confidence?: Confidence }) =>
  run<ProgressRow>(db().from('topic_progress').upsert({
    user_id: userId, semester_id: sub.semesterId, subject_id: sub.subjectId, unit_id: sub.unitId, topic_id: sub.topicId, subtopic_id: sub.id, ...patch,
  }, { onConflict: 'user_id,subtopic_id' }).select().single())

export const addToPlan = (semesterId: string, date: string, subs: SubtopicRef[]) =>
  run<PlanItemRow[]>(db().rpc('add_to_daily_plan', { p_semester_id: semesterId, p_plan_date: date, p_items: subs.map(planRef) }))
export const removePlanItem = async (id: string) => { await run(db().from('daily_study_plan_items').delete().eq('id', id)) }
export const setPlanItemStatus = (id: string, status: PlanStatus) =>
  run<{ item: PlanItemRow; progress: ProgressRow }>(db().rpc('set_plan_item_status', { p_item_id: id, p_status: status }))
export const carryForward = (id: string, date: string) =>
  run<{ item: PlanItemRow; created: PlanItemRow }>(db().rpc('carry_forward_plan_item', { p_item_id: id, p_target_date: date }))

export const saveSession = (userId: string, s: SessionRow) =>
  run<SessionRow>(db().from('study_sessions').upsert({ user_id: userId, ...s }, { onConflict: 'user_id,client_id', ignoreDuplicates: true }).select().maybeSingle())
    .then((r) => r ?? s)

// ── backup / restore ──
export async function exportBackup(userId: string): Promise<Omit<BackupFile, 'format' | 'version' | 'exportedAt'>> {
  const [progress, revisionHistory, planItems, sessions, settings] = await Promise.all([
    run<ProgressRow[]>(db().from('topic_progress').select('*').eq('user_id', userId)),
    run<HistoryRow[]>(db().from('revision_history').select('*').eq('user_id', userId).order('occurred_at')),
    run<PlanItemRow[]>(db().from('daily_study_plan_items').select('*').eq('user_id', userId).order('plan_date')),
    run<SessionRow[]>(db().from('study_sessions').select('*').eq('user_id', userId).order('started_at')),
    fetchSettings(userId),
  ])
  const strip = <T extends object>(r: T, drop: string[]) => Object.fromEntries(Object.entries(r).filter(([k]) => !drop.includes(k))) as T
  return {
    progress: progress.map((r) => strip(r, ['id', 'user_id', 'created_at'])),
    revisionHistory: revisionHistory.map((r) => strip(r, ['id', 'user_id', 'created_at'])),
    planItems: planItems.map((r) => strip(r, ['id', 'plan_id', 'user_id', 'created_at', 'updated_at'])),
    sessions: sessions.map((r) => strip(r, ['id', 'user_id', 'created_at'])),
    settings: { theme: settings.theme, stage_colors: settings.stage_colors, revision_intervals: settings.revision_intervals, daily_target_minutes: settings.daily_target_minutes, updated_at: settings.updated_at },
  }
}

export interface ImportSummary { progressApplied: number; progressSkipped: number; history: number; planItems: number; sessions: number; settings: boolean }
/** Applies a validated backup. Never overwrites newer server records; duplicates are ignored via natural keys. */
export async function importBackup(userId: string, data: BackupFile, serverProgress: Map<string, ProgressRow>, serverSettings: SettingsRow | null,
  plan: { apply: ProgressRow[]; skipped: ProgressRow[] }): Promise<ImportSummary> {
  const chunk = <T,>(a: T[], n = 200) => Array.from({ length: Math.ceil(a.length / n) }, (_, i) => a.slice(i * n, i * n + n))
  void serverProgress
  for (const part of chunk(plan.apply))
    await run(db().from('topic_progress').upsert(part.map((p) => ({
      user_id: userId, semester_id: p.semester_id, subject_id: p.subject_id, unit_id: p.unit_id, topic_id: p.topic_id, subtopic_id: p.subtopic_id,
      stage: p.stage, priority: p.priority, confidence: p.confidence, last_studied_at: p.last_studied_at, next_revision_date: p.next_revision_date,
      completed_at: p.completed_at, version: (p.version ?? 0) + 1,
    })), { onConflict: 'user_id,subtopic_id' }))
  for (const part of chunk(data.revisionHistory))
    await run(db().from('revision_history').upsert(part.map((h) => ({
      user_id: userId, semester_id: h.semester_id, subject_id: h.subject_id, subtopic_id: h.subtopic_id, from_stage: h.from_stage,
      to_stage: h.to_stage, event_type: h.event_type, client_event_id: h.client_event_id, occurred_at: h.occurred_at,
    })), { onConflict: 'user_id,client_event_id', ignoreDuplicates: true }))
  // plans: group by (semester,date), create the plan, then add items (duplicates ignored by the database)
  const groups = new Map<string, PlanItemRow[]>()
  for (const i of data.planItems) { const k = `${i.semester_id}|${i.plan_date}`; groups.set(k, [...(groups.get(k) ?? []), i]) }
  for (const [k, items] of groups) {
    const [sem, date] = k.split('|')
    const rows = await run<PlanItemRow[]>(db().rpc('add_to_daily_plan', { p_semester_id: sem, p_plan_date: date, p_items: items.map((i) => ({ subject_id: i.subject_id, unit_id: i.unit_id, topic_id: i.topic_id, subtopic_id: i.subtopic_id })) }))
    for (const it of items) {
      if (it.status === 'planned') continue
      const target = rows.find((r) => r.subtopic_id === it.subtopic_id)
      if (target && target.status === 'planned')
        await run(db().from('daily_study_plan_items').update({ status: it.status, studied_at: it.studied_at ?? null }).eq('id', target.id))
    }
  }
  for (const part of chunk(data.sessions))
    await run(db().from('study_sessions').upsert(part.map((s) => ({
      user_id: userId, client_id: s.client_id, semester_id: s.semester_id, subject_id: s.subject_id, started_at: s.started_at,
      ended_at: s.ended_at, duration_seconds: s.duration_seconds, session_date: s.session_date,
    })), { onConflict: 'user_id,client_id', ignoreDuplicates: true }))
  let settingsApplied = false
  if (data.settings && (!serverSettings?.updated_at || !data.settings.updated_at || Date.parse(data.settings.updated_at) > Date.parse(serverSettings.updated_at))) {
    const { updated_at: _u, ...s } = data.settings
    void _u
    await saveSettings(userId, s)
    settingsApplied = true
  }
  return { progressApplied: plan.apply.length, progressSkipped: plan.skipped.length, history: data.revisionHistory.length,
    planItems: data.planItems.length, sessions: data.sessions.length, settings: settingsApplied }
}
