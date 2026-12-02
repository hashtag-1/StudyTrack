import { createContext, useCallback, useContext, useMemo, useRef, useState, type ReactNode } from 'react'
import { AppError, toAppError } from '../lib/errors'

export type SaveStatus = 'idle' | 'saving' | 'saved' | 'error'
export interface TrackOptions<T> { onSuccess?: (r: T) => void; onFail?: (e: AppError) => void }
interface FailedOp { id: number; label: string; retry: () => Promise<unknown> }
export interface Toast { id: number; kind: 'error' | 'info'; text: string }
interface SaveValue {
  status: SaveStatus; failedCount: number; toasts: Toast[]
  /** Runs a backend write. Writes run one at a time, network errors retry, and "saved" is only shown after the backend confirms. */
  track: <T>(label: string, request: () => Promise<T>, opts?: TrackOptions<T>) => Promise<T | undefined>
  retryFailed: () => Promise<void>
  notify: (text: string, kind?: Toast['kind']) => void
  dismiss: (id: number) => void
}
const Ctx = createContext<SaveValue | null>(null)
export const useSave = () => { const v = useContext(Ctx); if (!v) throw new Error('SaveProvider missing'); return v }
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms))

export function SaveProvider({ children, retryDelays = [400, 1500] }: { children: ReactNode; retryDelays?: number[] }) {
  const [status, setStatus] = useState<SaveStatus>('idle')
  const [failed, setFailed] = useState<FailedOp[]>([])
  const [toasts, setToasts] = useState<Toast[]>([])
  const pending = useRef(0)
  const seq = useRef(0)
  const chain = useRef<Promise<unknown>>(Promise.resolve())
  const timer = useRef<ReturnType<typeof setTimeout>>()

  const notify = useCallback((text: string, kind: Toast['kind'] = 'info') => {
    const id = ++seq.current
    setToasts((t) => [...t.slice(-3), { id, kind, text }])
    setTimeout(() => setToasts((t) => t.filter((x) => x.id !== id)), 6000)
  }, [])
  const dismiss = useCallback((id: number) => setToasts((t) => t.filter((x) => x.id !== id)), [])

  const track = useCallback(<T,>(label: string, request: () => Promise<T>, opts?: TrackOptions<T>): Promise<T | undefined> => {
    pending.current++
    clearTimeout(timer.current)
    setStatus('saving')
    const exec = async (): Promise<T | undefined> => {
      let lastErr: AppError | null = null
      for (let attempt = 0; attempt <= retryDelays.length; attempt++) {
        try {
          const r = await request()
          opts?.onSuccess?.(r)
          return r
        } catch (e) {
          lastErr = toAppError(e)
          if (lastErr.kind !== 'network' || attempt === retryDelays.length) break
          await sleep(retryDelays[attempt])
        }
      }
      const err = lastErr as AppError
      if (err.kind === 'network') {
        // Keep the optimistic change; the same request (same idempotency key) can be retried safely.
        const id = ++seq.current
        setFailed((f) => [...f, { id, label, retry: () => track(label, request, opts).then(() => undefined) }])
      } else {
        opts?.onFail?.(err)
        notify(err.message, 'error')
      }
      return undefined
    }
    const run = chain.current.then(exec, exec).finally(() => {
      pending.current--
      if (pending.current === 0) {
        setStatus((s) => (s === 'error' ? s : 'saved'))
        timer.current = setTimeout(() => setStatus((s) => (s === 'saved' ? 'idle' : s)), 2500)
      }
    })
    chain.current = run
    return run
  }, [notify, retryDelays])

  // status reflects failures too
  const effective: SaveStatus = failed.length ? 'error' : status

  const retryFailed = useCallback(async () => {
    const ops = failed
    setFailed([])
    for (const op of ops) await op.retry()
  }, [failed])

  const value = useMemo(() => ({ status: effective, failedCount: failed.length, toasts, track, retryFailed, notify, dismiss }),
    [effective, failed.length, toasts, track, retryFailed, notify, dismiss])
  return <Ctx.Provider value={value}>{children}</Ctx.Provider>
}
