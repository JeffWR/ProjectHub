-- ProjectHub Training: Ironman prep tracker.
-- Stores Strava activities, a weekly training plan, and race/athlete settings.
--
-- Apply this file once in the Supabase SQL editor. Do NOT apply automatically.
-- After applying, trigger the Strava sync Edge Function (see supabase/functions/strava-sync/).

create extension if not exists pgcrypto;

-- ── TABLES ───────────────────────────────────────────────────────────────────

create table if not exists public.training_activities (
    id          uuid        primary key default gen_random_uuid(),
    user_id     uuid        not null default auth.uid() references auth.users on delete cascade,
    strava_id   bigint      unique,                       -- null for manual entries
    sport       text        not null check (sport in ('swim', 'bike', 'run', 'strength', 'other')),
    name        text        not null default '',
    start       timestamptz not null,
    moving_time_s int       not null default 0,
    distance_m  numeric     not null default 0,
    elevation_m numeric     not null default 0,
    avg_hr      numeric,
    avg_power   numeric,
    tss_est     numeric,                                  -- populated by edge fn or computed on upsert
    created_at  timestamptz not null default now()
);

create table if not exists public.training_plan (
    id              uuid    primary key default gen_random_uuid(),
    user_id         uuid    not null default auth.uid() references auth.users on delete cascade,
    date            date    not null,
    sport           text    not null check (sport in ('swim', 'bike', 'run', 'strength', 'other')),
    title           text    not null default '',
    target_minutes  int     not null default 0,
    target_tss      numeric not null default 0,
    notes           text    not null default '',
    done            boolean not null default false,
    created_at      timestamptz not null default now()
);

create table if not exists public.training_settings (
    user_id          uuid    primary key default auth.uid() references auth.users on delete cascade,
    race_name        text    not null default 'Ironman',
    race_date        date,
    ftp              int     not null default 200,         -- functional threshold power (watts)
    threshold_pace   text    not null default '4:30',      -- run threshold pace min:ss /km
    css_pace         text    not null default '1:35',      -- swim CSS min:ss /100m
    max_hr           int     not null default 185,
    updated_at       timestamptz not null default now()
);

-- Race goals shown under the countdown, target first:
-- [{"label": "Goal", "time": "sub 5:00", "bike": "21.7 mph", "run": "7.9 mph", "swim": "1:42/100yd"}]
alter table public.training_settings add column if not exists goals jsonb;

-- Strava OAuth tokens — written by the edge function, never exposed to the client.
create table if not exists public.strava_tokens (
    user_id       uuid    primary key default auth.uid() references auth.users on delete cascade,
    athlete_id    bigint,
    access_token  text,
    refresh_token text,
    expires_at    timestamptz,
    scope         text,
    updated_at    timestamptz not null default now()
);

create index if not exists training_activities_user_start
    on public.training_activities (user_id, start desc);
create index if not exists training_plan_user_date
    on public.training_plan (user_id, date);

-- ── ROW LEVEL SECURITY: each signed-in user sees only their own rows ─────────
-- strava_tokens: RLS on and NO policies, so only the edge function (service role)
-- can read or write tokens. The browser never sees them.
alter table public.strava_tokens enable row level security;
drop policy if exists "strava_tokens owner" on public.strava_tokens;

do $$
declare t text;
begin
    foreach t in array array[
        'training_activities', 'training_plan', 'training_settings'
    ]
    loop
        execute format('alter table public.%I enable row level security', t);
        execute format('drop policy if exists "%s owner" on public.%I', t, t);
        execute format(
            'create policy "%s owner" on public.%I for all to authenticated '
            'using ((select auth.uid()) = user_id) '
            'with check ((select auth.uid()) = user_id)', t, t);
    end loop;
end $$;
