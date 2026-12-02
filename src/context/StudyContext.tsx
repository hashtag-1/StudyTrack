import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import { useAuth } from './AuthContext'
import { useApp } from './AppContext'
import { useSave } from './SaveContext'
import * as api from '../services/api'
import { defaultProgress, eventTypeFor, nextRevisionDate } from '../lib/progress'
import { todayStr } from '../lib/dates'
import { planProgressMerge, validateBackup, type BackupFile, BACKUP_FORMAT, BACKUP_VERSION } from '../lib/backup'
import type { Confidence, HistoryRow, PlanItemRow, PlanStatus, Priority, ProgressRow, SessionRow, Stage } from '../database/types'
import type { SubtopicRef } from '../types/syllabus'

interface StudyValue {
  loading: boolean; error: string | null
  progressMap: Map<string, ProgressRow>
  getProgress: (s: SubtopicRef) => ProgressRow
  history: HistoryRow[]; planItems: PlanItemRow[]; sessions: SessionRow[]
  setStage: (s: SubtopicRef, target: Stage) => void
  advance: (s: SubtopicRef) => void
  setMeta: (s: SubtopicRef, patch: { priority?: Priority; confidence?: Confidence }) => void
  addToPlan: (date: string, subs: SubtopicRef[]) => Promise<void>
  removePlanItem: (id: string) => void
  setPlanItemStatus: (id: string, status: PlanStatus) => void
  carryForward: (id: string, date: string) => void
  saveSession: (s: Omit<SessionRow, 'semester_id'>) => void
  refresh: () => Promise<void>
  exportBackup: () => Promise<BackupFile>
  previewBackup: (raw: unknown) => { ok: true; data: BackupFile; apply: number; skipped: number } | { ok: false; errors: string[] }
  importBackup: (data: BackupFile) => Promise<api.ImportSummary>
}
const Ctx = createContext<StudyValue | null>(null)
export const useStudy = () => { const v = useContext(Ctx); if (!v) throw new Error('StudyProvider missing'); return v }

export function StudyProvider({ children }: { children: ReactNode }) {
  const { user } = useAuth()
  const { semester, settings } = useApp()
  const { track, notify } = useSave()
  const [progressMap, setProgressMap] = useState<Map<string, ProgressRow>>(new Map())
  const [history, setHistory] = useState<HistoryRow[]>([])
  const [planItems, setPlanItems] = useState<PlanItemRow[]>([])
  const [sessions, setSessions] = useState<SessionRow[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const progressRef = useRef(progressMap)
  progressRef.current = progressMap
  const semId = semester?.id

  const refresh = useCallback(async () => {
    if (!semId) return
    const [p, h, i, s] = await Promise.all([api.fetchProgress(semId), api.fetchHistory(semId), api.fetchPlanItems(semId), api.fetchSessions(semId)])
    setProgressMap(new Map(p.map((r) => [r.subtopic_id, r])))
    setHistory(h); setPlanItems(i); setSessions(s)
  }, [semId])

  useEffect(() => {
    if (!semId || !user) return
    let alive = true
    setLoading(true); setError(null)
    refresh().catch((e: Error) => { if (alive) setError(e.message) }).finally(() => { if (alive) setLoading(false) })
    return () => { alive = false }
  }, [semId, user, refresh])

  // Pull changes made on other devices when the tab becomes visible again.
  useEffect(() => {
    const onVis = () => { if (document.visibilityState === 'visible') void refresh().catch(() => undefined) }
    document.addEventListener('visibilitychange', onVis)
    return () => document.removeEventListener('visibilitychange', onVis)
  }, [refresh])

  const getProgress = useCallback((s: SubtopicRef) => progressMap.get(s.id) ?? defaultProgress(s), [progressMap])
  const put = (row: ProgressRow) => setProgressMap((m) => new Map(m).set(row.subtopic_id, row))
  /** Merge a server row unless a newer local (optimistic) stage is already in place. */
  const mergeServer = (row: ProgressRow) => setProgressMap((m) => {
    const cur = m.get(row.subtopic_id)
    if (cur && cur.stage !== row.stage) return m
    return new Map(m).set(row.subtopic_id, row)
  })

  const setStage = useCallback((sub: SubtopicRef, target: Stage) => {
    if (!user) return
    const cur = progressRef.current.get(sub.id) ?? defaultProgress(sub)
    if (cur.stage === target) return
    const from = cur.stage
    const eventType = eventTypeFor(from, target)
    const eventId = crypto.randomUUID()
    const nowIso = new Date().toISOString()
    const nextDate = nextRevisionDate(target, settings.revision_intervals, todayStr())
    const expectedVersion = cur.version > 0 ? cur.version : null
    put({ ...cur, stage: target, next_revision_date: nextDate, completed_at: target === 0 ? null : cur.completed_at ?? nowIso,
      last_studied_at: target > from ? nowIso : cur.last_studied_at, version: (cur.version || 1) + 1, updated_at: nowIso })
    const hist: HistoryRow = { id: eventId, client_event_id: eventId, subtopic_id: sub.id, subject_id: sub.subjectId, semester_id: sub.semesterId,
      from_stage: from, to_stage: target, event_type: eventType, occurred_at: nowIso }
    setHistory((h) => [...h, hist])
    void track(`Update “${sub.title}”`, () => api.setTopicStage({ sub, target, eventType, eventId, nextDate, expectedVersion }), {
      onSuccess: mergeServer,
      onFail: (e) => {
        setHistory((h) => h.filter((x) => x.id !== eventId))
        if (e.kind === 'stale') void refresh()
        else setProgressMap((m) => { const n = new Map(m); if (cur.version > 0 || cur.updated_at) n.set(sub.id, cur); else n.delete(sub.id); return n })
      },
    })
  }, [user, settings.revision_intervals, track, refresh])

  const advance = useCallback((sub: SubtopicRef) => {
    const cur = progressRef.current.get(sub.id)?.stage ?? 0
    if (cur < 4) setStage(sub, (cur + 1) as Stage)
  }, [setStage])

  const setMeta = useCallback((sub: SubtopicRef, patch: { priority?: Priority; confidence?: Confidence }) => {
    if (!user) return
    const cur = progressRef.current.get(sub.id) ?? defaultProgress(sub)
    put({ ...cur, ...patch, version: cur.version || 1, updated_at: new Date().toISOString() })
    void track(`Update “${sub.title}”`, () => api.setTopicMeta(user.id, sub, patch), {
      onSuccess: (row) => setProgressMap((m) => { const c = m.get(row.subtopic_id); return new Map(m).set(row.subtopic_id, c ? { ...c, version: row.version, updated_at: row.updated_at } : row) }),
      onFail: () => setProgressMap((m) => new Map(m).set(sub.id, cur)),
    })
  }, [user, track])

  const addToPlan = useCallback(async (date: string, subs: SubtopicRef[]) => {
    if (!semId || !subs.length) return
    await track('Save study plan', () => api.addToPlan(semId, date, subs), {
      onSuccess: (rows) => setPlanItems((items) => [...items.filter((i) => i.plan_date !== date), ...rows]),
    })
  }, [semId, track])

  const removePlanItem = useCallback((id: string) => {
    const prev = planItems
    setPlanItems((l) => l.filter((i) => i.id !== id))
    void track('Remove from plan', () => api.removePlanItem(id), { onFail: () => setPlanItems(prev) })
  }, [planItems, track])

  const setPlanItemStatus = useCallback((id: string, status: PlanStatus) => {
    const prev = planItems
    const now = new Date().toISOString()
    setPlanItems((l) => l.map((i) => (i.id === id ? { ...i, status, studied_at: status === 'studied' ? i.studied_at ?? now : null } : i)))
    void track('Update today’s list', () => api.setPlanItemStatus(id, status), {
      onSuccess: ({ item, progress }) => { setPlanItems((l) => l.map((i) => (i.id === id ? item : i))); mergeServer(progress) },
      onFail: () => setPlanItems(prev),
    })
  }, [planItems, track])

  const carryForward = useCallback((id: string, date: string) => {
    void track('Carry forward', () => api.carryForward(id, date), {
      onSuccess: ({ item, created }) => setPlanItems((l) => [...l.filter((i) => i.id !== id && i.id !== created.id), item, created]),
    })
  }, [track])

  const saveSession = useCallback((s: Omit<SessionRow, 'semester_id'>) => {
    if (!user || !semId) return
    const row: SessionRow = { ...s, semester_id: semId }
    setSessions((l) => [...l, row])
    void track('Save study session', () => api.saveSession(user.id, row), {
      onFail: () => setSessions((l) => l.filter((x) => x.client_id !== row.client_id)),
    })
  }, [user, semId, track])

  const exportBackup = useCallback(async (): Promise<BackupFile> => {
    if (!user) throw new Error('Not signed in')
    const body = await api.exportBackup(user.id)
    return { format: BACKUP_FORMAT, version: BACKUP_VERSION, exportedAt: new Date().toISOString(), ...body }
  }, [user])

  const previewBackup = useCallback((raw: unknown) => {
    const v = validateBackup(raw)
    if (!v.ok) return v
    const { apply, skipped } = planProgressMerge(v.data.progress, progressRef.current)
    return { ok: true as const, data: v.data, apply: apply.length, skipped: skipped.length }
  }, [])

  const importBackup = useCallback(async (data: BackupFile) => {
    if (!user) throw new Error('Not signed in')
    const server = await api.fetchProgress(semId ?? '').catch(() => [] as ProgressRow[])
    const all = new Map(progressRef.current)
    for (const r of server) all.set(r.subtopic_id, r)
    const plan = planProgressMerge(data.progress, all)
    const summary = await api.importBackup(user.id, data, all, settings, plan)
    await refresh()
    notify('Backup restored.')
    return summary
  }, [user, semId, settings, refresh, notify])

  const value = useMemo<StudyValue>(() => ({
    loading, error, progressMap, getProgress, history, planItems, sessions, setStage, advance, setMeta, addToPlan, removePlanItem,
    setPlanItemStatus, carryForward, saveSession, refresh, exportBackup, previewBackup, importBackup,
  }), [loading, error, progressMap, getProgress, history, planItems, sessions, setStage, advance, setMeta, addToPlan, removePlanItem,
    setPlanItemStatus, carryForward, saveSession, refresh, exportBackup, previewBackup, importBackup])
  return <Ctx.Provider value={value}>{children}</Ctx.Provider>
}
