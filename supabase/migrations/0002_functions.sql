-- Atomic, idempotent operations. All are SECURITY INVOKER so RLS applies to every statement.

create or replace function public.recompute_last_studied(p_subtopic_id text) returns void
language plpgsql security invoker set search_path = public as $$
declare v_uid uuid := auth.uid();
begin
  update public.topic_progress tp set last_studied_at = (
    select max(t) from (
      select i.studied_at as t from public.daily_study_plan_items i
        where i.user_id = v_uid and i.subtopic_id = p_subtopic_id and i.status = 'studied'
      union all
      select h.occurred_at from public.revision_history h
        where h.user_id = v_uid and h.subtopic_id = p_subtopic_id and h.to_stage > h.from_stage
    ) x)
  where tp.user_id = v_uid and tp.subtopic_id = p_subtopic_id;
end $$;

-- Change a subtopic's stage and record history in one transaction.
create or replace function public.set_topic_stage(
  p_semester_id text, p_subject_id text, p_unit_id text, p_topic_id text, p_subtopic_id text,
  p_target_stage smallint, p_event_type text, p_client_event_id uuid,
  p_next_revision_date date, p_expected_version integer default null
) returns public.topic_progress
language plpgsql security invoker set search_path = public as $$
declare v_uid uuid := auth.uid(); v_row public.topic_progress; v_from smallint;
begin
  if v_uid is null then raise exception 'not_authenticated' using errcode = '28000'; end if;
  if p_target_stage is null or p_target_stage not between 0 and 4 then raise exception 'invalid_stage'; end if;
  if p_event_type not in ('advance','manual','backward','reset') then raise exception 'invalid_event_type'; end if;

  -- Idempotent retry: this event was already applied.
  if exists (select 1 from public.revision_history where user_id = v_uid and client_event_id = p_client_event_id) then
    select * into v_row from public.topic_progress where user_id = v_uid and subtopic_id = p_subtopic_id;
    return v_row;
  end if;

  insert into public.topic_progress (user_id, semester_id, subject_id, unit_id, topic_id, subtopic_id)
  values (v_uid, p_semester_id, p_subject_id, p_unit_id, p_topic_id, p_subtopic_id)
  on conflict (user_id, subtopic_id) do nothing;

  select * into v_row from public.topic_progress
    where user_id = v_uid and subtopic_id = p_subtopic_id for update;

  if p_expected_version is not null and v_row.version <> p_expected_version then
    raise exception 'stale_progress' using errcode = '40001';
  end if;

  v_from := v_row.stage;
  if v_from = p_target_stage then return v_row; end if;   -- no duplicate/no-op history

  update public.topic_progress set
    stage = p_target_stage,
    next_revision_date = case when p_target_stage between 1 and 3 then p_next_revision_date else null end,
    completed_at = case when p_target_stage = 0 then null else coalesce(completed_at, now()) end,
    last_studied_at = case when p_target_stage > v_from then now() else last_studied_at end,
    version = version + 1
  where id = v_row.id returning * into v_row;

  insert into public.revision_history
    (user_id, semester_id, subject_id, subtopic_id, from_stage, to_stage, event_type, client_event_id)
  values (v_uid, p_semester_id, p_subject_id, p_subtopic_id, v_from, p_target_stage, p_event_type, p_client_event_id);

  return v_row;
end $$;

-- Add several subtopics to one date's plan (creates the plan if needed). Returns that date's items.
create or replace function public.add_to_daily_plan(p_semester_id text, p_plan_date date, p_items jsonb)
returns setof public.daily_study_plan_items
language plpgsql security invoker set search_path = public as $$
declare v_uid uuid := auth.uid(); v_plan uuid; v_next int; r jsonb;
begin
  if v_uid is null then raise exception 'not_authenticated' using errcode = '28000'; end if;
  insert into public.daily_study_plans (user_id, semester_id, plan_date)
  values (v_uid, p_semester_id, p_plan_date) on conflict (user_id, semester_id, plan_date) do nothing;
  select id into v_plan from public.daily_study_plans
    where user_id = v_uid and semester_id = p_semester_id and plan_date = p_plan_date;
  select coalesce(max(sort_order), -1) + 1 into v_next from public.daily_study_plan_items where plan_id = v_plan;
  for r in select * from jsonb_array_elements(p_items) loop
    insert into public.daily_study_plan_items
      (plan_id, user_id, semester_id, plan_date, subject_id, unit_id, topic_id, subtopic_id, sort_order)
    values (v_plan, v_uid, p_semester_id, p_plan_date, r->>'subject_id', r->>'unit_id', r->>'topic_id', r->>'subtopic_id', v_next)
    on conflict do nothing;
    if found then v_next := v_next + 1; end if;
  end loop;
  return query select * from public.daily_study_plan_items where plan_id = v_plan order by sort_order;
end $$;

-- Mark a plan item studied / not completed / planned. Never changes the revision stage.
create or replace function public.set_plan_item_status(p_item_id uuid, p_status text)
returns jsonb
language plpgsql security invoker set search_path = public as $$
declare v_uid uuid := auth.uid(); v_item public.daily_study_plan_items; v_prog public.topic_progress;
begin
  if v_uid is null then raise exception 'not_authenticated' using errcode = '28000'; end if;
  if p_status not in ('planned','studied','not_completed') then raise exception 'invalid_status'; end if;
  update public.daily_study_plan_items set status = p_status,
    studied_at = case when p_status = 'studied' then coalesce(studied_at, now()) else null end
  where id = p_item_id and user_id = v_uid returning * into v_item;
  if v_item.id is null then raise exception 'plan_item_not_found'; end if;

  insert into public.topic_progress (user_id, semester_id, subject_id, unit_id, topic_id, subtopic_id)
  values (v_uid, v_item.semester_id, v_item.subject_id, v_item.unit_id, v_item.topic_id, v_item.subtopic_id)
  on conflict (user_id, subtopic_id) do nothing;
  perform public.recompute_last_studied(v_item.subtopic_id);
  select * into v_prog from public.topic_progress where user_id = v_uid and subtopic_id = v_item.subtopic_id;
  return jsonb_build_object('item', to_jsonb(v_item), 'progress', to_jsonb(v_prog));
end $$;

-- Carry an item forward to another date. Marks the original 'carried_forward'.
create or replace function public.carry_forward_plan_item(p_item_id uuid, p_target_date date)
returns jsonb
language plpgsql security invoker set search_path = public as $$
declare v_uid uuid := auth.uid(); v_item public.daily_study_plan_items; v_plan uuid; v_new public.daily_study_plan_items; v_next int;
begin
  if v_uid is null then raise exception 'not_authenticated' using errcode = '28000'; end if;
  select * into v_item from public.daily_study_plan_items where id = p_item_id and user_id = v_uid;
  if v_item.id is null then raise exception 'plan_item_not_found'; end if;
  if p_target_date <= v_item.plan_date then raise exception 'target_must_be_later'; end if;

  insert into public.daily_study_plans (user_id, semester_id, plan_date)
  values (v_uid, v_item.semester_id, p_target_date) on conflict (user_id, semester_id, plan_date) do nothing;
  select id into v_plan from public.daily_study_plans
    where user_id = v_uid and semester_id = v_item.semester_id and plan_date = p_target_date;
  select coalesce(max(sort_order), -1) + 1 into v_next from public.daily_study_plan_items where plan_id = v_plan;

  insert into public.daily_study_plan_items
    (plan_id, user_id, semester_id, plan_date, subject_id, unit_id, topic_id, subtopic_id, sort_order)
  values (v_plan, v_uid, v_item.semester_id, p_target_date, v_item.subject_id, v_item.unit_id, v_item.topic_id, v_item.subtopic_id, v_next)
  on conflict do nothing;
  select * into v_new from public.daily_study_plan_items where plan_id = v_plan and subtopic_id = v_item.subtopic_id;

  update public.daily_study_plan_items set status = 'carried_forward', studied_at = null
    where id = v_item.id returning * into v_item;
  return jsonb_build_object('item', to_jsonb(v_item), 'created', to_jsonb(v_new));
end $$;
