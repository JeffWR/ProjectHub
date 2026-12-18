-- /today page: Jeff's daily time-block schedule.
-- Run in Supabase SQL editor after supabase-hq.sql.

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
  using ((select auth.uid()) = user_id)
  with check ((select auth.uid()) = user_id);
