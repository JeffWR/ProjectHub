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
