import { fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'
import { beforeEach, describe, expect, it, vi } from 'vitest'

// ── In-memory stand-in for the Supabase service layer (mirrors the SQL functions' behaviour) ──
const mem = vi.hoisted(() => {
  const s = {
    profile: { id: 'u1', display_name: 'Test', email: 't@x.com', avatar_url: null, faculty_id: null as string | null, program_id: null as string | null, semester_id: null as string | null, created_at: '', updated_at: '' },
    settings: { user_id: 'u1', theme: 'light', stage_colors: {}, revision_intervals: [1, 3, 7], daily_target_minutes: 120, timezone: null, updated_at: '2026-01-01T00:00:00Z' } as Record<string, unknown>,
    progress: [] as any[], history: [] as any[], items: [] as any[], sessions: [] as any[], failNext: 0,
  }
  return s
})
vi.mock('../src/lib/supabase', () => ({
  isConfigured: true,
  supabase: { auth: {
    getSession: async () => ({ data: { session: { user: { id: 'u1', email: 't@x.com', user_metadata: {} } } }, error: null }),
    onAuthStateChange: () => ({ data: { subscription: { unsubscribe() {} } } }), signInWithOAuth: async () => ({ error: null }), signOut: async () => ({ error: null }) } },
  db: () => { throw new Error('not used') },
}))
vi.mock('../src/services/api', () => {
  const clone = <T,>(x: T): T => JSON.parse(JSON.stringify(x))
  const guard = () => { if (mem.failNext > 0) { mem.failNext--; throw Object.assign(new Error('Network problem. Check your connection.'), { kind: 'network' }) } }
  const find = (id: string) => mem.progress.find((p) => p.subtopic_id === id)
  const ensure = (ref: any) => { let p = find(ref.subtopic_id ?? ref.id); if (!p) { p = { semester_id: ref.semester_id ?? ref.semesterId, subject_id: ref.subject_id ?? ref.subjectId, unit_id: ref.unit_id ?? ref.unitId, topic_id: ref.topic_id ?? ref.topicId, subtopic_id: ref.subtopic_id ?? ref.id, stage: 0, priority: 'medium', confidence: 'weak', last_studied_at: null, next_revision_date: null, completed_at: null, version: 1, updated_at: new Date().toISOString() }; mem.progress.push(p) } return p }
  return {
    ensureProfile: async () => clone(mem.profile),
    saveAcademicSelection: async (_u: string, sel: any) => { Object.assign(mem.profile, { faculty_id: sel.facultyId, program_id: sel.programId, semester_id: sel.semesterId }); return clone(mem.profile) },
    fetchSettings: async () => clone(mem.settings), saveSettings: async (_u: string, patch: any) => { Object.assign(mem.settings, patch); return clone(mem.settings) },
    fetchProgress: async () => clone(mem.progress), fetchHistory: async () => clone(mem.history), fetchPlanItems: async () => clone(mem.items), fetchSessions: async () => clone(mem.sessions),
    setTopicStage: async (a: any) => {
      guard()
      if (mem.history.some((h) => h.client_event_id === a.eventId)) return clone(find(a.sub.id))
      const p = ensure(a.sub)
      if (a.expectedVersion != null && p.version !== a.expectedVersion) throw Object.assign(new Error('stale'), { kind: 'stale' })
      if (p.stage === a.target) return clone(p)
      mem.history.push({ id: a.eventId, client_event_id: a.eventId, subtopic_id: a.sub.id, subject_id: a.sub.subjectId, semester_id: a.sub.semesterId, from_stage: p.stage, to_stage: a.target, event_type: a.eventType, occurred_at: new Date().toISOString() })
      Object.assign(p, { stage: a.target, next_revision_date: a.target >= 1 && a.target <= 3 ? a.nextDate : null, version: p.version + 1, updated_at: new Date().toISOString(), last_studied_at: a.target > p.stage ? new Date().toISOString() : p.last_studied_at })
      return clone(p)
    },
    setTopicMeta: async (_u: string, sub: any, patch: any) => { const p = ensure(sub); Object.assign(p, patch); return clone(p) },
    addToPlan: async (sem: string, date: string, subs: any[]) => {
      for (const s of subs) if (!mem.items.some((i) => i.plan_date === date && i.subtopic_id === s.id))
        mem.items.push({ id: crypto.randomUUID(), plan_id: 'p' + date, semester_id: sem, plan_date: date, subject_id: s.subjectId, unit_id: s.unitId, topic_id: s.topicId, subtopic_id: s.id, status: 'planned', studied_at: null, sort_order: mem.items.length })
      return clone(mem.items.filter((i) => i.plan_date === date))
    },
    removePlanItem: async (id: string) => { mem.items = mem.items.filter((i) => i.id !== id) },
    setPlanItemStatus: async (id: string, status: string) => { const it = mem.items.find((i) => i.id === id); Object.assign(it, { status, studied_at: status === 'studied' ? new Date().toISOString() : null }); const p = ensure(it); if (status === 'studied') p.last_studied_at = it.studied_at; return clone({ item: it, progress: p }) },
    carryForward: async (id: string, date: string) => { const it = mem.items.find((i) => i.id === id); it.status = 'carried_forward'; const n = { ...it, id: crypto.randomUUID(), plan_date: date, status: 'planned' }; mem.items.push(n); return clone({ item: it, created: n }) },
    saveSession: async (_u: string, s: any) => { if (!mem.sessions.some((x) => x.client_id === s.client_id)) mem.sessions.push(s); return s },
    exportBackup: async () => ({}), importBackup: async () => ({}),
  }
})

import App from '../src/App'

const renderApp = (path = '/') => render(<MemoryRouter initialEntries={[path]}><App /></MemoryRouter>)
const signedInAndOnboarded = async () => {
  renderApp()
  fireEvent.click(await screen.findByRole('button', { name: 'Continue' }))
  await screen.findByText('Today’s Study Plan')
}
beforeEach(() => {
  Object.assign(mem.profile, { faculty_id: null, program_id: null, semester_id: null })
  mem.progress = []; mem.history = []; mem.items = []; mem.sessions = []; mem.failNext = 0
})

describe('app workflows (in-memory backend)', () => {
  it('shows onboarding, then loads every subject from the syllabus files', async () => {
    await signedInAndOnboarded()
    for (const n of ['Software Engineering', 'Compiler Design and Construction', 'E-Governance', 'NET Centric Computing', 'Technical Writing', 'E-Commerce'])
      expect(screen.getAllByText(n).length).toBeGreaterThan(0)
    expect(screen.getByText(/Syllabus completed/)).toBeInTheDocument()
    expect(mem.profile.semester_id).toBe('bsc-csit-sem-6')
  })

  it('marks a subtopic completed: progress, history and next revision date are saved', async () => {
    await signedInAndOnboarded()
    fireEvent.click(screen.getAllByText('Software Engineering')[0].closest('a')!)
    fireEvent.click(await screen.findByText(/Unit 1: Introduction/))
    const row = await screen.findByTestId('row-csc375.u01.t01')
    fireEvent.click(within(row).getByRole('button', { name: /Mark completed/ }))
    await waitFor(() => expect(mem.progress.find((p) => p.subtopic_id === 'csc375.u01.t01')?.stage).toBe(1))
    expect(mem.history).toHaveLength(1)
    expect(mem.progress[0].next_revision_date).toMatch(/^\d{4}-\d{2}-\d{2}$/)
    expect(within(row).getByRole('button', { name: /First revision done/ })).toBeInTheDocument()
    await screen.findByText('All changes saved', {}, { timeout: 4000 }).catch(() => undefined)
  })

  it('does not duplicate history when the same advance is clicked through to the cap', async () => {
    await signedInAndOnboarded()
    fireEvent.click(screen.getAllByText('E-Governance')[0].closest('a')!)
    fireEvent.click(await screen.findByText(/Unit 1: Introduction/))
    const row = await screen.findByTestId('row-csc377.u01.t01')
    for (const label of [/Mark completed/, /First revision done/, /Second revision done/, /Third revision done/]) {
      fireEvent.click(within(row).getByRole('button', { name: label }))
    }
    await waitFor(() => expect(mem.progress[0].stage).toBe(4))
    expect(mem.history.map((h) => h.to_stage)).toEqual([1, 2, 3, 4])
    expect(within(row).getByRole('button', { name: /Fully revised/ })).toBeDisabled()
  })

  it('adds topics to tomorrow\'s plan, and marking studied leaves the revision stage unchanged', async () => {
    await signedInAndOnboarded()
    fireEvent.click(screen.getAllByText('Planner')[0])
    fireEvent.click(await screen.findByRole('tab', { name: /Plan ahead/ }))
    fireEvent.click(await screen.findByText(/Unit 1: Introduction/))
    fireEvent.click(await screen.findByLabelText('Select Software and its Types'))
    fireEvent.click(screen.getByRole('button', { name: /Add 1 to plan/ }))
    await waitFor(() => expect(mem.items).toHaveLength(1))
    const tomorrow = new Date(); tomorrow.setDate(tomorrow.getDate() + 1)
    expect(mem.items[0].plan_date).toBe(`${tomorrow.getFullYear()}-${String(tomorrow.getMonth() + 1).padStart(2, '0')}-${String(tomorrow.getDate()).padStart(2, '0')}`)
    expect(await screen.findByText('Already in plan')).toBeInTheDocument()
  })

  it("treats a plan dated today as today's list; Mark as studied keeps stage and records last studied", async () => {
    const d = new Date(); const pad = (n: number) => String(n).padStart(2, '0')
    mem.items = [{ id: 'i1', plan_id: 'p', semester_id: 'bsc-csit-sem-6', plan_date: `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`,
      subject_id: 'csc375', unit_id: 'csc375.u01', topic_id: 'csc375.u01.t01', subtopic_id: 'csc375.u01.t01', status: 'planned', studied_at: null, sort_order: 0 }]
    await signedInAndOnboarded()
    const item = await screen.findByTestId('plan-csc375.u01.t01')
    fireEvent.click(within(item).getByRole('button', { name: /Mark as studied/ }))
    await waitFor(() => expect(mem.items[0].status).toBe('studied'))
    const p = mem.progress.find((x) => x.subtopic_id === 'csc375.u01.t01')
    expect(p.stage).toBe(0); expect(p.last_studied_at).not.toBeNull(); expect(mem.history).toHaveLength(0)
    expect(await within(item).findByText('Studied')).toBeInTheDocument()
  })

  it('starts and stops the timer, saving one session', async () => {
    await signedInAndOnboarded()
    fireEvent.click(screen.getAllByText('Planner')[0])
    fireEvent.click(await screen.findByRole('button', { name: /Start/ }))
    await new Promise((r) => setTimeout(r, 1100))
    fireEvent.click(await screen.findByRole('button', { name: /Stop/ }))
    await waitFor(() => expect(mem.sessions).toHaveLength(1))
    expect(mem.sessions[0].duration_seconds).toBeGreaterThanOrEqual(1)
  })

  it('retries a failed write safely without duplicating the event', async () => {
    mem.failNext = 3 // first request and its retries fail
    await signedInAndOnboarded()
    fireEvent.click(screen.getAllByText('Technical Writing')[0].closest('a')!)
    fireEvent.click(await screen.findByText(/Unit 1: What Is Technical Writing/))
    const row = await screen.findByTestId('row-csc379.u01.t01')
    fireEvent.click(within(row).getByRole('button', { name: /Mark completed/ }))
    const retry = await screen.findByRole('button', { name: /not saved · Retry/ }, { timeout: 8000 })
    expect(mem.history).toHaveLength(0)
    fireEvent.click(retry)
    await waitFor(() => expect(mem.history).toHaveLength(1))
    expect(mem.progress[0].stage).toBe(1)
  }, 15000)
})
