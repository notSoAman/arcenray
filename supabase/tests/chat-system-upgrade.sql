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
('91000000-0000-0000-0000-000000000001', 'chat-u1-' || gen_random_uuid() || '@example.invalid'),
('91000000-0000-0000-0000-000000000002', 'chat-u2-' || gen_random_uuid() || '@example.invalid'),
('91000000-0000-0000-0000-000000000003', 'chat-u3-' || gen_random_uuid() || '@example.invalid');

update public.profiles
set full_name = 'Chat Upgrade Tester', roles = array['director'], onboarding_completed = true
where id::text like '91000000-%';

-- 1. Open two 1:1 conversations (1<->2 and 1<->3)
select set_config('request.jwt.claim.sub', '91000000-0000-0000-0000-000000000001', true);
set local role authenticated;

do $$
declare
  c12 uuid;
  c13 uuid;
  m1 public.messages;
  m2 public.messages;
  m_other public.messages;
begin
  c12 := public.open_conversation('91000000-0000-0000-0000-000000000002');
  c13 := public.open_conversation('91000000-0000-0000-0000-000000000003');

  insert into public.messages(conversation_id, sender_id, body)
  values (c12, '91000000-0000-0000-0000-000000000001', 'First message in c12')
  returning * into m1;

  insert into public.messages(conversation_id, sender_id, body)
  values (c13, '91000000-0000-0000-0000-000000000001', 'Message in c13')
  returning * into m_other;

  insert into pg_temp.ids(k, v) values
    ('c12', c12),
    ('c13', c13),
    ('m1', m1.id),
    ('m_other', m_other.id);

  -- Same-conversation reply succeeds
  insert into public.messages(conversation_id, sender_id, body, reply_to_id)
  values (c12, '91000000-0000-0000-0000-000000000001', 'Reply in c12', m1.id)
  returning * into m2;
  perform pg_temp.assert_true(m2.reply_to_id = m1.id, 'same-conversation reply succeeds');

  -- Edit own message succeeds
  select * into m1 from public.edit_chat_message(m1.id, 'Edited first message');
  perform pg_temp.assert_true(m1.body = 'Edited first message' and m1.edited_at is not null, 'sender can edit own message');
end $$;

-- Cross-conversation reply must fail
select pg_temp.denied($q$
  insert into public.messages(conversation_id, sender_id, body, reply_to_id)
  values (
    (select v from pg_temp.ids where k = 'c12'),
    '91000000-0000-0000-0000-000000000001',
    'Cross conversation reply',
    (select v from pg_temp.ids where k = 'm_other')
  )
$q$);

-- Reactions: member adds & removes reaction
insert into public.message_reactions(message_id, user_id, emoji)
values ((select v from pg_temp.ids where k = 'm1'), '91000000-0000-0000-0000-000000000001', '🎬');
select pg_temp.assert_true(
  (select count(*) = 1 from public.message_reactions where message_id = (select v from pg_temp.ids where k = 'm1')),
  'member adds reaction'
);
reset role;

-- User 2 (peer in c12) cannot edit or delete User 1's message, can react, and sees unread count = 2
select set_config('request.jwt.claim.sub', '91000000-0000-0000-0000-000000000002', true);
set local role authenticated;
select pg_temp.denied($q$select public.edit_chat_message((select v from pg_temp.ids where k = 'm1'), 'Hijack')$q$);
select pg_temp.denied($q$select public.delete_chat_message((select v from pg_temp.ids where k = 'm1'))$q$);

insert into public.message_reactions(message_id, user_id, emoji)
values ((select v from pg_temp.ids where k = 'm1'), '91000000-0000-0000-0000-000000000002', '❤️');

update public.conversation_participants
set last_read_at = now() - interval '10 minutes'
where user_id = '91000000-0000-0000-0000-000000000002';

select pg_temp.assert_true(
  (select unread_count = 2 from public.get_chat_unread_counts() limit 1),
  'get_chat_unread_counts returns exact unread count before read'
);

update public.conversation_participants
set last_read_at = now() + interval '1 minute'
where user_id = '91000000-0000-0000-0000-000000000002';

select pg_temp.assert_true(
  (select unread_count = 0 from public.get_chat_unread_counts() limit 1),
  'get_chat_unread_counts drops to zero after marking read'
);
reset role;

-- User 3 (outsider to c12) cannot read, react, edit, or delete in c12
select set_config('request.jwt.claim.sub', '91000000-0000-0000-0000-000000000003', true);
set local role authenticated;
select pg_temp.assert_true(
  (select count(*) = 0 from public.message_reactions where message_id = (select v from pg_temp.ids where k = 'm1')),
  'outsider cannot read c12 reactions'
);
select pg_temp.denied($q$
  insert into public.message_reactions(message_id, user_id, emoji)
  values ((select v from pg_temp.ids where k = 'm1'), '91000000-0000-0000-0000-000000000003', '🔥')
$q$);
select pg_temp.denied($q$select public.edit_chat_message((select v from pg_temp.ids where k = 'm1'), 'Outsider edit')$q$);
reset role;

-- User 1 soft-deletes own message: deleted_at set, body scrubbed, reactions cleared, further edits/reactions denied
select set_config('request.jwt.claim.sub', '91000000-0000-0000-0000-000000000001', true);
set local role authenticated;
select pg_temp.assert_true(
  (select deleted_at is not null and body = 'Message deleted' from public.delete_chat_message((select v from pg_temp.ids where k = 'm1'))),
  'sender soft-deletes own message'
);
select pg_temp.assert_true(
  (select count(*) = 0 from public.message_reactions where message_id = (select v from pg_temp.ids where k = 'm1')),
  'soft-delete clears reactions'
);
select pg_temp.denied($q$select public.edit_chat_message((select v from pg_temp.ids where k = 'm1'), 'Cannot edit deleted')$q$);
select pg_temp.denied($q$
  insert into public.message_reactions(message_id, user_id, emoji)
  values ((select v from pg_temp.ids where k = 'm1'), '91000000-0000-0000-0000-000000000001', '❤️')
$q$);

-- 2. Project Room chat upgrade checks
insert into public.project_notices(id, owner_id, title, logline, stage, work_mode, roles_needed)
values ('93000000-0000-0000-0000-000000000001', '91000000-0000-0000-0000-000000000001', 'Room Chat Fixture', 'Testing room chat upgrade', 'development', 'remote', array['editor']);

do $$
declare
  rid uuid;
  rm1 public.room_messages;
  rm2 public.room_messages;
begin
  rid := public.ensure_notice_room('93000000-0000-0000-0000-000000000001');

  insert into public.room_messages(room_id, channel, sender_id, is_system, body)
  values (rid, 'general', '91000000-0000-0000-0000-000000000001', false, 'Room root msg')
  returning * into rm1;

  insert into public.room_messages(room_id, channel, sender_id, is_system, body, reply_to_id)
  values (rid, 'general', '91000000-0000-0000-0000-000000000001', false, 'Room reply msg', rm1.id)
  returning * into rm2;

  insert into pg_temp.ids(k, v) values
    ('rid', rid),
    ('rm1', rm1.id),
    ('rm2', rm2.id);

  select * into rm1 from public.edit_room_message(rm1.id, 'Room edited msg');
  perform pg_temp.assert_true(rm1.body = 'Room edited msg' and rm1.edited_at is not null, 'room member edits own message');
end $$;

-- Cross-channel reply in room must fail
select pg_temp.denied($q$
  insert into public.room_messages(room_id, channel, sender_id, is_system, body, reply_to_id)
  values (
    (select v from pg_temp.ids where k = 'rid'),
    'post-edit',
    '91000000-0000-0000-0000-000000000001',
    false,
    'Cross channel reply',
    (select v from pg_temp.ids where k = 'rm1')
  )
$q$);

insert into public.room_message_reactions(message_id, user_id, emoji)
values ((select v from pg_temp.ids where k = 'rm1'), '91000000-0000-0000-0000-000000000001', '🔥');

select pg_temp.assert_true(
  (select count(*) = 1 from public.room_message_reactions where message_id = (select v from pg_temp.ids where k = 'rm1')),
  'room member adds reaction'
);

select pg_temp.assert_true(
  (select deleted_at is not null and body = 'Message deleted' from public.delete_room_message((select v from pg_temp.ids where k = 'rm1'))),
  'room member soft-deletes own message'
);
reset role;

-- Outsider cannot read or insert room reactions
select set_config('request.jwt.claim.sub', '91000000-0000-0000-0000-000000000003', true);
set local role authenticated;
select pg_temp.assert_true(
  (select count(*) = 0 from public.room_message_reactions),
  'outsider sees zero room reactions'
);
select pg_temp.denied($q$
  insert into public.room_message_reactions(message_id, user_id, emoji)
  values ((select v from pg_temp.ids where k = 'rm2'), '91000000-0000-0000-0000-000000000003', '👏')
$q$);
reset role;

rollback;
select 'Chat system upgrade migration, RLS, replies, edits, deletes, reactions, and unread count assertions passed; fixtures rolled back' as result;
