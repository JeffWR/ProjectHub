-- Tests for supabase-hq-company.sql (branch/manager tree, pitches with beats, memos,
-- worker orders, connections, owner-only access). tests/sql/run-company.sh runs this.
\set ON_ERROR_STOP 1
\set jeff '11111111-1111-1111-1111-111111111111'
\set friend '22222222-2222-2222-2222-222222222222'

-- setup as the database owner: a device token, three branches, managers under them
insert into hq_devices (user_id, name, token_hash) values
	(:'jeff', 'My Mac', encode(extensions.digest('phd_test', 'sha256'), 'hex'));
insert into hq_agents (id, user_id, kind, name, slug, priority, connections) values
	('aaaaaaaa-0000-0000-0000-000000000001', :'jeff', 'branch', 'Ironman', 'ironman', 5, '[{"to":"content","gives":"ride schedule, highlights"}]'),
	('aaaaaaaa-0000-0000-0000-000000000002', :'jeff', 'branch', 'Content', 'content', 4, '[]'),
	('aaaaaaaa-0000-0000-0000-000000000003', :'jeff', 'branch', 'Academics', 'academics', 3, '[]');
insert into hq_agents (user_id, kind, parent_id, name, title, slug) values
	(:'jeff', 'manager', 'aaaaaaaa-0000-0000-0000-000000000001', 'Kona', 'Coach', 'ironman-coach'),
	(:'jeff', 'manager', 'aaaaaaaa-0000-0000-0000-000000000001', 'Vector', 'Data analyst', 'ironman-data'),
	(:'jeff', 'manager', 'aaaaaaaa-0000-0000-0000-000000000002', 'Echo', 'Ideas', 'content-ideas'),
	(:'jeff', 'manager', 'aaaaaaaa-0000-0000-0000-000000000003', 'Ada', 'Study lead', 'academics-study');
do $$ begin
	begin
		insert into hq_agents (user_id, kind, name) values ('11111111-1111-1111-1111-111111111111', 'worker', 'x');
		raise exception 'bad kind should fail';
	exception when check_violation then null; end;
end $$;

-- ── the computer (anon key + device token) ──
set role anon;
do $$
declare v uuid; o uuid; c jsonb; b jsonb; m jsonb;
begin
	-- a manager hires a worker: claimed child order under its shift order
	o := hq_agent_delegate('phd_test', 'ironman-coach', 'Kona shift', 'plan the night', 'manager', 20);
	v := hq_agent_delegate('phd_test', 'ironman-coach', 'Zone 2 plan', 'write it', 'research', 8, o);
	perform hq_agent_pitch('phd_test', '', 'ironman/zone2', 'Zone 2 week', 'text',
		null, null, null, 'overnight-agent', 'ironman-coach',
		'[{"say":"Hi Jeff","show":{"kind":"stat","value":"4h","label":"zone 2"}}]'::jsonb, 6.5);
	perform hq_agent_pitch('phd_test', '', 'ironman/zone2', 'Zone 2 week v2', 'text2',
		p_manager => 'ironman-coach');
	perform hq_agent_pitch('phd_test', 'JeffWR/ProjectHub', 'claude/x', 'Reel idea', p_manager => 'content-ideas');
	perform hq_agent_memo('phd_test', 'ironman-coach', 'content', 'Long ride Tuesday: film the climb');
	perform hq_agent_memo('phd_test', 'content-ideas', 'ironman-data', 'Need watts for the overlay');
	begin
		perform hq_agent_pitch('phd_test', '', 'b', 't', p_beats => '{"no":1}'::jsonb);
		raise exception 'object beats should fail';
	exception when raise_exception then
		if sqlerrm not like 'beats must%' then raise; end if;
	end;
	begin
		perform hq_agent_delegate('phd_test', 'ironman', 't');   -- a branch is not a manager
		raise exception 'delegating to a branch should fail';
	exception when raise_exception then
		if sqlerrm not like 'unknown manager%' then raise; end if;
	end;
	begin
		perform hq_agent_company('wrong');
		raise exception 'bad token should fail';
	exception when invalid_authorization_specification then null; end;

	c := hq_agent_company('phd_test');
	assert jsonb_array_length(c->'branches') = 3, 'three branches';
	assert c->'branches'->0->>'slug' = 'ironman', 'highest priority first';
	assert jsonb_array_length(c->'branches'->0->'managers') = 2, 'Ironman has two managers';
	select x into b from jsonb_array_elements(c->'branches') x where x->>'slug' = 'content';
	m := b->'managers'->0;
	assert jsonb_array_length(m->'memos') = 1, 'branch memo reaches Content''s manager';
	assert b->'partner_pitches'->0->>'title' = 'Zone 2 week v2', 'Content sees Ironman (connection is two-way)';
	select x into m from jsonb_array_elements(c->'branches'->0->'managers') x where x->>'slug' = 'ironman-data';
	assert jsonb_array_length(m->'memos') = 1, 'direct memo reaches Vector';
	select x into b from jsonb_array_elements(c->'branches') x where x->>'slug' = 'academics';
	assert jsonb_array_length(b->'managers'->0->'memos') = 0, 'Academics gets no memo';
	assert jsonb_array_length(b->'partner_pitches') = 0, 'Academics is not connected';
	perform hq_agent_company('phd_test', true);
	c := hq_agent_company('phd_test');
	select x into b from jsonb_array_elements(c->'branches') x where x->>'slug' = 'content';
	assert jsonb_array_length(b->'managers'->0->'memos') = 0, 'memos marked read';
end $$;
reset role;

do $$ begin
	assert (select beats->0->>'say' from hq_pitches where branch = 'ironman/zone2') = 'Hi Jeff',
		're-pitch without beats keeps the beats';
	assert (select title from hq_pitches where branch = 'ironman/zone2') = 'Zone 2 week v2', 're-pitch updates';
	assert (select spent from hq_pitches where branch = 'ironman/zone2') = 6.5, 'spent kept';
	assert (select count(*) from hq_orders where parent_id is not null and status = 'claimed') = 1,
		'worker order is claimed under its parent';
end $$;

-- ── Jeff votes; the agent reads verdicts with manager + standout ──
set role authenticated;
select set_config('request.jwt.claim.sub', :'jeff', false);
do $$ begin
	assert (select count(*) from hq_pitches) = 2, 'Jeff sees his pitches';
	update hq_pitches set decision = 'keep', standout = true, note = 'love it', decided_at = now()
		where branch = 'ironman/zone2';
	insert into hq_meetings (managers, votes) values ('{ironman-coach}', '{"ironman-coach":{"keep":1}}');
	update hq_agents set pay_share = 30, pay_note = 'standout' where slug = 'ironman-coach';
	assert (select count(*) from hq_meetings) = 1, 'meeting saved';
	assert (select count(*) from hq_memos) = 2, 'Jeff sees memos';
end $$;
reset role;
set role anon;
do $$
declare v jsonb; m jsonb;
begin
	v := hq_agent_decisions('phd_test', true);
	assert jsonb_array_length(v) = 1, 'one verdict';
	assert v->0->>'manager' = 'ironman-coach' and (v->0->>'standout')::boolean, 'verdict has manager + star';
	assert jsonb_array_length(hq_agent_decisions('phd_test')) = 0, 'marked acted';
	select x into m from jsonb_array_elements(hq_agent_company('phd_test')->'branches'->0->'managers') x
		where x->>'slug' = 'ironman-coach';
	assert m->'verdicts'->0->>'note' = 'love it', 'manager learns your note';
	assert (m->>'pay_share')::numeric = 30, 'manager sees its pay';
end $$;
reset role;

-- ── a signed-in stranger sees nothing ──
set role authenticated;
select set_config('request.jwt.claim.sub', :'friend', false);
do $$ begin
	assert (select count(*) from hq_pitches) = 0, 'stranger sees pitches';
	assert (select count(*) from hq_meetings) = 0, 'stranger sees meetings';
	assert (select count(*) from hq_memos) = 0, 'stranger sees memos';
	begin
		insert into hq_memos (from_slug, to_slug, body) values ('x', 'y', 'z');
		raise exception 'stranger insert should fail';
	exception when insufficient_privilege then null; end;
end $$;
reset role;
select 'PASSED' as company_sql;
