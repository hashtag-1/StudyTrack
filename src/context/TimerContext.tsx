import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from 'react'
import { useStudy } from './StudyContext'
import { toDateStr } from '../lib/dates'

type TimerStatus = 'idle' | 'running' | 'paused'
interface Persisted { status: TimerStatus; startedAt: string | null; segmentStart: number | null; accumulatedMs: number; subjectId: string | null }
const KEY = 'examTracker.timer'
const EMPTY: Persisted = { status: 'idle', startedAt: null, segmentStart: null, accumulatedMs: 0, subjectId: null }

interface TimerValue {
  status: TimerStatus; elapsedSeconds: number; subjectId: string | null
  setSubject: (id: string | null) => void
  start: () => void; pause: () => void; resume: () => void; stop: () => void
}
const Ctx = createContext<TimerValue | null>(null)
export const useTimer = () => { const v = useContext(Ctx); if (!v) throw new Error('TimerProvider missing'); return v }

const load = (): Persisted => { try { return { ...EMPTY, ...JSON.parse(localStorage.getItem(KEY) ?? '{}') } } catch { return EMPTY } }

/** The running timer is kept in localStorage so a reload doesn't lose it; the finished session is saved to Supabase on Stop. */
export function TimerProvider({ children }: { children: ReactNode }) {
  const { saveSession } = useStudy()
  const [t, setT] = useState<Persisted>(load)
  const [now, setNow] = useState(Date.now())

  const persist = useCallback((n: Persisted) => { setT(n); try { localStorage.setItem(KEY, JSON.stringify(n)) } catch { /* storage unavailable */ } }, [])
  useEffect(() => {
    if (t.status !== 'running') return
    const id = setInterval(() => setNow(Date.now()), 1000)
    return () => clearInterval(id)
  }, [t.status])

  const elapsedMs = t.accumulatedMs + (t.status === 'running' && t.segmentStart ? now - t.segmentStart : 0)
  const start = useCallback(() => { const n = Date.now(); setNow(n); persist({ ...t, status: 'running', startedAt: new Date(n).toISOString(), segmentStart: n, accumulatedMs: 0 }) }, [t, persist])
  const pause = useCallback(() => { const n = Date.now(); persist({ ...t, status: 'paused', accumulatedMs: t.accumulatedMs + (t.segmentStart ? n - t.segmentStart : 0), segmentStart: null }) }, [t, persist])
  const resume = useCallback(() => { const n = Date.now(); setNow(n); persist({ ...t, status: 'running', segmentStart: n }) }, [t, persist])
  const stop = useCallback(() => {
    const n = Date.now()
    const total = t.accumulatedMs + (t.status === 'running' && t.segmentStart ? n - t.segmentStart : 0)
    const seconds = Math.round(total / 1000)
    if (t.startedAt && seconds >= 1)
      saveSession({ client_id: crypto.randomUUID(), subject_id: t.subjectId, started_at: t.startedAt, ended_at: new Date(n).toISOString(),
        duration_seconds: seconds, session_date: toDateStr(new Date(t.startedAt)) })
    persist({ ...EMPTY, subjectId: t.subjectId })
  }, [t, persist, saveSession])
  const setSubject = useCallback((id: string | null) => persist({ ...t, subjectId: id }), [t, persist])

  const value = useMemo(() => ({ status: t.status, elapsedSeconds: Math.floor(elapsedMs / 1000), subjectId: t.subjectId, setSubject, start, pause, resume, stop }),
    [t.status, elapsedMs, t.subjectId, setSubject, start, pause, resume, stop])
  return <Ctx.Provider value={value}>{children}</Ctx.Provider>
}
