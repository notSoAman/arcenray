-- Hardening collaboration board & production room boundaries.

create or replace function private.guard_project_notice_fields()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if TG_OP = 'INSERT' then
    NEW.spark_count := 0;
  elsif TG_OP = 'UPDATE' then
    if coalesce(current_setting('app.allow_spark_update', true), '') <> '1' then
      NEW.spark_count := OLD.spark_count;
    end if;
  end if;
  return NEW;
end;
$$;

create or replace trigger guard_project_notice_fields_trg
before insert or update on public.project_notices
for each row execute function private.guard_project_notice_fields();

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
    raise exception 'Notice unavailable' using errcode = '42501';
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

alter policy notices_update_owner on public.project_notices
  using (owner_id = private.current_profile_id() and private.profile_available(owner_id))
  with check (owner_id = private.current_profile_id() and private.profile_available(owner_id));

alter policy notice_comments_select on public.notice_comments
  using (
    private.not_blocked_with(author_id)
    and exists (
      select 1 from public.project_notices n
      where n.id = notice_id
        and (
          (n.status = 'open' and private.profile_available(n.owner_id) and private.not_blocked_with(n.owner_id))
          or n.owner_id = private.current_profile_id()
        )
    )
  );

create or replace function private.notice_comment_belongs_to_notice(p_parent_id uuid, p_notice_id uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select p_parent_id is null
    or exists (
      select 1 from public.notice_comments p
      where p.id = p_parent_id and p.notice_id = p_notice_id
    );
$$;

revoke all on function private.notice_comment_belongs_to_notice(uuid, uuid) from public, anon;
grant execute on function private.notice_comment_belongs_to_notice(uuid, uuid) to authenticated;

alter policy notice_comments_insert on public.notice_comments
  with check (
    author_id = private.current_profile_id()
    and private.profile_available(author_id)
    and private.notice_comment_belongs_to_notice(parent_id, notice_id)
    and exists (
      select 1 from public.project_notices n
      where n.id = notice_id
        and (
          (n.status = 'open' and private.profile_available(n.owner_id) and private.not_blocked_with(n.owner_id))
          or n.owner_id = private.current_profile_id()
        )
    )
  );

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
    raise exception 'Notice is not open' using errcode = '42501';
  end if;
  if n.owner_id = actor then
    raise exception 'You cannot inquire on your own notice' using errcode = '42501';
  end if;
  if exists (
    select 1 from public.user_blocks b
    where (b.blocker_id = actor and b.blocked_id = n.owner_id)
       or (b.blocker_id = n.owner_id and b.blocked_id = actor)
  ) then
    raise exception 'Notice unavailable' using errcode = '42501';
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
    raise exception 'Inquiry already finalized' using errcode = '42501';
  end if;
  return inquiry_id;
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
    raise exception 'Inquiry not found' using errcode = '42501';
  end if;
  select * into n from public.project_notices where id = inq.notice_id for update;
  if not found or n.owner_id <> actor then
    raise exception 'Only the notice owner can review inquiries' using errcode = '42501';
  end if;

  if p_decision = 'admitted' then
    if not private.profile_available(inq.applicant_id) or not private.not_blocked_with(inq.applicant_id) then
      raise exception 'Applicant unavailable' using errcode = '42501';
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
    values (r_id, 'general', actor, true, coalesce(app_name, 'A collaborator') || ' joined as ' || inq.role || ' from the Company Desk.');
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

alter policy room_tc_notes_insert_member on public.room_timecode_notes
  with check (
    author_id = private.current_profile_id()
    and private.is_room_member(room_id, private.current_profile_id())
    and (
      asset_id is null
      or exists (
        select 1 from public.room_assets a
        where a.id = asset_id and a.room_id = room_timecode_notes.room_id
      )
    )
  );

create or replace function private.guard_project_room_immutable()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if NEW.owner_id <> OLD.owner_id or NEW.notice_id is distinct from OLD.notice_id then
    raise exception 'Cannot change room ownership or linked notice' using errcode = '42501';
  end if;
  return NEW;
end;
$$;

create or replace trigger guard_project_room_immutable_trg
before update on public.project_rooms
for each row execute function private.guard_project_room_immutable();

alter policy project_rooms_update_owner on public.project_rooms
  using (owner_id = private.current_profile_id() and private.profile_available(owner_id))
  with check (owner_id = private.current_profile_id() and private.profile_available(owner_id));

create or replace function private.guard_room_task_fields()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if TG_OP = 'UPDATE' and (NEW.room_id <> OLD.room_id or NEW.created_by <> OLD.created_by) then
    raise exception 'Cannot move task across rooms or change creator' using errcode = '42501';
  end if;
  if NEW.assignee_id is not null and not private.is_room_member(NEW.room_id, NEW.assignee_id) then
    raise exception 'Assignee must be a room member' using errcode = '42501';
  end if;
  return NEW;
end;
$$;

create or replace trigger guard_room_task_fields_trg
before insert or update on public.room_tasks
for each row execute function private.guard_room_task_fields();
