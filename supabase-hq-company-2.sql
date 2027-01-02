-- HQ Company, round 2: full personas, standing workers, natural voices.
-- Run AFTER supabase-hq-company.sql. Safe to re-run.
--
--   * hq_agents.kind can now be 'worker': a standing role under a manager (Brick the
--     session reviewer under Kona...). Workers have a persona and a voice like managers.
--   * hq_agents.profile: the persona as fields (personality, style, role, tracks,
--     sources, opens, never). hq_agents.persona stays the same persona as prose, which
--     is what the Mac's manager shift reads.
--   * hq_agent_company also returns each manager's profile and standing workers.
--   * Voices: private storage bucket hq-voice caches spoken lines as mp3 (made by the
--     hq-voice edge function), and hq_voice_usage counts characters so HQ can show the
--     month's voice cost. Only the edge function (service role, on Supabase) writes them.

alter table public.hq_agents add column if not exists profile jsonb not null default '{}'::jsonb;

alter table public.hq_agents drop constraint if exists hq_agents_kind;
alter table public.hq_agents add constraint hq_agents_kind check (kind in ('branch', 'manager', 'worker'));

create table if not exists public.hq_voice_usage (
	id bigint generated always as identity primary key,
	user_id uuid not null references auth.users on delete cascade default auth.uid(),
	provider text not null,
	voice text,
	chars int not null,
	cached boolean not null default false,
	created_at timestamptz not null default now()
);
create index if not exists hq_voice_usage_user_time on public.hq_voice_usage (user_id, created_at desc);
alter table public.hq_voice_usage enable row level security;
drop policy if exists hq_voice_usage_owner on public.hq_voice_usage;
create policy hq_voice_usage_owner on public.hq_voice_usage
	for select using (user_id = auth.uid() and public.hq_is_owner());

insert into storage.buckets (id, name, public)
values ('hq-voice', 'hq-voice', false)
on conflict (id) do nothing;

create or replace function public.hq_agent_company(p_token text, p_mark boolean default false)
returns jsonb
language plpgsql security definer set search_path = public as $$
declare
	d public.hq_devices;
	s public.hq_settings;
	v jsonb;
begin
	d := public.hq_device_for(p_token);
	if d.id is null then raise exception 'unknown device token' using errcode = '28000'; end if;
	select * into s from public.hq_settings where user_id = d.user_id;
	select jsonb_build_object(
		'shift_auto', coalesce(s.shift_auto, false),
		'night_at', coalesce(s.night_at, '23:30'::time),
		'share', coalesce(s.share, 50),
		'paused', coalesce(s.paused, false),
		'branches', coalesce((select jsonb_agg(jsonb_build_object(
				'id', b.id, 'slug', b.slug, 'name', b.name, 'description', b.description,
				'status', b.status, 'priority', b.priority, 'pay_share', b.pay_share,
				'connections', b.connections,
				'managers', coalesce((select jsonb_agg(jsonb_build_object(
						'id', a.id, 'slug', a.slug, 'name', a.name, 'title', a.title,
						'description', a.description, 'persona', a.persona, 'skill', a.skill,
						'status', a.status, 'pay_share', a.pay_share, 'pay_note', a.pay_note,
						'max_workers', a.max_workers,
						'profile', a.profile,
						'workers', coalesce((select jsonb_agg(jsonb_build_object(
								'slug', w.slug, 'name', w.name, 'title', w.title, 'persona', w.persona,
								'skill', w.skill, 'status', w.status) order by w.created_at)
							from public.hq_agents w where w.parent_id = a.id and w.kind = 'worker'), '[]'::jsonb),
						'verdicts', coalesce((select jsonb_agg(x order by x->>'decided_at' desc) from (
								select jsonb_build_object('title', p.title, 'decision', p.decision,
									'standout', p.standout, 'note', p.note, 'decided_at', p.decided_at) x
								from public.hq_pitches p
								where p.user_id = d.user_id and p.manager_slug = a.slug and p.decision <> 'pending'
								order by p.decided_at desc limit 12) z), '[]'::jsonb),
						'pending', (select count(*) from public.hq_pitches p
								where p.user_id = d.user_id and p.manager_slug = a.slug and p.decision = 'pending'),
						'memos', coalesce((select jsonb_agg(jsonb_build_object('id', m.id, 'from', m.from_slug,
									'body', m.body, 'at', m.created_at) order by m.created_at)
								from public.hq_memos m
								where m.user_id = d.user_id and m.read_at is null and m.from_slug <> a.slug
								  and m.to_slug in (a.slug, b.slug, 'all')), '[]'::jsonb)
					) order by a.created_at)
					from public.hq_agents a where a.parent_id = b.id and a.kind = 'manager'), '[]'::jsonb),
				'partner_pitches', coalesce((select jsonb_agg(y) from (
						select jsonb_build_object('manager', p.manager_slug, 'branch', pb.slug, 'title', p.title,
							'pitch', left(p.pitch, 600), 'decision', p.decision, 'at', p.created_at) y
						from public.hq_pitches p
						join public.hq_agents pm on pm.user_id = d.user_id and pm.slug = p.manager_slug
						join public.hq_agents pb on pb.id = pm.parent_id
						where p.user_id = d.user_id
						  and (pb.slug in (select c->>'to' from jsonb_array_elements(b.connections) c)
						       or b.slug in (select c->>'to' from jsonb_array_elements(pb.connections) c))
						order by p.created_at desc limit 6) z), '[]'::jsonb)
			) order by b.priority desc, b.created_at)
			from public.hq_agents b where b.user_id = d.user_id and b.kind = 'branch'), '[]'::jsonb)
	) into v;
	if p_mark then
		update public.hq_memos set read_at = now() where user_id = d.user_id and read_at is null;
	end if;
	return v;
end $$;

revoke all on function public.hq_agent_company(text, boolean) from public;
grant execute on function public.hq_agent_company(text, boolean) to anon, authenticated;
