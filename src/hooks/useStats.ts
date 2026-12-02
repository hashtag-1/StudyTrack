import { useMemo } from 'react'
import { useApp } from '../context/AppContext'
import { useStudy } from '../context/StudyContext'
import { computeReadiness, type Readiness } from '../lib/readiness'
import { countStages, type Counts } from '../lib/stats'
import type { SubtopicRef } from '../types/syllabus'
import type { ProgressRow } from '../database/types'

export interface Group { counts: Counts; readiness: Readiness }
/** Aggregates computed only from stored progress rows (no placeholder numbers). */
export function useStats() {
  const { semester } = useApp()
  const { getProgress } = useStudy()
  return useMemo(() => {
    const subs = semester?.subtopics ?? []
    const group = (list: SubtopicRef[]): Group => {
      const rows = list.map(getProgress)
      return { counts: countStages(rows), readiness: computeReadiness(rows) }
    }
    const bySubject = new Map<string, Group>()
    const byUnit = new Map<string, Group>()
    for (const s of semester?.subjects ?? []) {
      bySubject.set(s.id, group(s.subtopics))
      for (const u of s.units) byUnit.set(u.id, group(u.subtopics))
    }
    const rows: ProgressRow[] = subs.map(getProgress)
    return { overall: group(subs), bySubject, byUnit, rows }
  }, [semester, getProgress])
}
