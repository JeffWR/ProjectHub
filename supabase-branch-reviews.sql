-- hq_branch_reviews: Jeff's keep/drop/later verdicts on overnight/* branches.
-- Agents can query this table to know which branches have been reviewed.
-- Run in the Supabase SQL editor (do NOT apply automatically).

create table if not exists public.hq_branch_reviews (
    id uuid primary key default gen_random_uuid(),
    user_id uuid not null default auth.uid() references auth.users on delete cascade,
    repo text not null,       -- e.g. JeffWR/ProjectHub
    branch text not null,     -- e.g. overnight/branch-review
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
