-- Chat System Upgrade:
-- 1. 1:1 messages: reply_to_id, edited_at, deleted_at, replica identity full, reply guard, edit/delete RPCs
-- 2. 1:1 message_reactions table with RLS & Realtime
-- 3. Exact unread counts RPC (get_chat_unread_counts)
-- 4. Project room_messages: reply_to_id, edited_at, deleted_at, replica identity full, reply guard, edit/delete RPCs
-- 5. Project room_message_reactions table with RLS & Realtime

-- ============================================================================
-- 1. 1:1 messages enhancements
-- ============================================================================
alter table public.messages
  add column if not exists reply_to_id uuid references public.messages(id) on delete set null,
  add column if not exists edited_at timestamptz,
  add column if not exists deleted_at timestamptz;

create index if not exists messages_reply_to_idx
  on public.messages(reply_to_id)
  where reply_to_id is not null;

alter table public.messages replica identity full;

grant insert(reply_to_id) on public.messages to authenticated;

create or replace function private.guard_message_reply()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if new.reply_to_id is not null then
    if not exists (
      select 1
      from public.messages p
      where p.id = new.reply_to_id
        and p.conversation_id = new.conversation_id
    ) then
      raise exception 'Reply target is not in this conversation' using errcode = '42501';
    end if;
  end if;
  return new;
end;
$$;

drop trigger if exists messages_guard_reply on public.messages;
create trigger messages_guard_reply
  before insert on public.messages
  for each row
  execute function private.guard_message_reply();

create or replace function private.edit_chat_message(p_message_id uuid, p_body text)
returns public.messages
language plpgsql
security definer
set search_path = ''
as $$
declare
  actor uuid := private.current_profile_id();
  trimmed text := btrim(coalesce(p_body, ''));
  m public.messages;
begin
  if actor is null or not private.profile_available(actor) then
    raise exception 'Account unavailable' using errcode = '42501';
  end if;
  if length(trimmed) < 1 or length(trimmed) > 5000 then
    raise exception 'Message body must be between 1 and 5000 characters' using errcode = '22023';
  end if;
  select * into m from public.messages where id = p_message_id for update;
  if not found or m.sender_id <> actor or m.deleted_at is not null or not private.is_member(m.conversation_id) then
    raise exception 'Message cannot be edited' using errcode = '42501';
  end if;
  update public.messages
  set body = trimmed,
      edited_at = now()
  where id = m.id
  returning * into m;
  return m;
end;
$$;

create or replace function public.edit_chat_message(p_message_id uuid, p_body text)
returns public.messages
language sql
set search_path = ''
as $$
  select private.edit_chat_message(p_message_id, p_body);
$$;

create or replace function private.delete_chat_message(p_message_id uuid)
returns public.messages
language plpgsql
security definer
set search_path = ''
as $$
declare
  actor uuid := private.current_profile_id();
  m public.messages;
begin
  if actor is null or not private.profile_available(actor) then
    raise exception 'Account unavailable' using errcode = '42501';
  end if;
  select * into m from public.messages where id = p_message_id for update;
  if not found or m.sender_id <> actor or m.deleted_at is not null or not private.is_member(m.conversation_id) then
    raise exception 'Message cannot be deleted' using errcode = '42501';
  end if;
  if m.attachment_id is not null then
    update private.chat_attachments
    set message_id = null,
        state = 'deleting'
    where id = m.attachment_id;
  end if;
  delete from public.message_reactions where message_id = m.id;
  update public.messages
  set deleted_at = now(),
      body = 'Message deleted',
      attachment_id = null,
      film_id = null
  where id = m.id
  returning * into m;
  return m;
end;
$$;

create or replace function public.delete_chat_message(p_message_id uuid)
returns public.messages
language sql
set search_path = ''
as $$
  select private.delete_chat_message(p_message_id);
$$;

revoke all on function
  private.guard_message_reply(),
  private.edit_chat_message(uuid, text),
  private.delete_chat_message(uuid),
  public.edit_chat_message(uuid, text),
  public.delete_chat_message(uuid)
from public, anon, authenticated;

grant execute on function
  private.edit_chat_message(uuid, text),
  private.delete_chat_message(uuid),
  public.edit_chat_message(uuid, text),
  public.delete_chat_message(uuid)
to authenticated, service_role;

-- ============================================================================
-- 2. 1:1 message_reactions
-- ============================================================================
create table if not exists public.message_reactions (
  message_id uuid not null references public.messages(id) on delete cascade,
  user_id uuid not null references public.profiles(id) on delete cascade,
  emoji text not null check (length(btrim(emoji)) between 1 and 16),
  created_at timestamptz not null default now(),
  primary key (message_id, user_id, emoji)
);

create index if not exists message_reactions_msg_idx
  on public.message_reactions(message_id);

alter table public.message_reactions enable row level security;
alter table public.message_reactions replica identity full;

drop policy if exists message_reactions_read on public.message_reactions;
create policy message_reactions_read
  on public.message_reactions
  for select
  to authenticated
  using (
    exists (
      select 1 from public.messages m
      where m.id = message_id
        and private.is_member(m.conversation_id)
    )
  );

drop policy if exists message_reactions_insert on public.message_reactions;
create policy message_reactions_insert
  on public.message_reactions
  for insert
  to authenticated
  with check (
    user_id = private.current_profile_id()
    and exists (
      select 1 from public.messages m
      where m.id = message_id
        and m.deleted_at is null
        and private.is_member(m.conversation_id)
    )
  );

drop policy if exists message_reactions_delete on public.message_reactions;
create policy message_reactions_delete
  on public.message_reactions
  for delete
  to authenticated
  using (
    user_id = private.current_profile_id()
    and exists (
      select 1 from public.messages m
      where m.id = message_id
        and private.is_member(m.conversation_id)
    )
  );

revoke all on public.message_reactions from public, anon, authenticated;
grant select, insert(message_id, user_id, emoji), delete on public.message_reactions to authenticated;
grant all on public.message_reactions to service_role;

do $$
begin
  alter publication supabase_realtime add table public.message_reactions;
exception when duplicate_object then null;
end $$;

-- ============================================================================
-- 3. Exact unread counts RPC
-- ============================================================================
create or replace function public.get_chat_unread_counts()
returns table(conversation_id uuid, unread_count integer)
language sql
stable
security invoker
set search_path = ''
as $$
  select
    p.conversation_id,
    count(m.id)::integer as unread_count
  from public.conversation_participants p
  left join public.messages m
    on m.conversation_id = p.conversation_id
   and m.sender_id <> private.current_profile_id()
   and m.deleted_at is null
   and m.created_at > p.last_read_at
  where p.user_id = private.current_profile_id()
  group by p.conversation_id;
$$;

revoke all on function public.get_chat_unread_counts() from public, anon, authenticated;
grant execute on function public.get_chat_unread_counts() to authenticated, service_role;

-- ============================================================================
-- 4. Project room_messages enhancements
-- ============================================================================
alter table public.room_messages
  add column if not exists reply_to_id uuid references public.room_messages(id) on delete set null,
  add column if not exists edited_at timestamptz,
  add column if not exists deleted_at timestamptz;

create index if not exists room_messages_reply_to_idx
  on public.room_messages(reply_to_id)
  where reply_to_id is not null;

alter table public.room_messages replica identity full;

grant insert(reply_to_id) on public.room_messages to authenticated;

create or replace function private.guard_room_message_reply()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if new.reply_to_id is not null then
    if not exists (
      select 1
      from public.room_messages p
      where p.id = new.reply_to_id
        and p.room_id = new.room_id
        and p.channel = new.channel
    ) then
      raise exception 'Reply target is not in this room channel' using errcode = '42501';
    end if;
  end if;
  return new;
end;
$$;

drop trigger if exists room_messages_guard_reply on public.room_messages;
create trigger room_messages_guard_reply
  before insert on public.room_messages
  for each row
  execute function private.guard_room_message_reply();

create or replace function private.edit_room_message(p_message_id uuid, p_body text)
returns public.room_messages
language plpgsql
security definer
set search_path = ''
as $$
declare
  actor uuid := private.current_profile_id();
  trimmed text := btrim(coalesce(p_body, ''));
  m public.room_messages;
begin
  if actor is null or not private.profile_available(actor) then
    raise exception 'Account unavailable' using errcode = '42501';
  end if;
  if length(trimmed) < 1 or length(trimmed) > 4000 then
    raise exception 'Message body must be between 1 and 4000 characters' using errcode = '22023';
  end if;
  select * into m from public.room_messages where id = p_message_id for update;
  if not found or m.sender_id <> actor or m.is_system or m.deleted_at is not null or not private.is_room_member(m.room_id, actor) then
    raise exception 'Room message cannot be edited' using errcode = '42501';
  end if;
  update public.room_messages
  set body = trimmed,
      edited_at = now()
  where id = m.id
  returning * into m;
  return m;
end;
$$;

create or replace function public.edit_room_message(p_message_id uuid, p_body text)
returns public.room_messages
language sql
set search_path = ''
as $$
  select private.edit_room_message(p_message_id, p_body);
$$;

create or replace function private.delete_room_message(p_message_id uuid)
returns public.room_messages
language plpgsql
security definer
set search_path = ''
as $$
declare
  actor uuid := private.current_profile_id();
  m public.room_messages;
begin
  if actor is null or not private.profile_available(actor) then
    raise exception 'Account unavailable' using errcode = '42501';
  end if;
  select * into m from public.room_messages where id = p_message_id for update;
  if not found or m.sender_id <> actor or m.is_system or m.deleted_at is not null or not private.is_room_member(m.room_id, actor) then
    raise exception 'Room message cannot be deleted' using errcode = '42501';
  end if;
  delete from public.room_message_reactions where message_id = m.id;
  update public.room_messages
  set deleted_at = now(),
      body = 'Message deleted'
  where id = m.id
  returning * into m;
  return m;
end;
$$;

create or replace function public.delete_room_message(p_message_id uuid)
returns public.room_messages
language sql
set search_path = ''
as $$
  select private.delete_room_message(p_message_id);
$$;

revoke all on function
  private.guard_room_message_reply(),
  private.edit_room_message(uuid, text),
  private.delete_room_message(uuid),
  public.edit_room_message(uuid, text),
  public.delete_room_message(uuid)
from public, anon, authenticated;

grant execute on function
  private.edit_room_message(uuid, text),
  private.delete_room_message(uuid),
  public.edit_room_message(uuid, text),
  public.delete_room_message(uuid)
to authenticated, service_role;

-- ============================================================================
-- 5. Project room_message_reactions
-- ============================================================================
create table if not exists public.room_message_reactions (
  message_id uuid not null references public.room_messages(id) on delete cascade,
  user_id uuid not null references public.profiles(id) on delete cascade,
  emoji text not null check (length(btrim(emoji)) between 1 and 16),
  created_at timestamptz not null default now(),
  primary key (message_id, user_id, emoji)
);

create index if not exists room_message_reactions_msg_idx
  on public.room_message_reactions(message_id);

alter table public.room_message_reactions enable row level security;
alter table public.room_message_reactions replica identity full;

drop policy if exists room_message_reactions_read on public.room_message_reactions;
create policy room_message_reactions_read
  on public.room_message_reactions
  for select
  to authenticated
  using (
    exists (
      select 1 from public.room_messages m
      where m.id = message_id
        and private.is_room_member(m.room_id, private.current_profile_id())
    )
  );

drop policy if exists room_message_reactions_insert on public.room_message_reactions;
create policy room_message_reactions_insert
  on public.room_message_reactions
  for insert
  to authenticated
  with check (
    user_id = private.current_profile_id()
    and exists (
      select 1 from public.room_messages m
      where m.id = message_id
        and m.deleted_at is null
        and private.is_room_member(m.room_id, private.current_profile_id())
    )
  );

drop policy if exists room_message_reactions_delete on public.room_message_reactions;
create policy room_message_reactions_delete
  on public.room_message_reactions
  for delete
  to authenticated
  using (
    user_id = private.current_profile_id()
    and exists (
      select 1 from public.room_messages m
      where m.id = message_id
        and private.is_room_member(m.room_id, private.current_profile_id())
    )
  );

revoke all on public.room_message_reactions from public, anon, authenticated;
grant select, insert(message_id, user_id, emoji), delete on public.room_message_reactions to authenticated;
grant all on public.room_message_reactions to service_role;

do $$
begin
  alter publication supabase_realtime add table public.room_message_reactions;
exception when duplicate_object then null;
end $$;
