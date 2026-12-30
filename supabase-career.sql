-- ProjectHub Career: internship application log (the career branch of the hub tree).
-- One row per role: where it is, how far it got, and when to follow up.
-- The /career page fills in the plan doc's 40 roles by itself on first load, and its
-- Morning applications list is built from these rows each day (deadlines and new postings first).
--
-- Apply this file once in the Supabase SQL editor. Do NOT apply automatically.
-- Safe to run twice.

create extension if not exists pgcrypto;

create table if not exists public.career_applications (
    id          uuid        primary key default gen_random_uuid(),
    user_id     uuid        not null default auth.uid() references auth.users on delete cascade,
    -- where the row came from: the plan doc, the Simplify job-search script, or typed in
    source      text        not null default 'manual' check (source in ('plan', 'simplify', 'manual')),
    source_key  text,                                   -- stable id for plan/script rows, so re-runs add nothing twice
    position    int         not null default 0,         -- the plan doc's order
    company     text        not null check (length(btrim(company)) between 1 and 120),
    role        text        not null default '' check (length(role) <= 200),
    url         text        check (url is null or (url ~* '^https?://' and length(url) <= 2000)),
    location    text        not null default '' check (length(location) <= 200),
    category    text        not null default '' check (length(category) <= 80),
    status      text        not null default 'to_apply'
                            check (status in ('to_apply', 'applied', 'oa', 'interview', 'offer', 'rejected', 'skipped')),
    applied_on  date,
    follow_up   date,
    referral    text        not null default '' check (length(referral) <= 300),  -- who referred or was asked
    cpt_note    text        not null default '' check (length(cpt_note) <= 500),  -- sponsorship / CPT terms
    fit         text        not null default '' check (length(fit) <= 500),       -- why this role suits Jeff
    talking_points text[]   not null default '{}' check (cardinality(talking_points) <= 6), -- what to mention
    closes_on   date,                                   -- deadline, when the posting gives one: puts it first
    created_at  timestamptz not null default now(),
    updated_at  timestamptz not null default now(),
    unique (user_id, source_key)
);

create index if not exists career_applications_user_status
    on public.career_applications (user_id, status);

create or replace function public.career_touch()
returns trigger language plpgsql set search_path = '' as $$
begin
    new.updated_at := now();
    return new;
end $$;

drop trigger if exists career_applications_touch on public.career_applications;
create trigger career_applications_touch
    before update on public.career_applications
    for each row execute function public.career_touch();

-- ── ROW LEVEL SECURITY: each signed-in user sees and changes only their own rows ──
alter table public.career_applications enable row level security;
drop policy if exists "career_applications owner" on public.career_applications;
create policy "career_applications owner" on public.career_applications
    for all to authenticated
    using ((select auth.uid()) = user_id)
    with check ((select auth.uid()) = user_id);

revoke all on public.career_applications from anon;
grant select, insert, update, delete on public.career_applications to authenticated;
