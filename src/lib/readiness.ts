import type { Confidence, Priority, Stage } from '../database/types'

/** Weights and scales used by the readiness score (also shown to the user on the Analytics page). */
export const PRIORITY_WEIGHT: Record<Priority, number> = { high: 3, medium: 2, low: 1 }
export const CONFIDENCE_SCORE: Record<Confidence, number> = { weak: 0, average: 0.5, strong: 1 }
export const WEIGHTS = { completion: 0.4, revision: 0.35, confidence: 0.25 }

export interface ScoreItem { stage: Stage; priority: Priority; confidence: Confidence }
export interface Readiness { score: number; completion: number; revision: number; confidence: number; count: number }

/**
 * Every syllabus item counts (denominator = all items) so unstarted topics can never inflate the score.
 *  completion_i = stage ≥ 1 ? 1 : 0
 *  revision_i   = stage ≥ 1 ? (stage − 1) / 3 : 0          (Completed 0, 1st ⅓, 2nd ⅔, 3rd 1)
 *  confidence_i = stage ≥ 1 ? scale[confidence] : 0         (Weak 0, Average 0.5, Strong 1)
 * Each is averaged with priority weights (High 3, Medium 2, Low 1); score = 40% / 35% / 25% blend.
 */
export function computeReadiness(items: ScoreItem[]): Readiness {
  let w = 0, c = 0, r = 0, f = 0
  for (const it of items) {
    const wt = PRIORITY_WEIGHT[it.priority]
    w += wt
    if (it.stage >= 1) { c += wt; r += (wt * (it.stage - 1)) / 3; f += wt * CONFIDENCE_SCORE[it.confidence] }
  }
  if (!w) return { score: 0, completion: 0, revision: 0, confidence: 0, count: 0 }
  const completion = (c / w) * 100, revision = (r / w) * 100, confidence = (f / w) * 100
  const score = WEIGHTS.completion * completion + WEIGHTS.revision * revision + WEIGHTS.confidence * confidence
  return { score, completion, revision, confidence, count: items.length }
}
