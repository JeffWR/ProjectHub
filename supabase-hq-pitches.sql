-- HQ Pitch desk: agents pitch the work they built (one row per branch/PR);
-- you press Keep, Park or Drop in HQ, and agents read your verdicts back.
-- Run in the Supabase SQL editor AFTER supabase-hq.sql (needs hq_is_owner,
-- hq_device_for and hq_orders). Safe to run twice. Not applied automatically.

create table if not exists public.hq_pitches (
	id uuid primary key default gen_random_uuid(),
	user_id uuid not null default auth.uid() references auth.users on delete cascade,
	agent text not null default 'overnight-agent',  -- who built it
	repo text not null,                              -- e.g. JeffWR/ProjectHub
	branch text not null,                            -- e.g. claude/feature-x
	pr_number int,
	pr_url text,
	title text not null,
	pitch text not null default '',                  -- the 30-second case, plain text / light markdown
	evidence_url text,                               -- screenshots, demo page, test log
	decision text not null default 'pending'
		check (decision in ('pending', 'keep', 'park', 'drop')),
	note text not null default '',                   -- your reason, read by the agent
	decided_at timestamptz,
	acted_at timestamptz,                            -- set by the agent once it has acted on the decision
	order_id uuid references public.hq_orders on delete set null,  -- follow-up order made on Keep
	created_at timestamptz not null default now(),
	unique (user_id, repo, branch)
);

create index if not exists hq_pitches_user_decision on public.hq_pitches (user_id, decision, created_at desc);

alter table public.hq_pitches enable row level security;
drop policy if exists "hq_pitches owner" on public.hq_pitches;
create policy "hq_pitches owner" on public.hq_pitches for all to authenticated
	using ((select auth.uid()) = user_id and (select public.hq_is_owner()))
	with check ((select auth.uid()) = user_id and (select public.hq_is_owner()));

-- ── Agent side (device token, same as hq_agent_pull / hq_agent_report) ──────────

-- Post or refresh a pitch. Re-pitching the same branch updates the text and, if you
-- had parked it, puts it back in front of you.
create or replace function public.hq_agent_pitch(
	p_token text, p_repo text, p_branch text, p_title text,
	p_pitch text default '', p_pr_number int default null, p_pr_url text default null,
	p_evidence_url text default null, p_agent text default 'overnight-agent')
returns uuid
language plpgsql security definer set search_path = public as $$
declare
	d public.hq_devices;
	v_id uuid;
begin
	d := public.hq_device_for(p_token);
	if d.id is null then raise exception 'unknown device token' using errcode = '28000'; end if;
	insert into public.hq_pitches as p
		(user_id, agent, repo, branch, pr_number, pr_url, title, pitch, evidence_url)
	values (d.user_id, p_agent, p_repo, p_branch, p_pr_number, p_pr_url, p_title, p_pitch, p_evidence_url)
	on conflict (user_id, repo, branch) do update set
		agent = excluded.agent,
		pr_number = coalesce(excluded.pr_number, p.pr_number),
		pr_url = coalesce(excluded.pr_url, p.pr_url),
		title = excluded.title,
		pitch = excluded.pitch,
		evidence_url = coalesce(excluded.evidence_url, p.evidence_url),
		decision = case when p.decision = 'park' then 'pending' else p.decision end,
		decided_at = case when p.decision = 'park' then null else p.decided_at end
	returning id into v_id;
	return v_id;
end $$;

-- Your verdicts the agent hasn't acted on yet. With p_mark, they are marked acted.
create or replace function public.hq_agent_decisions(p_token text, p_mark boolean default false)
returns jsonb
language plpgsql security definer set search_path = public as $$
declare
	d public.hq_devices;
	v jsonb;
begin
	d := public.hq_device_for(p_token);
	if d.id is null then raise exception 'unknown device token' using errcode = '28000'; end if;
	select coalesce(jsonb_agg(jsonb_build_object(
		'id', id, 'repo', repo, 'branch', branch, 'pr_number', pr_number,
		'title', title, 'decision', decision, 'note', note, 'decided_at', decided_at,
		'order_id', order_id) order by decided_at), '[]'::jsonb)
	into v
	from public.hq_pitches
	where user_id = d.user_id and decision in ('keep', 'drop') and acted_at is null;
	if p_mark then
		update public.hq_pitches set acted_at = now()
		where user_id = d.user_id and decision in ('keep', 'drop') and acted_at is null;
	end if;
	return v;
end $$;

revoke all on function public.hq_agent_pitch(text, text, text, text, text, int, text, text, text) from public;
revoke all on function public.hq_agent_decisions(text, boolean) from public;
grant execute on function public.hq_agent_pitch(text, text, text, text, text, int, text, text, text) to anon, authenticated;
grant execute on function public.hq_agent_decisions(text, boolean) to anon, authenticated;
