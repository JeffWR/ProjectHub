-- ProjectHub HQ: the agent command center.
-- You (the CEO) write orders, rules and budget on the website; your computer's
-- overnight-agent pulls them, does the work, and posts reports back.
--
-- The computer never gets a Supabase password or service key. It holds a device
-- token (made on the HQ page, shown once) and may only call the hq_agent_* functions
-- below, which check that token's hash and touch only the owner's rows.

create extension if not exists pgcrypto;

-- ── TABLES ───────────────────────────────────────────────────────────────────
create table if not exists public.hq_agents (
	id uuid primary key default gen_random_uuid(),
	user_id uuid not null default auth.uid() references auth.users on delete cascade,
	name text not null,
	skill text not null default 'research',     -- overnight-agent skill folder it runs
	area text,                                  -- Ironman, Study, Marketing, Projects...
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
	priority int not null default 2 check (priority between 1 and 3),   -- 1 = high
	share numeric,                              -- % of a 5-hour window; null = settings default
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
	agent_id uuid references public.hq_agents on delete cascade,  -- null = every agent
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
	paused boolean not null default false,      -- kill switch: computers take no new orders
	share numeric not null default 50,          -- default % of a 5-hour window per run
	ceiling numeric not null default 95,        -- never push the window above this %
	night_at time not null default '23:30',     -- when "tonight" orders start (your time zone)
	tz text not null default 'America/Los_Angeles',
	updated_at timestamptz not null default now()
);

create table if not exists public.hq_devices (
	id uuid primary key default gen_random_uuid(),
	user_id uuid not null default auth.uid() references auth.users on delete cascade,
	name text not null,
	token_hash text not null unique,            -- sha256 hex of the token; the token itself is never stored
	last_seen timestamptz,
	status jsonb not null default '{}'::jsonb,  -- running, window %, version... (from the computer)
	created_at timestamptz not null default now()
);

create index if not exists hq_orders_user_status on public.hq_orders (user_id, status, run_after);
create index if not exists hq_reports_user_created on public.hq_reports (user_id, created_at desc);

-- ── ROW LEVEL SECURITY: each signed-in user sees only their own rows ─────────
do $$
declare t text;
begin
	foreach t in array array['hq_agents', 'hq_orders', 'hq_rules', 'hq_reports', 'hq_settings', 'hq_devices']
	loop
		execute format('alter table public.%I enable row level security', t);
		execute format('drop policy if exists "%s owner" on public.%I', t, t);
		execute format(
			'create policy "%s owner" on public.%I for all to authenticated '
			'using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id)', t, t);
	end loop;
end $$;

-- ── FUNCTIONS THE COMPUTER CALLS (anon key + device token) ──────────────────
create or replace function public.hq_device_for(p_token text)
returns public.hq_devices
language sql stable security definer set search_path = public, extensions as $$
	select * from public.hq_devices where token_hash = encode(digest(p_token, 'sha256'), 'hex')
$$;
revoke all on function public.hq_device_for(text) from public, anon, authenticated;

-- Heartbeat + pull: claims due orders (unless paused or something is already running)
-- and returns them with the rules and budget the agent must follow.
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

-- Status updates and the finishing report for one order.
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

-- ── PRIVATE TO YOU: only accounts listed in hq_owners can use HQ ──────────────
-- The site is public and anyone can sign up; without this a stranger would get an
-- (empty) HQ of their own. With it, HQ tables refuse every account not listed here.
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

do $$
declare t text;
begin
	foreach t in array array['hq_agents', 'hq_orders', 'hq_rules', 'hq_reports', 'hq_settings', 'hq_devices']
	loop
		execute format('drop policy if exists "%s owner" on public.%I', t, t);
		execute format(
			'create policy "%s owner" on public.%I for all to authenticated '
			'using ((select auth.uid()) = user_id and (select public.hq_is_owner())) '
			'with check ((select auth.uid()) = user_id and (select public.hq_is_owner()))', t, t);
	end loop;
end $$;

-- Add yourself once (Supabase SQL editor):
--   insert into public.hq_owners (user_id) select id from auth.users where email = '<your email>';
