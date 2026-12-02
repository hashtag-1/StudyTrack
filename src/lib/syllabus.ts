import type {
  ManifestSubject, RawSubject, RegistrySemesterRef, SemesterData, SemesterManifest, Subject, SubtopicRef, SyllabusRegistry, Topic, Unit,
} from '../types/syllabus'

// Every JSON file under /syllabus is discovered at build time; nothing is hard-coded here.
const files = import.meta.glob('/syllabus/**/*.json', { import: 'default' }) as Record<string, () => Promise<unknown>>

async function readJson<T>(relPath: string): Promise<T> {
  const key = '/syllabus/' + relPath.replace(/^(\.\/|\/)+/, '')
  const loader = files[key]
  if (!loader) throw new Error(`Syllabus file not found: ${relPath}. Check the path in index.json / syllabus.json.`)
  return (await loader()) as T
}
const dirOf = (p: string) => p.split('/').slice(0, -1).join('/')
const joinPath = (dir: string, file: string) => {
  const out: string[] = []
  for (const part of `${dir}/${file}`.split('/')) {
    if (!part || part === '.') continue
    if (part === '..') out.pop()
    else out.push(part)
  }
  return out.join('/')
}

export async function loadRegistry(): Promise<SyllabusRegistry> {
  const reg = await readJson<SyllabusRegistry>('index.json')
  if (!Array.isArray(reg?.faculties)) throw new Error('syllabus/index.json is invalid: "faculties" list is missing.')
  return reg
}

export function normalizeSubject(raw: RawSubject, semesterId: string, entry: ManifestSubject): Subject {
  const all: SubtopicRef[] = []
  const units: Unit[] = raw.units.map((u) => {
    const unitSubs: SubtopicRef[] = []
    const topics: Topic[] = u.topics.map((t) => {
      const base = {
        topicId: t.id, topicTitle: t.title, unitId: u.id, unitNumber: u.number, unitTitle: u.title ?? null,
        subjectId: raw.id, subjectCode: raw.code, subjectName: raw.name, semesterId,
      }
      const subtopics: SubtopicRef[] = t.subtopics?.length
        ? t.subtopics.map((s) => ({ ...base, id: s.id, title: s.title, implicit: false }))
        : [{ ...base, id: t.id, title: t.title, implicit: true }]
      unitSubs.push(...subtopics)
      return { id: t.id, title: t.title, subtopics }
    })
    all.push(...unitSubs)
    return { id: u.id, number: u.number, title: u.title ?? null, hours: u.hours ?? null, topics, subtopics: unitSubs }
  })
  return {
    id: raw.id, code: raw.code, name: raw.name, nature: raw.nature, creditHours: raw.creditHours,
    fullMarks: raw.fullMarks, passMarks: raw.passMarks, courseDescription: raw.courseDescription,
    courseObjectives: raw.courseObjectives ?? [], labWork: raw.labWork, references: raw.references ?? [],
    extractionNotes: raw.extractionNotes ?? [], category: entry.category ?? 'core', electiveGroup: entry.electiveGroup,
    units, subtopics: all,
  }
}

export async function loadSemester(ref: RegistrySemesterRef): Promise<SemesterData> {
  const manifest = await readJson<SemesterManifest>(ref.path)
  const dir = dirOf(ref.path)
  const raws = await Promise.all(manifest.subjects.map((e) => readJson<RawSubject>(joinPath(dir, e.file))))
  const subjects = raws.map((r, i) => normalizeSubject(r, manifest.id, manifest.subjects[i]))
  const subtopics = subjects.flatMap((s) => s.subtopics)
  const byId = new Map<string, SubtopicRef>()
  for (const s of subtopics) {
    if (byId.has(s.id)) throw new Error(`Duplicate syllabus id "${s.id}" in ${manifest.id}. Every id must be unique.`)
    byId.set(s.id, s)
  }
  return {
    id: manifest.id, facultyId: manifest.facultyId, programId: manifest.programId, number: manifest.number, name: manifest.name,
    curriculum: manifest.curriculum, subjects, subtopics, byId, subjectById: new Map(subjects.map((s) => [s.id, s])),
  }
}
