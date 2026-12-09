-- Replace corporate / bureaucratic RPC messages with creative-first Arcenray copy.
-- Preserves all table names, column names, signatures, and security checks.

create or replace function public.toggle_notice_spark(p_notice_id uuid)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  actor uuid := private.current_profile_id();
  n public.project_notices;
  sparked boolean;
  new_count integer;
begin
  if actor is null or not private.profile_available(actor) then
    raise exception 'Sign in required' using errcode = '42501';
  end if;
  select * into n from public.project_notices where id = p_notice_id for update;
  if not found
    or (n.status <> 'open' and n.owner_id <> actor)
    or not private.profile_available(n.owner_id)
    or not private.not_blocked_with(n.owner_id)
  then
    raise exception 'Project unavailable' using errcode = '42501';
  end if;
  if exists (select 1 from public.notice_sparks where notice_id = p_notice_id and profile_id = actor) then
    delete from public.notice_sparks where notice_id = p_notice_id and profile_id = actor;
    sparked := false;
  else
    insert into public.notice_sparks (notice_id, profile_id) values (p_notice_id, actor);
    sparked := true;
  end if;
  select count(*)::int into new_count from public.notice_sparks where notice_id = p_notice_id;
  perform set_config('app.allow_spark_update', '1', true);
  update public.project_notices set spark_count = new_count, updated_at = now() where id = p_notice_id;
  return jsonb_build_object('sparked', sparked, 'spark_count', new_count);
end;
$$;

create or replace function public.submit_notice_inquiry(
  p_notice_id uuid,
  p_role text,
  p_work_mode text,
  p_attached_film_ids uuid[],
  p_note text
)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  actor uuid := private.current_profile_id();
  n public.project_notices;
  inquiry_id uuid;
  valid_films uuid[];
begin
  if actor is null or not private.profile_available(actor) then
    raise exception 'Sign in required' using errcode = '42501';
  end if;
  select * into n from public.project_notices where id = p_notice_id;
  if not found or n.status <> 'open' or not private.profile_available(n.owner_id) then
    raise exception 'This project is not open right now' using errcode = '42501';
  end if;
  if n.owner_id = actor then
    raise exception 'You cannot ask to join your own project' using errcode = '42501';
  end if;
  if exists (
    select 1 from public.user_blocks b
    where (b.blocker_id = actor and b.blocked_id = n.owner_id)
       or (b.blocker_id = n.owner_id and b.blocked_id = actor)
  ) then
    raise exception 'Project unavailable' using errcode = '42501';
  end if;

  select coalesce(array_agg(f.id), '{}')
  into valid_films
  from public.films f
  where f.id = any(coalesce(p_attached_film_ids, '{}'))
    and f.owner_id = actor
    and f.status = 'published';

  insert into public.notice_inquiries (notice_id, applicant_id, role, work_mode, attached_film_ids, note)
  values (
    p_notice_id,
    actor,
    btrim(p_role),
    coalesce(p_work_mode, 'remote'),
    valid_films,
    btrim(p_note)
  )
  on conflict (notice_id, applicant_id) do update
  set role = excluded.role,
      work_mode = excluded.work_mode,
      attached_film_ids = excluded.attached_film_ids,
      note = excluded.note,
      updated_at = now()
  where public.notice_inquiries.status in ('waiting', 'shortlisted')
  returning id into inquiry_id;

  if inquiry_id is null then
    raise exception 'Your request has already been answered' using errcode = '42501';
  end if;
  return inquiry_id;
end;
$$;

create or replace function public.ensure_notice_room(p_notice_id uuid)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  actor uuid := private.current_profile_id();
  n public.project_notices;
  r_id uuid;
begin
  if actor is null or not private.profile_available(actor) then
    raise exception 'Sign in required' using errcode = '42501';
  end if;
  select * into n from public.project_notices where id = p_notice_id for update;
  if not found or n.owner_id <> actor then
    raise exception 'Only the project creator can open this room' using errcode = '42501';
  end if;

  select id into r_id from public.project_rooms where notice_id = p_notice_id;
  if r_id is null then
    insert into public.project_rooms (notice_id, owner_id, title, synopsis, script_text)
    values (p_notice_id, actor, n.title, coalesce(nullif(n.synopsis, ''), n.logline), n.teaser_script)
    returning id into r_id;

    insert into public.room_members (room_id, profile_id, role, is_owner)
    values (r_id, actor, 'Creator', true)
    on conflict (room_id, profile_id) do nothing;

    insert into public.room_messages (room_id, channel, sender_id, is_system, body)
    values (r_id, 'general', actor, true, 'Project room opened for ' || n.title || '.');
  end if;
  return r_id;
end;
$$;

create or replace function public.review_notice_inquiry(p_inquiry_id uuid, p_decision text)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  actor uuid := private.current_profile_id();
  inq public.notice_inquiries;
  n public.project_notices;
  r_id uuid;
  app_name text;
begin
  if p_decision not in ('shortlisted', 'admitted', 'passed') then
    raise exception 'Invalid decision';
  end if;
  if actor is null or not private.profile_available(actor) then
    raise exception 'Sign in required' using errcode = '42501';
  end if;
  select * into inq from public.notice_inquiries where id = p_inquiry_id for update;
  if not found then
    raise exception 'Request not found' using errcode = '42501';
  end if;
  select * into n from public.project_notices where id = inq.notice_id for update;
  if not found or n.owner_id <> actor then
    raise exception 'Only the project creator can review requests' using errcode = '42501';
  end if;

  if p_decision = 'admitted' then
    if not private.profile_available(inq.applicant_id) or not private.not_blocked_with(inq.applicant_id) then
      raise exception 'Creative unavailable' using errcode = '42501';
    end if;
  end if;

  update public.notice_inquiries
  set status = p_decision, updated_at = now()
  where id = p_inquiry_id;

  if p_decision = 'admitted' then
    r_id := public.ensure_notice_room(n.id);
    insert into public.room_members (room_id, profile_id, role, is_owner)
    values (r_id, inq.applicant_id, inq.role, false)
    on conflict (room_id, profile_id) do update set role = excluded.role;

    select coalesce(nullif(full_name, ''), '@' || handle) into app_name
    from public.profiles where id = inq.applicant_id;

    insert into public.room_messages (room_id, channel, sender_id, is_system, body)
    values (r_id, 'general', actor, true, coalesce(app_name, 'A collaborator') || ' joined the crew as ' || inq.role || '.');
  elsif p_decision = 'passed' then
    select id into r_id from public.project_rooms where notice_id = n.id;
    if r_id is not null then
      delete from public.room_members
      where room_id = r_id and profile_id = inq.applicant_id and is_owner = false;
    end if;
    r_id := null;
  end if;

  return jsonb_build_object('status', p_decision, 'room_id', r_id);
end;
$$;
