import { Link } from 'react-router-dom'
import { PageHeader, ProgressBar, Stat, Empty } from '../components/ui'
import { StageBadge } from '../components/StageBadge'
import { PlanItemRow } from '../components/PlanItemRow'
import { RevisionRow } from '../components/RevisionRow'
import { useApp } from '../context/AppContext'
import { useStudy } from '../context/StudyContext'
import { useStats } from '../hooks/useStats'
import { useToday } from '../hooks/useToday'
import { activityByDate, computeStreak, lastRevisionDates, pct } from '../lib/stats'
import { isDue } from '../lib/progress'
import { formatDate, formatDuration } from '../lib/dates'
import { useMemo } from 'react'

export default function Dashboard() {
  const { semester, settings } = useApp()
  const { getProgress, planItems, history, sessions } = useStudy()
  const { overall, bySubject } = useStats()
  const today = useToday()
  const act = useMemo(() => activityByDate(history, planItems, sessions), [history, planItems, sessions])
  const todayAct = act.get(today)
  const streak = computeStreak(act, today)
  const lastRev = useMemo(() => lastRevisionDates(history), [history])
  if (!semester) return null

  const todays = planItems.filter((i) => i.plan_date === today)
  const due = semester.subtopics.filter((s) => isDue(getProgress(s), today))
    .sort((a, b) => (getProgress(a).next_revision_date ?? '').localeCompare(getProgress(b).next_revision_date ?? ''))
  const recent = semester.subtopics.map((s) => ({ s, p: getProgress(s) })).filter((x) => x.p.updated_at && (x.p.stage > 0 || x.p.last_studied_at))
    .sort((a, b) => (b.p.updated_at ?? '').localeCompare(a.p.updated_at ?? '')).slice(0, 6)
  const c = overall.counts
  const targetSec = settings.daily_target_minutes * 60
  const doneSec = todayAct?.seconds ?? 0

  return (
    <>
      <PageHeader title="Dashboard" sub={`${semester.curriculum.name} · ${semester.name}`} />
      <section className="card card-pad mb-4" aria-label="Overall progress">
        <div className="flex flex-wrap items-end justify-between gap-4">
          <div><div className="text-xs muted">Syllabus completed</div><div className="text-3xl font-semibold tabular-nums">{pct(c.completed, c.total)}%</div></div>
          <div className="grid grid-cols-3 gap-x-6 gap-y-2 sm:grid-cols-6">
            <Stat label="Subtopics" value={c.total} />
            <Stat label="Completed" value={c.completed} />
            <Stat label="Pending" value={c.pending} />
            <Stat label="1st revision" value={c.rev1} />
            <Stat label="2nd revision" value={c.rev2} />
            <Stat label="3rd revision" value={c.rev3} />
          </div>
        </div>
        <ProgressBar value={pct(c.completed, c.total)} className="mt-3" />
      </section>

      <section className="mb-4 grid gap-3 sm:grid-cols-2 lg:grid-cols-3" aria-label="Subjects">
        {semester.subjects.map((s) => {
          const g = bySubject.get(s.id)!
          return (
            <Link key={s.id} to={`/subjects/${s.id}`} className="card card-pad block transition-colors hover:border-neutral-400 dark:hover:border-neutral-600">
              <div className="flex items-start justify-between gap-2">
                <div className="min-w-0"><div className="truncate text-sm font-medium">{s.name}</div><div className="text-xs muted">{s.code}{s.category === 'elective' ? ` · ${s.electiveGroup ?? 'Elective'}` : ''}</div></div>
                <div className="text-lg font-semibold tabular-nums">{pct(g.counts.completed, g.counts.total)}%</div>
              </div>
              <ProgressBar value={pct(g.counts.completed, g.counts.total)} className="my-2.5" />
              <div className="flex justify-between text-xs muted"><span>{g.counts.completed}/{g.counts.total} subtopics</span><span>R1 {g.counts.rev1} · R2 {g.counts.rev2} · R3 {g.counts.rev3}</span></div>
            </Link>
          )
        })}
      </section>

      <div className="mb-4 grid gap-4 lg:grid-cols-2">
        <section className="card" aria-label="Today's study plan">
          <div className="flex items-center justify-between border-b border-neutral-200 px-3 py-2.5 dark:border-neutral-800"><h2 className="h-section">Today’s Study Plan</h2><Link to="/planner" className="text-xs text-blue-600">Open planner</Link></div>
          {todays.length ? <div className="divide-y divide-neutral-200 dark:divide-neutral-800">{todays.map((i) => <PlanItemRow key={i.id} item={i} today={today} mode="today" />)}</div>
            : <Empty>Nothing planned for today. Plan tomorrow’s topics in the Study Planner.</Empty>}
        </section>
        <section className="card" aria-label="Today's due revisions">
          <div className="flex items-center justify-between border-b border-neutral-200 px-3 py-2.5 dark:border-neutral-800"><h2 className="h-section">Today’s Due Revisions</h2><Link to="/revision" className="text-xs text-blue-600">Revision Center</Link></div>
          {due.length ? <div className="divide-y divide-neutral-200 dark:divide-neutral-800">{due.slice(0, 8).map((s) => <RevisionRow key={s.id} sub={s} today={today} lastRevision={lastRev.get(s.id)} />)}
            {due.length > 8 && <div className="p-2 text-center text-xs muted">+{due.length - 8} more in the Revision Center</div>}</div>
            : <Empty>No revisions due. Completed topics appear here on their revision date.</Empty>}
        </section>
      </div>

      <div className="grid gap-4 lg:grid-cols-3">
        <section className="card card-pad" aria-label="Daily study activity">
          <h2 className="h-section mb-2">Daily study activity</h2>
          <div className="mb-1 flex justify-between text-xs muted"><span>Study time today</span><span>{formatDuration(doneSec)} of {formatDuration(targetSec)}</span></div>
          <ProgressBar value={pct(doneSec, targetSec)} />
          <div className="mt-3 grid grid-cols-3 gap-2"><Stat label="Studied" value={todayAct?.studied ?? 0} /><Stat label="Revised" value={todayAct?.revised ?? 0} /><Stat label="Streak" value={`${streak}d`} /></div>
        </section>
        <section className="card card-pad" aria-label="Semester readiness">
          <h2 className="h-section mb-2">Semester readiness</h2>
          <div className="text-3xl font-semibold tabular-nums">{Math.round(overall.readiness.score)}<span className="text-base muted">/100</span></div>
          <ProgressBar value={overall.readiness.score} className="my-2" />
          <Link to="/analytics" className="text-xs text-blue-600">How this is calculated</Link>
        </section>
        <section className="card" aria-label="Recently updated topics">
          <h2 className="h-section border-b border-neutral-200 px-3 py-2.5 dark:border-neutral-800">Recently updated</h2>
          {recent.length ? <ul className="divide-y divide-neutral-200 dark:divide-neutral-800">{recent.map(({ s, p }) => (
            <li key={s.id} className="flex items-center justify-between gap-2 px-3 py-2"><div className="min-w-0"><div className="truncate text-sm">{s.title}</div><div className="text-xs muted">{s.subjectCode} · {formatDate(p.updated_at)}</div></div><StageBadge stage={p.stage} short /></li>))}</ul>
            : <Empty>Topics you study or revise will appear here.</Empty>}
        </section>
      </div>
    </>
  )
}
