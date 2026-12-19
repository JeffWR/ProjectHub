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
