begin;
select set_config('request.jwt.claims','{"iss":"https://ropbxsnjtejfomnpdllf.supabase.co/auth/v1","role":"authenticated"}',true);

create function pg_temp.assert_true(ok boolean, message text) returns void language plpgsql as $$
begin
  if ok is distinct from true then
    raise exception 'FAIL: %', message;
  end if;
end;
$$;

create function pg_temp.denied(statement text) returns void language plpgsql as $$
begin
  begin
    execute statement;
  exception when insufficient_privilege or check_violation or unique_violation or raise_exception then
    return;
  end;
  raise exception 'FAIL: expected denial: %', statement;
end;
$$;

create temp table pg_temp.ids (
  k text primary key,
  v uuid not null
) on commit drop;
grant all on table pg_temp.ids to authenticated;

insert into auth.users(id, email) values
('92000000-0000-0000-0000-000000000001', 'expr-u1-' || gen_random_uuid() || '@example.invalid'),
('92000000-0000-0000-0000-000000000002', 'expr-u2-' || gen_random_uuid() || '@example.invalid');

update public.profiles
set full_name = 'Expressive Tester', roles = array['director'], onboarding_completed = true
where id::text like '92000000-%';

do $$
declare
  n1 uuid;
  r1 uuid;
begin
  insert into public.project_notices(owner_id, title, logline)
  values ('92000000-0000-0000-0000-000000000001', 'Expressive Room Test', 'Testing expressive media in rooms')
  returning id into n1;
  insert into public.project_rooms(notice_id, owner_id, title)
  values (n1, '92000000-0000-0000-0000-000000000001', 'Expressive Room')
  returning id into r1;
  insert into public.room_members(room_id, profile_id, role, is_owner)
  values (r1, '92000000-0000-0000-0000-000000000001', 'Director', true);
  insert into pg_temp.ids(k, v) values ('r1', r1);
end $$;

select set_config('request.jwt.claim.sub', '92000000-0000-0000-0000-000000000001', true);
set local role authenticated;

do $$
declare
  c12 uuid;
  n1 uuid;
  r1 uuid;
  m_gif public.messages;
  m_giphy public.messages;
  m_sticker public.messages;
  rm_gif public.room_messages;
  rm_sticker public.room_messages;
  deleted_m public.messages;
begin
  c12 := public.open_conversation('92000000-0000-0000-0000-000000000002');
  insert into pg_temp.ids(k, v) values ('c12', c12);

  insert into public.messages(conversation_id, sender_id, body, media_kind, media_url)
  values (c12, '92000000-0000-0000-0000-000000000001', 'Sent a GIF', 'gif', 'https://static.klipy.com/ii/demo/action.gif')
  returning * into m_gif;
  perform pg_temp.assert_true(m_gif.media_kind = 'gif', 'klipy gif message inserted');
  insert into pg_temp.ids(k, v) values ('m_gif', m_gif.id);

  insert into public.messages(conversation_id, sender_id, body, media_kind, media_url)
  values (c12, '92000000-0000-0000-0000-000000000001', 'Sent a GIF', 'gif', 'https://media2.giphy.com/media/abc123/giphy.gif')
  returning * into m_giphy;
  perform pg_temp.assert_true(m_giphy.media_kind = 'gif', 'giphy gif message inserted');

  insert into public.messages(conversation_id, sender_id, body, media_kind, sticker_id)
  values (c12, '92000000-0000-0000-0000-000000000001', 'ACTION!', 'sticker', 'arc_action')
  returning * into m_sticker;
  perform pg_temp.assert_true(m_sticker.sticker_id = 'arc_action', 'built-in sticker message inserted');

  -- Test room_messages expressive columns
  r1 := (select v from pg_temp.ids where k = 'r1');

  insert into public.room_messages(room_id, channel, sender_id, body, is_system, media_kind, media_url)
  values (r1, 'general', '92000000-0000-0000-0000-000000000001', 'Sent a GIF', false, 'gif', 'https://static.klipy.com/ii/demo/room.gif')
  returning * into rm_gif;
  perform pg_temp.assert_true(rm_gif.media_kind = 'gif', 'room gif message inserted');

  insert into public.room_messages(room_id, channel, sender_id, body, is_system, media_kind, sticker_id)
  values (r1, 'general', '92000000-0000-0000-0000-000000000001', 'THAT''S A WRAP', false, 'sticker', 'arc_wrap')
  returning * into rm_sticker;
  perform pg_temp.assert_true(rm_sticker.sticker_id = 'arc_wrap', 'room sticker message inserted');

  -- Unsend clears expressive fields
  select * into deleted_m from public.delete_chat_message(m_gif.id);
  perform pg_temp.assert_true(
    deleted_m.deleted_at is not null
    and deleted_m.media_kind is null
    and deleted_m.media_url is null
    and deleted_m.sticker_id is null,
    'unsend clears expressive media fields'
  );
end $$;

-- Reject editing a GIF/sticker message
select pg_temp.denied($q$
  select public.edit_chat_message(
    (select id from public.messages where sticker_id = 'arc_action' limit 1),
    'Cannot edit sticker'
  )
$q$);

-- Reject untrusted URL host
select pg_temp.denied($q$
  insert into public.messages(conversation_id, sender_id, body, media_kind, media_url)
  values (
    (select v from pg_temp.ids where k = 'c12'),
    '92000000-0000-0000-0000-000000000001',
    'Evil',
    'gif',
    'https://evil.example/x.gif'
  )
$q$);

-- Reject non-HTTPS KLIPY URL
select pg_temp.denied($q$
  insert into public.messages(conversation_id, sender_id, body, media_kind, media_url)
  values (
    (select v from pg_temp.ids where k = 'c12'),
    '92000000-0000-0000-0000-000000000001',
    'Insecure',
    'gif',
    'http://static.klipy.com/x.gif'
  )
$q$);

-- Reject mismatched media_kind and sticker_id
select pg_temp.denied($q$
  insert into public.room_messages(room_id, channel, sender_id, body, is_system, media_kind, sticker_id)
  values (
    (select v from pg_temp.ids where k = 'r1'),
    'general',
    '92000000-0000-0000-0000-000000000001',
    'Mismatch',
    false,
    'gif',
    'arc_action'
  )
$q$);

rollback;
