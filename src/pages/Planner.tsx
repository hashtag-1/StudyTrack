
import { useEffect, useMemo, useRef, useState } from 'react'
import { Plus } from 'lucide-react'
import { Collapsible, Empty, PageHeader, Tabs } from '../components/ui'
import { PlanItemRow } from '../components/PlanItemRow'
import { SubtopicRow } from '../components/SubtopicRow'
import { useApp } from '../context/AppContext'
import { useStudy } from '../context/StudyContext'
import { useToday } from '../hooks/useToday'
import { addDays, formatDate } from '../lib/dates'
import { unitLabel } from '../types/syllabus'

type Tab = 'today' | 'plan' | 'history'

/** Checkbox for a whole topic: selects/clears all of its (not yet planned) subtopics at once. */
function TopicSelect({
  title,
  ids,
  picked,
  onToggle,
}: {
  title: string
  ids: string[]
  picked: Set<string>
  onToggle: (ids: string[], on: boolean) => void
}) {
  const ref = useRef<HTMLInputElement>(null)
  const chosen = ids.filter((id) => picked.has(id)).length
  const all = ids.length > 0 && chosen === ids.length

  useEffect(() => {
    if (ref.current) ref.current.indeterminate = chosen > 0 && !all
  }, [chosen, all])

  return (
    <label className="flex cursor-pointer items-center gap-2.5 bg-neutral-50 px-3 py-1.5 text-xs font-semibold dark:bg-neutral-800/40">
      <input
        ref={ref}
        type="checkbox"
        className="h-4 w-4 shrink-0 accent-blue-600"
        checked={all}
        disabled={ids.length === 0}
        onChange={(e) => onToggle(ids, e.target.checked)}
        aria-label={`Select topic ${title}`}
      />
      <span className="min-w-0 flex-1">{title}</span>
      <span className="font-normal muted">
        {ids.length === 0 ? 'All planned' : `${ids.length} subtopics`}
      </span>
    </label>
  )
}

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

  const earlier = planItems.filter(
    (i) =>
      i.plan_date < today &&
      (i.status === 'planned' || i.status === 'not_completed'),
  )

  const forDate = planItems.filter((i) => i.plan_date === planDate)

  const plannedIds = useMemo(
    () => new Set(forDate.map((i) => i.subtopic_id)),
    [forDate],
  )

  if (!semester) return null

  const subject = semester.subjectById.get(subjectId)

  const toggleMany = (ids: string[], on: boolean) =>
    setPicked((p) => {
      const n = new Set(p)
      for (const id of ids) {
        if (on) n.add(id)
        else n.delete(id)
      }
      return n
    })

  const toggle = (id: string, on: boolean) => toggleMany([id], on)

  const add = async () => {
    setAdding(true)
    try {
      const subs = [...picked]
        .map((id) => semester.byId.get(id))
        .filter((x): x is NonNullable<typeof x> => !!x)

      await addToPlan(planDate, subs)
      setPicked(new Set())
    } finally {
      setAdding(false)
    }
  }

  return (
    <>
      <PageHeader
        title="Study Planner"
        sub="Plan what to study. Independent of revision scheduling."
      />

      <Tabs
        value={tab}
        onChange={setTab}
        items={[
          { id: 'today', label: 'Today’s list', count: todays.length },
          { id: 'plan', label: 'Plan ahead' },
          { id: 'history', label: 'History' },
        ]}
      />

      {tab === 'today' && (
        <div className="space-y-4">
          <div className="card">
            {todays.length ? (
              <div className="divide-y divide-neutral-200 dark:divide-neutral-800">
                {todays.map((i) => (
                  <PlanItemRow
                    key={i.id}
                    item={i}
                    today={today}
                    mode="today"
                  />
                ))}
              </div>
            ) : (
              <Empty>
                Nothing planned for today. Use “Plan ahead” to choose topics
                for tomorrow.
              </Empty>
            )}
          </div>

          {earlier.length > 0 && (
            <Collapsible
              title={`Unfinished from earlier days (${earlier.length})`}
              defaultOpen
            >
              <div className="divide-y divide-neutral-200 dark:divide-neutral-800">
                {earlier.map((i) => (
                  <div key={i.id}>
                    <div className="px-3 pt-2 text-xs muted">
                      Planned for {formatDate(i.plan_date)}
                    </div>
                    <PlanItemRow item={i} today={today} mode="today" />
                  </div>
                ))}
              </div>

              <div className="border-t border-neutral-200 p-2 text-right dark:border-neutral-800">
                <button
                  className="btn btn-sm"
                  onClick={() =>
                    earlier.forEach((i) => carryForward(i.id, today))
                  }
                >
                  Carry all to today
                </button>
              </div>
            </Collapsible>
          )}
        </div>
      )}

      {tab === 'plan' && (
        <div className="grid gap-4 lg:grid-cols-[1fr_20rem]">
          <div className="min-w-0">
            <div className="mb-3 flex flex-wrap items-center gap-2">
              <select
                className="input w-auto"
                value={subjectId}
                onChange={(e) => setSubjectId(e.target.value)}
                aria-label="Subject"
              >
                {semester.subjects.map((s) => (
                  <option key={s.id} value={s.id}>
                    {s.name}
                  </option>
                ))}
              </select>

              <span className="text-xs muted">Selected: {picked.size}</span>
            </div>

            <div className="space-y-2">
              {subject?.units.map((u) => (
                <Collapsible
                  key={u.id}
                  title={unitLabel(u)}
                  right={
                    <span className="text-xs muted">
                      {u.subtopics.filter((s) => picked.has(s.id)).length || ''}
                    </span>
                  }
                >
                  <div className="divide-y divide-neutral-200 dark:divide-neutral-800">
                    {u.topics.map((t) => (
                      <div key={t.id}>
                        {!(
                          t.subtopics.length === 1 &&
                          t.subtopics[0].implicit
                        ) && (
                          <TopicSelect
                            title={t.title}
                            ids={t.subtopics
                              .filter((s) => !plannedIds.has(s.id))
                              .map((s) => s.id)}
                            picked={picked}
                            onToggle={toggleMany}
                          />
                        )}

                        {t.subtopics.map((s) => (
                          <SubtopicRow
                            key={s.id}
                            sub={s}
                            hideControls
                            select={{
                              checked:
                                picked.has(s.id) || plannedIds.has(s.id),
                              disabled: plannedIds.has(s.id),
                              onChange: (v) => toggle(s.id, v),
                              note: plannedIds.has(s.id)
                                ? 'Already in plan'
                                : undefined,
                            }}
                          />
                        ))}
                      </div>
                    ))}
                  </div>
                </Collapsible>
              ))}
            </div>
          </div>

          <aside className="lg:sticky lg:top-16 lg:self-start">
            <div className="card card-pad mb-3">
              <label className="block text-sm font-medium">
                Plan for
                <input
                  type="date"
                  className="input mt-1"
                  min={today}
                  value={planDate}
                  onChange={(e) => setDate(e.target.value)}
                />
              </label>

              <p className="mt-1 text-xs muted">
                {planDate === tomorrow ? 'Tomorrow' : formatDate(planDate)}.
                It becomes the study list on that day.
              </p>

              <button
                className="btn btn-primary mt-3 w-full"
                disabled={!picked.size || adding}
                onClick={add}
              >
                <Plus className="h-4 w-4" />
                Add {picked.size || ''} to plan
              </button>
            </div>

            <div className="card">
              <h2 className="h-section border-b border-neutral-200 px-3 py-2.5 dark:border-neutral-800">
                Planned ({forDate.length})
              </h2>

              {forDate.length ? (
                <div className="divide-y divide-neutral-200 dark:divide-neutral-800">
                  {forDate.map((i) => (
                    <PlanItemRow
                      key={i.id}
                      item={i}
                      today={today}
                      mode="plan"
                    />
                  ))}
                </div>
              ) : (
                <Empty>No topics planned for this date yet.</Empty>
              )}
            </div>
          </aside>
        </div>
      )}
    </>
  )
}
