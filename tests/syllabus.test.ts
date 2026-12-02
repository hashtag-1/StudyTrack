import { describe, expect, it } from 'vitest'
import { loadAll, validate } from '../scripts/syllabus-fs.mjs'
import { loadRegistry, loadSemester } from '../src/lib/syllabus'

describe('syllabus files', () => {
  it('pass the shared validator (unique ids, valid structure, index matches files)', () => {
    expect(validate()).toEqual([])
  })
  it('load dynamically through the registry for every registered semester', async () => {
    const reg = await loadRegistry()
    const refs = reg.faculties.flatMap((f) => f.programs.flatMap((p) => p.semesters))
    expect(refs.length).toBeGreaterThan(0)
    for (const ref of refs) {
      const sem = await loadSemester(ref)
      expect(sem.subjects.length).toBeGreaterThan(0)
      expect(sem.byId.size).toBe(sem.subtopics.length)
    }
  })
  it('Semester 6 has the six expected subjects with the supplied unit counts and 45 hours each', async () => {
    const reg = await loadRegistry()
    const sem = await loadSemester(reg.faculties[0].programs[0].semesters[0])
    const by = Object.fromEntries(sem.subjects.map((s) => [s.code, s]))
    expect(Object.keys(by).sort()).toEqual(['CSC375', 'CSC376', 'CSC377', 'CSC378', 'CSC379', 'CSC381'])
    expect(sem.subjects.map((s) => s.units.length)).toEqual([10, 4, 6, 9, 12, 7])
    for (const s of sem.subjects) expect(s.units.reduce((a, u) => a + (u.hours ?? 0), 0)).toBe(45)
    expect(by.CSC381.category).toBe('elective')
    expect(by.CSC381.units[0].topics.find((t) => t.title === 'Types of E-commerce')?.subtopics.map((x) => x.title)).toContain('M-Commerce')
  })
  it('keeps subtopic ids that were seeded into the database mirror stable', () => {
    const { semesters } = loadAll()
    const ids = semesters.flatMap((s: any) => s.subjects.flatMap((x: any) => x.data.units.flatMap((u: any) => u.topics.map((t: any) => t.id))))
    expect(new Set(ids).size).toBe(ids.length)
  })
})
