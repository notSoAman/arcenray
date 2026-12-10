-- Chat Expressive Media:
-- 1. Optional media_kind, media_url, sticker_id on public.messages and public.room_messages
-- 2. Strict HTTPS allowlist & consistency checks on expressive media
-- 3. Prevent editing GIF/sticker messages; clear expressive fields on unsend
-- 4. Column-level INSERT grants for authenticated

-- ============================================================================
-- 1. 1:1 messages expressive media columns & constraints
-- ============================================================================
alter table public.messages
  add column if not exists media_kind text,
  add column if not exists media_url text,
  add column if not exists sticker_id text;

alter table public.messages
  drop constraint if exists messages_media_kind_check,
  drop constraint if exists messages_expressive_consistency_check,
  drop constraint if exists messages_media_url_check,
  drop constraint if exists messages_sticker_id_check;

alter table public.messages
  add constraint messages_media_kind_check
    check (media_kind is null or media_kind in ('gif', 'sticker')),
  add constraint messages_expressive_consistency_check
    check (
      (media_kind is null and media_url is null and sticker_id is null)
      or (media_kind = 'gif' and media_url is not null and sticker_id is null)
      or (media_kind = 'sticker' and ((media_url is not null) <> (sticker_id is not null)))
    ),
  add constraint messages_media_url_check
    check (
      media_url is null or (
        length(media_url) <= 500
        and media_url ~ '^https://(static\.klipy\.com|(media[0-4]?|i)\.giphy\.com)/[^[:space:]<>"'']+$'
      )
    ),
  add constraint messages_sticker_id_check
    check (sticker_id is null or sticker_id ~ '^[a-z0-9_-]{2,48}$');

grant insert(media_kind, media_url, sticker_id) on public.messages to authenticated;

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
  if not found or m.sender_id <> actor or m.deleted_at is not null or m.media_kind is not null or not private.is_member(m.conversation_id) then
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
      film_id = null,
      media_kind = null,
      media_url = null,
      sticker_id = null
  where id = m.id
  returning * into m;
  return m;
end;
$$;

-- ============================================================================
-- 2. Project room_messages expressive media columns & constraints
-- ============================================================================
alter table public.room_messages
  add column if not exists media_kind text,
  add column if not exists media_url text,
  add column if not exists sticker_id text;

alter table public.room_messages
  drop constraint if exists room_messages_media_kind_check,
  drop constraint if exists room_messages_expressive_consistency_check,
  drop constraint if exists room_messages_media_url_check,
  drop constraint if exists room_messages_sticker_id_check;

alter table public.room_messages
  add constraint room_messages_media_kind_check
    check (media_kind is null or media_kind in ('gif', 'sticker')),
  add constraint room_messages_expressive_consistency_check
    check (
      (media_kind is null and media_url is null and sticker_id is null)
      or (media_kind = 'gif' and media_url is not null and sticker_id is null)
      or (media_kind = 'sticker' and ((media_url is not null) <> (sticker_id is not null)))
    ),
  add constraint room_messages_media_url_check
    check (
      media_url is null or (
        length(media_url) <= 500
        and media_url ~ '^https://(static\.klipy\.com|(media[0-4]?|i)\.giphy\.com)/[^[:space:]<>"'']+$'
      )
    ),
  add constraint room_messages_sticker_id_check
    check (sticker_id is null or sticker_id ~ '^[a-z0-9_-]{2,48}$');

grant insert(media_kind, media_url, sticker_id) on public.room_messages to authenticated;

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
  if not found or m.sender_id <> actor or m.is_system or m.deleted_at is not null or m.media_kind is not null or not private.is_room_member(m.room_id, actor) then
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
      body = 'Message deleted',
      media_kind = null,
      media_url = null,
      sticker_id = null
  where id = m.id
  returning * into m;
  return m;
end;
$$;

grant execute on function
  private.edit_chat_message(uuid, text),
  private.delete_chat_message(uuid),
  private.edit_room_message(uuid, text),
  private.delete_room_message(uuid)
to authenticated, service_role;
