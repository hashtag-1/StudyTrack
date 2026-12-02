import { ChevronsRight } from 'lucide-react'
import { useStudy } from '../context/StudyContext'
import { StageBadge } from './StageBadge'
import { Menu } from './ui'
import { CONFIDENCES, PRIORITIES, STAGES } from '../lib/progress'
import { formatDate } from '../lib/dates'
import type { Confidence, Priority, Stage } from '../database/types'
import { unitLabel, type SubtopicRef } from '../types/syllabus'

interface Props {
  sub: SubtopicRef
  showPath?: boolean
  select?: { checked: boolean; disabled?: boolean; onChange: (v: boolean) => void; note?: string }
  hideControls?: boolean
}
const cap = (s: string) => s[0].toUpperCase() + s.slice(1)

export function SubtopicRow({ sub, showPath, select, hideControls }: Props) {
  const { getProgress, setStage, advance, setMeta } = useStudy()
  const p = getProgress(sub)
  const stage = p.stage
  return (
    <div className="flex flex-col gap-2 px-3 py-2.5 sm:flex-row sm:items-center sm:gap-3" data-testid={`row-${sub.id}`}>
      <div className="flex min-w-0 flex-1 items-start gap-2.5">
        {select && (
          <input type="checkbox" className="mt-1 h-4 w-4 shrink-0 accent-blue-600" checked={select.checked} disabled={select.disabled}
            onChange={(e) => select.onChange(e.target.checked)} aria-label={`Select ${sub.title}`} />
        )}
        <div className="min-w-0 flex-1">
          {showPath && <div className="truncate text-xs muted">{sub.subjectCode} · {unitLabel({ number: sub.unitNumber, title: sub.unitTitle })}{sub.implicit ? '' : ` · ${sub.topicTitle}`}</div>}
          <div className="text-sm leading-snug">{sub.title}{select?.note && <span className="ml-2 text-xs muted">{select.note}</span>}</div>
          {!hideControls && (
            <div className="mt-1.5 flex flex-wrap items-center gap-x-2.5 gap-y-1 text-xs muted">
              <StageBadge stage={stage} short />
              <label className="flex items-center gap-1">Priority
                <select className="select-sm" value={p.priority} onChange={(e) => setMeta(sub, { priority: e.target.value as Priority })} aria-label={`Priority for ${sub.title}`}>
                  {PRIORITIES.map((x) => <option key={x} value={x}>{cap(x)}</option>)}
                </select>
              </label>
              <label className="flex items-center gap-1">Confidence
                <select className="select-sm" value={p.confidence} onChange={(e) => setMeta(sub, { confidence: e.target.value as Confidence })} aria-label={`Confidence for ${sub.title}`}>
                  {CONFIDENCES.map((x) => <option key={x} value={x}>{cap(x)}</option>)}
                </select>
              </label>
              <span>Studied {formatDate(p.last_studied_at)}</span>
              <span>Next revision {formatDate(p.next_revision_date)}</span>
            </div>
          )}
        </div>
      </div>
      {!hideControls && (
        <div className="flex shrink-0 items-center gap-1 self-end sm:self-center">
          <button className="btn btn-sm" disabled={stage >= 4} onClick={() => advance(sub)}>
            {stage >= 4 ? 'Fully revised' : <>{STAGES[stage].action}<ChevronsRight className="h-3.5 w-3.5" /></>}
          </button>
          <Menu items={[
            { label: 'Back one stage', disabled: stage === 0, onClick: () => setStage(sub, (stage - 1) as Stage) },
            { label: 'Reset to Not Started', disabled: stage === 0, onClick: () => setStage(sub, 0) },
            'sep',
            ...STAGES.map((s) => ({ label: `Set: ${s.label}`, checked: s.id === stage, onClick: () => setStage(sub, s.id) })),
          ]} />
        </div>
      )}
    </div>
  )
}
