-- Tests for supabase-year.sql: each user sees only their own items and bad values are refused.
-- tests/sql/run-year.sh runs this.
\set ON_ERROR_STOP 1
insert into auth.users (id, email) values
	('aaaaaaaa-0000-0000-0000-000000000001', 'jeff@example.com'),
	('aaaaaaaa-0000-0000-0000-000000000002', 'other@example.com')
	on conflict do nothing;
set role authenticated;
select set_config('request.jwt.claim.sub', 'aaaaaaaa-0000-0000-0000-000000000001', false);
insert into year_items (kind, day, end_day, area, title) values ('landmark', '2027-01-29', '2027-02-01', 'usaco', 'Contest');
insert into year_items (kind, day, title) values ('plan', '2027-01-29', 'Review');
do $$
begin
	if (select count(*) from year_items) <> 2 then raise exception 'owner should see 2 rows'; end if;
	begin
		insert into year_items (kind, day, end_day, title) values ('plan', '2027-01-02', '2027-01-01', 'Backwards');
		raise exception 'LEAK: end before start accepted';
	exception when check_violation then null; end;
	begin
		insert into year_items (kind, day, title) values ('other', '2027-01-02', 'Kind');
		raise exception 'LEAK: unknown kind accepted';
	exception when check_violation then null; end;
end $$;
select set_config('request.jwt.claim.sub', 'aaaaaaaa-0000-0000-0000-000000000002', false);
do $$
declare n int;
begin
	if (select count(*) from year_items) <> 0 then raise exception 'LEAK: another user sees rows'; end if;
	update year_items set title = 'Mine'; get diagnostics n = row_count;
	if n <> 0 then raise exception 'LEAK: another user changed % rows', n; end if;
	begin
		insert into year_items (user_id, kind, day, title) values ('aaaaaaaa-0000-0000-0000-000000000001', 'plan', '2027-01-02', 'Planted');
		raise exception 'LEAK: a row was added for someone else';
	exception when insufficient_privilege then null; end;
end $$;
reset role;
set role anon;
do $$
begin
	begin
		perform count(*) from year_items;
		raise exception 'LEAK: signed-out visitors can read';
	exception when insufficient_privilege then null; end;
end $$;
reset role;
\echo PASSED
