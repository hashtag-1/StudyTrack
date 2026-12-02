import { useEffect, useRef, useState } from 'react'
import { Download, LogOut, Upload } from 'lucide-react'
import { PageHeader, ErrorBox } from '../components/ui'
import Onboarding from './Onboarding'
import { useApp } from '../context/AppContext'
import { useAuth } from '../context/AuthContext'
import { useStudy } from '../context/StudyContext'
import { STAGES, DEFAULT_STAGE_COLORS, DEFAULT_INTERVALS } from '../lib/progress'
import type { BackupFile } from '../lib/backup'
import type { ImportSummary } from '../services/api'
import type { Theme } from '../database/types'

const Section = ({ title, children }: { title: string; children: React.ReactNode }) => <section className="card card-pad mb-4"><h2 className="h-section mb-3">{title}</h2>{children}</section>

function useDebounced<T>(value: T, ms: number, onFire: (v: T) => void, enabled: boolean) {
  const fire = useRef(onFire); fire.current = onFire
  useEffect(() => { if (!enabled) return; const t = setTimeout(() => fire.current(value), ms); return () => clearTimeout(t) }, [value, ms, enabled])
}

export default function SettingsPage() {
  const { settings, updateSettings, semester, profile } = useApp()
  const { user, signOut } = useAuth()
  const { exportBackup, previewBackup, importBackup, progressMap } = useStudy()
  const [changing, setChanging] = useState(false)
  const [intervals, setIntervals] = useState<number[]>(settings.revision_intervals)
  const [target, setTarget] = useState(settings.daily_target_minutes)
  const [colors, setColors] = useState<Record<string, string>>({ ...DEFAULT_STAGE_COLORS, ...settings.stage_colors })
  const [pending, setPending] = useState<{ data: BackupFile; apply: number; skipped: number } | null>(null)
  const [importErr, setImportErr] = useState<string[] | null>(null)
  const [summary, setSummary] = useState<ImportSummary | null>(null)
  const [busy, setBusy] = useState(false)
  const file = useRef<HTMLInputElement>(null)

  const intervalsValid = intervals.length === 3 && intervals.every((n) => Number.isInteger(n) && n >= 0 && n <= 365)
  const targetValid = Number.isInteger(target) && target >= 5 && target <= 1440
  useDebounced(intervals, 600, (v) => { if (JSON.stringify(v) !== JSON.stringify(settings.revision_intervals)) updateSettings({ revision_intervals: v }) }, intervalsValid)
  useDebounced(target, 600, (v) => { if (v !== settings.daily_target_minutes) updateSettings({ daily_target_minutes: v }) }, targetValid)
  useDebounced(colors, 600, (v) => { const c = Object.fromEntries(Object.entries(v).filter(([k, x]) => x !== DEFAULT_STAGE_COLORS[k])); if (JSON.stringify(c) !== JSON.stringify(settings.stage_colors)) updateSettings({ stage_colors: c }) }, true)

  const doExport = async () => {
    setBusy(true)
    try {
      const data = await exportBackup()
      const url = URL.createObjectURL(new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' }))
      const a = document.createElement('a'); a.href = url; a.download = `exam-tracker-backup-${new Date().toISOString().slice(0, 10)}.json`; a.click(); URL.revokeObjectURL(url)
    } catch (e) { setImportErr([(e as Error).message]) } finally { setBusy(false) }
  }
  const pick = async (f: File | undefined) => {
    setSummary(null); setImportErr(null); setPending(null)
    if (!f) return
    try {
      const res = previewBackup(JSON.parse(await f.text()))
      if (res.ok) setPending(res); else setImportErr(res.errors)
    } catch { setImportErr(['File is not valid JSON.']) }
    if (file.current) file.current.value = ''
  }
  const confirmImport = async () => {
    if (!pending) return
    setBusy(true)
    try { setSummary(await importBackup(pending.data)); setPending(null) } catch (e) { setImportErr([(e as Error).message]) } finally { setBusy(false) }
  }
  const orphans = [...progressMap.keys()].filter((id) => !semester?.byId.has(id)).length

  return (
    <>
      <PageHeader title="Settings" />
      <Section title="Semester">
        <p className="text-sm">{semester?.curriculum.name} · {semester?.name}</p>
        <p className="mt-1 text-xs muted">Curriculum version: {semester?.curriculum.version}. {semester?.curriculum.verification === 'needs-manual-verification' && <span className="font-medium text-amber-600">Needs manual verification against the official TU syllabus.</span>}</p>
        {semester?.curriculum.sources.map((s) => <p key={s.title} className="mt-1 text-xs muted">Source: {s.title}. {s.reference}</p>)}
        {orphans > 0 && <p className="mt-1 text-xs muted">{orphans} saved progress records refer to topics no longer in the syllabus. They are kept, not deleted.</p>}
        <button className="btn mt-3" onClick={() => setChanging((c) => !c)}>{changing ? 'Cancel' : 'Change semester'}</button>
        {changing && <div className="mt-3"><Onboarding onDone={() => setChanging(false)} /></div>}
      </Section>

      <Section title="Appearance">
        <div className="flex gap-1.5" role="group" aria-label="Theme">{(['light', 'dark', 'system'] as Theme[]).map((t) => (
          <button key={t} className={`btn btn-sm ${settings.theme === t ? 'btn-primary' : ''}`} aria-pressed={settings.theme === t} onClick={() => updateSettings({ theme: t })}>{t[0].toUpperCase() + t.slice(1)}</button>))}</div>
        <h3 className="mb-2 mt-4 text-sm font-medium">Stage colors</h3>
        <div className="flex flex-wrap gap-4">{STAGES.map((s) => (
          <label key={s.id} className="flex items-center gap-2 text-xs"><input type="color" value={colors[String(s.id)]} onChange={(e) => setColors({ ...colors, [s.id]: e.target.value })} className="h-7 w-9 cursor-pointer rounded border border-neutral-300 bg-transparent dark:border-neutral-700" aria-label={`${s.label} color`} />{s.label}</label>))}
          <button className="btn btn-ghost btn-sm" onClick={() => setColors({ ...DEFAULT_STAGE_COLORS })}>Reset colors</button></div>
      </Section>

      <Section title="Revision schedule">
        <p className="mb-2 text-xs muted">Days until the next revision after each stage.</p>
        <div className="grid max-w-md grid-cols-3 gap-3">{['After Completed', 'After 1st revision', 'After 2nd revision'].map((l, i) => (
          <label key={l} className="text-xs">{l}<input type="number" min={0} max={365} className="input mt-1" value={Number.isNaN(intervals[i]) ? '' : intervals[i]} onChange={(e) => setIntervals(intervals.map((v, j) => (j === i ? e.target.valueAsNumber : v)))} /></label>))}</div>
        {!intervalsValid && <p className="mt-1 text-xs text-red-600">Enter whole numbers from 0 to 365.</p>}
        <button className="btn btn-ghost btn-sm mt-2" onClick={() => setIntervals(DEFAULT_INTERVALS)}>Use defaults (1, 3, 7)</button>
        <p className="mt-1 text-xs muted">Applies to revisions you complete from now on.</p>
      </Section>

      <Section title="Daily study target">
        <label className="text-xs">Minutes per day<input type="number" min={5} max={1440} className="input mt-1 max-w-[10rem]" value={Number.isNaN(target) ? '' : target} onChange={(e) => setTarget(e.target.valueAsNumber)} /></label>
        {!targetValid && <p className="mt-1 text-xs text-red-600">Enter a whole number from 5 to 1440.</p>}
      </Section>

      <Section title="Backup and restore">
        <p className="mb-3 text-xs muted">Exports your progress, revision history, daily plans, study sessions and settings. Restoring never overwrites newer records and ignores duplicates.</p>
        <div className="flex flex-wrap gap-2">
          <button className="btn" onClick={doExport} disabled={busy}><Download className="h-4 w-4" />Export backup</button>
          <button className="btn" onClick={() => file.current?.click()} disabled={busy}><Upload className="h-4 w-4" />Import backup</button>
          <input ref={file} type="file" accept="application/json,.json" className="hidden" onChange={(e) => void pick(e.target.files?.[0])} data-testid="import-file" />
        </div>
        {importErr && <div className="mt-3"><ErrorBox title="Import problem">{importErr.join(' ')}</ErrorBox></div>}
        {pending && (
          <div className="mt-3 rounded-md border border-neutral-200 p-3 text-sm dark:border-neutral-800">
            <p>Backup from {new Date(pending.data.exportedAt).toLocaleString()} is valid.</p>
            <p className="text-xs muted">{pending.apply} progress records will be restored, {pending.skipped} skipped because your current data is newer. {pending.data.revisionHistory.length} history entries, {pending.data.planItems.length} plan items and {pending.data.sessions.length} sessions will be merged without duplicates.</p>
            <div className="mt-2 flex gap-2"><button className="btn btn-primary btn-sm" onClick={confirmImport} disabled={busy}>Restore</button><button className="btn btn-sm" onClick={() => setPending(null)}>Cancel</button></div>
          </div>)}
        {summary && <p className="mt-3 text-sm text-green-600">Restored {summary.progressApplied} progress records; {summary.progressSkipped} skipped as newer on the server.</p>}
      </Section>

      <Section title="Account">
        <p className="text-sm">{profile?.display_name ?? user?.email}</p><p className="text-xs muted">{user?.email}</p>
        <button className="btn mt-3" onClick={() => void signOut()}><LogOut className="h-4 w-4" />Sign out</button>
      </Section>
    </>
  )
}
