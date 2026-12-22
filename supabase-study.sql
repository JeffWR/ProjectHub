-- ProjectHub Study: the thin core of the adaptive study system (Academics branch).
--
-- The core only STORES things, WAKES agents and SHOWS what they hand it. Every study
-- rule (what to test, spacing, priorities, time fitting) lives in an agent whose spec
-- is a markdown row in study_agents, so it can be retuned without a code change.
-- See docs/study-system.md.
--
-- Apply once in the Supabase SQL editor, after supabase-hq.sql (uses hq_is_owner()).
-- Safe to re-run. Do NOT apply automatically.

create extension if not exists pgcrypto;

-- ── TABLES ───────────────────────────────────────────────────────────────────

-- A thing to learn: a course, a skill, a topic area.
create table if not exists public.study_modules (
	id          uuid primary key default gen_random_uuid(),
	user_id     uuid not null default auth.uid() references auth.users on delete cascade,
	slug        text not null,
	title       text not null,
	priority    int  not null default 3 check (priority between 1 and 5),
	meta        jsonb not null default '{}'::jsonb,       -- term, exam dates, units list...
	active      boolean not null default true,
	created_by  text,                                     -- agent that made it
	created_at  timestamptz not null default now(),
	unique (user_id, slug)
);

-- One lesson or question. "activity" is a generic typed payload the page renders:
-- { "type": "explain" | "mcq" | "numeric" | "text" | <any new type>, ... }.
create table if not exists public.study_items (
	id          uuid primary key default gen_random_uuid(),
	user_id     uuid not null default auth.uid() references auth.users on delete cascade,
	module_id   uuid not null references public.study_modules on delete cascade,
	key         text not null,                            -- stable id from the agent
	unit        text not null default '',                 -- chapter / section key
	kind        text not null default 'question' check (kind in ('lesson', 'question')),
	activity    jsonb not null,
	tags        text[] not null default '{}',
	est_seconds int  not null default 60,
	position    int  not null default 0,
	created_by  text,
	retired     boolean not null default false,
	created_at  timestamptz not null default now(),
	unique (user_id, module_id, key)
);
create index if not exists study_items_module on public.study_items (user_id, module_id, unit, position);

-- Every answer. Written by the page, never edited.
create table if not exists public.study_attempts (
	id          uuid primary key default gen_random_uuid(),
	user_id     uuid not null default auth.uid() references auth.users on delete cascade,
	item_id     uuid not null references public.study_items on delete cascade,
	plan_id     uuid,
	block_id    text,
	response    jsonb not null default '{}'::jsonb,
	correct     boolean,                                  -- null for lessons ("got it")
	score       numeric,                                  -- 0..1
	seconds     int,
	feedback    jsonb not null default '{}'::jsonb,
	graded_by   text,                                     -- e.g. tutor:dummy-v1
	created_at  timestamptz not null default now()
);
create index if not exists study_attempts_user_time on public.study_attempts (user_id, created_at desc);
create index if not exists study_attempts_item on public.study_attempts (user_id, item_id);

-- Agent-owned memory per item. "state" is whatever the Analysis agent wants to keep
-- (interval, ease, lapses...); due_at and strength are copied out so they can be queried.
create table if not exists public.study_mastery (
	user_id     uuid not null default auth.uid() references auth.users on delete cascade,
	item_id     uuid not null references public.study_items on delete cascade,
	state       jsonb not null default '{}'::jsonb,
	due_at      timestamptz,
	strength    numeric not null default 0,               -- 0..1
	updated_by  text,
	updated_at  timestamptz not null default now(),
	primary key (user_id, item_id)
);

-- What the Planner handed the Today page. The latest row for a date wins.
create table if not exists public.study_plans (
	id          uuid primary key default gen_random_uuid(),
	user_id     uuid not null default auth.uid() references auth.users on delete cascade,
	date        date not null,
	blocks      jsonb not null default '[]'::jsonb,       -- [{id, module_id, title, minutes, steps:[item_id], reason}]
	notes       text not null default '',
	made_by     text,
	run_id      uuid,
	created_at  timestamptz not null default now()
);
create index if not exists study_plans_user_date on public.study_plans (user_id, date, created_at desc);

-- The agents. spec_md is the editable spec (prose + a ```json settings block);
-- impl names the code that runs it today (dummy-v1), so a smarter one can swap in.
create table if not exists public.study_agents (
	user_id     uuid not null default auth.uid() references auth.users on delete cascade,
	slug        text not null,                            -- content | analysis | planner | tutor | ...
	name        text not null,
	impl        text not null default 'dummy-v1',
	spec_md     text not null default '',
	version     int  not null default 1,
	active      boolean not null default true,
	updated_at  timestamptz not null default now(),
	primary key (user_id, slug)
);

-- Every saved spec, so a change can be rolled back.
create table if not exists public.study_agent_versions (
	id          uuid primary key default gen_random_uuid(),
	user_id     uuid not null default auth.uid() references auth.users on delete cascade,
	slug        text not null,
	version     int  not null,
	spec_md     text not null,
	note        text not null default '',
	created_at  timestamptz not null default now()
);

-- When agents wake. Settings, not code: change a time here, nothing else.
--   trigger 'daily'      -> wakes at at_time (in tz) once a day, catching up if missed
--   trigger 'on_results' -> wakes when new attempts land
--   trigger 'manual'     -> only from the Run button or another agent
create table if not exists public.study_schedule (
	id          uuid primary key default gen_random_uuid(),
	user_id     uuid not null default auth.uid() references auth.users on delete cascade,
	agent       text not null,
	trigger     text not null check (trigger in ('daily', 'on_results', 'manual')),
	at_time     time,
	tz          text not null default 'America/Los_Angeles',
	enabled     boolean not null default true,
	last_run_at timestamptz,
	created_at  timestamptz not null default now(),
	unique (user_id, agent, trigger)
);

-- The job queue every runner reads (browser today; Mac or edge function later).
create table if not exists public.study_runs (
	id          uuid primary key default gen_random_uuid(),
	user_id     uuid not null default auth.uid() references auth.users on delete cascade,
	agent       text not null,
	reason      text not null default 'manual',           -- schedule | results | manual | agent:<slug> | setup
	status      text not null default 'pending' check (status in ('pending', 'running', 'done', 'failed')),
	input       jsonb not null default '{}'::jsonb,
	output      jsonb not null default '{}'::jsonb,
	error       text,
	runner      text,
	created_at  timestamptz not null default now(),
	started_at  timestamptz,
	finished_at timestamptz
);
create index if not exists study_runs_user_status on public.study_runs (user_id, status, created_at);

-- Things Jeff tells the agents in plain words ("quiz on chapters 1-3 next week").
-- Agents read them; the core never interprets them.
create table if not exists public.study_directives (
	id          uuid primary key default gen_random_uuid(),
	user_id     uuid not null default auth.uid() references auth.users on delete cascade,
	agent       text,                                     -- null = every agent
	module_id   uuid references public.study_modules on delete cascade,
	text        text not null,
	params      jsonb not null default '{}'::jsonb,       -- what an agent parsed out of text
	until_date  date,
	active      boolean not null default true,
	created_at  timestamptz not null default now()
);

-- ── PRIVATE: same gate as every hq_* table ───────────────────────────────────

do $$
declare t text;
begin
	foreach t in array array['study_modules', 'study_items', 'study_attempts', 'study_mastery',
		'study_plans', 'study_agents', 'study_agent_versions', 'study_schedule', 'study_runs',
		'study_directives']
	loop
		execute format('alter table public.%I enable row level security', t);
		execute format('drop policy if exists "%s owner" on public.%I', t, t);
		execute format(
			'create policy "%s owner" on public.%I for all to authenticated '
			'using ((select auth.uid()) = user_id and (select public.hq_is_owner())) '
			'with check ((select auth.uid()) = user_id and (select public.hq_is_owner()))', t, t);
	end loop;
end $$;

-- ── SCHEDULER ────────────────────────────────────────────────────────────────

-- Queue every 'daily' schedule whose time has passed since it last ran (catching up a
-- missed one once, not once per missed day). Any runner calls this, then claims.
create or replace function public.study_tick()
returns int
language plpgsql security invoker set search_path = public as $$
declare
	s record;
	due_at timestamptz;
	n int := 0;
begin
	for s in
		select * from public.study_schedule
		where user_id = auth.uid() and enabled and trigger = 'daily' and at_time is not null
		for update skip locked
	loop
		-- most recent occurrence of at_time (in the schedule's tz) that is <= now
		due_at := ((now() at time zone s.tz)::date + s.at_time) at time zone s.tz;
		if due_at > now() then
			due_at := due_at - interval '1 day';
		end if;
		if s.last_run_at is null or s.last_run_at < due_at then
			if not exists (select 1 from public.study_runs r
				where r.user_id = s.user_id and r.agent = s.agent and r.status in ('pending', 'running')) then
				insert into public.study_runs (user_id, agent, reason, input)
				values (s.user_id, s.agent, 'schedule', jsonb_build_object('due_at', due_at));
				n := n + 1;
			end if;
			update public.study_schedule set last_run_at = now() where id = s.id;
		end if;
	end loop;
	return n;
end $$;

-- Claim the oldest pending run (so two open tabs, or a tab and the Mac, never run the
-- same job twice). p_agents limits which agents this runner knows how to run.
create or replace function public.study_claim_run(p_runner text default 'browser', p_agents text[] default null)
returns public.study_runs
language plpgsql security invoker set search_path = public as $$
declare r public.study_runs;
begin
	select * into r from public.study_runs
	where user_id = auth.uid() and status = 'pending'
		and (p_agents is null or agent = any (p_agents))
	order by created_at
	for update skip locked
	limit 1;
	if r.id is null then
		return null;
	end if;
	update public.study_runs
	set status = 'running', started_at = now(), runner = p_runner
	where id = r.id
	returning * into r;
	return r;
end $$;

-- New results wake every agent scheduled 'on_results' (one pending run at a time).
create or replace function public.study_on_attempt()
returns trigger
language plpgsql security invoker set search_path = public as $$
begin
	insert into public.study_runs (user_id, agent, reason, input)
	select s.user_id, s.agent, 'results', jsonb_build_object('since', new.created_at)
	from public.study_schedule s
	where s.user_id = new.user_id and s.enabled and s.trigger = 'on_results'
		and not exists (select 1 from public.study_runs r
			where r.user_id = s.user_id and r.agent = s.agent and r.status = 'pending');
	return new;
end $$;

drop trigger if exists study_attempts_wake on public.study_attempts;
create trigger study_attempts_wake after insert on public.study_attempts
	for each row execute function public.study_on_attempt();

revoke all on function public.study_tick() from public, anon;
revoke all on function public.study_claim_run(text, text[]) from public, anon;
grant execute on function public.study_tick() to authenticated;
grant execute on function public.study_claim_run(text, text[]) to authenticated;
