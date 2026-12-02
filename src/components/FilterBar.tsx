import { Search, X } from 'lucide-react'
import { STAGES } from '../lib/progress'
import { hasFilters, NO_FILTERS, type Filters } from '../lib/filters'
import type { Stage } from '../database/types'

export function FilterBar({ query, onQuery, filters, onFilters }: { query: string; onQuery: (q: string) => void; filters: Filters; onFilters: (f: Filters) => void }) {
  const set = <K extends keyof Filters>(k: K, v: Filters[K]) => onFilters({ ...filters, [k]: v })
  return (
    <div className="mb-4 space-y-2">
      <div className="relative">
        <Search className="pointer-events-none absolute left-2.5 top-2.5 h-4 w-4 muted" />
        <input className="input pl-8" type="search" placeholder="Search subjects, units, topics and subtopics" value={query} onChange={(e) => onQuery(e.target.value)} aria-label="Search syllabus" />
      </div>
      <div className="flex flex-wrap items-center gap-2 text-xs">
        <label className="flex items-center gap-1">Completion
          <select className="select-sm" value={filters.completion} onChange={(e) => set('completion', e.target.value as Filters['completion'])}>
            <option value="any">Any</option><option value="completed">Completed</option><option value="not-completed">Not completed</option>
          </select></label>
        <label className="flex items-center gap-1">Stage
          <select className="select-sm" value={String(filters.stage)} onChange={(e) => set('stage', e.target.value === 'any' ? 'any' : (Number(e.target.value) as Stage))}>
            <option value="any">Any</option>{STAGES.map((s) => <option key={s.id} value={s.id}>{s.label}</option>)}
          </select></label>
        <label className="flex items-center gap-1">Priority
          <select className="select-sm" value={filters.priority} onChange={(e) => set('priority', e.target.value as Filters['priority'])}>
            <option value="any">Any</option><option value="high">High</option><option value="medium">Medium</option><option value="low">Low</option>
          </select></label>
        <label className="flex items-center gap-1">Confidence
          <select className="select-sm" value={filters.confidence} onChange={(e) => set('confidence', e.target.value as Filters['confidence'])}>
            <option value="any">Any</option><option value="weak">Weak</option><option value="average">Average</option><option value="strong">Strong</option>
          </select></label>
        {(hasFilters(filters) || query) && <button className="btn btn-ghost btn-sm" onClick={() => { onFilters(NO_FILTERS); onQuery('') }}><X className="h-3.5 w-3.5" />Clear</button>}
      </div>
    </div>
  )
}
