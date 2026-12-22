-- Tests for supabase-study-tree.sql: only the owner reads or writes the study map.
-- tests/sql/run-study.sh runs this.
\set ON_ERROR_STOP 1
set role authenticated;
select set_config('request.jwt.claim.sub', '11111111-1111-1111-1111-111111111111', false);
insert into study_tree_nodes (node_key, parent_key, course, kind, title) values
	('stats-120b', null, 'Stats 120B', 'course', 'Stats 120B'),
	('stats-120b/interval-estimation', 'stats-120b', 'Stats 120B', 'topic', 'Interval Estimation'),
	('stats-120b/interval-estimation/cis-for-means', 'stats-120b/interval-estimation', 'Stats 120B', 'subtopic', 'CIs for Means');
do $$
declare n int;
begin
	select count(*) into n from study_tree_nodes; if n <> 3 then raise exception 'owner sees % nodes', n; end if;
	begin
		insert into study_tree_nodes (node_key, course, kind, title) values ('x', 'X', 'leaf', 'X');
		raise exception 'bad kind accepted';
	exception when check_violation then null;
	end;
end $$;

-- a signed-in stranger (not in hq_owners) sees nothing and can write nothing
select set_config('request.jwt.claim.sub', '22222222-2222-2222-2222-222222222222', false);
do $$
declare n int;
begin
	select count(*) into n from study_tree_nodes; if n <> 0 then raise exception 'stranger sees nodes'; end if;
	begin
		insert into study_tree_nodes (node_key, course, kind, title) values ('y', 'Y', 'course', 'Y');
		raise exception 'stranger could insert';
	exception when insufficient_privilege then null;
	end;
end $$;
reset role;
select 'study tree tests PASSED';
