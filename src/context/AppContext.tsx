import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from 'react'
import { useAuth } from './AuthContext'
import { useSave } from './SaveContext'
import * as api from '../services/api'
import { loadRegistry, loadSemester } from '../lib/syllabus'
import { DEFAULT_INTERVALS, DEFAULT_STAGE_COLORS } from '../lib/progress'
import { timezone } from '../lib/dates'
import type { ProfileRow, SettingsRow } from '../database/types'
import type { SemesterData, SyllabusRegistry } from '../types/syllabus'

interface AppValue {
  registry: SyllabusRegistry | null; profile: ProfileRow | null; settings: SettingsRow; semester: SemesterData | null
  loading: boolean; error: string | null
  selectAcademic: (sel: { facultyId: string; programId: string; semesterId: string }) => Promise<void>
  updateSettings: (patch: Partial<Omit<SettingsRow, 'user_id'>>) => void
  reload: () => void
}
const Ctx = createContext<AppValue | null>(null)
export const useApp = () => { const v = useContext(Ctx); if (!v) throw new Error('AppProvider missing'); return v }

const fallbackSettings = (uid: string): SettingsRow => ({
  user_id: uid, theme: (localStorage.getItem('examTracker.theme') as SettingsRow['theme']) ?? 'system', stage_colors: {},
  revision_intervals: DEFAULT_INTERVALS, daily_target_minutes: 120, timezone: null,
})

export function AppProvider({ children }: { children: ReactNode }) {
  const { user } = useAuth()
  const { track, notify } = useSave()
  const [registry, setRegistry] = useState<SyllabusRegistry | null>(null)
  const [profile, setProfile] = useState<ProfileRow | null>(null)
  const [settings, setSettings] = useState<SettingsRow>(() => fallbackSettings(''))
  const [semester, setSemester] = useState<SemesterData | null>(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [nonce, setNonce] = useState(0)

  useEffect(() => {
    if (!user) return
    let alive = true
    setLoading(true); setError(null)
    ;(async () => {
      const [reg, prof, set] = await Promise.all([loadRegistry(), api.ensureProfile(user), api.fetchSettings(user.id)])
      let sem: SemesterData | null = null
      if (prof.semester_id) {
        const ref = reg.faculties.flatMap((f) => f.programs.flatMap((p) => p.semesters)).find((s) => s.id === prof.semester_id)
        if (ref) sem = await loadSemester(ref)
      }
      if (!alive) return
      setRegistry(reg); setProfile(prof); setSettings(set); setSemester(sem)
      if (!set.timezone) void api.saveSettings(user.id, { timezone: timezone() }).catch(() => undefined)
    })().catch((e: Error) => { if (alive) setError(e.message) }).finally(() => { if (alive) setLoading(false) })
    return () => { alive = false }
  }, [user, nonce])

  // Theme + stage colours
  useEffect(() => {
    const apply = () => {
      const dark = settings.theme === 'dark' || (settings.theme === 'system' && matchMedia('(prefers-color-scheme: dark)').matches)
      document.documentElement.classList.toggle('dark', dark)
    }
    apply()
    localStorage.setItem('examTracker.theme', settings.theme)
    const mq = matchMedia('(prefers-color-scheme: dark)')
    mq.addEventListener('change', apply)
    return () => mq.removeEventListener('change', apply)
  }, [settings.theme])
  useEffect(() => {
    for (const [k, v] of Object.entries({ ...DEFAULT_STAGE_COLORS, ...settings.stage_colors })) document.documentElement.style.setProperty(`--stage-${k}`, v)
  }, [settings.stage_colors])

  const selectAcademic = useCallback(async (sel: { facultyId: string; programId: string; semesterId: string }) => {
    if (!user || !registry) return
    const ref = registry.faculties.flatMap((f) => f.programs.flatMap((p) => p.semesters)).find((s) => s.id === sel.semesterId)
    if (!ref) throw new Error('That semester is not available.')
    const sem = await loadSemester(ref)
    const prof = await api.saveAcademicSelection(user.id, sel)
    setProfile(prof); setSemester(sem)
  }, [user, registry])

  const updateSettings = useCallback((patch: Partial<Omit<SettingsRow, 'user_id'>>) => {
    if (!user) return
    let prev: SettingsRow | undefined
    setSettings((s) => { prev = s; return { ...s, ...patch } })
    void track('Save settings', () => api.saveSettings(user.id, patch), {
      onSuccess: (row) => setSettings((s) => ({ ...s, updated_at: row.updated_at })),
      onFail: () => { if (prev) setSettings(prev); notify('Settings were not saved.', 'error') },
    })
  }, [user, track, notify])

  const value = useMemo(() => ({ registry, profile, settings, semester, loading, error, selectAcademic, updateSettings, reload: () => setNonce((n) => n + 1) }),
    [registry, profile, settings, semester, loading, error, selectAcademic, updateSettings])
  return <Ctx.Provider value={value}>{children}</Ctx.Provider>
}
