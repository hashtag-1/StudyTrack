import type { Confidence, Priority, ProgressRow, Stage } from '../database/types'
import type { SemesterData, SubtopicRef } from '../types/syllabus'
import { unitLabel } from '../types/syllabus'

export interface Filters {
  completion: 'any' | 'completed' | 'not-completed'
  stage: Stage | 'any'
  priority: Priority | 'any'
  confidence: Confidence | 'any'
}
export const NO_FILTERS: Filters = { completion: 'any', stage: 'any', priority: 'any', confidence: 'any' }
export const hasFilters = (f: Filters) => Object.values(f).some((v) => v !== 'any')

export function matchesFilters(p: ProgressRow, f: Filters): boolean {
  if (f.completion === 'completed' && p.stage < 1) return false
  if (f.completion === 'not-completed' && p.stage >= 1) return false
  if (f.stage !== 'any' && p.stage !== f.stage) return false
  if (f.priority !== 'any' && p.priority !== f.priority) return false
  if (f.confidence !== 'any' && p.confidence !== f.confidence) return false
  return true
}

const norm = (s: string) => s.toLowerCase()
export interface SearchResult {
  subjects: SemesterData['subjects']
  units: { unitId: string; subjectId: string; label: string }[]
  topics: { topicId: string; subjectId: string; unitId: string; title: string }[]
  subtopics: SubtopicRef[]
}
/** Searches subjects, units, topics and subtopics; subtopic hits are also restricted by the filters. */
export function searchSyllabus(sem: SemesterData, query: string, filters: Filters, getProgress: (s: SubtopicRef) => ProgressRow): SearchResult {
  const q = norm(query.trim())
  const subjects = q ? sem.subjects.filter((s) => norm(`${s.name} ${s.code}`).includes(q)) : []
  const units: SearchResult['units'] = []
  const topics: SearchResult['topics'] = []
  const filtering = hasFilters(filters)
  const subtopics: SubtopicRef[] = []
  for (const s of sem.subjects)
    for (const u of s.units) {
      if (q && norm(unitLabel(u)).includes(q)) units.push({ unitId: u.id, subjectId: s.id, label: `${s.code} · ${unitLabel(u)}` })
      for (const t of u.topics) {
        if (q && !filtering && norm(t.title).includes(q) && !(t.subtopics.length === 1 && t.subtopics[0].implicit))
          topics.push({ topicId: t.id, subjectId: s.id, unitId: u.id, title: `${s.code} · ${t.title}` })
        for (const st of t.subtopics) {
          const textHit = !q || norm(`${st.title} ${t.title} ${unitLabel(u)} ${s.name}`).includes(q)
          if (textHit && matchesFilters(getProgress(st), filters)) subtopics.push(st)
        }
      }
    }
  return { subjects, units, topics, subtopics }
}
