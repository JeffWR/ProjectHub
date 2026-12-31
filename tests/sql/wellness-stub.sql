-- Stand-ins for what supabase-wellness.sql expects on the live project:
-- hq_owners + hq_is_admin (supabase-multi-user.sql), and pg_cron / pg_net, which a plain
-- local Postgres doesn't have. cron.schedule replaces a job of the same name, like pg_cron 1.6.
create table if not exists public.hq_owners (user_id uuid primary key, role text not null default 'member');
create or replace function public.hq_is_admin() returns boolean
language sql stable security definer set search_path = '' as $$
	select exists (select 1 from public.hq_owners where user_id = auth.uid() and role = 'admin')
$$;
grant execute on function public.hq_is_admin() to authenticated;

create schema if not exists cron;
create table if not exists cron.job (jobid serial primary key, jobname text unique, schedule text, command text);
create or replace function cron.schedule(job_name text, schedule text, command text) returns bigint
language sql as $$
	insert into cron.job (jobname, schedule, command) values (job_name, schedule, command)
	on conflict (jobname) do update set schedule = excluded.schedule, command = excluded.command
	returning jobid
$$;

create schema if not exists net;
create table if not exists net.calls (id serial primary key, url text, headers jsonb, body jsonb);
create or replace function net.http_post(url text, body jsonb default '{}', params jsonb default '{}',
	headers jsonb default '{}', timeout_milliseconds int default 5000) returns bigint
language sql as $$ insert into net.calls (url, headers, body) values (url, headers, body) returning id $$;
