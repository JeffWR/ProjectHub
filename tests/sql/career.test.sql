-- Tests for supabase-career.sql: each user sees only their own applications, the plan's
-- roles can be added twice without doubling, and bad values are refused.
-- tests/sql/run-career.sh runs this.
\set ON_ERROR_STOP 1
insert into auth.users (id, email) values
	('aaaaaaaa-0000-0000-0000-000000000001', 'jeff@example.com'),
	('aaaaaaaa-0000-0000-0000-000000000002', 'other@example.com')
	on conflict do nothing;
set role authenticated;
select set_config('request.jwt.claim.sub', 'aaaaaaaa-0000-0000-0000-000000000001', false);

-- Jeff adds two plan roles, then the page adds them again (a reload, a second tab): no doubles
insert into career_applications (source, source_key, company, role, url) values
	('plan', 'plan:rubrik:swe', 'Rubrik', 'Software Engineering Intern', 'https://www.rubrik.com/x'),
	('plan', 'plan:zoox:swe', 'Zoox', 'Software Engineer Intern', 'https://jobs.lever.co/zoox/1');
insert into career_applications (source, source_key, company, role) values
	('plan', 'plan:rubrik:swe', 'Rubrik', 'Software Engineering Intern')
	on conflict (user_id, source_key) do nothing;
-- a newer plan list refreshes an untouched row in place (what the page's sync sends)
insert into career_applications (source, source_key, company, role, position, category, cpt_note, status) values
	('plan', 'plan:rubrik:swe', 'Rubrik', 'Software Engineering Intern', 7, 'Held: wants 2028 grads', 'Grad window 2028', 'skipped')
	on conflict (user_id, source_key) do update set position = excluded.position, category = excluded.category,
		cpt_note = excluded.cpt_note, status = excluded.status;
-- roles typed in have no key, so any number of them is fine
insert into career_applications (company) values ('Startup A'), ('Startup B');

do $$
declare n int; t1 timestamptz; t2 timestamptz;
begin
	select count(*) into n from career_applications;
	if n <> 4 then raise exception 'Jeff sees % rows, expected 4', n; end if;
	select count(*) into n from career_applications where source_key = 'plan:rubrik:swe' and status = 'skipped' and position = 7;
	if n <> 1 then raise exception 'plan refresh did not update the row'; end if;

	-- marking applied works and touches updated_at
	select updated_at into t1 from career_applications where company = 'Zoox';
	perform pg_sleep(0.01);
	update career_applications set status = 'applied', applied_on = '2027-01-04', follow_up = '2027-01-11' where company = 'Zoox';
	select updated_at into t2 from career_applications where company = 'Zoox';
	if t2 <= t1 then raise exception 'updated_at not touched'; end if;

	-- skipping is a status of its own, and a card's fit and points save
	update career_applications set status = 'skipped', fit = 'Fits.', talking_points = array['a', 'b'] where company = 'Startup B';
	begin
		update career_applications set talking_points = array['1','2','3','4','5','6','7'] where company = 'Startup B';
		raise exception 'LEAK: 7 talking points accepted';
	exception when check_violation then null; end;

	-- refused: unknown status, a non-web link, an empty company
	begin
		update career_applications set status = 'ghosted' where company = 'Zoox';
		raise exception 'LEAK: unknown status accepted';
	exception when check_violation then null; end;
	begin
		insert into career_applications (company, url) values ('Evil', 'javascript:alert(1)');
		raise exception 'LEAK: javascript link accepted';
	exception when check_violation then null; end;
	begin
		insert into career_applications (company) values ('   ');
		raise exception 'LEAK: blank company accepted';
	exception when check_violation then null; end;
end $$;

-- Another signed-in user sees and changes nothing of Jeff's
select set_config('request.jwt.claim.sub', 'aaaaaaaa-0000-0000-0000-000000000002', false);
do $$
declare n int;
begin
	select count(*) into n from career_applications;
	if n <> 0 then raise exception 'LEAK: other user sees % of Jeff''s rows', n; end if;
	update career_applications set status = 'rejected';
	get diagnostics n = row_count;
	if n <> 0 then raise exception 'LEAK: other user changed % rows', n; end if;
	delete from career_applications;
	get diagnostics n = row_count;
	if n <> 0 then raise exception 'LEAK: other user deleted % rows', n; end if;
	-- the same plan key is fine for a different user
	insert into career_applications (source, source_key, company) values ('plan', 'plan:rubrik:swe', 'Rubrik');
	-- and they can't write a row in Jeff's name
	begin
		insert into career_applications (user_id, company) values ('aaaaaaaa-0000-0000-0000-000000000001', 'Spoof');
		raise exception 'LEAK: row written for another user';
	exception when insufficient_privilege then null; end;
end $$;

-- Signed out (anon): nothing at all
reset role;
set role anon;
do $$
begin
	perform 1 from career_applications;
	raise exception 'LEAK: anon can read career_applications';
exception when insufficient_privilege then null;
end $$;
reset role;

select set_config('request.jwt.claim.sub', 'aaaaaaaa-0000-0000-0000-000000000001', false);
set role authenticated;
do $$
declare n int;
begin
	select count(*) into n from career_applications where status = 'applied';
	if n <> 1 then raise exception 'Jeff''s applied row is gone (%)', n; end if;
end $$;
reset role;
select 'CAREER TESTS PASSED';
