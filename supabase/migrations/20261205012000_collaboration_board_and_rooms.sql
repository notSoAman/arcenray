-- Collaboration system: Notice board, Company desk, and Private production rooms.
-- Enforces strict RLS boundaries and SECURITY DEFINER RPCs bound to private.current_profile_id().

create table public.project_notices (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null references public.profiles(id) on delete cascade,
  title text not null check (length(btrim(title)) between 2 and 140),
  logline text not null check (length(btrim(logline)) between 4 and 400),
  synopsis text not null default '' check (length(synopsis) <= 4000),
  stage text not null default 'development' check (stage in ('development','pre_production','casting_crew','production','post')),
  work_mode text not null default 'remote' check (work_mode in ('remote','hybrid','on_set')),
  location_city text check (location_city is null or length(location_city) <= 100),
  roles_needed text[] not null default '{}' check (cardinality(roles_needed) <= 12),
  roles_filled text[] not null default '{}' check (cardinality(roles_filled) <= 12),
  teaser_script text not null default '' check (length(teaser_script) <= 6000),
  status text not null default 'open' check (status in ('open','closed')),
  spark_count integer not null default 0 check (spark_count >= 0),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index project_notices_open_idx on public.project_notices (created_at desc) where status = 'open';
create index project_notices_owner_idx on public.project_notices (owner_id, created_at desc);

create table public.notice_sparks (
  notice_id uuid not null references public.project_notices(id) on delete cascade,
  profile_id uuid not null references public.profiles(id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (notice_id, profile_id)
);

create table public.notice_comments (
  id uuid primary key default gen_random_uuid(),
  notice_id uuid not null references public.project_notices(id) on delete cascade,
  author_id uuid not null references public.profiles(id) on delete cascade,
  parent_id uuid references public.notice_comments(id) on delete cascade,
  body text not null check (length(btrim(body)) between 1 and 2000),
  created_at timestamptz not null default now()
);

create index notice_comments_notice_idx on public.notice_comments (notice_id, created_at asc);

create table public.notice_inquiries (
  id uuid primary key default gen_random_uuid(),
  notice_id uuid not null references public.project_notices(id) on delete cascade,
  applicant_id uuid not null references public.profiles(id) on delete cascade,
  role text not null check (length(btrim(role)) between 1 and 80),
  work_mode text not null default 'remote' check (work_mode in ('remote','hybrid','on_set')),
  attached_film_ids uuid[] not null default '{}' check (cardinality(attached_film_ids) <= 6),
  note text not null check (length(btrim(note)) between 2 and 2000),
  status text not null default 'waiting' check (status in ('waiting','shortlisted','admitted','passed')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (notice_id, applicant_id)
);

create index notice_inquiries_notice_idx on public.notice_inquiries (notice_id, created_at desc);

create table public.project_rooms (
  id uuid primary key default gen_random_uuid(),
  notice_id uuid unique references public.project_notices(id) on delete set null,
  owner_id uuid not null references public.profiles(id) on delete cascade,
  title text not null check (length(btrim(title)) between 2 and 140),
  synopsis text not null default '' check (length(synopsis) <= 4000),
  phase text not null default 'pre_prod' check (phase in ('pre_prod','shoot','post','wrap')),
  script_version text not null default 'v1.0' check (length(script_version) <= 40),
  script_text text not null default '' check (length(script_text) <= 40000),
  huddle_url text check (huddle_url is null or (length(huddle_url) <= 500 and huddle_url ~* '^https://')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index project_rooms_owner_idx on public.project_rooms (owner_id, updated_at desc);

create table public.room_members (
  room_id uuid not null references public.project_rooms(id) on delete cascade,
  profile_id uuid not null references public.profiles(id) on delete cascade,
  role text not null default 'Creative' check (length(btrim(role)) between 1 and 80),
  is_owner boolean not null default false,
  joined_at timestamptz not null default now(),
  primary key (room_id, profile_id)
);

create index room_members_profile_idx on public.room_members (profile_id, joined_at desc);

create table public.room_messages (
  id uuid primary key default gen_random_uuid(),
  room_id uuid not null references public.project_rooms(id) on delete cascade,
  channel text not null default 'general' check (channel in ('general','camera-lighting','sound-score','post-edit')),
  sender_id uuid not null references public.profiles(id) on delete cascade,
  is_system boolean not null default false,
  body text not null check (length(btrim(body)) between 1 and 4000),
  created_at timestamptz not null default now()
);

create index room_messages_channel_idx on public.room_messages (room_id, channel, created_at asc);

create table public.room_tasks (
  id uuid primary key default gen_random_uuid(),
  room_id uuid not null references public.project_rooms(id) on delete cascade,
  title text not null check (length(btrim(title)) between 1 and 200),
  department text not null default 'Production' check (length(btrim(department)) between 1 and 60),
  status text not null default 'todo' check (status in ('todo','in_progress','locked')),
  assignee_id uuid references public.profiles(id) on delete set null,
  created_by uuid not null references public.profiles(id) on delete cascade,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index room_tasks_room_idx on public.room_tasks (room_id, created_at asc);

create table public.room_storyboard_shots (
  id uuid primary key default gen_random_uuid(),
  room_id uuid not null references public.project_rooms(id) on delete cascade,
  shot_code text not null check (length(btrim(shot_code)) between 1 and 40),
  lens text not null default '' check (length(lens) <= 80),
  movement text not null default '' check (length(movement) <= 80),
  audio_cue text not null default '' check (length(audio_cue) <= 160),
  status text not null default 'planned' check (status in ('planned','shot','approved')),
  sort_order integer not null default 0,
  created_at timestamptz not null default now()
);

create index room_shots_room_idx on public.room_storyboard_shots (room_id, sort_order asc, created_at asc);

create table public.room_assets (
  id uuid primary key default gen_random_uuid(),
  room_id uuid not null references public.project_rooms(id) on delete cascade,
  uploaded_by uuid not null references public.profiles(id) on delete cascade,
  name text not null check (length(btrim(name)) between 1 and 180),
  category text not null default 'docs' check (category in ('script','audio','camera','dailies','docs')),
  version_label text not null default 'v1.0' check (length(version_label) <= 40),
  asset_url text not null check (length(asset_url) <= 1000 and asset_url ~* '^https://'),
  notes text not null default '' check (length(notes) <= 1000),
  created_at timestamptz not null default now()
);

create index room_assets_room_idx on public.room_assets (room_id, created_at desc);

create table public.room_timecode_notes (
  id uuid primary key default gen_random_uuid(),
  room_id uuid not null references public.project_rooms(id) on delete cascade,
  asset_id uuid references public.room_assets(id) on delete cascade,
  author_id uuid not null references public.profiles(id) on delete cascade,
  timecode_seconds integer not null check (timecode_seconds >= 0 and timecode_seconds <= 86400),
  body text not null check (length(btrim(body)) between 1 and 1000),
  created_at timestamptz not null default now()
);

create index room_tc_notes_room_idx on public.room_timecode_notes (room_id, timecode_seconds asc, created_at asc);

create table public.room_script_notes (
  id uuid primary key default gen_random_uuid(),
  room_id uuid not null references public.project_rooms(id) on delete cascade,
  scene_heading text not null check (length(btrim(scene_heading)) between 1 and 160),
  author_id uuid not null references public.profiles(id) on delete cascade,
  body text not null check (length(btrim(body)) between 1 and 1000),
  created_at timestamptz not null default now()
);

create index room_script_notes_room_idx on public.room_script_notes (room_id, created_at asc);

-- Realtime for room_messages
do $$
begin
  alter publication supabase_realtime add table public.room_messages;
exception when duplicate_object then null;
end $$;

-- Non-recursive membership check helper
create function private.is_room_member(p_room_id uuid, p_profile_id uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select p_profile_id is not null
    and private.profile_available(p_profile_id)
    and exists (
      select 1 from public.room_members m
      where m.room_id = p_room_id and m.profile_id = p_profile_id
    );
$$;

-- RPCs
create function public.toggle_notice_spark(p_notice_id uuid)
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
  if not found or (n.status <> 'open' and n.owner_id <> actor) or not private.profile_available(n.owner_id) then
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
  update public.project_notices set spark_count = new_count, updated_at = now() where id = p_notice_id;
  return jsonb_build_object('sparked', sparked, 'spark_count', new_count);
end;
$$;

create function public.submit_notice_inquiry(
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

  insert into public.notice_inquiries (notice_id, applicant_id, role, work_mode, attached_film_ids, note)
  values (
    p_notice_id,
    actor,
    btrim(p_role),
    coalesce(p_work_mode, 'remote'),
    coalesce(p_attached_film_ids, '{}'),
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

create function public.ensure_notice_room(p_notice_id uuid)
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
    raise exception 'Only the notice owner can open this room' using errcode = '42501';
  end if;

  select id into r_id from public.project_rooms where notice_id = p_notice_id;
  if r_id is null then
    insert into public.project_rooms (notice_id, owner_id, title, synopsis, script_text)
    values (p_notice_id, actor, n.title, coalesce(nullif(n.synopsis, ''), n.logline), n.teaser_script)
    returning id into r_id;

    insert into public.room_members (room_id, profile_id, role, is_owner)
    values (r_id, actor, 'Owner', true)
    on conflict (room_id, profile_id) do nothing;

    insert into public.room_messages (room_id, channel, sender_id, is_system, body)
    values (r_id, 'general', actor, true, 'Private production room opened for ' || n.title || '.');
  end if;
  return r_id;
end;
$$;

create function public.review_notice_inquiry(p_inquiry_id uuid, p_decision text)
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
  end if;

  return jsonb_build_object('status', p_decision, 'room_id', r_id);
end;
$$;

-- Enable RLS on all collaboration tables
alter table public.project_notices enable row level security;
alter table public.notice_sparks enable row level security;
alter table public.notice_comments enable row level security;
alter table public.notice_inquiries enable row level security;
alter table public.project_rooms enable row level security;
alter table public.room_members enable row level security;
alter table public.room_messages enable row level security;
alter table public.room_tasks enable row level security;
alter table public.room_storyboard_shots enable row level security;
alter table public.room_assets enable row level security;
alter table public.room_timecode_notes enable row level security;
alter table public.room_script_notes enable row level security;

create or replace function private.not_blocked_with(p_other uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select private.current_profile_id() is null
    or not exists (
      select 1 from public.user_blocks b
      where (b.blocker_id = private.current_profile_id() and b.blocked_id = p_other)
         or (b.blocker_id = p_other and b.blocked_id = private.current_profile_id())
    );
$$;

grant execute on function private.not_blocked_with(uuid) to anon, authenticated;

-- Policies: project_notices
create policy notices_select_public_or_owner on public.project_notices
  for select using (
    (status = 'open' and private.profile_available(owner_id) and private.not_blocked_with(owner_id))
    or owner_id = private.current_profile_id()
  );

create policy notices_insert_owner on public.project_notices
  for insert to authenticated
  with check (owner_id = private.current_profile_id() and private.profile_available(owner_id));

create policy notices_update_owner on public.project_notices
  for update to authenticated
  using (owner_id = private.current_profile_id())
  with check (owner_id = private.current_profile_id());

create policy notices_delete_owner on public.project_notices
  for delete to authenticated
  using (owner_id = private.current_profile_id());

-- Policies: notice_sparks (own reads only; writes via RPC)
create policy notice_sparks_select_own on public.notice_sparks
  for select to authenticated
  using (profile_id = private.current_profile_id());

-- Policies: notice_comments
create policy notice_comments_select on public.notice_comments
  for select using (
    exists (
      select 1 from public.project_notices n
      where n.id = notice_id
        and ((n.status = 'open' and private.profile_available(n.owner_id)) or n.owner_id = private.current_profile_id())
    )
  );

create policy notice_comments_insert on public.notice_comments
  for insert to authenticated
  with check (
    author_id = private.current_profile_id()
    and private.profile_available(author_id)
    and exists (
      select 1 from public.project_notices n
      where n.id = notice_id and (n.status = 'open' or n.owner_id = private.current_profile_id())
    )
  );

create policy notice_comments_delete on public.notice_comments
  for delete to authenticated
  using (
    author_id = private.current_profile_id()
    or exists (select 1 from public.project_notices n where n.id = notice_id and n.owner_id = private.current_profile_id())
  );

-- Policies: notice_inquiries (strictly private to applicant and notice owner)
create policy notice_inquiries_select_private on public.notice_inquiries
  for select to authenticated
  using (
    applicant_id = private.current_profile_id()
    or exists (select 1 from public.project_notices n where n.id = notice_id and n.owner_id = private.current_profile_id())
  );

-- Policies: project_rooms & room_* (strictly gated by room membership)
create policy project_rooms_select_member on public.project_rooms
  for select to authenticated
  using (private.is_room_member(id, private.current_profile_id()));

create policy project_rooms_update_owner on public.project_rooms
  for update to authenticated
  using (owner_id = private.current_profile_id())
  with check (owner_id = private.current_profile_id());

create policy room_members_select_member on public.room_members
  for select to authenticated
  using (private.is_room_member(room_id, private.current_profile_id()));

create policy room_members_manage_owner on public.room_members
  for delete to authenticated
  using (
    exists (select 1 from public.project_rooms r where r.id = room_id and r.owner_id = private.current_profile_id())
    and profile_id <> private.current_profile_id()
  );

create policy room_messages_select_member on public.room_messages
  for select to authenticated
  using (private.is_room_member(room_id, private.current_profile_id()));

create policy room_messages_insert_member on public.room_messages
  for insert to authenticated
  with check (
    sender_id = private.current_profile_id()
    and is_system = false
    and private.is_room_member(room_id, private.current_profile_id())
  );

create policy room_tasks_select_member on public.room_tasks
  for select to authenticated
  using (private.is_room_member(room_id, private.current_profile_id()));

create policy room_tasks_insert_member on public.room_tasks
  for insert to authenticated
  with check (private.is_room_member(room_id, private.current_profile_id()) and created_by = private.current_profile_id());

create policy room_tasks_update_member on public.room_tasks
  for update to authenticated
  using (private.is_room_member(room_id, private.current_profile_id()))
  with check (private.is_room_member(room_id, private.current_profile_id()));

create policy room_tasks_delete_member on public.room_tasks
  for delete to authenticated
  using (private.is_room_member(room_id, private.current_profile_id()));

create policy room_shots_all_member on public.room_storyboard_shots
  for all to authenticated
  using (private.is_room_member(room_id, private.current_profile_id()))
  with check (private.is_room_member(room_id, private.current_profile_id()));

create policy room_assets_select_member on public.room_assets
  for select to authenticated
  using (private.is_room_member(room_id, private.current_profile_id()));

create policy room_assets_insert_member on public.room_assets
  for insert to authenticated
  with check (uploaded_by = private.current_profile_id() and private.is_room_member(room_id, private.current_profile_id()));

create policy room_tc_notes_select_member on public.room_timecode_notes
  for select to authenticated
  using (private.is_room_member(room_id, private.current_profile_id()));

create policy room_tc_notes_insert_member on public.room_timecode_notes
  for insert to authenticated
  with check (author_id = private.current_profile_id() and private.is_room_member(room_id, private.current_profile_id()));

create policy room_script_notes_select_member on public.room_script_notes
  for select to authenticated
  using (private.is_room_member(room_id, private.current_profile_id()));

create policy room_script_notes_insert_member on public.room_script_notes
  for insert to authenticated
  with check (author_id = private.current_profile_id() and private.is_room_member(room_id, private.current_profile_id()));

-- Grants
grant select on public.project_notices, public.notice_comments to anon, authenticated;
grant insert, update, delete on public.project_notices to authenticated;
grant insert, delete on public.notice_comments to authenticated;
grant select on public.notice_sparks, public.notice_inquiries to authenticated;
grant select, update on public.project_rooms to authenticated;
grant select, delete on public.room_members to authenticated;
grant select, insert on public.room_messages, public.room_assets, public.room_timecode_notes, public.room_script_notes to authenticated;
grant select, insert, update, delete on public.room_tasks, public.room_storyboard_shots to authenticated;

revoke all on function private.is_room_member(uuid, uuid) from public, anon;
grant execute on function private.is_room_member(uuid, uuid) to authenticated;
revoke all on function public.toggle_notice_spark(uuid) from public, anon;
revoke all on function public.submit_notice_inquiry(uuid, text, text, uuid[], text) from public, anon;
revoke all on function public.ensure_notice_room(uuid) from public, anon;
revoke all on function public.review_notice_inquiry(uuid, text) from public, anon;

grant execute on function public.toggle_notice_spark(uuid) to authenticated;
grant execute on function public.submit_notice_inquiry(uuid, text, text, uuid[], text) to authenticated;
grant execute on function public.ensure_notice_room(uuid) to authenticated;
grant execute on function public.review_notice_inquiry(uuid, text) to authenticated;
