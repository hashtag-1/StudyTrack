// ── Raw JSON shapes (what lives in /syllabus) ──
export interface RegistrySemesterRef { id: string; number: number; name: string; path: string }
export interface RegistryProgram { id: string; name: string; semesters: RegistrySemesterRef[] }
export interface RegistryFaculty { id: string; name: string; shortName?: string; programs: RegistryProgram[] }
export interface SyllabusRegistry { schemaVersion: number; faculties: RegistryFaculty[] }

export interface Curriculum {
  name: string
  version: string
  verification: 'verified' | 'user-supplied' | 'needs-manual-verification'
  sources: { title: string; reference: string }[]
  notes?: string[]
}
export interface ManifestSubject { id: string; file: string; category?: 'core' | 'elective'; electiveGroup?: string }
export interface SemesterManifest {
  schemaVersion: number; id: string; facultyId: string; programId: string; number: number; name: string
  curriculum: Curriculum; subjects: ManifestSubject[]
}
export interface RawSubtopic { id: string; title: string }
export interface RawTopic { id: string; title: string; subtopics?: RawSubtopic[] }
export interface RawUnit { id: string; number: number; title?: string | null; hours?: number | null; topics: RawTopic[] }
export interface RawSubject {
  schemaVersion: number; id: string; code: string; name: string; nature?: string; creditHours?: number
  fullMarks?: string; passMarks?: string; courseDescription?: string; courseObjectives?: string[]
  labWork?: string; references?: string[]; extractionNotes?: string[]
  units: RawUnit[]
}

// ── Normalised runtime model ──
/** A trackable item. Topics without listed subtopics get one implicit subtopic (same id/title as the topic). */
export interface SubtopicRef {
  id: string; title: string; implicit: boolean
  topicId: string; topicTitle: string
  unitId: string; unitNumber: number; unitTitle: string | null
  subjectId: string; subjectCode: string; subjectName: string
  semesterId: string
}
export interface Topic { id: string; title: string; subtopics: SubtopicRef[] }
export interface Unit { id: string; number: number; title: string | null; hours: number | null; topics: Topic[]; subtopics: SubtopicRef[] }
export interface Subject {
  id: string; code: string; name: string; nature?: string; creditHours?: number
  fullMarks?: string; passMarks?: string; courseDescription?: string; courseObjectives: string[]
  labWork?: string; references: string[]; extractionNotes: string[]; category: 'core' | 'elective'; electiveGroup?: string
  units: Unit[]; subtopics: SubtopicRef[]
}
export interface SemesterData {
  id: string; facultyId: string; programId: string; number: number; name: string
  curriculum: Curriculum; subjects: Subject[]; subtopics: SubtopicRef[]; byId: Map<string, SubtopicRef>
  subjectById: Map<string, Subject>
}

export const unitLabel = (u: { number: number; title: string | null }) => (u.title ? `Unit ${u.number}: ${u.title}` : `Unit ${u.number}`)
