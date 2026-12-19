-- ProjectHub: open the site to other people, each seeing only their own data.
--
-- NOT APPLIED YET. Review, then run once in the Supabase SQL editor (or apply as a
-- migration). Safe to re-run: every step is idempotent. It changes policies,
-- constraints and grants only; it deletes no rows.
--
-- What it does
--   1. Every personal table: one clear policy per action, scoped to (select auth.uid()),
--      for signed-in users only. Fills the gaps found on 2026-12-18:
--        focus_sessions had no update/delete, pomodoro_sessions had no update.
--   2. profiles become read-only for users: they may no longer edit subscription_tier / stripe_customer_id
--      (today any user can PATCH their own row to subscription_tier = 'pro').
--   3. Account deletion works: tasks / profiles / focus_sessions now cascade when the
--      auth user is deleted (today the delete fails on the foreign key), plus a
--      delete_my_account() function the site calls from Settings.
--   4. handle_new_user (the sign-up trigger) gets a fixed search_path and can no
--      longer be called through the public API (Supabase security advisor warnings).
--   5. HQ stays invite-only. hq_owners becomes the HQ member list with a role
--      (admin | member); signed-in users can ask for access (hq_access_requests) and
--      an admin approves with hq_approve_access(). The hq_* data policies are unchanged:
--      they already require (auth.uid() = user_id and hq_is_owner()).

begin;

-- ── 1. Personal tables: owner-only, per action ───────────────────────────────
do $$
declare
	t text;
	p record;
begin
	foreach t in array array['tasks', 'pomodoro_sessions', 'focus_sessions']
	loop
		execute format('alter table public.%I enable row level security', t);
		-- drop the old hand-written policies whatever they were called
		for p in select policyname from pg_policies where schemaname = 'public' and tablename = t
		loop
			execute format('drop policy %I on public.%I', p.policyname, t);
		end loop;
		execute format('create policy "%s: read own" on public.%I for select to authenticated '
			'using ((select auth.uid()) = user_id)', t, t);
		execute format('create policy "%s: add own" on public.%I for insert to authenticated '
			'with check ((select auth.uid()) = user_id)', t, t);
		execute format('create policy "%s: edit own" on public.%I for update to authenticated '
			'using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id)', t, t);
		execute format('create policy "%s: delete own" on public.%I for delete to authenticated '
			'using ((select auth.uid()) = user_id)', t, t);
		execute format('create index if not exists %I on public.%I (user_id)', t || '_user_id_idx', t);
	end loop;
end $$;

-- ── 2. profiles ──────────────────────────────────────────────────────────────
drop policy if exists "Users can view own profile" on public.profiles;
drop policy if exists "Users can update own profile" on public.profiles;
drop policy if exists "profiles: read own" on public.profiles;
create policy "profiles: read own" on public.profiles for select to authenticated
	using ((select auth.uid()) = id);

-- Read-only for users. The row is made by the sign-up trigger; billing fields are
-- written only by the server (service role) once payments exist.
revoke insert, update, delete, truncate on public.profiles from authenticated;
revoke all on public.profiles from anon;

-- ── 3. Deleting an account removes its data ──────────────────────────────────
alter table public.tasks drop constraint if exists tasks_user_id_fkey;
alter table public.tasks add constraint tasks_user_id_fkey
	foreign key (user_id) references auth.users (id) on delete cascade;
alter table public.profiles drop constraint if exists profiles_id_fkey;
alter table public.profiles add constraint profiles_id_fkey
	foreign key (id) references auth.users (id) on delete cascade;
alter table public.focus_sessions drop constraint if exists focus_sessions_user_id_fkey;
alter table public.focus_sessions add constraint focus_sessions_user_id_fkey
	foreign key (user_id) references auth.users (id) on delete cascade;
alter table public.focus_sessions drop constraint if exists focus_sessions_task_id_fkey;
alter table public.focus_sessions add constraint focus_sessions_task_id_fkey
	foreign key (task_id) references public.tasks (id) on delete set null;

create or replace function public.delete_my_account()
returns void
language plpgsql security definer set search_path = '' as $$
declare uid uuid := auth.uid();
begin
	if uid is null then raise exception 'not signed in' using errcode = '28000'; end if;
	delete from auth.users where id = uid;   -- every user table cascades from here
end $$;
revoke all on function public.delete_my_account() from public, anon;
grant execute on function public.delete_my_account() to authenticated;

-- ── 4. Sign-up trigger hardening ─────────────────────────────────────────────
create or replace function public.handle_new_user()
returns trigger
language plpgsql security definer set search_path = '' as $$
begin
	insert into public.profiles (id, email) values (new.id, new.email)
	on conflict (id) do nothing;
	return new;
end $$;
revoke all on function public.handle_new_user() from public, anon, authenticated;

-- ── 5. HQ: invite-only, with access requests ─────────────────────────────────
alter table public.hq_owners add column if not exists role text not null default 'member';
alter table public.hq_owners drop constraint if exists hq_owners_role_check;
alter table public.hq_owners add constraint hq_owners_role_check check (role in ('admin', 'member'));
-- Everyone already in hq_owners today (only Jeff) becomes an admin.
update public.hq_owners set role = 'admin' where role = 'member'
	and not exists (select 1 from public.hq_owners where role = 'admin');

create or replace function public.hq_is_admin()
returns boolean
language sql stable security definer set search_path = '' as $$
	select exists (select 1 from public.hq_owners where user_id = auth.uid() and role = 'admin')
$$;
revoke all on function public.hq_is_admin() from public, anon;
grant execute on function public.hq_is_admin() to authenticated;

create table if not exists public.hq_access_requests (
	user_id uuid primary key default auth.uid() references auth.users on delete cascade,
	email text,
	note text check (note is null or char_length(note) <= 500),
	status text not null default 'pending' check (status in ('pending', 'approved', 'declined')),
	created_at timestamptz not null default now(),
	decided_at timestamptz
);
alter table public.hq_access_requests enable row level security;
drop policy if exists "hq_access_requests: read own or admin" on public.hq_access_requests;
drop policy if exists "hq_access_requests: ask" on public.hq_access_requests;
create policy "hq_access_requests: read own or admin" on public.hq_access_requests
	for select to authenticated
	using ((select auth.uid()) = user_id or (select public.hq_is_admin()));
-- A user can file one pending request for themselves; status changes go through
-- hq_approve_access / hq_decline_access only.
create policy "hq_access_requests: ask" on public.hq_access_requests
	for insert to authenticated
	with check ((select auth.uid()) = user_id and status = 'pending' and decided_at is null);
revoke update, delete on public.hq_access_requests from anon, authenticated;
revoke all on public.hq_access_requests from anon;

-- The email on a request is copied from auth.users, never trusted from the client.
create or replace function public.hq_request_fill_email()
returns trigger
language plpgsql security definer set search_path = '' as $$
begin
	new.email := (select email from auth.users where id = new.user_id);
	return new;
end $$;
revoke all on function public.hq_request_fill_email() from public, anon, authenticated;
drop trigger if exists hq_request_fill_email on public.hq_access_requests;
create trigger hq_request_fill_email before insert on public.hq_access_requests
	for each row execute function public.hq_request_fill_email();

create or replace function public.hq_approve_access(p_user uuid)
returns void
language plpgsql security definer set search_path = '' as $$
begin
	if not public.hq_is_admin() then raise exception 'admins only' using errcode = '42501'; end if;
	insert into public.hq_owners (user_id, role) values (p_user, 'member') on conflict (user_id) do nothing;
	update public.hq_access_requests set status = 'approved', decided_at = now() where user_id = p_user;
end $$;

create or replace function public.hq_decline_access(p_user uuid)
returns void
language plpgsql security definer set search_path = '' as $$
begin
	if not public.hq_is_admin() then raise exception 'admins only' using errcode = '42501'; end if;
	update public.hq_access_requests set status = 'declined', decided_at = now() where user_id = p_user;
end $$;

create or replace function public.hq_remove_member(p_user uuid)
returns void
language plpgsql security definer set search_path = '' as $$
begin
	if not public.hq_is_admin() then raise exception 'admins only' using errcode = '42501'; end if;
	if p_user = auth.uid() then raise exception 'you cannot remove yourself'; end if;
	delete from public.hq_owners where user_id = p_user and role = 'member';
end $$;

-- Admins see the member list (with emails) to manage it.
create or replace function public.hq_members()
returns table (user_id uuid, email text, role text, added_at timestamptz)
language sql stable security definer set search_path = '' as $$
	select o.user_id, u.email::text, o.role, o.added_at
	from public.hq_owners o join auth.users u on u.id = o.user_id
	where public.hq_is_admin()
	order by o.added_at
$$;

do $$
declare f text;
begin
	foreach f in array array['hq_approve_access(uuid)', 'hq_decline_access(uuid)',
	                         'hq_remove_member(uuid)', 'hq_members()']
	loop
		execute format('revoke all on function public.%s from public, anon', f);
		execute format('grant execute on function public.%s to authenticated', f);
	end loop;
end $$;

-- hq_is_owner keeps its job (gate for every hq_* policy); pin its search_path too.
create or replace function public.hq_is_owner()
returns boolean
language sql stable security definer set search_path = '' as $$
	select exists (select 1 from public.hq_owners where user_id = auth.uid())
$$;

commit;

-- After applying, in the Supabase dashboard (not SQL):
--   Authentication > Providers > Email: keep "Confirm email" ON.
--   Authentication > Attack Protection: turn on leaked-password protection.
--   Authentication > URL Configuration: add https://project-hubs.com/reset to Redirect URLs.
