create table if not exists public.strava_tokens (user_id uuid primary key, athlete_id bigint, access_token text, refresh_token text, expires_at timestamptz, scope text, updated_at timestamptz default now());
\i tests/sql/vault-stub.sql
\i supabase-integrations.sql
\i supabase-integrations.sql
-- admin = first hq_owners row
select set_config('request.jwt.claim.sub', (select user_id::text from public.hq_owners where role='admin' limit 1), false);
set role authenticated;
select public.integration_set('strava', '12345', 'shh-secret');
select * from public.integration_status();
select public.integration_set('strava', '999', '');
select * from public.integration_status();
do $$ begin perform public.integration_credentials('strava'); raise exception 'LEAK'; exception when insufficient_privilege then raise notice 'creds blocked for authenticated OK'; end $$;
do $$ begin perform * from public.integrations; raise exception 'LEAK2'; exception when insufficient_privilege then raise notice 'table blocked OK'; end $$;
reset role;
select * from public.integration_credentials('strava');
-- non-admin
select set_config('request.jwt.claim.sub', gen_random_uuid()::text, false);
set role authenticated;
do $$ begin perform public.integration_set('strava', 'x', 'y'); raise exception 'LEAK3'; exception when insufficient_privilege then raise notice 'non-admin blocked OK'; end $$;
select count(*) as nonadmin_rows from public.integration_status();
select * from public.strava_status();
reset role;
