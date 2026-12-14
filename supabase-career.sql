-- ProjectHub Career: job pipeline, resume library, and contacts.
-- Owner-only RLS: every row is locked to auth.uid() = user_id.
-- Apply with: psql $DATABASE_URL < supabase-career.sql
-- Do NOT apply automatically — Jeff reviews and runs this manually.

-- ── TABLES ───────────────────────────────────────────────────────────────────

create table if not exists public.career_jobs (
	id uuid primary key default gen_random_uuid(),
	user_id uuid not null default auth.uid() references auth.users on delete cascade,
	company text not null,
	role text not null,
	url text,
	location text,
	stage text not null default 'saved'
		check (stage in ('saved', 'applied', 'interview', 'offer', 'rejected')),
	applied_on date,
	next_step text,
	next_step_on date,
	notes text not null default '',
	salary text,
	created_at timestamptz not null default now(),
	updated_at timestamptz not null default now()
);

create table if not exists public.career_resumes (
	id uuid primary key default gen_random_uuid(),
	user_id uuid not null default auth.uid() references auth.users on delete cascade,
	name text not null,
	body_md text not null default '',
	is_base boolean not null default false,
	created_at timestamptz not null default now(),
	updated_at timestamptz not null default now()
);

create table if not exists public.career_contacts (
	id uuid primary key default gen_random_uuid(),
	user_id uuid not null default auth.uid() references auth.users on delete cascade,
	name text not null,
	company text,
	role text,
	email text,
	last_contact date,
	next_followup date,
	notes text not null default '',
	created_at timestamptz not null default now(),
	updated_at timestamptz not null default now()
);

-- ── ROW LEVEL SECURITY ───────────────────────────────────────────────────────

alter table public.career_jobs enable row level security;
alter table public.career_resumes enable row level security;
alter table public.career_contacts enable row level security;

-- career_jobs: owner only
create policy "career_jobs owner select" on public.career_jobs
	for select using (auth.uid() = user_id);
create policy "career_jobs owner insert" on public.career_jobs
	for insert with check (auth.uid() = user_id);
create policy "career_jobs owner update" on public.career_jobs
	for update using (auth.uid() = user_id) with check (auth.uid() = user_id);
create policy "career_jobs owner delete" on public.career_jobs
	for delete using (auth.uid() = user_id);

-- career_resumes: owner only
create policy "career_resumes owner select" on public.career_resumes
	for select using (auth.uid() = user_id);
create policy "career_resumes owner insert" on public.career_resumes
	for insert with check (auth.uid() = user_id);
create policy "career_resumes owner update" on public.career_resumes
	for update using (auth.uid() = user_id) with check (auth.uid() = user_id);
create policy "career_resumes owner delete" on public.career_resumes
	for delete using (auth.uid() = user_id);

-- career_contacts: owner only
create policy "career_contacts owner select" on public.career_contacts
	for select using (auth.uid() = user_id);
create policy "career_contacts owner insert" on public.career_contacts
	for insert with check (auth.uid() = user_id);
create policy "career_contacts owner update" on public.career_contacts
	for update using (auth.uid() = user_id) with check (auth.uid() = user_id);
create policy "career_contacts owner delete" on public.career_contacts
	for delete using (auth.uid() = user_id);

-- ── HELPERS ──────────────────────────────────────────────────────────────────

-- Auto-update updated_at on any change
create or replace function public.set_updated_at()
returns trigger language plpgsql as $$
begin new.updated_at = now(); return new; end $$;

create trigger career_jobs_updated_at before update on public.career_jobs
	for each row execute function public.set_updated_at();
create trigger career_resumes_updated_at before update on public.career_resumes
	for each row execute function public.set_updated_at();
create trigger career_contacts_updated_at before update on public.career_contacts
	for each row execute function public.set_updated_at();
