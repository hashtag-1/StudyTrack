import { ArrowRightToLine, Check, Trash2, Undo2 } from 'lucide-react'
import { useApp } from '../context/AppContext'
import { useStudy } from '../context/StudyContext'
import { StageBadge } from './StageBadge'
import { addDays } from '../lib/dates'
import { unitLabel } from '../types/syllabus'
import type { PlanItemRow as Item, PlanStatus } from '../database/types'

const STATUS_LABEL: Record<PlanStatus, string> = { planned: 'Planned', studied: 'Studied', not_completed: 'Not completed', carried_forward: 'Carried forward' }

/** One topic in a daily study list. Marking it studied never changes its revision stage. */
export function PlanItemRow({ item, today, mode }: { item: Item; today: string; mode: 'today' | 'plan' | 'history' }) {
  const { semester } = useApp()
  const { getProgress, setPlanItemStatus, carryForward, removePlanItem } = useStudy()
  const ref = semester?.byId.get(item.subtopic_id)
  if (!ref) return <div className="px-3 py-2.5 text-sm muted">Topic no longer in the syllabus ({item.subtopic_id})</div>
  const stage = getProgress(ref).stage
  const target = item.plan_date >= today ? addDays(today, 1) : today
  const open = item.status === 'planned' || item.status === 'not_completed'
  return (
    <div className="flex flex-col gap-2 px-3 py-2.5 sm:flex-row sm:items-center" data-testid={`plan-${item.subtopic_id}`}>
      <div className="min-w-0 flex-1">
        <div className="truncate text-xs muted">{ref.subjectName} · {unitLabel({ number: ref.unitNumber, title: ref.unitTitle })}</div>
        <div className="text-sm leading-snug">{ref.title}</div>
        <div className="mt-1 flex flex-wrap items-center gap-2 text-xs muted">
          <span>Syllabus:</span><StageBadge stage={stage} short />
          {mode !== 'plan' && <span className={item.status === 'studied' ? 'font-medium text-green-600' : ''}>{STATUS_LABEL[item.status]}</span>}
        </div>
      </div>
      <div className="flex shrink-0 flex-wrap items-center gap-1 self-end sm:self-center">
        {mode === 'plan' && <button className="btn btn-ghost btn-sm" onClick={() => removePlanItem(item.id)} aria-label={`Remove ${ref.title} from plan`}><Trash2 className="h-3.5 w-3.5" />Remove</button>}
        {mode !== 'plan' && item.status !== 'studied' && item.status !== 'carried_forward' && (
          <button className="btn btn-sm" onClick={() => setPlanItemStatus(item.id, 'studied')}><Check className="h-3.5 w-3.5" />Mark as studied</button>)}
        {mode !== 'plan' && item.status === 'studied' && (
          <button className="btn btn-ghost btn-sm" onClick={() => setPlanItemStatus(item.id, 'planned')}><Undo2 className="h-3.5 w-3.5" />Undo</button>)}
        {mode !== 'plan' && open && item.status === 'planned' && (
          <button className="btn btn-ghost btn-sm" onClick={() => setPlanItemStatus(item.id, 'not_completed')}>Not completed</button>)}
        {mode !== 'plan' && open && (
          <button className="btn btn-ghost btn-sm" onClick={() => carryForward(item.id, target)}><ArrowRightToLine className="h-3.5 w-3.5" />Carry forward</button>)}
      </div>
    </div>
  )
}
