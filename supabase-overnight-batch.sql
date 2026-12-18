-- Everything the Training, Study, Content, Today and Pitch desk PRs need, in one paste.
-- Run in the Supabase SQL editor after supabase-hq.sql (already live). Safe to run twice.
-- Generated from the five feature files; if you merge only some PRs, run their own files instead.

-- ════════════ supabase-training.sql ════════════
-- ProjectHub Training: Ironman prep tracker.
-- Stores Strava activities, a weekly training plan, and race/athlete settings.
--
-- Apply this file once in the Supabase SQL editor. Do NOT apply automatically.
-- After applying, trigger the Strava sync Edge Function (see supabase/functions/strava-sync/).

create extension if not exists pgcrypto;

-- ── TABLES ───────────────────────────────────────────────────────────────────

create table if not exists public.training_activities (
    id          uuid        primary key default gen_random_uuid(),
    user_id     uuid        not null default auth.uid() references auth.users on delete cascade,
    strava_id   bigint      unique,                       -- null for manual entries
    sport       text        not null check (sport in ('swim', 'bike', 'run', 'strength', 'other')),
    name        text        not null default '',
    start       timestamptz not null,
    moving_time_s int       not null default 0,
    distance_m  numeric     not null default 0,
    elevation_m numeric     not null default 0,
    avg_hr      numeric,
    avg_power   numeric,
    tss_est     numeric,                                  -- populated by edge fn or computed on upsert
    created_at  timestamptz not null default now()
);

create table if not exists public.training_plan (
    id              uuid    primary key default gen_random_uuid(),
    user_id         uuid    not null default auth.uid() references auth.users on delete cascade,
    date            date    not null,
    sport           text    not null check (sport in ('swim', 'bike', 'run', 'strength', 'other')),
    title           text    not null default '',
    target_minutes  int     not null default 0,
    target_tss      numeric not null default 0,
    notes           text    not null default '',
    done            boolean not null default false,
    created_at      timestamptz not null default now()
);

create table if not exists public.training_settings (
    user_id          uuid    primary key default auth.uid() references auth.users on delete cascade,
    race_name        text    not null default 'Ironman',
    race_date        date,
    ftp              int     not null default 200,         -- functional threshold power (watts)
    threshold_pace   text    not null default '4:30',      -- run threshold pace min:ss /km
    css_pace         text    not null default '1:35',      -- swim CSS min:ss /100m
    max_hr           int     not null default 185,
    updated_at       timestamptz not null default now()
);

-- Strava OAuth tokens — written by the edge function, never exposed to the client.
create table if not exists public.strava_tokens (
    user_id       uuid    primary key default auth.uid() references auth.users on delete cascade,
    athlete_id    bigint,
    access_token  text,
    refresh_token text,
    expires_at    timestamptz,
    scope         text,
    updated_at    timestamptz not null default now()
);

create index if not exists training_activities_user_start
    on public.training_activities (user_id, start desc);
create index if not exists training_plan_user_date
    on public.training_plan (user_id, date);

-- ── ROW LEVEL SECURITY: each signed-in user sees only their own rows ─────────
-- strava_tokens: RLS on and NO policies, so only the edge function (service role)
-- can read or write tokens. The browser never sees them.
alter table public.strava_tokens enable row level security;
drop policy if exists "strava_tokens owner" on public.strava_tokens;

do $$
declare t text;
begin
    foreach t in array array[
        'training_activities', 'training_plan', 'training_settings'
    ]
    loop
        execute format('alter table public.%I enable row level security', t);
        execute format('drop policy if exists "%s owner" on public.%I', t, t);
        execute format(
            'create policy "%s owner" on public.%I for all to authenticated '
            'using ((select auth.uid()) = user_id) '
            'with check ((select auth.uid()) = user_id)', t, t);
    end loop;
end $$;

-- ════════════ supabase-study.sql ════════════
-- ProjectHub Study: courses, deadlines, and study sessions for Jeff's UCI classes.
-- Requires supabase-hq.sql to be applied first (needs hq_owners + hq_is_owner).
--
-- To apply: paste into Supabase SQL editor and run.
-- Running twice is safe: all statements use CREATE TABLE IF NOT EXISTS and
-- DO blocks with DROP POLICY IF EXISTS before each CREATE POLICY.

-- ── TABLES ───────────────────────────────────────────────────────────────────

create table if not exists public.study_courses (
	id uuid primary key default gen_random_uuid(),
	user_id uuid not null default auth.uid() references auth.users on delete cascade,
	code text not null,              -- e.g. CS 143A
	name text not null,              -- e.g. Operating Systems
	term text not null,              -- e.g. Winter 2027
	color text not null default '#7b8cde',  -- hex or CSS color for the card accent
	created_at timestamptz not null default now()
);

create table if not exists public.study_deadlines (
	id uuid primary key default gen_random_uuid(),
	user_id uuid not null default auth.uid() references auth.users on delete cascade,
	course_id uuid not null references public.study_courses on delete cascade,
	title text not null,
	kind text not null default 'hw' check (kind in ('hw', 'exam', 'project', 'quiz')),
	due timestamptz not null,
	weight numeric,                  -- % of grade; nullable
	done boolean not null default false,
	created_at timestamptz not null default now()
);

create table if not exists public.study_sessions (
	id uuid primary key default gen_random_uuid(),
	user_id uuid not null default auth.uid() references auth.users on delete cascade,
	course_id uuid not null references public.study_courses on delete cascade,
	start timestamptz not null default now(),
	minutes int not null check (minutes > 0),
	topic text not null,
	confidence int not null default 3 check (confidence between 1 and 5),
	created_at timestamptz not null default now()
);

-- ── INDEXES ──────────────────────────────────────────────────────────────────

create index if not exists study_deadlines_due_idx on public.study_deadlines (user_id, due);
create index if not exists study_sessions_start_idx on public.study_sessions (user_id, start desc);

-- ── ROW LEVEL SECURITY ───────────────────────────────────────────────────────
-- Uses the same owner-only pattern as supabase-hq.sql:
-- (select auth.uid()) = user_id AND (select public.hq_is_owner())

alter table public.study_courses enable row level security;
alter table public.study_deadlines enable row level security;
alter table public.study_sessions enable row level security;

do $$
declare t text;
begin
	foreach t in array array['study_courses', 'study_deadlines', 'study_sessions'] loop
		execute format(
			'drop policy if exists "%s owner" on public.%I', t, t);
		execute format(
			'create policy "%s owner" on public.%I for all to authenticated '
			'using ((select auth.uid()) = user_id and (select public.hq_is_owner())) '
			'with check ((select auth.uid()) = user_id and (select public.hq_is_owner()))', t, t);
	end loop;
end $$;

-- ── NOTES ────────────────────────────────────────────────────────────────────
-- After applying, add courses for the current term via the /study page.
-- The hq_owners row must already exist (see supabase-hq.sql).

-- ════════════ supabase-content.sql ════════════
-- ProjectHub Content: Ironman + build-in-public content pipeline.
-- Requires supabase-hq.sql first (needs hq_owners + hq_is_owner).
--
-- To apply: paste into Supabase SQL editor and run.
-- Running twice is safe: CREATE TABLE IF NOT EXISTS + DO blocks with
-- DROP POLICY IF EXISTS before each CREATE POLICY.

-- ── TABLE ────────────────────────────────────────────────────────────────────

create table if not exists public.content_items (
	id uuid primary key default gen_random_uuid(),
	user_id uuid not null default auth.uid() references auth.users on delete cascade,
	title text not null,
	channel text not null default 'instagram'
		check (channel in ('instagram', 'tiktok', 'youtube', 'x', 'linkedin')),
	status text not null default 'idea'
		check (status in ('idea', 'scripted', 'filmed', 'edited', 'posted')),
	due timestamptz,
	training_activity_id text,  -- Strava/Garmin activity ID or free-form label
	project_ref text,           -- linked project name or /projects ID
	script_md text,
	shot_list_md text,
	posted_url text,
	notes text,
	created_at timestamptz not null default now(),
	updated_at timestamptz not null default now()
);

-- ── INDEXES ──────────────────────────────────────────────────────────────────

create index if not exists content_items_due_idx on public.content_items (user_id, due);
create index if not exists content_items_status_idx on public.content_items (user_id, status);

-- ── ROW LEVEL SECURITY ───────────────────────────────────────────────────────
-- Uses the same owner-only pattern as supabase-hq.sql:
-- (select auth.uid()) = user_id AND (select public.hq_is_owner())

alter table public.content_items enable row level security;

do $$
begin
	execute format('drop policy if exists "content_items owner" on public.content_items');
	execute format(
		'create policy "content_items owner" on public.content_items for all to authenticated '
		'using ((select auth.uid()) = user_id and (select public.hq_is_owner())) '
		'with check ((select auth.uid()) = user_id and (select public.hq_is_owner()))');
end $$;

-- ── NOTES ────────────────────────────────────────────────────────────────────
-- After applying, add items via /content. The hq_owners row must already exist.
-- The 'training_activity_id' and 'project_ref' fields are free-text references
-- (not foreign keys) so they survive table drops during development.

-- ════════════ supabase-today.sql ════════════
-- /today page: Jeff's daily time-block schedule.
-- Run in Supabase SQL editor after supabase-hq.sql.

create table if not exists public.hq_events (
	id uuid primary key default gen_random_uuid(),
	user_id uuid not null default auth.uid() references auth.users on delete cascade,
	title text not null,
	start timestamptz not null,
	"end" timestamptz not null,
	kind text not null default 'work'
		check (kind in ('training', 'class', 'work', 'study', 'personal')),
	source text,
	created_at timestamptz not null default now()
);

create index if not exists hq_events_user_start on public.hq_events (user_id, start);

alter table public.hq_events enable row level security;
drop policy if exists "hq_events owner" on public.hq_events;
create policy "hq_events owner" on public.hq_events for all to authenticated
  using ((select auth.uid()) = user_id)
  with check ((select auth.uid()) = user_id);

-- ════════════ supabase-hq-pitches.sql ════════════
-- HQ Pitch desk: agents pitch the work they built (one row per branch/PR);
-- you press Keep, Park or Drop in HQ, and agents read your verdicts back.
-- Run in the Supabase SQL editor AFTER supabase-hq.sql (needs hq_is_owner,
-- hq_device_for and hq_orders). Safe to run twice. Not applied automatically.

create table if not exists public.hq_pitches (
	id uuid primary key default gen_random_uuid(),
	user_id uuid not null default auth.uid() references auth.users on delete cascade,
	agent text not null default 'overnight-agent',  -- who built it
	repo text not null,                              -- e.g. JeffWR/ProjectHub
	branch text not null,                            -- e.g. claude/feature-x
	pr_number int,
	pr_url text,
	title text not null,
	pitch text not null default '',                  -- the 30-second case, plain text / light markdown
	evidence_url text,                               -- screenshots, demo page, test log
	decision text not null default 'pending'
		check (decision in ('pending', 'keep', 'park', 'drop')),
	note text not null default '',                   -- your reason, read by the agent
	decided_at timestamptz,
	acted_at timestamptz,                            -- set by the agent once it has acted on the decision
	order_id uuid references public.hq_orders on delete set null,  -- follow-up order made on Keep
	created_at timestamptz not null default now(),
	unique (user_id, repo, branch)
);

create index if not exists hq_pitches_user_decision on public.hq_pitches (user_id, decision, created_at desc);

alter table public.hq_pitches enable row level security;
drop policy if exists "hq_pitches owner" on public.hq_pitches;
create policy "hq_pitches owner" on public.hq_pitches for all to authenticated
	using ((select auth.uid()) = user_id and (select public.hq_is_owner()))
	with check ((select auth.uid()) = user_id and (select public.hq_is_owner()));

-- ── Agent side (device token, same as hq_agent_pull / hq_agent_report) ──────────

-- Post or refresh a pitch. Re-pitching the same branch updates the text and, if you
-- had parked it, puts it back in front of you.
create or replace function public.hq_agent_pitch(
	p_token text, p_repo text, p_branch text, p_title text,
	p_pitch text default '', p_pr_number int default null, p_pr_url text default null,
	p_evidence_url text default null, p_agent text default 'overnight-agent')
returns uuid
language plpgsql security definer set search_path = public as $$
declare
	d public.hq_devices;
	v_id uuid;
begin
	d := public.hq_device_for(p_token);
	if d.id is null then raise exception 'unknown device token' using errcode = '28000'; end if;
	insert into public.hq_pitches as p
		(user_id, agent, repo, branch, pr_number, pr_url, title, pitch, evidence_url)
	values (d.user_id, p_agent, p_repo, p_branch, p_pr_number, p_pr_url, p_title, p_pitch, p_evidence_url)
	on conflict (user_id, repo, branch) do update set
		agent = excluded.agent,
		pr_number = coalesce(excluded.pr_number, p.pr_number),
		pr_url = coalesce(excluded.pr_url, p.pr_url),
		title = excluded.title,
		pitch = excluded.pitch,
		evidence_url = coalesce(excluded.evidence_url, p.evidence_url),
		decision = case when p.decision = 'park' then 'pending' else p.decision end,
		decided_at = case when p.decision = 'park' then null else p.decided_at end
	returning id into v_id;
	return v_id;
end $$;

-- Your verdicts the agent hasn't acted on yet. With p_mark, they are marked acted.
create or replace function public.hq_agent_decisions(p_token text, p_mark boolean default false)
returns jsonb
language plpgsql security definer set search_path = public as $$
declare
	d public.hq_devices;
	v jsonb;
begin
	d := public.hq_device_for(p_token);
	if d.id is null then raise exception 'unknown device token' using errcode = '28000'; end if;
	select coalesce(jsonb_agg(jsonb_build_object(
		'id', id, 'repo', repo, 'branch', branch, 'pr_number', pr_number,
		'title', title, 'decision', decision, 'note', note, 'decided_at', decided_at,
		'order_id', order_id) order by decided_at), '[]'::jsonb)
	into v
	from public.hq_pitches
	where user_id = d.user_id and decision in ('keep', 'drop') and acted_at is null;
	if p_mark then
		update public.hq_pitches set acted_at = now()
		where user_id = d.user_id and decision in ('keep', 'drop') and acted_at is null;
	end if;
	return v;
end $$;

revoke all on function public.hq_agent_pitch(text, text, text, text, text, int, text, text, text) from public;
revoke all on function public.hq_agent_decisions(text, boolean) from public;
grant execute on function public.hq_agent_pitch(text, text, text, text, text, int, text, text, text) to anon, authenticated;
grant execute on function public.hq_agent_decisions(text, boolean) to anon, authenticated;
