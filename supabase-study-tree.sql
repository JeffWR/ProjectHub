-- ProjectHub Study map: one row per node of the course > topic > subtopic tree that the
-- /study page draws, with the research notes for that node in `content` (what it solves,
-- video, visual, reading, explanation, check questions, exam-style problems, traps).
--
-- Filled by scripts/vault-to-tree.mjs from the Obsidian vault (it writes an upsert to
-- paste here or run with psql). The page only reads it. Notes stay in this private,
-- owner-only table, not in the public repo.
--
-- Apply once in the Supabase SQL editor, after supabase-hq.sql (uses hq_is_owner()).
-- Safe to re-run. Do NOT apply automatically.

create extension if not exists pgcrypto;

create table if not exists public.study_tree_nodes (
	id          uuid primary key default gen_random_uuid(),
	user_id     uuid not null default auth.uid() references auth.users on delete cascade,
	node_key    text not null,                         -- "stats-120b/interval-estimation/cis-for-means"
	parent_key  text,                                  -- null for a course
	course      text not null,
	kind        text not null check (kind in ('course', 'topic', 'subtopic')),
	title       text not null,
	position    int  not null default 0,
	content     jsonb not null default '{}'::jsonb,
	source      text,                                  -- 'vault' when the import script wrote it
	updated_at  timestamptz not null default now(),
	unique (user_id, node_key)
);
create index if not exists study_tree_nodes_parent on public.study_tree_nodes (user_id, parent_key, position);

-- same gate as every hq_* and study_* table
alter table public.study_tree_nodes enable row level security;
drop policy if exists "study_tree_nodes owner" on public.study_tree_nodes;
create policy "study_tree_nodes owner" on public.study_tree_nodes for all to authenticated
	using ((select auth.uid()) = user_id and (select public.hq_is_owner()))
	with check ((select auth.uid()) = user_id and (select public.hq_is_owner()));
