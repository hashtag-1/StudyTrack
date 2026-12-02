import type { Stage } from '../database/types'
import { STAGES } from '../lib/progress'

export function StageBadge({ stage, short = false }: { stage: Stage; short?: boolean }) {
  const s = STAGES[stage]
  return (
    <span className="inline-flex items-center gap-1.5 whitespace-nowrap rounded-full border px-2 py-0.5 text-xs font-medium"
      style={{ borderColor: `color-mix(in srgb, var(--stage-${stage}) 55%, transparent)`, background: `color-mix(in srgb, var(--stage-${stage}) 14%, transparent)` }}>
      <span className="h-2 w-2 rounded-full" style={{ background: `var(--stage-${stage})` }} />{short ? s.short : s.label}
    </span>
  )
}
export const stageColor = (s: Stage) => `var(--stage-${s})`
