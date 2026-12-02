import { Link, useSearchParams } from 'react-router-dom'
import { useMemo, useState } from 'react'
import { PageHeader, ProgressBar, Empty } from '../components/ui'
import { FilterBar } from '../components/FilterBar'
import { SubtopicRow } from '../components/SubtopicRow'
import { useApp } from '../context/AppContext'
import { useStudy } from '../context/StudyContext'
import { useStats } from '../hooks/useStats'
import { hasFilters, NO_FILTERS, searchSyllabus, type Filters } from '../lib/filters'
import { pct } from '../lib/stats'

export default function Subjects() {
  const { semester } = useApp()
  const { getProgress } = useStudy()
  const { bySubject } = useStats()
  const [params, setParams] = useSearchParams()
  const query = params.get('q') ?? ''
  const [filters, setFilters] = useState<Filters>(NO_FILTERS)
  const searching = query.trim().length > 0 || hasFilters(filters)
  const result = useMemo(() => (semester && searching ? searchSyllabus(semester, query, filters, getProgress) : null), [semester, searching, query, filters, getProgress])
  if (!semester) return null
  const shown = result?.subtopics.slice(0, 100) ?? []

  return (
    <>
      <PageHeader title="Subjects" sub={`${semester.subjects.length} subjects · ${semester.subtopics.length} subtopics`} />
      <FilterBar query={query} onQuery={(q) => setParams(q ? { q } : {}, { replace: true })} filters={filters} onFilters={setFilters} />
      {!result ? (
        <div className="grid gap-3 sm:grid-cols-2">
          {semester.subjects.map((s) => {
            const g = bySubject.get(s.id)!
            return (
              <Link key={s.id} to={`/subjects/${s.id}`} className="card card-pad block hover:border-neutral-400 dark:hover:border-neutral-600">
                <div className="flex justify-between gap-2"><div className="min-w-0"><div className="text-sm font-medium">{s.name}</div><div className="text-xs muted">{s.code} · {s.units.length} units{s.creditHours ? ` · ${s.creditHours} credit hrs` : ''}</div></div>
                  <span className="font-semibold tabular-nums">{pct(g.counts.completed, g.counts.total)}%</span></div>
                <ProgressBar value={pct(g.counts.completed, g.counts.total)} className="mt-2.5" />
              </Link>
            )
          })}
        </div>
      ) : (
        <div className="space-y-4">
          {(result.subjects.length > 0 || result.units.length > 0 || result.topics.length > 0) && (
            <div className="card divide-y divide-neutral-200 dark:divide-neutral-800">
              {result.subjects.map((s) => <Link key={s.id} to={`/subjects/${s.id}`} className="block px-3 py-2 text-sm hover:bg-neutral-50 dark:hover:bg-neutral-800/50">Subject · {s.name} ({s.code})</Link>)}
              {result.units.map((u) => <Link key={u.unitId} to={`/subjects/${u.subjectId}?unit=${u.unitId}`} className="block px-3 py-2 text-sm hover:bg-neutral-50 dark:hover:bg-neutral-800/50">Unit · {u.label}</Link>)}
              {result.topics.slice(0, 20).map((t) => <Link key={t.topicId} to={`/subjects/${t.subjectId}?unit=${t.unitId}`} className="block px-3 py-2 text-sm hover:bg-neutral-50 dark:hover:bg-neutral-800/50">Topic · {t.title}</Link>)}
            </div>
          )}
          <div className="card">
            <div className="border-b border-neutral-200 px-3 py-2 text-xs muted dark:border-neutral-800">{result.subtopics.length} matching subtopics{result.subtopics.length > shown.length ? ` (showing ${shown.length})` : ''}</div>
            {shown.length ? <div className="divide-y divide-neutral-200 dark:divide-neutral-800">{shown.map((s) => <SubtopicRow key={s.id} sub={s} showPath />)}</div> : <Empty>No subtopics match.</Empty>}
          </div>
        </div>
      )}
    </>
  )
}
