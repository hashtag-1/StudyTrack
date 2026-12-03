import { useEffect, useRef, useState, type ReactNode } from 'react'
import { createPortal } from 'react-dom'
import { Check, ChevronDown, Loader2, AlertTriangle, MoreHorizontal, X } from 'lucide-react'
import { useSave } from '../context/SaveContext'

export function ProgressBar({ value, color, className = '' }: { value: number; color?: string; className?: string }) {
  const v = Math.max(0, Math.min(100, value))
  return (
    <div className={`h-1.5 w-full overflow-hidden rounded-full bg-neutral-200 dark:bg-neutral-800 ${className}`} role="progressbar" aria-valuenow={Math.round(v)} aria-valuemin={0} aria-valuemax={100}>
      <div className="h-full rounded-full bg-blue-600 transition-[width] duration-300" style={{ width: `${v}%`, background: color }} />
    </div>
  )
}

export function Spinner({ label = 'Loading…' }: { label?: string }) {
  return <div className="flex items-center justify-center gap-2 p-8 text-sm muted" role="status"><Loader2 className="h-4 w-4 animate-spin" />{label}</div>
}
export function ErrorBox({ title = 'Something went wrong', children, action }: { title?: string; children?: ReactNode; action?: ReactNode }) {
  return (
    <div className="card card-pad flex items-start gap-3 border-red-200 dark:border-red-900" role="alert">
      <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-red-600" />
      <div className="min-w-0 flex-1 text-sm"><p className="font-medium">{title}</p>{children && <div className="muted mt-0.5 break-words">{children}</div>}{action && <div className="mt-2">{action}</div>}</div>
    </div>
  )
}
export const Empty = ({ children }: { children: ReactNode }) => <p className="p-4 text-center text-sm muted">{children}</p>

export function PageHeader({ title, sub, right }: { title: string; sub?: ReactNode; right?: ReactNode }) {
  return (
    <div className="mb-4 flex flex-wrap items-end justify-between gap-2">
      <div className="min-w-0"><h1 className="h-page">{title}</h1>{sub && <p className="mt-0.5 text-sm muted">{sub}</p>}</div>
      {right}
    </div>
  )
}

export function Stat({ label, value, sub }: { label: string; value: ReactNode; sub?: ReactNode }) {
  return <div><div className="text-xs muted">{label}</div><div className="text-lg font-semibold tabular-nums leading-tight">{value}</div>{sub && <div className="text-xs muted">{sub}</div>}</div>
}

export function Tabs<T extends string>({ value, onChange, items }: { value: T; onChange: (v: T) => void; items: { id: T; label: string; count?: number }[] }) {
  return (
    <div className="mb-3 flex gap-1 overflow-x-auto border-b border-neutral-200 dark:border-neutral-800" role="tablist">
      {items.map((i) => (
        <button key={i.id} role="tab" aria-selected={value === i.id} onClick={() => onChange(i.id)}
          className={`-mb-px whitespace-nowrap border-b-2 px-3 py-2 text-sm ${value === i.id ? 'border-blue-600 font-medium text-neutral-900 dark:text-neutral-100' : 'border-transparent muted hover:text-neutral-900 dark:hover:text-neutral-100'}`}>
          {i.label}{i.count !== undefined && <span className="ml-1.5 rounded-full bg-neutral-100 px-1.5 py-0.5 text-xs tabular-nums dark:bg-neutral-800">{i.count}</span>}
        </button>
      ))}
    </div>
  )
}

/** Small popover menu. Rendered in a portal with fixed positioning so cards can never clip it; flips upward near the bottom edge. */
export function Menu({ items, label = 'More actions' }: { items: ({ label: string; onClick: () => void; disabled?: boolean; checked?: boolean } | 'sep')[]; label?: string }) {
  const [pos, setPos] = useState<{ top?: number; bottom?: number; right: number } | null>(null)
  const btn = useRef<HTMLButtonElement>(null)
  const panel = useRef<HTMLDivElement>(null)
  const open = pos !== null
  const toggle = () => {
    if (open) return setPos(null)
    const r = btn.current!.getBoundingClientRect()
    const right = Math.max(8, window.innerWidth - r.right)
    setPos(window.innerHeight - r.bottom < 300 ? { bottom: window.innerHeight - r.top + 4, right } : { top: r.bottom + 4, right })
  }
  useEffect(() => {
    if (!open) return
    const close = () => setPos(null)
    const onDown = (e: MouseEvent) => { if (!panel.current?.contains(e.target as Node) && !btn.current?.contains(e.target as Node)) close() }
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') close() }
    document.addEventListener('mousedown', onDown); document.addEventListener('keydown', onKey)
    window.addEventListener('scroll', close, true); window.addEventListener('resize', close)
    return () => { document.removeEventListener('mousedown', onDown); document.removeEventListener('keydown', onKey); window.removeEventListener('scroll', close, true); window.removeEventListener('resize', close) }
  }, [open])
  return (
    <>
      <button ref={btn} className="btn btn-ghost btn-sm" aria-label={label} aria-haspopup="menu" aria-expanded={open} onClick={toggle}><MoreHorizontal className="h-4 w-4" /></button>
      {pos && createPortal(
        <div ref={panel} role="menu" style={{ position: 'fixed', top: pos.top, bottom: pos.bottom, right: pos.right }}
          className="z-50 w-52 rounded-md border border-neutral-200 bg-white py-1 text-sm shadow-lg dark:border-neutral-700 dark:bg-neutral-900">
          {items.map((it, i) => it === 'sep' ? <div key={i} className="my-1 border-t border-neutral-200 dark:border-neutral-800" /> : (
            <button key={i} role="menuitem" disabled={it.disabled} onClick={() => { setPos(null); it.onClick() }}
              className="flex w-full items-center justify-between gap-2 px-3 py-1.5 text-left hover:bg-neutral-100 disabled:opacity-40 dark:hover:bg-neutral-800">
              {it.label}{it.checked && <Check className="h-3.5 w-3.5" />}
            </button>
          ))}
        </div>, document.body)}
    </>
  )
}

export function Collapsible({ title, right, defaultOpen = false, children }: { title: ReactNode; right?: ReactNode; defaultOpen?: boolean; children: ReactNode }) {
  const [open, setOpen] = useState(defaultOpen)
  return (
    <div className="card overflow-hidden">
      <button className="flex w-full items-center gap-2 px-3 py-2.5 text-left hover:bg-neutral-50 dark:hover:bg-neutral-800/50" aria-expanded={open} onClick={() => setOpen(!open)}>
        <ChevronDown className={`h-4 w-4 shrink-0 muted transition-transform ${open ? '' : '-rotate-90'}`} />
        <span className="min-w-0 flex-1 text-sm font-medium">{title}</span>{right}
      </button>
      {open && <div className="border-t border-neutral-200 dark:border-neutral-800">{children}</div>}
    </div>
  )
}

/** Header chip: Saving… / Saved / Not saved — Retry. Only claims "Saved" after the backend confirmed. */
export function SaveIndicator() {
  const { status, failedCount, retryFailed } = useSave()
  if (status === 'saving') return <span className="flex items-center gap-1.5 text-xs muted" role="status"><Loader2 className="h-3.5 w-3.5 animate-spin" />Saving…</span>
  if (status === 'error')
    return <button className="flex items-center gap-1.5 text-xs font-medium text-red-600" onClick={() => void retryFailed()}><AlertTriangle className="h-3.5 w-3.5" />{failedCount} not saved · Retry</button>
  if (status === 'saved') return <span className="flex items-center gap-1.5 text-xs text-green-600" role="status"><Check className="h-3.5 w-3.5" />Saved</span>
  return <span className="text-xs muted">All changes saved</span>
}

export function Toasts() {
  const { toasts, dismiss } = useSave()
  return (
    <div className="pointer-events-none fixed bottom-20 left-1/2 z-50 flex w-[calc(100%-2rem)] max-w-sm -translate-x-1/2 flex-col gap-2 md:bottom-6" aria-live="polite">
      {toasts.map((t) => (
        <div key={t.id} className={`pointer-events-auto flex items-start gap-2 rounded-md border px-3 py-2 text-sm shadow-lg ${t.kind === 'error' ? 'border-red-300 bg-red-50 text-red-900 dark:border-red-900 dark:bg-red-950 dark:text-red-100' : 'border-neutral-200 bg-white dark:border-neutral-700 dark:bg-neutral-900'}`}>
          <span className="flex-1">{t.text}</span>
          <button aria-label="Dismiss" onClick={() => dismiss(t.id)}><X className="h-4 w-4" /></button>
        </div>
      ))}
    </div>
  )
}
