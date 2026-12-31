-- ProjectHub year calendar: landmarks, plans and wins, one row each (the /calendar page).
--
-- Apply this file once in the Supabase SQL editor. Do NOT apply automatically.
-- Safe to run twice. It adds one table and changes nothing that exists.
-- Personal dates don't belong in this file: the repository is public.

create extension if not exists pgcrypto;

create table if not exists public.year_items (
    id          uuid        primary key default gen_random_uuid(),
    user_id     uuid        not null default auth.uid() references auth.users on delete cascade,
    kind        text        not null check (kind in ('landmark', 'plan', 'win')),
    day         date        not null,
    end_day     date,                                   -- last day, for something that runs several days
    area        text        not null default 'life' check (area ~ '^[a-z][a-z0-9_-]{0,31}$'),
    title       text        not null check (length(btrim(title)) between 1 and 200),
    detail      text        not null default '' check (length(detail) <= 100),  -- a time, or a win's result
    note        text        not null default '' check (length(note) <= 1000),
    done        boolean     not null default false,
    created_at  timestamptz not null default now(),
    check (end_day is null or (end_day >= day and end_day <= day + 366))
);

create index if not exists year_items_user_day on public.year_items (user_id, day);

-- ── ROW LEVEL SECURITY: each signed-in user sees and changes only their own rows ──
alter table public.year_items enable row level security;
drop policy if exists "year_items owner" on public.year_items;
create policy "year_items owner" on public.year_items
    for all to authenticated
    using ((select auth.uid()) = user_id)
    with check ((select auth.uid()) = user_id);

revoke all on public.year_items from anon;
grant select, insert, update, delete on public.year_items to authenticated;
