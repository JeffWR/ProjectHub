-- Tests for supabase-study.sql: owner-only access, the scheduler (study_tick), the run
-- queue (study_claim_run) and the results trigger. tests/sql/run-study.sh runs this.
\set ON_ERROR_STOP 1
set role authenticated;
select set_config('request.jwt.claim.sub', '11111111-1111-1111-1111-111111111111', false);

-- Jeff (an owner) can set up a module, an item, agents and schedules
insert into study_modules (slug, title) values ('stats-120b', 'Stats 120B');
insert into study_items (module_id, key, kind, activity)
	select id, 'q1', 'question', '{"type":"mcq","prompt":"?","choices":["a","b"],"answer":0}' from study_modules;
insert into study_schedule (agent, trigger, at_time, tz) values
	('planner', 'daily', '00:00', 'UTC'),
	('content', 'daily', (now() at time zone 'UTC' + interval '2 hours')::time, 'UTC');
insert into study_schedule (agent, trigger) values ('analysis', 'on_results');

do $$
declare n int; r study_runs;
begin
	-- planner's time (midnight UTC) has passed today; content's (in 2h) has not, but it
	-- never ran, so yesterday's occurrence counts as missed: both queue once
	n := study_tick();
	if n <> 2 then raise exception 'tick queued % runs, expected 2', n; end if;
	n := study_tick();
	if n <> 0 then raise exception 'second tick queued %, expected 0', n; end if;

	-- results wake the on_results agent once, however many attempts land
	insert into study_attempts (item_id, correct) select id, true from study_items;
	insert into study_attempts (item_id, correct) select id, false from study_items;
	select count(*) into n from study_runs where agent = 'analysis' and status = 'pending';
	if n <> 1 then raise exception 'analysis runs pending: %, expected 1', n; end if;

	-- claiming is oldest-first and only for the agents asked for
	r := study_claim_run('test', array['analysis']);
	if r.agent <> 'analysis' or r.status <> 'running' then raise exception 'bad claim %', r; end if;
	r := study_claim_run('test', array['analysis']);
	if r.id is not null then raise exception 'claimed twice'; end if;
	r := study_claim_run('test');
	if r.agent not in ('planner', 'content') then raise exception 'bad claim %', r; end if;
	update study_runs set status = 'done', finished_at = now() where id = r.id;
end $$;

-- a signed-in stranger (not in hq_owners) sees nothing and can write nothing
select set_config('request.jwt.claim.sub', '22222222-2222-2222-2222-222222222222', false);
do $$
declare n int;
begin
	select count(*) into n from study_items; if n <> 0 then raise exception 'stranger sees items'; end if;
	select count(*) into n from study_runs; if n <> 0 then raise exception 'stranger sees runs'; end if;
	begin
		insert into study_modules (slug, title) values ('x', 'x');
		raise exception 'stranger could insert';
	exception when insufficient_privilege then null; end;
	if study_tick() <> 0 then raise exception 'stranger ticked'; end if;
	if (study_claim_run()).id is not null then raise exception 'stranger claimed'; end if;
end $$;

-- anon can't call the scheduler at all
reset role;
set role anon;
do $$ begin
	perform study_tick();
	raise exception 'anon could tick';
exception when insufficient_privilege then null; end $$;
reset role;
select 'STUDY TESTS PASSED';
