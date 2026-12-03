import type { Confidence, Stage } from '../database/types'

/** Scales and weights used by the readiness score (also explained to the user on the Analytics page). */
export const CONFIDENCE_SCORE: Record<Confidence, number> = { weak: 0, average: 0.5, strong: 1 }
export const WEIGHTS = { completion: 0.4, revision: 0.35, confidence: 0.25 }

export interface ScoreItem { stage: Stage; confidence: Confidence }
export interface Readiness { score: number; completion: number; revision: number; confidence: number; count: number }

/**
 * Every syllabus item counts (denominator = all items) so unstarted topics can never inflate the score.
 *  completion_i = stage >= 1 ? 1 : 0
 *  revision_i   = stage >= 1 ? (stage - 1) / 3 : 0
 *  confidence_i = stage >= 1 ? scale[confidence] : 0
 * Each is averaged over all items; score = 40% / 35% / 25% blend.
 */
export function computeReadiness(items: ScoreItem[]): Readiness {
  const n = items.length
  if (!n) return { score: 0, completion: 0, revision: 0, confidence: 0, count: 0 }
  let c = 0, r = 0, f = 0
  for (const it of items) {
    if (it.stage >= 1) { c += 1; r += (it.stage - 1) / 3; f += CONFIDENCE_SCORE[it.confidence] }
  }
  const completion = (c / n) * 100, revision = (r / n) * 100, confidence = (f / n) * 100
  const score = WEIGHTS.completion * completion + WEIGHTS.revision * revision + WEIGHTS.confidence * confidence
  return { score, completion, revision, confidence, count: n }
}