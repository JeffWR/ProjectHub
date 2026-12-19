-- Tests for supabase-hq-company-2.sql (standing workers, profiles, voice usage).
-- Runs after company.test.sql on the same database (tests/sql/run-company.sh).
\set ON_ERROR_STOP 1
\set jeff '11111111-1111-1111-1111-111111111111'
\set friend '22222222-2222-2222-2222-222222222222'

insert into hq_agents (user_id, kind, parent_id, name, title, slug, persona, profile)
select :'jeff', 'worker', id, 'Brick', 'Session reviewer', 'ironman-coach-review', 'Blunt, fair.', '{"role":"Grades each workout"}'
from hq_agents where slug = 'ironman-coach';
update hq_agents set profile = '{"personality":"Calm coach"}' where slug = 'ironman-coach';
do $$ begin
	begin
		insert into hq_agents (user_id, kind, name) values ('11111111-1111-1111-1111-111111111111', 'intern', 'x');
		raise exception 'unknown kind should fail';
	exception when check_violation then null; end;
end $$;
do $$ begin
	assert exists (select 1 from storage.buckets where id = 'hq-voice' and not public), 'private hq-voice bucket';
end $$;

-- the computer sees each manager's profile and standing workers
set role anon;
do $$
declare c jsonb; m jsonb;
begin
	c := hq_agent_company('phd_test');
	select x into m from jsonb_array_elements(c->'branches'->0->'managers') x where x->>'slug' = 'ironman-coach';
	assert m->'profile'->>'personality' = 'Calm coach', 'profile returned';
	assert jsonb_array_length(m->'workers') = 1, 'one standing worker';
	assert m->'workers'->0->>'name' = 'Brick' and m->'workers'->0->>'persona' = 'Blunt, fair.', 'worker persona';
	select x into m from jsonb_array_elements(c->'branches'->0->'managers') x where x->>'slug' = 'ironman-data';
	assert jsonb_array_length(m->'workers') = 0, 'no workers';
	-- workers are not managers: pitching as one fails
	begin
		perform hq_agent_pitch('phd_test', 'x', 'y', null, null, null, null, null, null, 'ironman-coach-review', '[]'::jsonb, null);
		raise exception 'worker pitch should fail';
	exception when others then
		if sqlerrm = 'worker pitch should fail' then raise; end if;
	end;
end $$;
reset role;

-- voice usage: owner reads own rows only
insert into hq_voice_usage (user_id, provider, voice, chars) values (:'jeff', 'openai', 'cedar', 120), (:'friend', 'openai', 'nova', 99);
set role authenticated;
select set_config('request.jwt.claim.sub', :'jeff', false);
do $$ begin
	assert (select count(*) from hq_voice_usage) = 1, 'jeff sees only his usage';
	begin
		insert into hq_voice_usage (provider, chars) values ('openai', 1);
		raise exception 'client insert should fail';
	exception when insufficient_privilege then null; end;
end $$;
reset role;
select 'PASSED' as company2_sql;
