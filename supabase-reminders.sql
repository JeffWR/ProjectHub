-- Reminders: title, due, repeat, channel, done, source
-- Requires supabase-hq.sql (hq_is_owner function) to already be applied.
-- DO NOT apply this file automatically; Jeff runs it in the Supabase SQL editor.

create table if not exists public.reminders (
    id            uuid        primary key default gen_random_uuid(),
    user_id       uuid        not null default auth.uid() references auth.users on delete cascade,
    title         text        not null,
    due           timestamptz not null,
    repeat        text        not null default 'none'  check (repeat  in ('none', 'daily', 'weekly')),
    channel       text        not null default 'app'   check (channel in ('app', 'email')),
    done          boolean     not null default false,
    source        text        not null default 'order' check (source  in ('task', 'deadline', 'training', 'order')),
    snoozed_until timestamptz,
    created_at    timestamptz not null default now()
);

create index if not exists reminders_user_due on public.reminders (user_id, due);

alter table public.reminders enable row level security;
drop policy if exists "reminders owner" on public.reminders;
create policy "reminders owner" on public.reminders for all to authenticated
    using ((select auth.uid()) = user_id and (select public.hq_is_owner()))
    with check ((select auth.uid()) = user_id and (select public.hq_is_owner()));

-- ── pg_cron schedule (commented out until Jeff enables it) ───────────────────
-- Enable pg_cron extension first:
--   create extension if not exists pg_cron;
--   grant usage on schema cron to postgres;
--
-- Then deploy the edge function (supabase functions deploy send-reminders) and
-- add RESEND_API_KEY to Supabase secrets, then uncomment and run:
--
-- select cron.schedule(
--     'send-reminders',
--     '*/15 * * * *',
--     $$
--     select net.http_post(
--         url     := 'https://mkxnmjpqlnxavbdgqxzv.supabase.co/functions/v1/send-reminders',
--         headers := jsonb_build_object(
--                        'Content-Type',  'application/json',
--                        'Authorization', 'Bearer <SUPABASE_SERVICE_ROLE_KEY>'
--                    ),
--         body    := '{}'::jsonb
--     ) as request_id;
--     $$
-- );
