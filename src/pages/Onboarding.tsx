import { useMemo, useState } from 'react'
import { useApp } from '../context/AppContext'
import { ErrorBox } from '../components/ui'

/** Faculty → Program → Semester, populated entirely from syllabus/index.json. */
export default function Onboarding({ onDone }: { onDone?: () => void }) {
  const { registry, semester, profile, selectAcademic } = useApp()
  const faculties = registry?.faculties ?? []
  const [fid, setFid] = useState(profile?.faculty_id ?? faculties[0]?.id ?? '')
  const faculty = faculties.find((f) => f.id === fid)
  const [pid, setPid] = useState(profile?.program_id ?? faculty?.programs[0]?.id ?? '')
  const program = faculty?.programs.find((p) => p.id === pid) ?? faculty?.programs[0]
  const [sid, setSid] = useState(profile?.semester_id ?? '')
  const sems = useMemo(() => program?.semesters ?? [], [program])
  const semId = sems.some((s) => s.id === sid) ? sid : sems[0]?.id ?? ''
  const [busy, setBusy] = useState(false)
  const [err, setErr] = useState<string | null>(null)

  const submit = async () => {
    if (!faculty || !program || !semId) return
    setBusy(true); setErr(null)
    try { await selectAcademic({ facultyId: faculty.id, programId: program.id, semesterId: semId }); onDone?.() }
    catch (e) { setErr((e as Error).message) }
    finally { setBusy(false) }
  }
  return (
    <div className={semester ? '' : 'grid min-h-screen place-items-center p-6'}>
      <div className="card card-pad w-full max-w-md">
        <h1 className="h-page">Choose your semester</h1>
        <p className="mt-1 text-sm muted">Your progress is saved separately for each semester.</p>
        <div className="mt-4 space-y-3">
          <label className="block text-sm">Faculty
            <select className="input mt-1" value={fid} onChange={(e) => { setFid(e.target.value); const f = faculties.find((x) => x.id === e.target.value); setPid(f?.programs[0]?.id ?? ''); setSid('') }}>
              {faculties.map((f) => <option key={f.id} value={f.id}>{f.name}</option>)}</select></label>
          <label className="block text-sm">Program
            <select className="input mt-1" value={program?.id ?? ''} onChange={(e) => { setPid(e.target.value); setSid('') }}>
              {faculty?.programs.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}</select></label>
          <label className="block text-sm">Semester
            <select className="input mt-1" value={semId} onChange={(e) => setSid(e.target.value)}>
              {sems.map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}</select></label>
        </div>
        {err && <div className="mt-3"><ErrorBox title="Could not save your selection">{err}</ErrorBox></div>}
        <button className="btn btn-primary mt-5 w-full" disabled={busy || !semId} onClick={submit}>{busy ? 'Loading syllabus…' : 'Continue'}</button>
      </div>
    </div>
  )
}
