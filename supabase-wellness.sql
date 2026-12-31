-- ProjectHub Wellness: last night's sleep from Intervals.icu, one row per day, so the
-- Shield agent can read sleep from Supabase.
--
-- Written by the intervals-sync Edge Function (supabase/functions/intervals-sync/),
-- which a pg_cron job calls every morning at 7 AM Pacific.
--
-- Apply this file once in the Supabase SQL editor. Do NOT apply automatically.
-- Before applying, do the setup steps in supabase/functions/intervals-sync/index.ts
-- (Edge Function secrets, deploy, two Vault secrets). Safe to run twice.

-- ── TABLE ────────────────────────────────────────────────────────────────────
-- date = Intervals.icu's wellness day. Intervals files a night's sleep under the day
-- you woke up, so today's row is last night's sleep.

create table if not exists public.wellness_daily (
	date        date        primary key,
	sleep_hours numeric(4, 2),           -- Intervals sleepSecs / 3600
	sleep_score int,                     -- Intervals sleepScore
	resting_hr  int,                     -- Intervals restingHR (bpm)
	hrv         numeric,                 -- Intervals hrv (rMSSD, ms)
	synced_at   timestamptz not null default now()
);

-- ── ROW LEVEL SECURITY ───────────────────────────────────────────────────────
-- One person's data with no user_id column, so: HQ admins (Jeff) can read it when
-- signed in; nobody writes from the browser. The Edge Function writes with the
-- service role, which skips RLS.
alter table public.wellness_daily enable row level security;
revoke all on public.wellness_daily from anon, authenticated;
grant select on public.wellness_daily to authenticated;
drop policy if exists "wellness_daily admin read" on public.wellness_daily;
create policy "wellness_daily admin read" on public.wellness_daily
	for select to authenticated
	using ((select public.hq_is_admin()));

-- ── DAILY SCHEDULE ───────────────────────────────────────────────────────────
-- pg_cron runs in UTC, and 7 AM Pacific is 14:00 UTC in summer (PDT) but 15:00 UTC
-- in winter (PST). So the job fires at both, and the function only syncs when it is
-- 7 AM in Los Angeles; the other call answers "skipped". No drift across DST.
--
-- The job authenticates with its own shared secret (Vault: wellness_sync_secret,
-- Edge Function secret: WELLNESS_SYNC_SECRET), not the service role key.
create extension if not exists pg_cron;
create extension if not exists pg_net;

select cron.schedule(
	'wellness-daily-sync',
	'0 14,15 * * *',
	$job$
	select net.http_post(
		url := (select decrypted_secret from vault.decrypted_secrets where name = 'project_url')
			|| '/functions/v1/intervals-sync',
		headers := jsonb_build_object(
			'Content-Type', 'application/json',
			'Authorization', 'Bearer ' || (select decrypted_secret from vault.decrypted_secrets
				where name = 'wellness_sync_secret')
		),
		body := '{}'::jsonb,
		timeout_milliseconds := 30000
	);
	$job$
);
