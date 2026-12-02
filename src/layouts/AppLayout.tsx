import { useEffect, useState } from 'react'
import { NavLink, Outlet, useLocation, useNavigate } from 'react-router-dom'
import { BarChart3, BookOpen, CalendarCheck, LayoutDashboard, RotateCcw, Search, Settings, Timer } from 'lucide-react'
import { SaveIndicator, Toasts } from '../components/ui'
import { useAuth } from '../context/AuthContext'
import { useTimer } from '../context/TimerContext'
import { clock } from '../lib/dates'

const NAV = [
  { to: '/', label: 'Dashboard', icon: LayoutDashboard, end: true },
  { to: '/subjects', label: 'Subjects', icon: BookOpen },
  { to: '/revision', label: 'Revision', icon: RotateCcw },
  { to: '/planner', label: 'Planner', icon: CalendarCheck },
  { to: '/analytics', label: 'Analytics', icon: BarChart3 },
  { to: '/settings', label: 'Settings', icon: Settings },
]

function GlobalSearch() {
  const nav = useNavigate()
  const loc = useLocation()
  const [q, setQ] = useState('')
  useEffect(() => { if (!loc.pathname.startsWith('/subjects')) setQ('') }, [loc.pathname])
  return (
    <form className="relative w-full max-w-xs" role="search" onSubmit={(e) => { e.preventDefault(); nav(`/subjects?q=${encodeURIComponent(q.trim())}`) }}>
      <Search className="pointer-events-none absolute left-2.5 top-2 h-4 w-4 muted" />
      <input className="input h-8 pl-8" type="search" value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search syllabus" aria-label="Search the whole syllabus" />
    </form>
  )
}

function TimerChip() {
  const { status, elapsedSeconds } = useTimer()
  if (status === 'idle') return null
  return <NavLink to="/planner" className="flex items-center gap-1.5 rounded-full border border-blue-300 bg-blue-50 px-2.5 py-1 text-xs font-medium tabular-nums text-blue-800 dark:border-blue-800 dark:bg-blue-950 dark:text-blue-200"><Timer className="h-3.5 w-3.5" />{clock(elapsedSeconds)}{status === 'paused' ? ' · paused' : ''}</NavLink>
}

export default function AppLayout() {
  const { user } = useAuth()
  return (
    <div className="min-h-screen md:grid md:grid-cols-[13rem_1fr]">
      <aside className="sticky top-0 hidden h-screen flex-col border-r border-neutral-200 bg-white p-3 dark:border-neutral-800 dark:bg-neutral-900 md:flex">
        <div className="mb-4 flex items-center gap-2 px-2 py-1.5 text-sm font-semibold"><span className="grid h-6 w-6 place-items-center rounded bg-blue-600 text-xs text-white">✓</span>Exam Tracker</div>
        <nav className="flex flex-col gap-0.5" aria-label="Main">
          {NAV.map(({ to, label, icon: Icon, end }) => (
            <NavLink key={to} to={to} end={end} className={({ isActive }) => `flex items-center gap-2.5 rounded-md px-2.5 py-2 text-sm ${isActive ? 'bg-neutral-100 font-medium dark:bg-neutral-800' : 'muted hover:bg-neutral-50 dark:hover:bg-neutral-800/60'}`}>
              <Icon className="h-4 w-4" />{label === 'Revision' ? 'Revision Center' : label === 'Planner' ? 'Study Planner' : label}
            </NavLink>
          ))}
        </nav>
        <div className="mt-auto truncate px-2 text-xs muted">{user?.email}</div>
      </aside>
      <div className="min-w-0">
        <header className="sticky top-0 z-20 flex items-center gap-3 border-b border-neutral-200 bg-white/90 px-4 py-2 backdrop-blur dark:border-neutral-800 dark:bg-neutral-900/90">
          <GlobalSearch />
          <div className="ml-auto flex items-center gap-3"><TimerChip /><SaveIndicator /></div>
        </header>
        <main className="mx-auto max-w-5xl px-4 pb-24 pt-5 md:pb-10"><Outlet /></main>
      </div>
      <nav className="fixed inset-x-0 bottom-0 z-30 grid grid-cols-6 border-t border-neutral-200 bg-white pb-[env(safe-area-inset-bottom)] dark:border-neutral-800 dark:bg-neutral-900 md:hidden" aria-label="Main">
        {NAV.map(({ to, label, icon: Icon, end }) => (
          <NavLink key={to} to={to} end={end} className={({ isActive }) => `flex flex-col items-center gap-0.5 py-2 text-[10px] ${isActive ? 'font-medium text-blue-600' : 'muted'}`}>
            <Icon className="h-5 w-5" />{label}
          </NavLink>
        ))}
      </nav>
      <Toasts />
    </div>
  )
}
