begin;
select set_config('request.jwt.claims','{"iss":"https://ropbxsnjtejfomnpdllf.supabase.co/auth/v1","role":"authenticated"}',true);
create function pg_temp.assert_true(ok boolean,message text) returns void language plpgsql as $$ begin if ok is distinct from true then raise exception 'FAIL: %',message;end if;end; $$;
create function pg_temp.denied(statement text) returns void language plpgsql as $$ begin
 begin execute statement;exception when insufficient_privilege or check_violation or unique_violation or raise_exception then return;end;
 raise exception 'FAIL: expected denial: %',statement;end; $$;

insert into auth.users(id,email) values
('81000000-0000-0000-0000-000000000001','board-owner-'||gen_random_uuid()||'@example.invalid'),
('81000000-0000-0000-0000-000000000002','board-applicant-'||gen_random_uuid()||'@example.invalid'),
('81000000-0000-0000-0000-000000000003','board-outsider-'||gen_random_uuid()||'@example.invalid');

update public.profiles set full_name='Board Test User',roles=array['director'],onboarding_completed=true where id::text like '81000000-%';

-- Owner creates an open notice (and a second notice + room for cross-entity tests)
select set_config('request.jwt.claim.sub','81000000-0000-0000-0000-000000000001',true);
set local role authenticated;
insert into public.project_notices(id,owner_id,title,logline,stage,work_mode,roles_needed)
values('82000000-0000-0000-0000-000000000001','81000000-0000-0000-0000-000000000001','Monsoon Static Fixture','Night shift foley artist records static.','pre_production','remote',array['sound_designer']);
insert into public.project_notices(id,owner_id,title,logline,stage,work_mode,roles_needed)
values('82000000-0000-0000-0000-000000000002','81000000-0000-0000-0000-000000000001','Second Fixture Notice','Second notice for cross-notice checks.','development','remote',array['editor']);
insert into public.notice_comments(id,notice_id,author_id,body)
values('83000000-0000-0000-0000-000000000002','82000000-0000-0000-0000-000000000002','81000000-0000-0000-0000-000000000001','Second notice root comment');
-- Direct UPDATE of spark_count must be ignored by trigger
update public.project_notices set spark_count = 999 where id = '82000000-0000-0000-0000-000000000001';
select pg_temp.assert_true((select spark_count = 0 from public.project_notices where id='82000000-0000-0000-0000-000000000001'),'direct spark_count tampering blocked');
-- Cross-notice parent comment injection must fail
select pg_temp.denied($q$insert into public.notice_comments(notice_id,author_id,parent_id,body) values('82000000-0000-0000-0000-000000000001','81000000-0000-0000-0000-000000000001','83000000-0000-0000-0000-000000000002','Cross-notice reply')$q$);
-- Owner cannot inquire on own notice
select pg_temp.denied($q$select public.submit_notice_inquiry('82000000-0000-0000-0000-000000000001','sound_designer','remote','{}'::uuid[],'Self pitch')$q$);
reset role;

-- Anon can read open notice, cannot read inquiries or rooms
set local role anon;
select pg_temp.assert_true((select count(*)=1 from public.project_notices where id='82000000-0000-0000-0000-000000000001'),'anon reads open notice');
select pg_temp.assert_true((select count(*)=0 from public.notice_inquiries),'anon sees zero inquiries');
select pg_temp.assert_true((select count(*)=0 from public.project_rooms),'anon sees zero rooms');
select pg_temp.denied($q$insert into public.project_notices(owner_id,title,logline) values('81000000-0000-0000-0000-000000000001','Bad','Bad logline')$q$);
reset role;

-- Applicant submits inquiry & sparks notice
select set_config('request.jwt.claim.sub','81000000-0000-0000-0000-000000000002',true);
set local role authenticated;
select pg_temp.assert_true((public.toggle_notice_spark('82000000-0000-0000-0000-000000000001')->>'spark_count')::int = 1,'spark increments');
select public.submit_notice_inquiry('82000000-0000-0000-0000-000000000001','Sound Designer','remote','{}'::uuid[],'I can build rain foley stems remotely.');
select pg_temp.assert_true((select count(*)=1 from public.notice_inquiries where notice_id='82000000-0000-0000-0000-000000000001'),'applicant reads own inquiry');
-- Applicant cannot review their own inquiry
select pg_temp.denied($q$select public.review_notice_inquiry((select id from public.notice_inquiries where notice_id='82000000-0000-0000-0000-000000000001'),'admitted')$q$);
reset role;

-- Outsider cannot read applicant inquiry
select set_config('request.jwt.claim.sub','81000000-0000-0000-0000-000000000003',true);
set local role authenticated;
select pg_temp.assert_true((select count(*)=0 from public.notice_inquiries where notice_id='82000000-0000-0000-0000-000000000001'),'outsider cannot read private desk inquiry');
reset role;

-- Owner admits applicant -> creates room, admits member, posts welcome
select set_config('request.jwt.claim.sub','81000000-0000-0000-0000-000000000001',true);
set local role authenticated;
select pg_temp.assert_true((public.review_notice_inquiry((select id from public.notice_inquiries where notice_id='82000000-0000-0000-0000-000000000001'),'admitted')->>'status') = 'admitted','owner admits applicant');
select pg_temp.assert_true((select count(*)=1 from public.project_rooms where notice_id='82000000-0000-0000-0000-000000000001'),'room provisioned');
reset role;

-- Admitted applicant can read room and post chat/tasks
select set_config('request.jwt.claim.sub','81000000-0000-0000-0000-000000000002',true);
set local role authenticated;
select pg_temp.assert_true((select count(*)=1 from public.project_rooms where notice_id='82000000-0000-0000-0000-000000000001'),'admitted member reads room');
insert into public.room_messages(room_id,channel,sender_id,body)
values((select id from public.project_rooms where notice_id='82000000-0000-0000-0000-000000000001'),'general','81000000-0000-0000-0000-000000000002','Glad to be here!');
select pg_temp.assert_true((select count(*)>=2 from public.room_messages where room_id=(select id from public.project_rooms where notice_id='82000000-0000-0000-0000-000000000001')),'admitted member reads and sends room messages');
insert into public.room_tasks(id,room_id,title,department,status,created_by)
values('84000000-0000-0000-0000-000000000001',(select id from public.project_rooms where notice_id='82000000-0000-0000-0000-000000000001'),'Foley pass','Sound','todo','81000000-0000-0000-0000-000000000002');
-- Mutating room_tasks.room_id must fail
select pg_temp.denied($q$update public.room_tasks set room_id='85000000-0000-0000-0000-000000000002' where id='84000000-0000-0000-0000-000000000001'$q$);
reset role;

-- Owner creates second room + asset; verify cross-room asset_id timecode note & project_rooms.notice_id mutation fail
select set_config('request.jwt.claim.sub','81000000-0000-0000-0000-000000000001',true);
set local role authenticated;
select public.ensure_notice_room('82000000-0000-0000-0000-000000000002');
insert into public.room_assets(id,room_id,uploaded_by,name,category,asset_url)
values('86000000-0000-0000-0000-000000000002',(select id from public.project_rooms where notice_id='82000000-0000-0000-0000-000000000002'),'81000000-0000-0000-0000-000000000001','Room 2 Cut','dailies','https://cdn.arcenray.com/cut2.mp4');
select pg_temp.denied($q$insert into public.room_timecode_notes(room_id,asset_id,author_id,timecode_seconds,body) values((select id from public.project_rooms where notice_id='82000000-0000-0000-0000-000000000001'),'86000000-0000-0000-0000-000000000002','81000000-0000-0000-0000-000000000001',5,'Cross-room asset note')$q$);
select pg_temp.denied($q$update public.project_rooms set notice_id=null where notice_id='82000000-0000-0000-0000-000000000001'$q$);
reset role;

-- Outsider still blocked from room and its messages
select set_config('request.jwt.claim.sub','81000000-0000-0000-0000-000000000003',true);
set local role authenticated;
select pg_temp.assert_true((select count(*)=0 from public.project_rooms where notice_id='82000000-0000-0000-0000-000000000001'),'outsider blocked from room');
select pg_temp.denied($q$insert into public.room_messages(room_id,channel,sender_id,body) values((select id from public.project_rooms limit 1),'general','81000000-0000-0000-0000-000000000003','Intruder')$q$);
reset role;

rollback;
select 'Collaboration projects, join requests, and private room RLS assertions passed; fixtures rolled back' as result;
