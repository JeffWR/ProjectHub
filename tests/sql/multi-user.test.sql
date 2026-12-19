-- Isolation tests for supabase-multi-user.sql. Run against a throwaway Postgres
-- (tests/sql/run.sh builds one with a stub auth schema). Every block must pass.
\set ON_ERROR_STOP 1
\set jeff '11111111-1111-1111-1111-111111111111'
\set friend '22222222-2222-2222-2222-222222222222'
\set other '33333333-3333-3333-3333-333333333333'

-- ── a signed-in friend sees and edits only their own data ──
set role authenticated;
select set_config('request.jwt.claim.sub', :'friend', false);
do $$ begin
	assert (select count(*) from tasks) = 1, 'friend should see exactly 1 task';
	assert (select title from tasks) = 'friend task', 'friend sees someone else''s task';
	assert (select count(*) from pomodoro_sessions) = 0, 'friend sees Jeff''s sessions';
	assert (select count(*) from profiles) = 1, 'friend should see only own profile';
	assert (select count(*) from hq_agents) = 0, 'friend sees HQ agents';
	assert not hq_is_owner(), 'friend should not be an HQ member';
	assert not hq_is_admin(), 'friend should not be an HQ admin';
end $$;

-- cannot write into Jeff's account
do $$ begin
	begin
		insert into tasks (user_id, title) values ('11111111-1111-1111-1111-111111111111', 'planted');
		raise exception 'insert into another user should fail';
	exception when insufficient_privilege then null; end;
	update tasks set title = 'hacked' where user_id = '11111111-1111-1111-1111-111111111111';
	delete from tasks where user_id = '11111111-1111-1111-1111-111111111111';
end $$;

-- focus_sessions can now be edited and deleted by their owner (was missing)
do $$ begin
	update focus_sessions set duration_minutes = 30;
	assert (select duration_minutes from focus_sessions) = 30, 'focus_sessions update blocked';
end $$;

-- cannot grant themselves Pro
do $$ begin
	begin
		update profiles set subscription_tier = 'pro';
		raise exception 'subscription_tier must not be user-editable';
	exception when insufficient_privilege then null; end;
end $$;

-- HQ admin functions refuse non-admins
do $$ begin
	begin
		perform hq_members();
	exception when others then null; end;
	assert (select count(*) from hq_members()) = 0, 'non-admin can list HQ members';
	begin
		perform hq_approve_access('22222222-2222-2222-2222-222222222222');
		raise exception 'non-admin approved themselves';
	exception when insufficient_privilege then null; end;
end $$;

-- asks for HQ access; email comes from auth.users, not the client
insert into hq_access_requests (note, email) values ('I train for a 70.3', 'spoof@evil');
do $$ begin
	assert (select email from hq_access_requests) = 'friend@x', 'request email was spoofed';
	begin
		update hq_access_requests set status = 'approved';
		raise exception 'user approved own request';
	exception when insufficient_privilege then null; end;
	begin
		insert into hq_agents (name) values ('sneaky');
		raise exception 'non-member wrote to HQ';
	exception when insufficient_privilege then null; end;
end $$;

-- ── another user cannot see the friend's request ──
select set_config('request.jwt.claim.sub', :'other', false);
do $$ begin
	assert (select count(*) from hq_access_requests) = 0, 'other user sees requests';
	assert (select count(*) from tasks) = 0, 'other user sees tasks';
end $$;

-- ── Jeff (admin) sees the request, approves it ──
select set_config('request.jwt.claim.sub', :'jeff', false);
do $$ begin
	assert hq_is_admin(), 'Jeff should be admin after migration';
	assert (select count(*) from tasks) = 1 and (select title from tasks) = 'jeff task', 'Jeff lost his task or saw others';
	assert (select count(*) from hq_agents) = 1, 'Jeff lost HQ access';
	assert (select count(*) from hq_access_requests where status = 'pending') = 1, 'admin cannot see requests';
	perform hq_approve_access('22222222-2222-2222-2222-222222222222');
	assert (select count(*) from hq_members()) = 2, 'approve did not add member';
end $$;

-- ── approved friend gets an empty HQ of their own, never Jeff's ──
select set_config('request.jwt.claim.sub', :'friend', false);
do $$ begin
	assert hq_is_owner(), 'approved friend is not a member';
	assert (select count(*) from hq_agents) = 0, 'friend sees Jeff''s agents';
	insert into hq_agents (name) values ('friend coach');
	assert (select count(*) from hq_agents) = 1, 'friend cannot use own HQ';
end $$;

-- ── delete my account removes everything of theirs, nothing of Jeff's ──
select delete_my_account();
reset role;
do $$ begin
	assert not exists (select 1 from auth.users where id = '22222222-2222-2222-2222-222222222222'), 'user not deleted';
	assert not exists (select 1 from tasks where user_id = '22222222-2222-2222-2222-222222222222'), 'tasks left behind';
	assert not exists (select 1 from focus_sessions where user_id = '22222222-2222-2222-2222-222222222222'), 'focus rows left behind';
	assert not exists (select 1 from hq_agents where user_id = '22222222-2222-2222-2222-222222222222'), 'hq rows left behind';
	assert (select count(*) from tasks where user_id = '11111111-1111-1111-1111-111111111111') = 1, 'Jeff''s data touched';
end $$;

-- ── anon (signed out) gets nothing ──
set role anon;
select set_config('request.jwt.claim.sub', '', false);
do $$ begin
	begin
		perform count(*) from profiles;
		raise exception 'anon can read profiles';
	exception when insufficient_privilege then null; end;
	assert (select count(*) from tasks) = 0, 'anon sees tasks';
end $$;
reset role;
\echo ALL MULTI-USER TESTS PASSED
