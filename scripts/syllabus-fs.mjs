// Shared helpers for reading and validating the /syllabus directory (plain Node, no deps).
import { readFileSync, existsSync } from 'node:fs'
import { dirname, join, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'

export const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..')
export const SYLLABUS_DIR = join(ROOT, 'syllabus')
const readJson = (p) => JSON.parse(readFileSync(p, 'utf8'))

/** Loads the whole syllabus tree from disk. Returns { registry, semesters: [{ref, faculty, program, manifest, subjects}] }. */
export function loadAll() {
  const registry = readJson(join(SYLLABUS_DIR, 'index.json'))
  const semesters = []
  for (const faculty of registry.faculties)
    for (const program of faculty.programs)
      for (const ref of program.semesters) {
        const manifestPath = join(SYLLABUS_DIR, ref.path)
        const manifest = readJson(manifestPath)
        const subjects = manifest.subjects.map((s) => ({
          entry: s,
          data: readJson(join(dirname(manifestPath), s.file)),
        }))
        semesters.push({ ref, faculty, program, manifest, subjects })
      }
  return { registry, semesters }
}

/** Returns an array of human-readable problems (empty when valid). */
export function validate() {
  const problems = []
  const seen = new Map()
  const claim = (id, where) => {
    if (typeof id !== 'string' || !id) return problems.push(`${where}: missing id`)
    if (seen.has(id)) problems.push(`Duplicate id "${id}" at ${where} (also ${seen.get(id)})`)
    else seen.set(id, where)
  }
  let data
  try { data = loadAll() } catch (e) { return [`Cannot load syllabus: ${e.message}`] }
  for (const sem of data.semesters) {
    const dir = dirname(join(SYLLABUS_DIR, sem.ref.path))
    claim(sem.manifest.id, `semester ${sem.ref.path}`)
    if (sem.manifest.id !== sem.ref.id) problems.push(`Semester id mismatch: index "${sem.ref.id}" vs file "${sem.manifest.id}"`)
    if (sem.manifest.programId !== sem.program.id) problems.push(`${sem.ref.id}: programId does not match index`)
    if (sem.manifest.facultyId !== sem.faculty.id) problems.push(`${sem.ref.id}: facultyId does not match index`)
    for (const { entry, data: s } of sem.subjects) {
      if (!existsSync(join(dir, entry.file))) problems.push(`Missing file ${entry.file}`)
      if (entry.id !== s.id) problems.push(`Subject id mismatch in ${entry.file}`)
      claim(s.id, `subject ${entry.file}`)
      if (!s.code || !s.name) problems.push(`${entry.file}: code/name required`)
      if (!Array.isArray(s.units) || !s.units.length) problems.push(`${entry.file}: no units`)
      for (const u of s.units ?? []) {
        claim(u.id, `unit ${u.id}`)
        if (!u.topics?.length) problems.push(`${u.id}: unit has no topics`)
        for (const t of u.topics ?? []) {
          claim(t.id, `topic ${t.id}`)
          if (!t.title) problems.push(`${t.id}: topic needs title`)
          for (const st of t.subtopics ?? []) {
            claim(st.id, `subtopic ${st.id}`)
            if (!st.title) problems.push(`${st.id}: subtopic needs title`)
          }
        }
      }
    }
  }
  return problems
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const problems = validate()
  if (problems.length) { console.error(problems.map((p) => '✗ ' + p).join('\n')); process.exit(1) }
  const { semesters } = loadAll()
  for (const s of semesters) console.log(`✓ ${s.ref.id}: ${s.subjects.length} subjects`)
}
