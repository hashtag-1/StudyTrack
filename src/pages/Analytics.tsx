import { useMemo, useState } from 'react'
import { Empty, PageHeader, ProgressBar, Stat } from '../components/ui'
import { StageBadge } from '../components/StageBadge'
import { useApp } from '../context/AppContext'
import { useStudy } from '../context/StudyContext'
import { useStats } from '../hooks/useStats'
import { useToday } from '../hooks/useToday'
import { CONFIDENCE_SCORE, PRIORITY_WEIGHT, WEIGHTS } from '../lib/readiness'
import { activityByDate, detectNeglected, lastDays, lastWeeks, pct, type Neglected } from '../lib/stats'
import { NEGLECT_DAYS } from '../lib/progress'
import { formatDate, formatDuration, parseDate } from '../lib/dates'
import { unitLabel } from '../types/syllabus'

function Bars({ data, label }: { data: { key: string; a: number; b: number; title: string }[]; label: string }) {
  const max = Math.max(1, ...data.map((d) => d.a + d.b))
  return (
    <div role="img" aria-label={label}>
      <div className="flex h-24 items-end gap-1">
        {data.map((d) => (
          <div key={d.key} className="flex h-full flex-1 flex-col justify-end" title={d.title}>
            <div className="w-full rounded-t-sm bg-orange-400" style={{ height: `${(d.b / max) * 100}%` }} />
            <div className="w-full bg-blue-500" style={{ height: `${(d.a / max) * 100}%` }} />
          </div>
        ))}
      </div>
      <div className="mt-1 flex gap-1 text-[10px] muted">{data.map((d) => <span key={d.key} className="flex-1 text-center">{d.key}</span>)}</div>
    </div>
  )
}
const Legend = () => <div className="mb-2 flex gap-3 text-xs muted"><span><span className="mr-1 inline-block h-2 w-2 bg-blue-500" />Study</span><span><span className="mr-1 inline-block h-2 w-2 bg-orange-400" />Revision</span></div>

function NeglectList({ title, items, empty }: { title: string; items: Neglected[]; empty: string }) {
  return (
    <section className="card">
      <h3 className="h-section border-b border-neutral-200 px-3 py-2.5 dark:border-neutral-800">{title} <span className="font-normal muted">({items.length})</span></h3>
      {items.length ? <ul className="divide-y divide-neutral-200 dark:divide-neutral-800">{items.slice(0, 8).map((n) => (
        <li key={n.ref.id} className="flex items-center justify-between gap-2 px-3 py-2"><div className="min-w-0"><div className="truncate text-sm">{n.ref.title}</div><div className="text-xs muted">{n.ref.subjectCode} · {n.reason}</div></div><StageBadge stage={n.progress.stage} short /></li>))}</ul>
        : <Empty>{empty}</Empty>}
    </section>
  )
}

export default function Analytics() {
  const { semester } = useApp()
  const { getProgress, history, planItems, sessions } = useStudy()
  const { overall, bySubject, byUnit } = useStats()
  const today = useToday()
  const [subjectId, setSubjectId] = useState(semester?.subjects[0]?.id ?? '')
  const act = useMemo(() => activityByDate(history, planItems, sessions), [history, planItems, sessions])
  const neglected = useMemo(() => detectNeglected(semester?.subtopics ?? [], getProgress, today), [semester, getProgress, today])
  if (!semester) return null
  const days = lastDays(act, today, 14).map((d) => ({ key: String(parseDate(d.date).getDate()), a: d.studied + d.completed, b: d.revised, title: `${formatDate(d.date)}: ${d.studied + d.completed} study, ${d.revised} revision, ${formatDuration(d.seconds)}` }))
  const weeks = lastWeeks(act, today, 8).map((w) => ({ key: formatDate(w.weekStart).replace(/\s\d{4}$/, ''), a: w.studied + w.completed, b: w.revised, title: `Week of ${formatDate(w.weekStart)}: ${w.studied + w.completed} study, ${w.revised} revision, ${formatDuration(w.seconds)}` }))
  const revDone = [2, 3, 4].map((st) => history.filter((h) => h.to_stage === st && h.to_stage > h.from_stage).length)
  const subject = semester.subjectById.get(subjectId)
  const r = overall.readiness
  return (
    <>
      <PageHeader title="Analytics" sub="Calculated from your stored progress, plans and sessions." />
      <section className="card card-pad mb-4" aria-label="Semester readiness">
        <div className="flex flex-wrap items-center gap-6">
          <div><div className="text-xs muted">Semester readiness</div><div className="text-4xl font-semibold tabular-nums">{Math.round(r.score)}<span className="text-lg muted">/100</span></div></div>
          <div className="grid flex-1 gap-3 sm:grid-cols-3 sm:min-w-[22rem]">
            {[['Initial completion', WEIGHTS.completion, r.completion], ['Revision progress', WEIGHTS.revision, r.revision], ['Topic confidence', WEIGHTS.confidence, r.confidence]].map(([l, w, v]) => (
              <div key={l as string}><div className="flex justify-between text-xs"><span>{l as string} · {Math.round((w as number) * 100)}%</span><span className="tabular-nums">{Math.round(v as number)}%</span></div><ProgressBar value={v as number} className="mt-1" /></div>))}
          </div>
        </div>
        <details className="mt-3 text-sm"><summary className="cursor-pointer text-blue-600">How is this calculated?</summary>
          <div className="mt-2 space-y-1.5 text-xs muted">
            <p><b>Score = 40% completion + 35% revision + 25% confidence</b>, each averaged over <b>every</b> subtopic in the syllabus, so topics you haven’t started count as zero and can’t inflate the score.</p>
            <p>Completion: 1 once a topic is Completed or beyond, else 0. Revision: Completed 0, First Revision ⅓, Second ⅔, Third 1. Confidence (studied topics only): Weak {CONFIDENCE_SCORE.weak}, Average {CONFIDENCE_SCORE.average}, Strong {CONFIDENCE_SCORE.strong}.</p>
            <p>Topics are weighted by priority: High {PRIORITY_WEIGHT.high}, Medium {PRIORITY_WEIGHT.medium}, Low {PRIORITY_WEIGHT.low}.</p>
          </div>
        </details>
      </section>

      <section className="card mb-4 overflow-x-auto" aria-label="Subject-wise analytics">
        <h2 className="h-section border-b border-neutral-200 px-3 py-2.5 dark:border-neutral-800">Subject-wise</h2>
        <table className="w-full min-w-[32rem] text-sm"><thead className="text-left text-xs muted"><tr><th className="px-3 py-2 font-medium">Subject</th><th className="font-medium">Completed</th><th className="font-medium">R1 / R2 / R3</th><th className="px-3 font-medium">Readiness</th></tr></thead>
          <tbody className="divide-y divide-neutral-200 dark:divide-neutral-800">{semester.subjects.map((s) => { const g = bySubject.get(s.id)!; return (
            <tr key={s.id}><td className="px-3 py-2">{s.name}</td><td className="tabular-nums">{pct(g.counts.completed, g.counts.total)}%</td><td className="tabular-nums">{g.counts.rev1} / {g.counts.rev2} / {g.counts.rev3}</td>
              <td className="px-3"><div className="flex items-center gap-2"><ProgressBar value={g.readiness.score} className="w-24" /><span className="tabular-nums">{Math.round(g.readiness.score)}</span></div></td></tr>) })}</tbody></table>
      </section>

      <section className="card card-pad mb-4" aria-label="Unit-wise analytics">
        <div className="mb-3 flex items-center justify-between gap-2"><h2 className="h-section">Unit-wise</h2>
          <select className="select-sm" value={subjectId} onChange={(e) => setSubjectId(e.target.value)} aria-label="Subject">{semester.subjects.map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}</select></div>
        <div className="space-y-2.5">{subject?.units.map((u) => { const g = byUnit.get(u.id)!; return (
          <div key={u.id}><div className="flex justify-between gap-2 text-xs"><span className="truncate">{unitLabel(u)}</span><span className="shrink-0 tabular-nums muted">{g.counts.completed} done · {g.counts.pending} pending</span></div><ProgressBar value={pct(g.counts.completed, g.counts.total)} className="mt-1" /></div>) })}</div>
      </section>

      <div className="mb-4 grid gap-4 md:grid-cols-2">
        <section className="card card-pad"><h2 className="h-section mb-2">Daily activity (14 days)</h2><Legend /><Bars data={days} label="Daily study and revision activity" /></section>
        <section className="card card-pad"><h2 className="h-section mb-2">Weekly activity (8 weeks)</h2><Legend /><Bars data={weeks} label="Weekly study and revision activity" /></section>
      </div>

      <section className="card card-pad mb-4" aria-label="Revision statistics">
        <h2 className="h-section mb-2">Revisions completed</h2>
        <div className="grid grid-cols-3 gap-3"><Stat label="First" value={revDone[0]} /><Stat label="Second" value={revDone[1]} /><Stat label="Third" value={revDone[2]} /></div>
      </section>

      <h2 className="h-section mb-2">Needs attention</h2>
      <div className="grid gap-4 lg:grid-cols-3">
        <NeglectList title={`Not studied for ${NEGLECT_DAYS}+ days`} items={neglected.stale} empty="Nothing stale." />
        <NeglectList title="Low confidence" items={neglected.weak} empty="No weak-confidence topics." />
        <NeglectList title="High priority, incomplete" items={neglected.highPriority} empty="No high-priority topics pending. Set priorities in the syllabus." />
      </div>
    </>
  )
}
