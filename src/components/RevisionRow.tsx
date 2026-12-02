import { Check } from 'lucide-react'
import { useStudy } from '../context/StudyContext'
import { StageBadge } from './StageBadge'
import { STAGES, isOverdue } from '../lib/progress'
import { formatDate } from '../lib/dates'
import { unitLabel, type SubtopicRef } from '../types/syllabus'

export function RevisionRow({ sub, today, lastRevision, detailed }: { sub: SubtopicRef; today: string; lastRevision?: string; detailed?: boolean }) {
  const { getProgress, advance } = useStudy()
  const p = getProgress(sub)
  const overdue = isOverdue(p, today)
  return (
    <div className="flex flex-col gap-2 px-3 py-2.5 sm:flex-row sm:items-center" data-testid={`rev-${sub.id}`}>
      <div className="min-w-0 flex-1">
        <div className="truncate text-xs muted">{sub.subjectName} · {unitLabel({ number: sub.unitNumber, title: sub.unitTitle })}</div>
        <div className="text-sm leading-snug">{sub.title}</div>
        <div className="mt-1 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs muted">
          <StageBadge stage={p.stage} short />
          {detailed && <span>Last revision {formatDate(lastRevision)}</span>}
          <span className={overdue ? 'font-medium text-red-600' : ''}>Next {formatDate(p.next_revision_date)}{overdue ? ' (overdue)' : ''}</span>
          {detailed && <><span>Priority: {p.priority}</span><span>Confidence: {p.confidence}</span></>}
        </div>
      </div>
      <button className="btn btn-sm shrink-0 self-end sm:self-center" onClick={() => advance(sub)} disabled={p.stage >= 4}>
        <Check className="h-3.5 w-3.5" />Mark {STAGES[Math.min(p.stage + 1, 4)].short} done
      </button>
    </div>
  )
}
