import { NavLink, Outlet } from 'react-router-dom'
import { BarChart3, BookOpen, CalendarCheck, LayoutDashboard, RotateCcw, Settings } from 'lucide-react'
import { SaveIndicator, Toasts } from '../components/ui'
import { useAuth } from '../context/AuthContext'

const NAV = [
  { to: '/', label: 'Dashboard', icon: LayoutDashboard, end: true },
  { to: '/subjects', label: 'Subjects', icon: BookOpen },
  { to: '/revision', label: 'Revision', icon: RotateCcw },
  { to: '/planner', label: 'Planner', icon: CalendarCheck },
  { to: '/analytics', label: 'Analytics', icon: BarChart3 },
  { to: '/settings', label: 'Settings', icon: Settings },
]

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
          <div className="ml-auto flex items-center gap-3"><SaveIndicator /></div>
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