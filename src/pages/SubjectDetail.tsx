import { Link, useParams, useSearchParams } from 'react-router-dom'
import { useMemo, useState } from 'react'
import { ChevronLeft } from 'lucide-react'
import { Collapsible, Empty, PageHeader, ProgressBar, Stat } from '../components/ui'
import { FilterBar } from '../components/FilterBar'
import { SubtopicRow } from '../components/SubtopicRow'
import { useApp } from '../context/AppContext'
import { useStudy } from '../context/StudyContext'
import { useStats } from '../hooks/useStats'
import { hasFilters, matchesFilters, NO_FILTERS, type Filters } from '../lib/filters'
import { pct } from '../lib/stats'
import { unitLabel } from '../types/syllabus'

export default function SubjectDetail() {
  const { subjectId } = useParams()
  const { semester } = useApp()
  const { getProgress } = useStudy()
  const { bySubject, byUnit } = useStats()
  const [params] = useSearchParams()
  const [query, setQuery] = useState('')
  const [filters, setFilters] = useState<Filters>(NO_FILTERS)
  const subject = semester?.subjectById.get(subjectId ?? '')
  const q = query.trim().toLowerCase()
  const filtering = q.length > 0 || hasFilters(filters)
  const focusUnit = params.get('unit')

  const visible = useMemo(() => {
    if (!subject) return []
    return subject.units.map((u) => ({
      unit: u,
      topics: u.topics.map((t) => ({
        topic: t,
        subs: t.subtopics.filter((s) => (!q || `${s.title} ${t.title} ${unitLabel(u)}`.toLowerCase().includes(q)) && matchesFilters(getProgress(s), filters)),
      })).filter((x) => x.subs.length),
    })).filter((x) => x.topics.length || (!filtering))
  }, [subject, q, filters, filtering, getProgress])

  if (!subject) return <Empty>Subject not found. <Link className="text-blue-600" to="/subjects">Back to subjects</Link></Empty>
  const g = bySubject.get(subject.id)!
  return (
    <>
      <Link to="/subjects" className="mb-2 inline-flex items-center gap-1 text-xs muted hover:text-neutral-900 dark:hover:text-neutral-100"><ChevronLeft className="h-3.5 w-3.5" />Subjects</Link>
      <PageHeader title={subject.name} sub={`${subject.code}${subject.creditHours ? ` · ${subject.creditHours} credit hours` : ''}${subject.nature ? ` · ${subject.nature}` : ''}`} />
      <section className="card card-pad mb-4">
        <div className="flex items-center gap-3"><span className="text-2xl font-semibold tabular-nums">{pct(g.counts.completed, g.counts.total)}%</span><ProgressBar value={pct(g.counts.completed, g.counts.total)} /></div>
        <div className="mt-3 grid grid-cols-3 gap-3 sm:grid-cols-6">
          <Stat label="Units" value={subject.units.length} /><Stat label="Completed" value={`${g.counts.completed}/${g.counts.total}`} />
          <Stat label="Readiness" value={Math.round(g.readiness.score)} /><Stat label="1st revision" value={g.counts.rev1} />
          <Stat label="2nd revision" value={g.counts.rev2} /><Stat label="3rd revision" value={g.counts.rev3} />
        </div>
      </section>
      {(subject.courseDescription || subject.courseObjectives.length > 0 || subject.labWork || subject.fullMarks) && (
        <div className="mb-4"><Collapsible title="Course details">
          <div className="space-y-2 p-3 text-sm">
            {subject.fullMarks && <p><span className="muted">Full marks:</span> {subject.fullMarks} · <span className="muted">Pass marks:</span> {subject.passMarks}</p>}
            {subject.courseDescription && <p>{subject.courseDescription}</p>}
            {subject.courseObjectives.length > 0 && <div><div className="font-medium">Course objectives</div><ul className="list-disc pl-5">{subject.courseObjectives.map((o) => <li key={o}>{o}</li>)}</ul></div>}
            {subject.labWork && <p><span className="font-medium">Laboratory / project work: </span>{subject.labWork}</p>}
            {subject.references.length > 0 && <div><div className="font-medium">References</div><ul className="list-disc pl-5">{subject.references.map((o) => <li key={o}>{o}</li>)}</ul></div>}
            {subject.extractionNotes.length > 0 && <div className="text-xs muted">{subject.extractionNotes.join(' ')}</div>}
          </div>
        </Collapsible></div>
      )}
      <FilterBar query={query} onQuery={setQuery} filters={filters} onFilters={setFilters} />
      <div className="space-y-2">
        {visible.length === 0 && <Empty>No subtopics match.</Empty>}
        {visible.map(({ unit, topics }) => {
          const ug = byUnit.get(unit.id)!
          return (
            <Collapsible key={`${unit.id}-${filtering || focusUnit === unit.id}`} defaultOpen={filtering || focusUnit === unit.id}
              title={<span>{unitLabel(unit)}{unit.hours ? <span className="ml-2 text-xs font-normal muted">{unit.hours} hrs</span> : null}</span>}
              right={<span className="shrink-0 text-xs tabular-nums muted">{ug.counts.completed}/{ug.counts.total}</span>}>
              <div className="divide-y divide-neutral-200 dark:divide-neutral-800">
                {topics.map(({ topic, subs }) => {
                  const leaf = topic.subtopics.length === 1 && topic.subtopics[0].implicit
                  return (
                    <div key={topic.id}>
                      {!leaf && <div className="bg-neutral-50 px-3 py-1.5 text-xs font-semibold dark:bg-neutral-800/40">{topic.title}</div>}
                      <div className="divide-y divide-neutral-200 dark:divide-neutral-800">{subs.map((s) => <SubtopicRow key={s.id} sub={s} />)}</div>
                    </div>
                  )
                })}
              </div>
            </Collapsible>
          )
        })}
      </div>
    </>
  )
}
