-- Row Level Security: users can only touch their own rows; syllabus mirror is read-only.

do $$ declare t text; begin
  foreach t in array array['faculties','programs','semesters','subjects','units','topics','subtopics'] loop
    execute format('alter table public.%I enable row level security', t);
    execute format('create policy "syllabus readable by signed-in users" on public.%I for select to authenticated using (true)', t);
  end loop;
  foreach t in array array['user_enrollments','user_settings','topic_progress','revision_history',
    'daily_study_plans','daily_study_plan_items','study_sessions'] loop
    execute format('alter table public.%I enable row level security', t);
    execute format('create policy "own rows" on public.%I for all to authenticated
      using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()))', t);
  end loop;
end $$;

alter table public.profiles enable row level security;
create policy "own profile" on public.profiles for all to authenticated
  using (id = (select auth.uid())) with check (id = (select auth.uid()));

-- Syllabus tables are written only by the service role / SQL editor (seed file); no write policies exist.
