import { Pause, Play, Square } from 'lucide-react'
import { useApp } from '../context/AppContext'
import { useStudy } from '../context/StudyContext'
import { useTimer } from '../context/TimerContext'
import { useToday } from '../hooks/useToday'
import { activityByDate, computeStreak, pct } from '../lib/stats'
import { clock, formatDuration } from '../lib/dates'
import { ProgressBar } from './ui'
import { useMemo } from 'react'

export function TimerCard() {
  const { semester, settings } = useApp()
  const { history, planItems, sessions } = useStudy()
  const t = useTimer()
  const today = useToday()
  const act = useMemo(() => activityByDate(history, planItems, sessions), [history, planItems, sessions])
  const target = settings.daily_target_minutes * 60
  const done = (act.get(today)?.seconds ?? 0) + (t.status === 'idle' ? 0 : t.elapsedSeconds)
  return (
    <section className="card card-pad mb-4" aria-label="Study timer">
      <div className="flex flex-wrap items-center gap-4">
        <div className="text-3xl font-semibold tabular-nums" aria-live="off" data-testid="timer-clock">{clock(t.elapsedSeconds)}</div>
        <select className="input w-auto" value={t.subjectId ?? ''} onChange={(e) => t.setSubject(e.target.value || null)} disabled={t.status !== 'idle'} aria-label="Subject for this session">
          <option value="">No subject</option>{semester?.subjects.map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}
        </select>
        <div className="flex gap-1.5">
          {t.status === 'idle' && <button className="btn btn-primary" onClick={t.start}><Play className="h-4 w-4" />Start</button>}
          {t.status === 'running' && <button className="btn" onClick={t.pause}><Pause className="h-4 w-4" />Pause</button>}
          {t.status === 'paused' && <button className="btn btn-primary" onClick={t.resume}><Play className="h-4 w-4" />Resume</button>}
          {t.status !== 'idle' && <button className="btn" onClick={t.stop}><Square className="h-4 w-4" />Stop</button>}
        </div>
      </div>
      <div className="mt-3 flex justify-between text-xs muted"><span>Today {formatDuration(done)} of {formatDuration(target)} target</span><span>Streak {computeStreak(act, today)} days</span></div>
      <ProgressBar value={pct(done, target)} className="mt-1" />
    </section>
  )
}
