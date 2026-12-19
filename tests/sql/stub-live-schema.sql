
create schema auth;
create table auth.users (id uuid primary key default gen_random_uuid(), email text);
create function auth.uid() returns uuid language sql stable as $$ select nullif(current_setting('request.jwt.claim.sub', true), '')::uuid $$;
grant usage on schema auth to anon, authenticated; grant execute on function auth.uid() to anon, authenticated;
create schema extensions; create extension pgcrypto schema extensions;
grant usage on schema public to anon, authenticated;
alter default privileges in schema public grant all on tables to anon, authenticated;
-- live tables as of 2026-12-18
create table public.profiles (id uuid primary key references auth.users(id), email text, subscription_tier text default 'free', stripe_customer_id text, created_at timestamptz default now());
alter table profiles enable row level security;
create policy "Users can view own profile" on profiles for select using (auth.uid() = id);
create policy "Users can update own profile" on profiles for update using (auth.uid() = id);
create table public.tasks (id uuid primary key default gen_random_uuid(), user_id uuid not null references auth.users(id), title text not null, status text default 'todo', priority text, is_hero boolean, created_at timestamptz default now(), description text, est_time int, time_spent numeric, completed_at timestamptz, position int);
alter table tasks enable row level security;
create policy "Users can view own tasks" on tasks for select using (auth.uid() = user_id);
create policy "Users can insert own tasks" on tasks for insert with check (auth.uid() = user_id);
create table public.focus_sessions (id uuid primary key default gen_random_uuid(), user_id uuid references auth.users(id), duration_minutes int, task_id uuid references tasks(id), completed_at timestamptz);
alter table focus_sessions enable row level security;
create policy "Users can view own sessions" on focus_sessions for select using (auth.uid() = user_id);
create table public.pomodoro_sessions (id uuid primary key default gen_random_uuid(), user_id uuid references auth.users(id) on delete cascade, task_id uuid references tasks(id) on delete set null, task_title text, duration int, date timestamptz, started_at timestamptz, created_at timestamptz default now());
alter table pomodoro_sessions enable row level security;
create function public.handle_new_user() returns trigger language plpgsql security definer as $$ begin insert into public.profiles (id, email) values (new.id, new.email); return new; end; $$;
create trigger on_auth_user_created after insert on auth.users for each row execute function public.handle_new_user();

-- Supabase Storage (only the buckets table, for supabase-hq-company-2.sql)
create schema if not exists storage;
create table if not exists storage.buckets (id text primary key, name text not null, public boolean default false);
