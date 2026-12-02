// @vitest-environment node
// Runs the real migrations + seed in an in-process Postgres (PGlite) with a Supabase `auth` stub.
import { PGlite } from '@electric-sql/pglite'
import { readFileSync, readdirSync } from 'node:fs'
import { join } from 'node:path'
import { beforeAll, describe, expect, it } from 'vitest'

const dir = join(process.cwd(), 'supabase')
const A = '11111111-1111-1111-1111-111111111111'
const B = '22222222-2222-2222-2222-222222222222'
let db: PGlite

const as = async (uid: string | null) => {
  await db.exec(`reset role; select set_config('request.jwt.claim.sub', '${uid ?? ''}', false); ${uid ? 'set role authenticated;' : ''}`)
}
const uuid = () => crypto.randomUUID()
const S = { sem: 'bsc-csit-sem-6', subj: 'csc375', unit: 'csc375.u01', topic: 'csc375.u01.t01', sub: 'csc375.u01.t01' }
const stage = (target: number, type = 'advance', ev = uuid(), next: string | null = '2030-01-02', ver: number | null = null) =>
  db.query<{ stage: number; version: number }>(
    `select * from public.set_topic_stage($1,$2,$3,$4,$5,$6::smallint,$7,$8::uuid,$9::date,$10)`,
    [S.sem, S.subj, S.unit, S.topic, S.sub, target, type, ev, next, ver],
  )

beforeAll(async () => {
  db = new PGlite()
  await db.exec(`
    create role anon nologin; create role authenticated nologin;
    create schema auth;
    create table auth.users (id uuid primary key, email text, raw_user_meta_data jsonb default '{}'::jsonb);
    create function auth.uid() returns uuid language sql stable as $$ select nullif(current_setting('request.jwt.claim.sub', true), '')::uuid $$;
    grant usage on schema auth to authenticated; grant usage on schema public to authenticated;
  `)
  for (const f of readdirSync(join(dir, 'migrations')).sort()) await db.exec(readFileSync(join(dir, 'migrations', f), 'utf8'))
  await db.exec(`grant all on all tables in schema public to authenticated; grant execute on all functions in schema public to authenticated;`)
  await db.exec(readFileSync(join(dir, 'seed/syllabus.sql'), 'utf8'))
  await db.exec(`insert into auth.users (id,email,raw_user_meta_data) values ('${A}','a@x.com','{"full_name":"Alice"}'),('${B}','b@x.com','{}')`)
})

describe('schema + seed', () => {
  it('seeds all subjects and creates profile/settings on signup', async () => {
    await as(A)
    expect((await db.query<{ c: number }>('select count(*)::int c from public.subjects')).rows[0].c).toBe(6)
    const p = await db.query<{ display_name: string }>('select display_name from public.profiles')
    expect(p.rows).toEqual([{ display_name: 'Alice' }])
    expect((await db.query('select * from public.user_settings')).rows).toHaveLength(1)
  })
  it('seed is idempotent', async () => {
    await as(null)
    await db.exec(readFileSync(join(dir, 'seed/syllabus.sql'), 'utf8'))
    expect((await db.query<{ c: number }>('select count(*)::int c from public.subtopics')).rows[0].c).toBeGreaterThan(400)
  })
})

describe('set_topic_stage', () => {
  it('advances, records history and last-studied; replays idempotently', async () => {
    await as(A)
    const ev = uuid()
    const r1 = await stage(1, 'advance', ev)
    expect(r1.rows[0].stage).toBe(1)
    const r2 = await stage(1, 'advance', ev)               // retry with same event id
    expect(r2.rows[0].version).toBe(r1.rows[0].version)
    await stage(2)
    const h = await db.query('select * from public.revision_history order by occurred_at')
    expect(h.rows).toHaveLength(2)
    const p = await db.query<{ last_studied_at: string | null }>('select last_studied_at from public.topic_progress')
    expect(p.rows[0].last_studied_at).not.toBeNull()
  })
  it('does not create duplicate history for a same-stage request', async () => {
    await as(A)
    await stage(2)
    expect((await db.query('select 1 from public.revision_history')).rows).toHaveLength(2)
  })
  it('supports backward moves and reset, clearing next revision date', async () => {
    await as(A)
    expect((await stage(1, 'backward')).rows[0].stage).toBe(1)
    const r = await stage(0, 'reset', uuid(), null)
    expect(r.rows[0].stage).toBe(0)
    const p = await db.query<{ next_revision_date: string | null }>('select next_revision_date from public.topic_progress')
    expect(p.rows[0].next_revision_date).toBeNull()
  })
  it('rejects stale versions', async () => {
    await as(A)
    await expect(stage(1, 'advance', uuid(), '2030-01-02', 1)).rejects.toThrow(/stale_progress/)
  })
  it('rejects invalid stage', async () => {
    await as(A)
    await expect(stage(9)).rejects.toThrow()
  })
})

describe('daily plans', () => {
  let itemId = ''
  it('adds items without duplicates', async () => {
    await as(A)
    const items = JSON.stringify([{ subject_id: S.subj, unit_id: S.unit, topic_id: S.topic, subtopic_id: S.sub },
      { subject_id: S.subj, unit_id: S.unit, topic_id: 'csc375.u01.t02', subtopic_id: 'csc375.u01.t02' }])
    await db.query('select * from public.add_to_daily_plan($1,$2::date,$3::jsonb)', [S.sem, '2030-05-01', items])
    const r = await db.query<{ id: string }>('select * from public.add_to_daily_plan($1,$2::date,$3::jsonb)', [S.sem, '2030-05-01', items])
    expect(r.rows).toHaveLength(2)
    itemId = r.rows[0].id
  })
  it('marking studied keeps the stage and updates last studied; undo recomputes', async () => {
    await as(A)
    await db.query(`update public.topic_progress set last_studied_at = null`)
    const r = await db.query<{ set_plan_item_status: { progress: { stage: number; last_studied_at: string | null } } }>(
      'select public.set_plan_item_status($1,$2)', [itemId, 'studied'])
    expect(r.rows[0].set_plan_item_status.progress.stage).toBe(0)
    expect(r.rows[0].set_plan_item_status.progress.last_studied_at).not.toBeNull()
    const u = await db.query<{ set_plan_item_status: { progress: { last_studied_at: string | null } } }>(
      'select public.set_plan_item_status($1,$2)', [itemId, 'not_completed'])
    expect(u.rows[0].set_plan_item_status.progress.last_studied_at).not.toBeNull() // earlier forward stage events remain
  })
  it('carries forward to a later date only', async () => {
    await as(A)
    await db.query('select public.carry_forward_plan_item($1,$2::date)', [itemId, '2030-05-02'])
    const rows = await db.query<{ plan_date: string; status: string }>('select plan_date::text, status from public.daily_study_plan_items order by plan_date, sort_order')
    expect(rows.rows.map((r) => r.status)).toContain('carried_forward')
    expect(rows.rows.filter((r) => r.plan_date === '2030-05-02')).toHaveLength(1)
    await expect(db.query('select public.carry_forward_plan_item($1,$2::date)', [itemId, '2030-04-01'])).rejects.toThrow(/target_must_be_later/)
  })
})

describe('row level security', () => {
  it("hides one user's data from another", async () => {
    await as(B)
    for (const t of ['topic_progress', 'revision_history', 'daily_study_plans', 'daily_study_plan_items', 'study_sessions', 'user_settings'])
      expect((await db.query(`select 1 from public.${t}`)).rows, t).toHaveLength(t === 'user_settings' ? 1 : 0)
    expect((await db.query('select display_name from public.profiles')).rows).toEqual([{ display_name: null }])
  })
  it("blocks writing as another user and modifying another user's row", async () => {
    await as(B)
    await expect(db.query(`insert into public.study_sessions (user_id,client_id,semester_id,started_at,ended_at,duration_seconds,session_date) values ('${A}',gen_random_uuid(),'x',now(),now(),1,current_date)`)).rejects.toThrow(/row-level security/)
    await db.exec(`update public.topic_progress set priority='high'`)
    await as(A)
    expect((await db.query<{ priority: string }>('select priority from public.topic_progress')).rows.every((r) => r.priority === 'medium')).toBe(true)
  })
  it('makes syllabus tables read-only', async () => {
    await as(A)
    await expect(db.exec(`insert into public.faculties (id,name) values ('x','x')`)).rejects.toThrow(/row-level security/)
    expect((await db.query('select 1 from public.faculties')).rows.length).toBeGreaterThan(0)
  })
  it('denies anonymous access', async () => {
    await db.exec(`reset role; set role anon;`)
    await expect(db.query('select 1 from public.topic_progress')).rejects.toThrow()
    await db.exec('reset role')
  })
  it('sessions are idempotent by client_id', async () => {
    await as(A)
    const id = uuid()
    const ins = `insert into public.study_sessions (user_id,client_id,semester_id,started_at,ended_at,duration_seconds,session_date) values ('${A}','${id}','s',now(),now(),60,current_date) on conflict (user_id,client_id) do nothing`
    await db.exec(ins); await db.exec(ins)
    expect((await db.query('select 1 from public.study_sessions')).rows).toHaveLength(1)
  })
})
