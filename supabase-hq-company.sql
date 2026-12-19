-- HQ Company: a tree of agents. You are the CEO at the core.
--
--   CEO (you)
--    └─ BRANCH   a field of your life: Ironman, Academics, Career, Content, Finances...
--        └─ MANAGER   the agents you talk to: Coach, Data analyst, Planner... each with
--            │        a name, a voice and a persona; they pitch at the morning meeting
--            └─ WORKER   an order a manager hires for one task (hq_orders.parent_id);
--                        a worker may be a sub-manager that hires workers of its own
--
--   * hq_agents rows are the BRANCH and MANAGER nodes (kind + parent_id).
--   * Each finished piece becomes a PITCH (hq_pitches) told as spoken BEATS with a
--     picture per beat. At the morning MEETING (hq_meetings) you call in the managers
--     you want, listen, and vote Keep / Park / Drop (+ a "standout" star).
--   * PAY: tokens are pay. Branch pay = its % of the nightly budget (priority x votes x
--     plateau), split between its managers by their votes. The site recomputes it
--     after each meeting. A branch can be locked to a hand-set %.
--   * CONNECTIONS: a branch lists what it gives other branches (Ironman gives Content
--     the ride schedule and highlights). Managers in connected branches see each
--     other's pitches and send MEMOS (hq_memos). This is the only coupling between
--     branches, so a branch can be lifted out and run on its own.
--
-- Run in the Supabase SQL editor AFTER supabase-hq.sql (needs hq_is_owner,
-- hq_device_for, hq_orders, hq_agents). Safe to run twice. Replaces the never-applied
-- supabase-hq-pitches.sql (PR 10). Not applied automatically.

-- ── NODES: branches and managers on top of hq_agents ───────────────────────
-- name = branch name ("Ironman") or the manager's own name ("Kona").
alter table public.hq_agents add column if not exists kind text not null default 'manager';
alter table public.hq_agents add column if not exists parent_id uuid references public.hq_agents on delete cascade;
alter table public.hq_agents add column if not exists slug text;            -- ironman, ironman-coach...
alter table public.hq_agents add column if not exists title text;           -- Coach, Data analyst...
alter table public.hq_agents add column if not exists persona text not null default '';  -- how they think and talk
alter table public.hq_agents add column if not exists voice jsonb not null default '{}'::jsonb; -- {name, pitch, rate}
alter table public.hq_agents add column if not exists color text;           -- #hex for avatar, ring, charts
alter table public.hq_agents add column if not exists icon text;            -- lucide icon name
alter table public.hq_agents add column if not exists priority int not null default 3;   -- branch: 1..5, your call
alter table public.hq_agents add column if not exists pay_share numeric;    -- % of the nightly budget
alter table public.hq_agents add column if not exists pay_locked boolean not null default false; -- branch pay set by hand
alter table public.hq_agents add column if not exists pay_note text;        -- why pay moved, spoken at the meeting
alter table public.hq_agents add column if not exists connections jsonb not null default '[]'::jsonb; -- branch: [{to, gives}]
alter table public.hq_agents add column if not exists max_workers int not null default 3;
do $$ begin
	alter table public.hq_agents add constraint hq_agents_kind check (kind in ('branch', 'manager'));
exception when duplicate_object then null; end $$;
do $$ begin
	alter table public.hq_agents add constraint hq_agents_priority_range check (priority between 1 and 5);
exception when duplicate_object then null; end $$;
create unique index if not exists hq_agents_user_slug on public.hq_agents (user_id, slug) where slug is not null;
create index if not exists hq_agents_parent on public.hq_agents (parent_id);

-- Workers: an order a manager made for one piece of its plan.
alter table public.hq_orders add column if not exists parent_id uuid references public.hq_orders on delete cascade;

-- Nightly shift: when on, the computer gives every paid manager a shift at night_at.
alter table public.hq_settings add column if not exists shift_auto boolean not null default false;

-- ── PITCHES ─────────────────────────────────────────────────────────────────
create table if not exists public.hq_pitches (
	id uuid primary key default gen_random_uuid(),
	user_id uuid not null default auth.uid() references auth.users on delete cascade,
	agent text not null default 'overnight-agent',  -- who built it
	manager_slug text,                               -- hq_agents.slug of the manager pitching it
	repo text not null default '',                   -- e.g. JeffWR/ProjectHub ('' for non-code work)
	branch text not null,                            -- branch, or a stable key for non-code work
	pr_number int,
	pr_url text,
	title text not null,
	pitch text not null default '',                  -- plain-text fallback
	beats jsonb not null default '[]'::jsonb,        -- [{say, show:{kind,...}}]: spoken lines + pictures
	evidence_url text,                               -- screenshots, demo page, test log
	spent numeric,                                   -- window % it cost
	decision text not null default 'pending'
		check (decision in ('pending', 'keep', 'park', 'drop')),
	standout boolean not null default false,         -- your star: creative / high impact (raises pay)
	note text not null default '',                   -- your reason, read by the manager
	decided_at timestamptz,
	acted_at timestamptz,                            -- set by the agent once it has acted on the decision
	meeting_id uuid,
	order_id uuid references public.hq_orders on delete set null,  -- follow-up order made on Keep
	created_at timestamptz not null default now(),
	unique (user_id, repo, branch)
);
-- If PR 10's table was ever created, bring it up to date.
alter table public.hq_pitches add column if not exists manager_slug text;
alter table public.hq_pitches add column if not exists beats jsonb not null default '[]'::jsonb;
alter table public.hq_pitches add column if not exists spent numeric;
alter table public.hq_pitches add column if not exists standout boolean not null default false;
alter table public.hq_pitches add column if not exists meeting_id uuid;
create index if not exists hq_pitches_user_decision on public.hq_pitches (user_id, decision, created_at desc);

-- ── MEETINGS ────────────────────────────────────────────────────────────────
create table if not exists public.hq_meetings (
	id uuid primary key default gen_random_uuid(),
	user_id uuid not null default auth.uid() references auth.users on delete cascade,
	held_at timestamptz not null default now(),
	managers text[] not null default '{}',           -- who you called in (slugs)
	votes jsonb not null default '{}'::jsonb,        -- {manager slug: {keep, park, drop, standout}}
	pay_before jsonb not null default '{}'::jsonb,   -- {slug: pay_share} for branches and managers
	pay_after jsonb not null default '{}'::jsonb
);

-- ── MEMOS between managers ──────────────────────────────────────────────────
create table if not exists public.hq_memos (
	id uuid primary key default gen_random_uuid(),
	user_id uuid not null default auth.uid() references auth.users on delete cascade,
	from_slug text not null,                         -- manager slug
	to_slug text not null,                           -- a manager or branch slug, or 'all'
	body text not null,
	created_at timestamptz not null default now(),
	read_at timestamptz                              -- when the receiving manager picked it up
);
create index if not exists hq_memos_user_to on public.hq_memos (user_id, to_slug, created_at desc);

-- ── ROW LEVEL SECURITY: owner only (same check as every HQ table) ───────────
do $$
declare t text;
begin
	foreach t in array array['hq_pitches', 'hq_meetings', 'hq_memos']
	loop
		execute format('alter table public.%I enable row level security', t);
		execute format('drop policy if exists "%s owner" on public.%I', t, t);
		execute format(
			'create policy "%s owner" on public.%I for all to authenticated '
			'using ((select auth.uid()) = user_id and (select public.hq_is_owner())) '
			'with check ((select auth.uid()) = user_id and (select public.hq_is_owner()))', t, t);
	end loop;
end $$;

-- ── AGENT SIDE (device token, same as hq_agent_pull / hq_agent_report) ──────

-- Post or refresh a pitch. Re-pitching the same branch updates it and, if you had
-- parked it, puts it back in front of you. (p_branch is the git branch, or any
-- stable key for non-code work.)
drop function if exists public.hq_agent_pitch(text, text, text, text, text, int, text, text, text);
create or replace function public.hq_agent_pitch(
	p_token text, p_repo text, p_branch text, p_title text,
	p_pitch text default '', p_pr_number int default null, p_pr_url text default null,
	p_evidence_url text default null, p_agent text default 'overnight-agent',
	p_manager text default null, p_beats jsonb default null, p_spent numeric default null)
returns uuid
language plpgsql security definer set search_path = public as $$
declare
	d public.hq_devices;
	v_id uuid;
begin
	d := public.hq_device_for(p_token);
	if d.id is null then raise exception 'unknown device token' using errcode = '28000'; end if;
	if p_beats is not null and jsonb_typeof(p_beats) <> 'array' then
		raise exception 'beats must be a JSON array';
	end if;
	insert into public.hq_pitches as p
		(user_id, agent, manager_slug, repo, branch, pr_number, pr_url, title, pitch, beats,
		 evidence_url, spent)
	values (d.user_id, p_agent, p_manager, coalesce(p_repo, ''), p_branch, p_pr_number, p_pr_url,
	        p_title, coalesce(p_pitch, ''), coalesce(p_beats, '[]'::jsonb), p_evidence_url, p_spent)
	on conflict (user_id, repo, branch) do update set
		agent = excluded.agent,
		manager_slug = coalesce(excluded.manager_slug, p.manager_slug),
		pr_number = coalesce(excluded.pr_number, p.pr_number),
		pr_url = coalesce(excluded.pr_url, p.pr_url),
		title = excluded.title,
		pitch = excluded.pitch,
		beats = case when p_beats is null then p.beats else excluded.beats end,
		evidence_url = coalesce(excluded.evidence_url, p.evidence_url),
		spent = coalesce(excluded.spent, p.spent),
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
		'id', id, 'repo', repo, 'branch', branch, 'pr_number', pr_number, 'manager', manager_slug,
		'title', title, 'decision', decision, 'standout', standout, 'note', note,
		'decided_at', decided_at, 'order_id', order_id) order by decided_at), '[]'::jsonb)
	into v
	from public.hq_pitches
	where user_id = d.user_id and decision in ('keep', 'drop') and acted_at is null;
	if p_mark then
		update public.hq_pitches set acted_at = now()
		where user_id = d.user_id and decision in ('keep', 'drop') and acted_at is null;
	end if;
	return v;
end $$;

-- The whole tree, for the computer: branches with their connections, and each
-- manager with its persona, pay, your recent votes and notes on its pitches (that is
-- how it learns), memos addressed to it, and pitches from connected branches.
-- With p_mark, returned memos are marked read.
drop function if exists public.hq_agent_company(text, boolean);
create or replace function public.hq_agent_company(p_token text, p_mark boolean default false)
returns jsonb
language plpgsql security definer set search_path = public as $$
declare
	d public.hq_devices;
	s public.hq_settings;
	v jsonb;
begin
	d := public.hq_device_for(p_token);
	if d.id is null then raise exception 'unknown device token' using errcode = '28000'; end if;
	select * into s from public.hq_settings where user_id = d.user_id;
	select jsonb_build_object(
		'shift_auto', coalesce(s.shift_auto, false),
		'night_at', coalesce(s.night_at, '23:30'::time),
		'share', coalesce(s.share, 50),
		'paused', coalesce(s.paused, false),
		'branches', coalesce((select jsonb_agg(jsonb_build_object(
				'id', b.id, 'slug', b.slug, 'name', b.name, 'description', b.description,
				'status', b.status, 'priority', b.priority, 'pay_share', b.pay_share,
				'connections', b.connections,
				'managers', coalesce((select jsonb_agg(jsonb_build_object(
						'id', a.id, 'slug', a.slug, 'name', a.name, 'title', a.title,
						'description', a.description, 'persona', a.persona, 'skill', a.skill,
						'status', a.status, 'pay_share', a.pay_share, 'pay_note', a.pay_note,
						'max_workers', a.max_workers,
						'verdicts', coalesce((select jsonb_agg(x order by x->>'decided_at' desc) from (
								select jsonb_build_object('title', p.title, 'decision', p.decision,
									'standout', p.standout, 'note', p.note, 'decided_at', p.decided_at) x
								from public.hq_pitches p
								where p.user_id = d.user_id and p.manager_slug = a.slug and p.decision <> 'pending'
								order by p.decided_at desc limit 12) z), '[]'::jsonb),
						'pending', (select count(*) from public.hq_pitches p
								where p.user_id = d.user_id and p.manager_slug = a.slug and p.decision = 'pending'),
						'memos', coalesce((select jsonb_agg(jsonb_build_object('id', m.id, 'from', m.from_slug,
									'body', m.body, 'at', m.created_at) order by m.created_at)
								from public.hq_memos m
								where m.user_id = d.user_id and m.read_at is null and m.from_slug <> a.slug
								  and m.to_slug in (a.slug, b.slug, 'all')), '[]'::jsonb)
					) order by a.created_at)
					from public.hq_agents a where a.parent_id = b.id and a.kind = 'manager'), '[]'::jsonb),
				'partner_pitches', coalesce((select jsonb_agg(y) from (
						select jsonb_build_object('manager', p.manager_slug, 'branch', pb.slug, 'title', p.title,
							'pitch', left(p.pitch, 600), 'decision', p.decision, 'at', p.created_at) y
						from public.hq_pitches p
						join public.hq_agents pm on pm.user_id = d.user_id and pm.slug = p.manager_slug
						join public.hq_agents pb on pb.id = pm.parent_id
						where p.user_id = d.user_id
						  and (pb.slug in (select c->>'to' from jsonb_array_elements(b.connections) c)
						       or b.slug in (select c->>'to' from jsonb_array_elements(pb.connections) c))
						order by p.created_at desc limit 6) z), '[]'::jsonb)
			) order by b.priority desc, b.created_at)
			from public.hq_agents b where b.user_id = d.user_id and b.kind = 'branch'), '[]'::jsonb)
	) into v;
	if p_mark then
		update public.hq_memos set read_at = now() where user_id = d.user_id and read_at is null;
	end if;
	return v;
end $$;

-- A manager posts a memo to another manager, a whole branch, or 'all'.
create or replace function public.hq_agent_memo(p_token text, p_from text, p_to text, p_body text)
returns uuid
language plpgsql security definer set search_path = public as $$
declare
	d public.hq_devices;
	v_id uuid;
begin
	d := public.hq_device_for(p_token);
	if d.id is null then raise exception 'unknown device token' using errcode = '28000'; end if;
	if coalesce(trim(p_body), '') = '' then raise exception 'empty memo'; end if;
	insert into public.hq_memos (user_id, from_slug, to_slug, body)
	values (d.user_id, p_from, p_to, left(p_body, 4000)) returning id into v_id;
	return v_id;
end $$;

-- A manager hires a worker: a child order already claimed by this computer, so you
-- see it under the manager on HQ and its progress/report flows through
-- hq_agent_report as usual. p_parent is the order it works for (null for a
-- manager's own shift order).
create or replace function public.hq_agent_delegate(
	p_token text, p_manager text, p_title text, p_instructions text default '',
	p_skill text default 'research', p_share numeric default null, p_parent uuid default null)
returns uuid
language plpgsql security definer set search_path = public as $$
declare
	d public.hq_devices;
	a public.hq_agents;
	v_id uuid;
begin
	d := public.hq_device_for(p_token);
	if d.id is null then raise exception 'unknown device token' using errcode = '28000'; end if;
	select * into a from public.hq_agents where user_id = d.user_id and slug = p_manager and kind = 'manager';
	if a.id is null then raise exception 'unknown manager %', p_manager; end if;
	if p_parent is not null and not exists (
		select 1 from public.hq_orders where id = p_parent and user_id = d.user_id) then
		raise exception 'unknown parent order';
	end if;
	insert into public.hq_orders (user_id, agent_id, parent_id, title, instructions, skill, share,
	                              status, device_id, claimed_at)
	values (d.user_id, a.id, p_parent, left(p_title, 200), coalesce(p_instructions, ''),
	        coalesce(p_skill, 'research'), p_share, 'claimed', d.id, now())
	returning id into v_id;
	return v_id;
end $$;

revoke all on function public.hq_agent_pitch(text, text, text, text, text, int, text, text, text, text, jsonb, numeric) from public;
revoke all on function public.hq_agent_decisions(text, boolean) from public;
revoke all on function public.hq_agent_company(text, boolean) from public;
revoke all on function public.hq_agent_memo(text, text, text, text) from public;
revoke all on function public.hq_agent_delegate(text, text, text, text, text, numeric, uuid) from public;
grant execute on function public.hq_agent_pitch(text, text, text, text, text, int, text, text, text, text, jsonb, numeric) to anon, authenticated;
grant execute on function public.hq_agent_decisions(text, boolean) to anon, authenticated;
grant execute on function public.hq_agent_company(text, boolean) to anon, authenticated;
grant execute on function public.hq_agent_memo(text, text, text, text) to anon, authenticated;
grant execute on function public.hq_agent_delegate(text, text, text, text, text, numeric, uuid) to anon, authenticated;
