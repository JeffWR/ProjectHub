-- Tests for supabase-calendar.sql: device sync from Apple Calendar, Canvas feed in Vault,
-- proposals, owner-only access, hq_events carry-over. tests/sql/run-calendar.sh runs this.
\set ON_ERROR_STOP 1
\set jeff '11111111-1111-1111-1111-111111111111'
\set friend '22222222-2222-2222-2222-222222222222'

-- ── the Mac agent (anon key + device token) ──
set role anon;
do $$
declare r jsonb; n int;
begin
	r := cal_device_sync('phd_test', '2027-01-01', '2027-03-01', '[
		{"uid":"a1","title":"STATS 120B","start":"2027-01-05T17:00:00Z","end":"2027-01-05T18:20:00Z","calendar":"Courses","location":"SSL 270"},
		{"uid":"a2","title":"SSQLH shift","start":"2027-01-06T19:00:00Z","end":"2027-01-06T21:00:00Z","calendar":"Work"},
		{"uid":"a3","title":"Dinner","start":"2027-01-07T02:00:00Z","end":"2027-01-07T03:00:00Z","calendar":"LIFE"},
		{"uid":"","title":"skipped, no uid","start":"2027-01-07T02:00:00Z"}
	]');
	if (r->>'upserted')::int <> 3 then raise exception 'expected 3 upserted, got %', r; end if;
	begin
		perform cal_device_sync('wrong', '2027-01-01', '2027-03-01', '[]');
		raise exception 'bad token should fail';
	exception when invalid_authorization_specification then null; end;
	begin
		perform cal_ingest('11111111-1111-1111-1111-111111111111', 'apple', '2027-01-01', '2027-03-01', '[]');
		raise exception 'anon must not call cal_ingest';
	exception when insufficient_privilege then null; end;
end $$;
reset role;

select set_config('request.jwt.claim.sub', :'jeff', false);
set role authenticated;
do $$
declare c record; n int;
begin
	select * into c from cal_items where source_uid = 'a1';
	if c.kind <> 'class' or c.department <> 'academics' or c.flex <> 'fixed' then raise exception 'mapping wrong: %', row_to_json(c); end if;
	if c.project_ref is distinct from 'STATS 120B' then raise exception 'course code not taken from the class title: %', c.project_ref; end if;
	select * into c from cal_items where source_uid = 'a2';
	if c.kind <> 'shift' or c.department <> 'career' then raise exception 'work mapping wrong'; end if;
	select * into c from cal_items where source_uid = 'a3';
	if c.kind <> 'event' or c.department <> 'core' then raise exception 'default mapping wrong'; end if;
	select count(*) into n from cal_source_status() where provider = 'apple' and item_count = 3;
	if n <> 1 then raise exception 'status wrong'; end if;
	-- the browser cannot write cal_sources directly
	begin
		update cal_sources set secret_id = gen_random_uuid();
		raise exception 'browser must not update cal_sources';
	exception when insufficient_privilege then null; end;
	-- Jeff adds a block and an agent proposal
	insert into cal_items (id, title, starts_at, ends_at, kind, flex, department)
		values ('bbbbbbbb-0000-0000-0000-000000000001', 'Learn STATS', '2027-01-05T21:00:00Z', '2027-01-05T21:45:00Z', 'block', 'flexible', 'academics');
	insert into cal_items (id, title, starts_at, ends_at, kind, flex, status, department, source, proposed_by, replaces_id, reason)
		values ('bbbbbbbb-0000-0000-0000-000000000002', 'Learn STATS', '2027-01-05T23:00:00Z', '2027-01-05T23:45:00Z', 'block', 'flexible', 'proposed', 'academics', 'agent', 'academics-study', 'bbbbbbbb-0000-0000-0000-000000000001', 'Class ran late');
	perform cal_proposal_decide('bbbbbbbb-0000-0000-0000-000000000002', true);
	select * into c from cal_items where id = 'bbbbbbbb-0000-0000-0000-000000000001';
	if c.starts_at <> '2027-01-05T23:00:00Z' then raise exception 'accept did not move the block'; end if;
	if exists (select 1 from cal_items where id = 'bbbbbbbb-0000-0000-0000-000000000002') then raise exception 'proposal not removed'; end if;
	-- a proposal to move a fixed class is refused
	insert into cal_items (id, title, starts_at, ends_at, status, source, replaces_id)
		values ('bbbbbbbb-0000-0000-0000-000000000003', 'Move class', '2027-01-05T20:00:00Z', '2027-01-05T21:00:00Z', 'proposed', 'agent',
		(select id from cal_items where source_uid = 'a1'));
	begin
		perform cal_proposal_decide('bbbbbbbb-0000-0000-0000-000000000003', true);
		raise exception 'moving a fixed item should fail';
	exception when raise_exception then
		if sqlerrm not like '%fixed%' then raise; end if;
	end;
	perform cal_proposal_decide('bbbbbbbb-0000-0000-0000-000000000003', false);
	if (select status from cal_items where id = 'bbbbbbbb-0000-0000-0000-000000000003') <> 'skipped' then raise exception 'skip failed'; end if;
	-- Canvas feed: shape checked, stored in Vault, never readable back
	begin
		perform cal_canvas_set('https://evil.example.com/steal');
		raise exception 'bad feed link should fail';
	exception when raise_exception then
		if sqlerrm not like '%Canvas%' then raise; end if;
	end;
	perform cal_canvas_set('https://canvas.eee.uci.edu/feeds/calendars/user_abcDEF123.ics');
	if not (select has_feed from cal_source_status() where provider = 'canvas') then raise exception 'feed not saved'; end if;
	begin
		perform * from cal_canvas_feeds(null);
		raise exception 'browser must not read feed links';
	exception when insufficient_privilege then null; end;
end $$;
reset role;

-- ── the sync job (service role) ──
set role service_role;
do $$
declare r jsonb; n int;
begin
	select count(*) into n from cal_canvas_feeds(null);
	if n <> 1 then raise exception 'service role should see 1 feed'; end if;
	r := cal_ingest('11111111-1111-1111-1111-111111111111', 'canvas', '2026-12-01', '2027-12-31', '[
		{"uid":"event-assignment-1","title":"HW 2","start":"2027-01-08T07:59:00Z","end":"2027-01-08T07:59:00Z","kind":"deadline","project_ref":"STATS 120B"}
	]');
	-- Apple resync without "Dinner": it is removed, the others stay
	r := cal_ingest('11111111-1111-1111-1111-111111111111', 'apple', '2027-01-01', '2027-03-01', '[
		{"uid":"a1","title":"STATS 120B (moved)","start":"2027-01-05T17:30:00Z","end":"2027-01-05T18:50:00Z","calendar":"Courses"},
		{"uid":"a2","title":"SSQLH shift","start":"2027-01-06T19:00:00Z","end":"2027-01-06T21:00:00Z","calendar":"Work"}
	]');
	if (r->>'removed')::int <> 1 then raise exception 'expected 1 removed, got %', r; end if;
end $$;
reset role;

select set_config('request.jwt.claim.sub', :'jeff', false);
set role authenticated;
do $$
declare n int;
begin
	select count(*) into n from cal_items where source = 'apple';
	if n <> 2 then raise exception 'expected 2 apple items, got %', n; end if;
	if (select title from cal_items where source_uid = 'a1') <> 'STATS 120B (moved)' then raise exception 'update failed'; end if;
	if (select kind from cal_items where source_uid = 'event-assignment-1') <> 'deadline' then raise exception 'canvas kind wrong'; end if;
	-- hub block from Jeff survives the Apple resync
	if not exists (select 1 from cal_items where id = 'bbbbbbbb-0000-0000-0000-000000000001') then raise exception 'hub block lost'; end if;
	select count(*) into n from cal_items where source_uid like 'hq_events:%';
	if n <> 1 then raise exception 'hq_events carry-over missing'; end if;
end $$;
reset role;

-- ── someone who is not an HQ member sees nothing and cannot save a feed ──
select set_config('request.jwt.claim.sub', :'friend', false);
set role authenticated;
do $$
declare n int;
begin
	select count(*) into n from cal_items;
	if n <> 0 then raise exception 'friend sees % items', n; end if;
	begin
		perform cal_canvas_set('https://canvas.eee.uci.edu/feeds/calendars/user_x.ics');
		raise exception 'non-member should fail';
	exception when insufficient_privilege then null; end;
	begin
		insert into cal_items (title, starts_at, ends_at) values ('x', now(), now());
		raise exception 'non-member insert should fail';
	exception when insufficient_privilege then null; end;
end $$;
reset role;
select 'calendar tests PASSED';
