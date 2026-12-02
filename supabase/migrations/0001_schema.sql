-- Exam Tracker: schema. Syllabus tables mirror /syllabus JSON (stable text ids).
-- User tables use uuid keys and reference syllabus items by stable text id WITHOUT foreign keys,
-- so editing/removing syllabus entries can never delete a student's progress.

create or replace function public.set_updated_at() returns trigger
language plpgsql as $$ begin new.updated_at = now(); return new; end $$;

-- ───────── Syllabus mirror (shared, read-only for users) ─────────
create table public.faculties (
  id text primary key, name text not null, short_name text,
  sort_order int not null default 0, is_active boolean not null default true,
  created_at timestamptz not null default now(), updated_at timestamptz not null default now()
);
create table public.programs (
  id text primary key, faculty_id text not null references public.faculties(id),
  name text not null, sort_order int not null default 0, is_active boolean not null default true,
  created_at timestamptz not null default now(), updated_at timestamptz not null default now()
);
create table public.semesters (
  id text primary key, program_id text not null references public.programs(id),
  number int not null, name text not null,
  curriculum_name text, curriculum_version text, curriculum_verification text,
  is_active boolean not null default true,
  created_at timestamptz not null default now(), updated_at timestamptz not null default now()
);
create table public.subjects (
  id text primary key, semester_id text not null references public.semesters(id),
  code text not null, name text not null, credit_hours numeric(3,1), nature text,
  category text not null default 'core', sort_order int not null default 0,
  is_active boolean not null default true,
  created_at timestamptz not null default now(), updated_at timestamptz not null default now()
);
create table public.units (
  id text primary key, subject_id text not null references public.subjects(id),
  number int not null, title text, hours int, sort_order int not null default 0,
  is_active boolean not null default true,
  created_at timestamptz not null default now(), updated_at timestamptz not null default now()
);
create table public.topics (
  id text primary key, unit_id text not null references public.units(id),
  title text not null, sort_order int not null default 0, is_active boolean not null default true,
  created_at timestamptz not null default now(), updated_at timestamptz not null default now()
);
create table public.subtopics (
  id text primary key, topic_id text not null references public.topics(id),
  title text not null, is_implicit boolean not null default false,
  sort_order int not null default 0, is_active boolean not null default true,
  created_at timestamptz not null default now(), updated_at timestamptz not null default now()
);

-- ───────── User data ─────────
create table public.profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  display_name text, email text, avatar_url text,
  faculty_id text, program_id text, semester_id text,
  created_at timestamptz not null default now(), updated_at timestamptz not null default now()
);

create table public.user_enrollments (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  faculty_id text not null, program_id text not null, semester_id text not null,
  created_at timestamptz not null default now(), updated_at timestamptz not null default now(),
  unique (user_id, semester_id)
);

create table public.user_settings (
  user_id uuid primary key references auth.users(id) on delete cascade,
  theme text not null default 'system' check (theme in ('light','dark','system')),
  stage_colors jsonb not null default '{}'::jsonb,
  revision_intervals int[] not null default '{1,3,7}'
    check (array_length(revision_intervals, 1) = 3 and revision_intervals[1] >= 0 and revision_intervals[2] >= 0 and revision_intervals[3] >= 0),
  daily_target_minutes int not null default 120 check (daily_target_minutes between 5 and 1440),
  timezone text,
  created_at timestamptz not null default now(), updated_at timestamptz not null default now()
);

-- stage: 0 Not Started, 1 Completed, 2 First Revision, 3 Second Revision, 4 Third Revision
create table public.topic_progress (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  semester_id text not null, subject_id text not null, unit_id text not null,
  topic_id text not null, subtopic_id text not null,
  stage smallint not null default 0 check (stage between 0 and 4),
  priority text not null default 'medium' check (priority in ('high','medium','low')),
  confidence text not null default 'weak' check (confidence in ('weak','average','strong')),
  last_studied_at timestamptz,
  next_revision_date date,
  completed_at timestamptz,
  version integer not null default 1,           -- incremented on every stage change (stale-update guard)
  created_at timestamptz not null default now(), updated_at timestamptz not null default now(),
  unique (user_id, subtopic_id)
);
create index topic_progress_user_sem_idx on public.topic_progress (user_id, semester_id);

create table public.revision_history (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  semester_id text not null, subject_id text not null, subtopic_id text not null,
  from_stage smallint not null check (from_stage between 0 and 4),
  to_stage smallint not null check (to_stage between 0 and 4),
  event_type text not null check (event_type in ('advance','manual','backward','reset')),
  client_event_id uuid not null,                -- idempotency key: retries never duplicate history
  occurred_at timestamptz not null default now(),
  created_at timestamptz not null default now(),
  unique (user_id, client_event_id)
);
create index revision_history_user_sem_idx on public.revision_history (user_id, semester_id, occurred_at);
create index revision_history_user_sub_idx on public.revision_history (user_id, subtopic_id);

create table public.daily_study_plans (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  semester_id text not null, plan_date date not null,
  created_at timestamptz not null default now(), updated_at timestamptz not null default now(),
  unique (user_id, semester_id, plan_date)
);

create table public.daily_study_plan_items (
  id uuid primary key default gen_random_uuid(),
  plan_id uuid not null references public.daily_study_plans(id) on delete cascade,
  user_id uuid not null references auth.users(id) on delete cascade,
  semester_id text not null, plan_date date not null,
  subject_id text not null, unit_id text not null, topic_id text not null, subtopic_id text not null,
  status text not null default 'planned' check (status in ('planned','studied','not_completed','carried_forward')),
  studied_at timestamptz, sort_order int not null default 0,
  created_at timestamptz not null default now(), updated_at timestamptz not null default now(),
  unique (plan_id, subtopic_id),
  unique (user_id, semester_id, plan_date, subtopic_id)
);
create index plan_items_user_sem_idx on public.daily_study_plan_items (user_id, semester_id, plan_date);

create table public.study_sessions (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  client_id uuid not null,                      -- idempotency key
  semester_id text not null, subject_id text,
  started_at timestamptz not null, ended_at timestamptz not null,
  duration_seconds integer not null check (duration_seconds >= 0),
  session_date date not null,                   -- user's local date at start
  created_at timestamptz not null default now(),
  unique (user_id, client_id)
);
create index study_sessions_user_sem_idx on public.study_sessions (user_id, semester_id, session_date);

-- updated_at triggers
do $$ declare t text; begin
  foreach t in array array['faculties','programs','semesters','subjects','units','topics','subtopics',
    'profiles','user_enrollments','user_settings','topic_progress','daily_study_plans','daily_study_plan_items'] loop
    execute format('create trigger set_updated_at before update on public.%I for each row execute function public.set_updated_at()', t);
  end loop;
end $$;

-- New-user bootstrap (profile + settings)
create or replace function public.handle_new_user() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  insert into public.profiles (id, display_name, email, avatar_url)
  values (new.id,
          coalesce(new.raw_user_meta_data->>'full_name', new.raw_user_meta_data->>'name'),
          new.email,
          coalesce(new.raw_user_meta_data->>'avatar_url', new.raw_user_meta_data->>'picture'))
  on conflict (id) do nothing;
  insert into public.user_settings (user_id) values (new.id) on conflict (user_id) do nothing;
  return new;
end $$;
create trigger on_auth_user_created after insert on auth.users
  for each row execute function public.handle_new_user();
