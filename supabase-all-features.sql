-- supabase-all-features.sql
-- One idempotent script that creates every table the overnight/* features need.
-- Run once in the Supabase SQL editor (mkxnmjpqlnxavbdgqxzv).
-- Safe to re-run: all CREATE TABLE and CREATE POLICY statements are guarded.
--
-- Apply order matters:
--   1. HQ (defines hq_is_owner, hq_reports foreign-key target)
--   2. Today
--   3. Training
--   4. Career
--   5. Branch Reviews
--   6. Projects (adds column to hq_orders)
--   7. Reminders
--   8. Study
--   9. Content
--
-- After running, insert yourself as owner once:
--   insert into public.hq_owners (user_id)
--     select id from auth.users where email = '<your email>'
--     on conflict do nothing;

-- ════════════════════════════════════════════════════════════════════════════
-- 1. EXTENSIONS
-- ════════════════════════════════════════════════════════════════════════════

create extension if not exists pgcrypto;

-- ════════════════════════════════════════════════════════════════════════════
-- 2. HQ — agent command center (orders, rules, budget, reports, devices)
-- ════════════════════════════════════════════════════════════════════════════

create table if not exists public.hq_agents (
	id uuid primary key default gen_random_uuid(),
	user_id uuid not null default auth.uid() references auth.users on delete cascade,
	name text not null,
	skill text not null default 'research',
	area text,
	description text,
	status text not null default 'active' check (status in ('active', 'paused')),
	created_at timestamptz not null default now()
);

create table if not exists public.hq_orders (
	id uuid primary key default gen_random_uuid(),
	user_id uuid not null default auth.uid() references auth.users on delete cascade,
	agent_id uuid references public.hq_agents on delete set null,
	title text not null,
	instructions text not null default '',
	skill text not null default 'research',
	priority int not null default 2 check (priority between 1 and 3),
	share numeric,
	run_after timestamptz not null default now(),
	status text not null default 'queued'
		check (status in ('queued', 'claimed', 'running', 'done', 'partial', 'failed', 'cancelled')),
	device_id uuid,
	spent numeric,
	summary text,
	created_at timestamptz not null default now(),
	claimed_at timestamptz,
	finished_at timestamptz
);

create table if not exists public.hq_rules (
	id uuid primary key default gen_random_uuid(),
	user_id uuid not null default auth.uid() references auth.users on delete cascade,
	kind text not null default 'rule' check (kind in ('rule', 'focus', 'insight')),
	text text not null,
	agent_id uuid references public.hq_agents on delete cascade,
	active boolean not null default true,
	created_at timestamptz not null default now()
);

create table if not exists public.hq_reports (
	id uuid primary key default gen_random_uuid(),
	user_id uuid not null references auth.users on delete cascade,
	order_id uuid references public.hq_orders on delete set null,
	title text not null,
	body text not null default '',
	stop text,
	spent numeric,
	read boolean not null default false,
	created_at timestamptz not null default now()
);

create table if not exists public.hq_settings (
	user_id uuid primary key default auth.uid() references auth.users on delete cascade,
	paused boolean not null default false,
	share numeric not null default 50,
	ceiling numeric not null default 95,
	night_at time not null default '23:30',
	tz text not null default 'America/Los_Angeles',
	updated_at timestamptz not null default now()
);

create table if not exists public.hq_devices (
	id uuid primary key default gen_random_uuid(),
	user_id uuid not null default auth.uid() references auth.users on delete cascade,
	name text not null,
	token_hash text not null unique,
	last_seen timestamptz,
	status jsonb not null default '{}'::jsonb,
	created_at timestamptz not null default now()
);

create index if not exists hq_orders_user_status on public.hq_orders (user_id, status, run_after);
create index if not exists hq_reports_user_created on public.hq_reports (user_id, created_at desc);

-- hq_owners: limits HQ access to listed accounts (site is public)
create table if not exists public.hq_owners (
	user_id uuid primary key references auth.users on delete cascade,
	added_at timestamptz not null default now()
);
alter table public.hq_owners enable row level security;
drop policy if exists "hq_owners self" on public.hq_owners;
create policy "hq_owners self" on public.hq_owners for select to authenticated
	using ((select auth.uid()) = user_id);

create or replace function public.hq_is_owner()
returns boolean
language sql stable security definer set search_path = public as $$
	select exists (select 1 from public.hq_owners where user_id = auth.uid())
$$;
revoke all on function public.hq_is_owner() from public, anon;
grant execute on function public.hq_is_owner() to authenticated;

-- RLS for HQ tables — owner check includes hq_is_owner()
do $$
declare t text;
begin
	foreach t in array array['hq_agents', 'hq_orders', 'hq_rules', 'hq_reports', 'hq_settings', 'hq_devices']
	loop
		execute format('alter table public.%I enable row level security', t);
		execute format('drop policy if exists "%s owner" on public.%I', t, t);
		execute format(
			'create policy "%s owner" on public.%I for all to authenticated '
			'using ((select auth.uid()) = user_id and (select public.hq_is_owner())) '
			'with check ((select auth.uid()) = user_id and (select public.hq_is_owner()))', t, t);
	end loop;
end $$;

-- Agent RPC functions (anon key + device token — no service key on devices)
create or replace function public.hq_device_for(p_token text)
returns public.hq_devices
language sql stable security definer set search_path = public, extensions as $$
	select * from public.hq_devices where token_hash = encode(digest(p_token, 'sha256'), 'hex')
$$;
revoke all on function public.hq_device_for(text) from public, anon, authenticated;

create or replace function public.hq_agent_pull(p_token text, p_status jsonb default '{}'::jsonb, p_claim boolean default true)
returns jsonb
language plpgsql security definer set search_path = public as $$
declare
	d public.hq_devices;
	s public.hq_settings;
	claimed jsonb := '[]'::jsonb;
begin
	d := public.hq_device_for(p_token);
	if d.id is null then raise exception 'unknown device token' using errcode = '28000'; end if;
	update public.hq_devices set last_seen = now(), status = coalesce(p_status, '{}'::jsonb) where id = d.id;

	insert into public.hq_settings (user_id) values (d.user_id) on conflict do nothing;
	select * into s from public.hq_settings where user_id = d.user_id;

	if p_claim and not s.paused then
		with due as (
			select o.id from public.hq_orders o
			left join public.hq_agents a on a.id = o.agent_id
			where o.user_id = d.user_id and o.status = 'queued' and o.run_after <= now()
			  and coalesce(a.status, 'active') = 'active'
			order by o.priority, o.created_at
			for update of o skip locked
		), upd as (
			update public.hq_orders o set status = 'claimed', claimed_at = now(), device_id = d.id
			from due where o.id = due.id
			returning o.*
		)
		select coalesce(jsonb_agg(jsonb_build_object(
			'id', u.id, 'title', u.title, 'instructions', u.instructions, 'skill', u.skill,
			'priority', u.priority, 'share', u.share, 'agent_id', u.agent_id,
			'agent', (select name from public.hq_agents where id = u.agent_id)
		) order by u.priority, u.created_at), '[]'::jsonb) into claimed from upd u;
	end if;

	return jsonb_build_object(
		'device', d.name,
		'paused', s.paused, 'share', s.share, 'ceiling', s.ceiling,
		'orders', claimed,
		'rules', coalesce((select jsonb_agg(jsonb_build_object(
				'kind', r.kind, 'text', r.text, 'agent_id', r.agent_id) order by r.kind, r.created_at)
			from public.hq_rules r where r.user_id = d.user_id and r.active), '[]'::jsonb),
		'cancelled', coalesce((select jsonb_agg(o.id) from public.hq_orders o
			where o.user_id = d.user_id and o.device_id = d.id and o.status = 'cancelled'
			  and o.finished_at is null), '[]'::jsonb)
	);
end $$;

create or replace function public.hq_agent_report(
	p_token text, p_order_id uuid, p_status text,
	p_summary text default null, p_body text default null,
	p_spent numeric default null, p_stop text default null)
returns void
language plpgsql security definer set search_path = public as $$
declare
	d public.hq_devices;
	o public.hq_orders;
begin
	d := public.hq_device_for(p_token);
	if d.id is null then raise exception 'unknown device token' using errcode = '28000'; end if;
	select * into o from public.hq_orders where id = p_order_id and user_id = d.user_id;
	if o.id is null then raise exception 'unknown order'; end if;
	if p_status not in ('running', 'done', 'partial', 'failed', 'queued') then
		raise exception 'bad status %', p_status;
	end if;

	update public.hq_orders set
		status = case when status = 'cancelled' then status else p_status end,
		summary = coalesce(p_summary, summary),
		spent = coalesce(p_spent, spent),
		finished_at = case when p_status in ('done', 'partial', 'failed') or status = 'cancelled'
		                   then now() else finished_at end,
		device_id = case when p_status = 'queued' then null else device_id end,
		claimed_at = case when p_status = 'queued' then null else claimed_at end
	where id = o.id;

	if p_body is not null then
		insert into public.hq_reports (user_id, order_id, title, body, stop, spent)
		values (d.user_id, o.id, o.title, p_body, p_stop, p_spent);
	end if;
end $$;

revoke all on function public.hq_agent_pull(text, jsonb, boolean) from public;
revoke all on function public.hq_agent_report(text, uuid, text, text, text, numeric, text) from public;
grant execute on function public.hq_agent_pull(text, jsonb, boolean) to anon, authenticated;
grant execute on function public.hq_agent_report(text, uuid, text, text, text, numeric, text) to anon, authenticated;

-- ════════════════════════════════════════════════════════════════════════════
-- 3. TODAY — daily command center with schedule timeline
-- ════════════════════════════════════════════════════════════════════════════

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
	using ((select auth.uid()) = user_id and (select public.hq_is_owner()))
	with check ((select auth.uid()) = user_id and (select public.hq_is_owner()));

-- ════════════════════════════════════════════════════════════════════════════
-- 4. TRAINING — Ironman prep dashboard with Strava sync
-- ════════════════════════════════════════════════════════════════════════════

create table if not exists public.training_activities (
	id uuid primary key default gen_random_uuid(),
	user_id uuid not null default auth.uid() references auth.users on delete cascade,
	strava_id bigint unique,
	sport text not null check (sport in ('swim', 'bike', 'run', 'strength', 'other')),
	name text not null default '',
	start timestamptz not null,
	moving_time_s int not null default 0,
	distance_m numeric not null default 0,
	elevation_m numeric not null default 0,
	avg_hr numeric,
	avg_power numeric,
	tss_est numeric,
	created_at timestamptz not null default now()
);

create table if not exists public.training_plan (
	id uuid primary key default gen_random_uuid(),
	user_id uuid not null default auth.uid() references auth.users on delete cascade,
	date date not null,
	sport text not null check (sport in ('swim', 'bike', 'run', 'strength', 'other')),
	title text not null default '',
	target_minutes int not null default 0,
	target_tss numeric not null default 0,
	notes text not null default '',
	done boolean not null default false,
	created_at timestamptz not null default now()
);

create table if not exists public.training_settings (
	user_id uuid primary key default auth.uid() references auth.users on delete cascade,
	race_name text not null default 'Ironman',
	race_date date,
	ftp int not null default 200,
	threshold_pace text not null default '4:30',
	css_pace text not null default '1:35',
	max_hr int not null default 185,
	updated_at timestamptz not null default now()
);

create table if not exists public.strava_tokens (
	user_id uuid primary key default auth.uid() references auth.users on delete cascade,
	athlete_id bigint,
	access_token text,
	refresh_token text,
	expires_at timestamptz,
	scope text,
	updated_at timestamptz not null default now()
);

create index if not exists training_activities_user_start
	on public.training_activities (user_id, start desc);
create index if not exists training_plan_user_date
	on public.training_plan (user_id, date);

do $$
declare t text;
begin
	foreach t in array array[
		'training_activities', 'training_plan', 'training_settings', 'strava_tokens'
	]
	loop
		execute format('alter table public.%I enable row level security', t);
		execute format('drop policy if exists "%s owner" on public.%I', t, t);
		execute format(
			'create policy "%s owner" on public.%I for all to authenticated '
			'using ((select auth.uid()) = user_id and (select public.hq_is_owner())) '
			'with check ((select auth.uid()) = user_id and (select public.hq_is_owner()))', t, t);
	end loop;
end $$;

-- ════════════════════════════════════════════════════════════════════════════
-- 5. CAREER — job pipeline, resume library, contacts
-- ════════════════════════════════════════════════════════════════════════════

create table if not exists public.career_jobs (
	id uuid primary key default gen_random_uuid(),
	user_id uuid not null default auth.uid() references auth.users on delete cascade,
	company text not null,
	role text not null,
	url text,
	location text,
	stage text not null default 'saved'
		check (stage in ('saved', 'applied', 'interview', 'offer', 'rejected')),
	applied_on date,
	next_step text,
	next_step_on date,
	notes text not null default '',
	salary text,
	created_at timestamptz not null default now(),
	updated_at timestamptz not null default now()
);

create table if not exists public.career_resumes (
	id uuid primary key default gen_random_uuid(),
	user_id uuid not null default auth.uid() references auth.users on delete cascade,
	name text not null,
	body_md text not null default '',
	is_base boolean not null default false,
	created_at timestamptz not null default now(),
	updated_at timestamptz not null default now()
);

create table if not exists public.career_contacts (
	id uuid primary key default gen_random_uuid(),
	user_id uuid not null default auth.uid() references auth.users on delete cascade,
	name text not null,
	company text,
	role text,
	email text,
	last_contact date,
	next_followup date,
	notes text not null default '',
	created_at timestamptz not null default now(),
	updated_at timestamptz not null default now()
);

do $$
declare t text;
begin
	foreach t in array array['career_jobs', 'career_resumes', 'career_contacts']
	loop
		execute format('alter table public.%I enable row level security', t);
		execute format('drop policy if exists "%s owner" on public.%I', t, t);
		execute format(
			'create policy "%s owner" on public.%I for all to authenticated '
			'using ((select auth.uid()) = user_id and (select public.hq_is_owner())) '
			'with check ((select auth.uid()) = user_id and (select public.hq_is_owner()))', t, t);
	end loop;
end $$;

create or replace function public.set_updated_at()
returns trigger language plpgsql as $$
begin new.updated_at = now(); return new; end $$;

do $$
begin
	if not exists (select 1 from pg_trigger where tgname = 'career_jobs_updated_at') then
		create trigger career_jobs_updated_at before update on public.career_jobs
			for each row execute function public.set_updated_at();
	end if;
	if not exists (select 1 from pg_trigger where tgname = 'career_resumes_updated_at') then
		create trigger career_resumes_updated_at before update on public.career_resumes
			for each row execute function public.set_updated_at();
	end if;
	if not exists (select 1 from pg_trigger where tgname = 'career_contacts_updated_at') then
		create trigger career_contacts_updated_at before update on public.career_contacts
			for each row execute function public.set_updated_at();
	end if;
end $$;

-- ════════════════════════════════════════════════════════════════════════════
-- 6. BRANCH REVIEWS — Jeff's keep/drop/later verdicts on overnight/* branches
-- ════════════════════════════════════════════════════════════════════════════

create table if not exists public.hq_branch_reviews (
	id uuid primary key default gen_random_uuid(),
	user_id uuid not null default auth.uid() references auth.users on delete cascade,
	repo text not null,
	branch text not null,
	decision text not null check (decision in ('keep', 'drop', 'later')),
	note text not null default '',
	decided_at timestamptz not null default now(),
	unique (user_id, repo, branch)
);

create index if not exists hq_branch_reviews_user on public.hq_branch_reviews (user_id, decided_at desc);

alter table public.hq_branch_reviews enable row level security;
drop policy if exists "hq_branch_reviews owner" on public.hq_branch_reviews;
create policy "hq_branch_reviews owner" on public.hq_branch_reviews for all to authenticated
	using ((select auth.uid()) = user_id and (select public.hq_is_owner()))
	with check ((select auth.uid()) = user_id and (select public.hq_is_owner()));

-- ════════════════════════════════════════════════════════════════════════════
-- 7. PROJECTS — project cards, detail drawer, research library
-- ════════════════════════════════════════════════════════════════════════════

create table if not exists public.projects (
	id uuid primary key default gen_random_uuid(),
	user_id uuid not null default auth.uid() references auth.users on delete cascade,
	name text not null,
	area text not null default 'personal'
		check (area in ('ironman', 'study', 'career', 'business', 'content', 'personal')),
	status text not null default 'active'
		check (status in ('active', 'paused', 'done', 'shelved')),
	goal text,
	repo_url text,
	next_milestone text,
	due date,
	created_at timestamptz not null default now(),
	updated_at timestamptz not null default now()
);

create table if not exists public.research_notes (
	id uuid primary key default gen_random_uuid(),
	user_id uuid not null default auth.uid() references auth.users on delete cascade,
	title text not null,
	body_md text not null default '',
	source_url text,
	tags text[] not null default '{}',
	project_id uuid references public.projects on delete set null,
	from_report_id uuid references public.hq_reports on delete set null,
	created_at timestamptz not null default now(),
	updated_at timestamptz not null default now()
);

-- Backref: link orders to a project
alter table public.hq_orders add column if not exists project_id uuid references public.projects on delete set null;

create index if not exists projects_user_area on public.projects (user_id, area);
create index if not exists research_notes_user_project on public.research_notes (user_id, project_id);
create index if not exists research_notes_user_created on public.research_notes (user_id, created_at desc);
create index if not exists hq_orders_project on public.hq_orders (project_id);

do $$
declare t text;
begin
	foreach t in array array['projects', 'research_notes']
	loop
		execute format('alter table public.%I enable row level security', t);
		execute format('drop policy if exists "%s owner" on public.%I', t, t);
		execute format(
			'create policy "%s owner" on public.%I for all to authenticated '
			'using ((select auth.uid()) = user_id and (select public.hq_is_owner())) '
			'with check ((select auth.uid()) = user_id and (select public.hq_is_owner()))', t, t);
	end loop;
end $$;

-- ════════════════════════════════════════════════════════════════════════════
-- 8. REMINDERS — in-app bell + full management page
-- ════════════════════════════════════════════════════════════════════════════

create table if not exists public.reminders (
	id            uuid        primary key default gen_random_uuid(),
	user_id       uuid        not null default auth.uid() references auth.users on delete cascade,
	title         text        not null,
	due           timestamptz not null,
	repeat        text        not null default 'none'  check (repeat  in ('none', 'daily', 'weekly')),
	channel       text        not null default 'app'   check (channel in ('app', 'email')),
	done          boolean     not null default false,
	source        text        not null default 'order' check (source  in ('task', 'deadline', 'training', 'order')),
	snoozed_until timestamptz,
	created_at    timestamptz not null default now()
);

create index if not exists reminders_user_due on public.reminders (user_id, due);

alter table public.reminders enable row level security;
drop policy if exists "reminders owner" on public.reminders;
create policy "reminders owner" on public.reminders for all to authenticated
	using ((select auth.uid()) = user_id and (select public.hq_is_owner()))
	with check ((select auth.uid()) = user_id and (select public.hq_is_owner()));

-- ════════════════════════════════════════════════════════════════════════════
-- 9. STUDY — UCI class tracker with deadlines, spaced review, exam prep
-- ════════════════════════════════════════════════════════════════════════════

create table if not exists public.study_courses (
	id uuid primary key default gen_random_uuid(),
	user_id uuid not null default auth.uid() references auth.users on delete cascade,
	code text not null,
	name text not null,
	term text not null,
	color text not null default '#7b8cde',
	created_at timestamptz not null default now()
);

create table if not exists public.study_deadlines (
	id uuid primary key default gen_random_uuid(),
	user_id uuid not null default auth.uid() references auth.users on delete cascade,
	course_id uuid not null references public.study_courses on delete cascade,
	title text not null,
	kind text not null default 'hw' check (kind in ('hw', 'exam', 'project', 'quiz')),
	due timestamptz not null,
	weight numeric,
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

create index if not exists study_deadlines_due_idx on public.study_deadlines (user_id, due);
create index if not exists study_sessions_start_idx on public.study_sessions (user_id, start desc);

do $$
declare t text;
begin
	foreach t in array array['study_courses', 'study_deadlines', 'study_sessions'] loop
		execute format('alter table public.%I enable row level security', t);
		execute format('drop policy if exists "%s owner" on public.%I', t, t);
		execute format(
			'create policy "%s owner" on public.%I for all to authenticated '
			'using ((select auth.uid()) = user_id and (select public.hq_is_owner())) '
			'with check ((select auth.uid()) = user_id and (select public.hq_is_owner()))', t, t);
	end loop;
end $$;

-- ════════════════════════════════════════════════════════════════════════════
-- 10. CONTENT — Ironman + build-in-public content pipeline
-- ════════════════════════════════════════════════════════════════════════════

create table if not exists public.content_items (
	id uuid primary key default gen_random_uuid(),
	user_id uuid not null default auth.uid() references auth.users on delete cascade,
	title text not null,
	channel text not null default 'instagram'
		check (channel in ('instagram', 'tiktok', 'youtube', 'x', 'linkedin')),
	status text not null default 'idea'
		check (status in ('idea', 'scripted', 'filmed', 'edited', 'posted')),
	due timestamptz,
	training_activity_id text,
	project_ref text,
	script_md text,
	shot_list_md text,
	posted_url text,
	notes text,
	created_at timestamptz not null default now(),
	updated_at timestamptz not null default now()
);

create index if not exists content_items_due_idx on public.content_items (user_id, due);
create index if not exists content_items_status_idx on public.content_items (user_id, status);

alter table public.content_items enable row level security;

do $$
begin
	execute format('drop policy if exists "content_items owner" on public.content_items');
	execute format(
		'create policy "content_items owner" on public.content_items for all to authenticated '
		'using ((select auth.uid()) = user_id and (select public.hq_is_owner())) '
		'with check ((select auth.uid()) = user_id and (select public.hq_is_owner()))');
end $$;

-- ════════════════════════════════════════════════════════════════════════════
-- DONE. Add yourself as owner (run once):
--   insert into public.hq_owners (user_id)
--     select id from auth.users where email = 'rwang29@uci.edu'
--     on conflict do nothing;
-- ════════════════════════════════════════════════════════════════════════════
