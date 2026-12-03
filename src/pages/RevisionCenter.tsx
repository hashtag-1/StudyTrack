
import { useMemo, useState } from 'react'
import { Empty, PageHeader, Tabs } from '../components/ui'
import { RevisionRow } from '../components/RevisionRow'
import { useApp } from '../context/AppContext'
import { useStudy } from '../context/StudyContext'
import { useToday } from '../hooks/useToday'
import { isDue, isOverdue } from '../lib/progress'
import { lastRevisionDates } from '../lib/stats'

type Tab = 'today' | 'overdue' | 's1' | 's2' | 's3'

/** Independent of the daily study plan: driven only by revision stage and next revision date. */
export default function RevisionCenter() {
  const { semester } = useApp()
  const { getProgress, history } = useStudy()
  const today = useToday()

  const [tab, setTab] = useState<Tab>('today')

  const lastRev = useMemo(
    () => lastRevisionDates(history),
    [history],
  )

  const lists = useMemo(() => {
    const subs = (semester?.subtopics ?? []).map((s) => ({
      s,
      p: getProgress(s),
    }))

    const byDate = (
      a: { p: { next_revision_date: string | null } },
      b: { p: { next_revision_date: string | null } },
    ) =>
      (a.p.next_revision_date ?? '9').localeCompare(
        b.p.next_revision_date ?? '9',
      )

    const pick = (f: (x: (typeof subs)[number]) => boolean) =>
      subs.filter(f).sort(byDate).map((x) => x.s)

    return {
      today: pick(
        (x) =>
          x.p.next_revision_date === today &&
          isDue(x.p, today),
      ),
      overdue: pick((x) => isOverdue(x.p, today)),
      s1: pick((x) => x.p.stage === 1),
      s2: pick((x) => x.p.stage === 2),
      s3: pick((x) => x.p.stage === 3),
    }
  }, [semester, getProgress, today])

  const items: { id: Tab; label: string; count: number }[] = [
    { id: 'today', label: 'Today', count: lists.today.length },
    { id: 'overdue', label: 'Overdue', count: lists.overdue.length },
    { id: 's1', label: 'First Revision', count: lists.s1.length },
    { id: 's2', label: 'Second Revision', count: lists.s2.length },
    { id: 's3', label: 'Third Revision', count: lists.s3.length },
  ]

  const hint: Record<Tab, string> = {
    today: 'Revisions scheduled for today.',
    overdue: 'Revisions past their date.',
    s1: 'Completed topics waiting for their first revision.',
    s2: 'Topics waiting for their second revision.',
    s3: 'Topics waiting for their third revision.',
  }

  const list = lists[tab]

  return (
    <>
      <PageHeader title="Revision Center" sub={hint[tab]} />

      <Tabs
        value={tab}
        onChange={setTab}
        items={items}
      />

      <div className="card">
        {list.length ? (
          <div className="divide-y divide-neutral-200 dark:divide-neutral-800">
            {list.map((s) => (
              <RevisionRow
                key={s.id}
                sub={s}
                today={today}
                lastRevision={lastRev.get(s.id)}
                detailed
              />
            ))}
          </div>
        ) : (
          <Empty>Nothing here right now.</Empty>
        )}
      </div>
    </>
  )
}
