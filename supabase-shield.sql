-- ProjectHub Shield: the daily load guard's small tables.
--   shield_days   the day Shield decided, one row per day (made at 7:10 AM, then left alone)
--   shield_marks  taps: done, picked, dropped. Everything else is read from the tools.
--   shield_asks   work an agent wants to add to the day. Shield places it or holds it with a
--                 reason. It keeps its priority while it waits; only Jeff drops one.
--
-- Apply this file once in the Supabase SQL editor, after supabase-hq.sql,
-- supabase-multi-user.sql and supabase-wellness.sql. Do NOT apply automatically.
-- Safe to run twice. It changes nothing that exists.
-- Before the last section (the morning job), do the setup steps in
-- supabase/functions/shield-daily/index.ts.

create table if not exists public.shield_days (
	user_id    uuid        not null default auth.uid() references auth.users on delete cascade,
	date       date        not null,
	plan       jsonb       not null,
	made_by    text        not null default 'site' check (made_by in ('site', 'morning')),
	created_at timestamptz not null default now(),
	primary key (user_id, date)
);

create table if not exists public.shield_marks (
	user_id    uuid        not null default auth.uid() references auth.users on delete cascade,
	date       date        not null,
	ref        text        not null check (length(ref) between 1 and 300),
	mark       text        not null check (mark in ('done', 'picked', 'dropped')),
	created_at timestamptz not null default now(),
	primary key (user_id, date, ref, mark)
);

create table if not exists public.shield_asks (
	id         uuid        primary key default gen_random_uuid(),
	user_id    uuid        not null default auth.uid() references auth.users on delete cascade,
	title      text        not null check (length(btrim(title)) between 1 and 200),
	minutes    int         not null default 30 check (minutes between 5 and 600),
	priority   int         not null default 2 check (priority between 1 and 5),
	source     text        not null default 'Agents' check (length(source) <= 60),
	why        text        not null default '' check (length(why) <= 300),
	url        text        check (url is null or url ~* '^(https?://|/)'),
	not_before date,
	open       boolean     not null default true,
	created_at timestamptz not null default now()
);
create index if not exists shield_asks_open on public.shield_asks (user_id) where open;

-- The phone calendar's private link. Only a hash of the link's key is kept, so the link
-- can't be read back out; making a new one turns the old one off.
create table if not exists public.shield_feeds (
	user_id      uuid        primary key default auth.uid() references auth.users on delete cascade,
	token_hash   text        not null unique check (token_hash ~ '^[0-9a-f]{64}$'),
	created_at   timestamptz not null default now(),
	last_read_at timestamptz
);

-- ── PRIVATE: same gate as every hq_* and study_* table ───────────────────────
do $$
declare t text;
begin
	foreach t in array array['shield_days', 'shield_marks', 'shield_asks', 'shield_feeds']
	loop
		execute format('alter table public.%I enable row level security', t);
		execute format('revoke all on public.%I from anon', t);
		execute format('grant select, insert, update, delete on public.%I to authenticated', t);
		execute format('drop policy if exists "%s owner" on public.%I', t, t);
		execute format(
			'create policy "%s owner" on public.%I for all to authenticated '
			'using ((select auth.uid()) = user_id and (select public.hq_is_owner())) '
			'with check ((select auth.uid()) = user_id and (select public.hq_is_owner()))', t, t);
	end loop;
end $$;

-- ── THE MORNING JOB ──────────────────────────────────────────────────────────
-- 7:10 AM Pacific, ten minutes after the sleep sync. pg_cron runs in UTC, so it fires at
-- both possible hours and the function answers "skipped" to the wrong one (same as
-- supabase-wellness.sql, which also turns on pg_cron and pg_net).
create extension if not exists pg_cron;
create extension if not exists pg_net;

select cron.schedule(
	'shield-daily',
	'10 14,15 * * *',
	$job$
	select net.http_post(
		url := (select decrypted_secret from vault.decrypted_secrets where name = 'project_url')
			|| '/functions/v1/shield-daily',
		headers := jsonb_build_object(
			'Content-Type', 'application/json',
			'Authorization', 'Bearer ' || (select decrypted_secret from vault.decrypted_secrets
				where name = 'shield_secret')
		),
		body := '{}'::jsonb,
		timeout_milliseconds := 30000
	);
	$job$
);
