import { useMemo, useState } from 'react'
import { Plus } from 'lucide-react'
import { Collapsible, Empty, PageHeader, Tabs } from '../components/ui'
import { PlanItemRow } from '../components/PlanItemRow'
import { SubtopicRow } from '../components/SubtopicRow'
import { TimerCard } from '../components/TimerCard'
import { useApp } from '../context/AppContext'
import { useStudy } from '../context/StudyContext'
import { useToday } from '../hooks/useToday'
import { addDays, formatDate } from '../lib/dates'
import { unitLabel } from '../types/syllabus'

type Tab = 'today' | 'plan' | 'history'

export default function Planner() {
  const { semester } = useApp()
  const { planItems, addToPlan, carryForward } = useStudy()
  const today = useToday()
  const tomorrow = addDays(today, 1)
  const [tab, setTab] = useState<Tab>('today')
  const [date, setDate] = useState<string>('')
  const planDate = date && date >= today ? date : tomorrow
  const [subjectId, setSubjectId] = useState(semester?.subjects[0]?.id ?? '')
  const [picked, setPicked] = useState<Set<string>>(new Set())
  const [adding, setAdding] = useState(false)

  const todays = planItems.filter((i) => i.plan_date === today)
  const earlier = planItems.filter((i) => i.plan_date < today && (i.status === 'planned' || i.status === 'not_completed'))
  const forDate = planItems.filter((i) => i.plan_date === planDate)
  const plannedIds = useMemo(() => new Set(forDate.map((i) => i.subtopic_id)), [forDate])
  const history = useMemo(() => {
    const m = new Map<string, typeof planItems>()
    for (const i of planItems) if (i.plan_date <= today) m.set(i.plan_date, [...(m.get(i.plan_date) ?? []), i])
    return [...m.entries()].sort((a, b) => b[0].localeCompare(a[0]))
  }, [planItems, today])
  if (!semester) return null
  const subject = semester.subjectById.get(subjectId)

  const toggle = (id: string, on: boolean) => setPicked((p) => { const n = new Set(p); if (on) n.add(id); else n.delete(id); return n })
  const add = async () => {
    setAdding(true)
    const subs = [...picked].map((id) => semester.byId.get(id)).filter((x): x is NonNullable<typeof x> => !!x)
    await addToPlan(planDate, subs)
    setPicked(new Set()); setAdding(false)
  }
  return (
    <>
      <PageHeader title="Study Planner" sub="Plan what to study. Independent of revision scheduling." />
      <TimerCard />
      <Tabs value={tab} onChange={setTab} items={[{ id: 'today', label: 'Today’s list', count: todays.length }, { id: 'plan', label: 'Plan ahead' }, { id: 'history', label: 'History' }]} />

      {tab === 'today' && (
        <div className="space-y-4">
          <div className="card">
            {todays.length ? <div className="divide-y divide-neutral-200 dark:divide-neutral-800">{todays.map((i) => <PlanItemRow key={i.id} item={i} today={today} mode="today" />)}</div>
              : <Empty>Nothing planned for today. Use “Plan ahead” to choose topics for tomorrow.</Empty>}
          </div>
          {earlier.length > 0 && (
            <Collapsible title={`Unfinished from earlier days (${earlier.length})`} defaultOpen>
              <div className="divide-y divide-neutral-200 dark:divide-neutral-800">{earlier.map((i) => (
                <div key={i.id}><div className="px-3 pt-2 text-xs muted">Planned for {formatDate(i.plan_date)}</div><PlanItemRow item={i} today={today} mode="today" /></div>))}</div>
              <div className="border-t border-neutral-200 p-2 text-right dark:border-neutral-800">
                <button className="btn btn-sm" onClick={() => earlier.forEach((i) => carryForward(i.id, today))}>Carry all to today</button></div>
            </Collapsible>
          )}
        </div>
      )}

      {tab === 'plan' && (
        <div className="grid gap-4 lg:grid-cols-[1fr_20rem]">
          <div className="min-w-0">
            <div className="mb-3 flex flex-wrap items-center gap-2">
              <select className="input w-auto" value={subjectId} onChange={(e) => setSubjectId(e.target.value)} aria-label="Subject">{semester.subjects.map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}</select>
              <span className="text-xs muted">Selected: {picked.size}</span>
            </div>
            <div className="space-y-2">
              {subject?.units.map((u) => (
                <Collapsible key={u.id} title={unitLabel(u)} right={<span className="text-xs muted">{u.subtopics.filter((s) => picked.has(s.id)).length || ''}</span>}>
                  <div className="divide-y divide-neutral-200 dark:divide-neutral-800">
                    {u.topics.map((t) => (
                      <div key={t.id}>
                        {!(t.subtopics.length === 1 && t.subtopics[0].implicit) && <div className="bg-neutral-50 px-3 py-1.5 text-xs font-semibold dark:bg-neutral-800/40">{t.title}</div>}
                        {t.subtopics.map((s) => <SubtopicRow key={s.id} sub={s} hideControls select={{ checked: picked.has(s.id) || plannedIds.has(s.id), disabled: plannedIds.has(s.id), onChange: (v) => toggle(s.id, v), note: plannedIds.has(s.id) ? 'Already in plan' : undefined }} />)}
                      </div>
                    ))}
                  </div>
                </Collapsible>
              ))}
            </div>
          </div>
          <aside className="lg:sticky lg:top-16 lg:self-start">
            <div className="card card-pad mb-3">
              <label className="block text-sm font-medium">Plan for
                <input type="date" className="input mt-1" min={today} value={planDate} onChange={(e) => setDate(e.target.value)} /></label>
              <p className="mt-1 text-xs muted">{planDate === tomorrow ? 'Tomorrow' : formatDate(planDate)}. It becomes the study list on that day.</p>
              <button className="btn btn-primary mt-3 w-full" disabled={!picked.size || adding} onClick={add}><Plus className="h-4 w-4" />Add {picked.size || ''} to plan</button>
            </div>
            <div className="card">
              <h2 className="h-section border-b border-neutral-200 px-3 py-2.5 dark:border-neutral-800">Planned ({forDate.length})</h2>
              {forDate.length ? <div className="divide-y divide-neutral-200 dark:divide-neutral-800">{forDate.map((i) => <PlanItemRow key={i.id} item={i} today={today} mode="plan" />)}</div> : <Empty>No topics planned for this date yet.</Empty>}
            </div>
          </aside>
        </div>
      )}

      {tab === 'history' && (
        <div className="space-y-2">
          {history.length === 0 && <Empty>No past plans yet.</Empty>}
          {history.map(([d, items]) => (
            <Collapsible key={d} title={formatDate(d)} right={<span className="text-xs muted">{items.filter((i) => i.status === 'studied').length}/{items.length} studied</span>}>
              <div className="divide-y divide-neutral-200 dark:divide-neutral-800">{items.map((i) => <PlanItemRow key={i.id} item={i} today={today} mode="history" />)}</div>
            </Collapsible>
          ))}
        </div>
      )}
    </>
  )
}
