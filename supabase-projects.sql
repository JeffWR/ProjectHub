-- ProjectHub Projects: Jeff's personal and business projects and research notes.
-- Requires supabase-hq.sql to have been applied first (uses hq_is_owner()).
-- DO NOT apply this file automatically — run it manually in the Supabase SQL editor.

-- ── TABLES ───────────────────────────────────────────────────────────────────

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

-- Link orders to a project (optional backref)
alter table public.hq_orders add column if not exists project_id uuid references public.projects on delete set null;

create index if not exists projects_user_area on public.projects (user_id, area);
create index if not exists research_notes_user_project on public.research_notes (user_id, project_id);
create index if not exists research_notes_user_created on public.research_notes (user_id, created_at desc);
create index if not exists hq_orders_project on public.hq_orders (project_id);

-- ── ROW LEVEL SECURITY ───────────────────────────────────────────────────────
-- Owner-only: same pattern as supabase-hq.sql using hq_is_owner().
-- Running this twice will error on duplicate policy names (same as hq); drop first if re-running.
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

-- Add yourself to hq_owners if you haven't already (once, in SQL editor):
--   insert into public.hq_owners (user_id) select id from auth.users where email = '<your email>'
--   on conflict do nothing;
