-- ProjectHub Calendar: the foundation module every department writes into.
-- Plan: "Project Hub: Calendar and study cycle plan" (Phase 1, calendar core).
--
-- One table of time items (cal_items). Fixed events come in from Apple Calendar (the
-- Mac agent) and the Canvas calendar feed (calendar-sync edge function); departments
-- and agents add flexible blocks; agents propose changes that Jeff accepts or skips.
-- Nothing here asks Jeff to type data in.
--
-- Requires supabase-hq.sql (hq_owners, hq_is_owner, hq_devices, hq_device_for).
-- Apply once in the Supabase SQL editor. Safe to run twice. Do NOT apply automatically.
-- hq_events is left in place (the Today page falls back to it); its rows are copied in.

create extension if not exists pgcrypto;

-- ── TABLES ───────────────────────────────────────────────────────────────────

create table if not exists public.cal_items (
	id            uuid        primary key default gen_random_uuid(),
	user_id       uuid        not null default auth.uid() references auth.users on delete cascade,
	title         text        not null check (char_length(title) between 1 and 300),
	starts_at     timestamptz not null,
	ends_at       timestamptz not null,
	all_day       boolean     not null default false,
	kind          text        not null default 'event'
		check (kind in ('event', 'class', 'shift', 'deadline', 'block', 'milestone', 'training', 'review', 'focus_log')),
	-- fixed: from Apple Calendar or Canvas, agents never move it
	-- flexible: placed in free time, may be moved by the Coordinator
	-- locked: a flexible block Jeff placed by hand; stays put until he moves it
	flex          text        not null default 'fixed' check (flex in ('fixed', 'flexible', 'locked')),
	priority      int         not null default 3 check (priority between 1 and 5),
	status        text        not null default 'planned' check (status in ('planned', 'proposed', 'done', 'skipped')),
	department    text        not null default 'core' check (department ~ '^[a-z][a-z0-9_-]{1,31}$'),
	project_ref   text,                       -- a project or course key, e.g. 'STATS 120B'
	source        text        not null default 'hub' check (source in ('hub', 'apple', 'canvas', 'strava', 'agent', 'focus')),
	source_uid    text,                       -- the source's own id, so each sync updates instead of duplicating
	calendar_name text,                       -- the Apple calendar it came from (Courses, Study, Work, LIFE)
	location      text,
	notes         text,
	url           text,
	rrule         text,                       -- reserved; repeating events arrive already expanded
	task_id       uuid        references public.tasks on delete set null,
	proposed_by   text,                       -- agent slug for proposals, e.g. 'ironman-planner'
	replaces_id   uuid        references public.cal_items on delete cascade, -- a proposal that moves this item
	reason        text,                       -- one line shown with a proposal
	created_by    text        not null default 'jeff',
	created_at    timestamptz not null default now(),
	updated_at    timestamptz not null default now(),
	check (ends_at >= starts_at)
);

create unique index if not exists cal_items_source_uid
	on public.cal_items (user_id, source, source_uid) where source_uid is not null;
create index if not exists cal_items_user_range on public.cal_items (user_id, starts_at, ends_at);
create index if not exists cal_items_user_status on public.cal_items (user_id, status) where status = 'proposed';

-- Where fixed events come from. One row per provider per user.
create table if not exists public.cal_sources (
	id             uuid        primary key default gen_random_uuid(),
	user_id        uuid        not null default auth.uid() references auth.users on delete cascade,
	provider       text        not null check (provider in ('apple', 'canvas')),
	label          text        not null default '',
	-- Apple calendar name -> department / kind. Unlisted calendars: department 'core', kind 'event'.
	department_map jsonb       not null default '{}'::jsonb,
	kind_map       jsonb       not null default '{}'::jsonb,
	secret_id      uuid,                      -- vault secret holding the Canvas feed link (it carries a private token)
	last_synced_at timestamptz,
	last_error     text,
	item_count     int         not null default 0,
	created_at     timestamptz not null default now(),
	unique (user_id, provider)
);

-- Saved filters, e.g. "ICS 53 only" or "Exams and deadlines".
create table if not exists public.cal_lenses (
	id         uuid        primary key default gen_random_uuid(),
	user_id    uuid        not null default auth.uid() references auth.users on delete cascade,
	name       text        not null check (char_length(name) between 1 and 60),
	rules      jsonb       not null default '{}'::jsonb, -- { departments: [], kinds: [], refs: [], flex: [] }
	pinned     boolean     not null default true,
	position   int         not null default 0,
	created_at timestamptz not null default now()
);

-- Jeff's scheduling rules in plain terms, read by the Coordinator in Phase 3.
create table if not exists public.cal_rules (
	id         uuid        primary key default gen_random_uuid(),
	user_id    uuid        not null default auth.uid() references auth.users on delete cascade,
	kind       text        not null check (kind in ('window', 'keep_free', 'slot')),
	rule       jsonb       not null default '{}'::jsonb, -- e.g. {"what":"study","not_before":"08:00"}
	active     boolean     not null default true,
	created_at timestamptz not null default now()
);

-- ── ROW LEVEL SECURITY: owner only, HQ members only (same as supabase-hq.sql) ─
do $$
declare t text;
begin
	foreach t in array array['cal_items', 'cal_sources', 'cal_lenses', 'cal_rules'] loop
		execute format('alter table public.%I enable row level security', t);
		execute format('drop policy if exists "%s owner" on public.%I', t, t);
		execute format(
			'create policy "%s owner" on public.%I for all to authenticated '
			'using ((select auth.uid()) = user_id and (select public.hq_is_owner())) '
			'with check ((select auth.uid()) = user_id and (select public.hq_is_owner()))', t, t);
	end loop;
end $$;
-- cal_sources is written only by the functions below (the browser could otherwise point
-- secret_id at another vault secret). The page reads it through cal_source_status().
revoke insert, update, delete on public.cal_sources from anon, authenticated;

create or replace function public.cal_touch() returns trigger
language plpgsql set search_path = '' as $$
begin new.updated_at := now(); return new; end $$;
drop trigger if exists cal_items_touch on public.cal_items;
create trigger cal_items_touch before update on public.cal_items
	for each row execute function public.cal_touch();

-- ── INGEST (shared by the Mac agent and the Canvas sync; never called by the browser) ──
-- Upserts p_items for one user and provider, then removes that provider's items inside
-- [p_from, p_to) that the source no longer has (an event deleted in Apple Calendar).
-- Item shape: { uid, title, start, end, all_day?, calendar?, location?, notes?, url?,
--               kind?, department?, project_ref? }
create or replace function public.cal_ingest(
	p_user uuid, p_provider text, p_from timestamptz, p_to timestamptz, p_items jsonb)
returns jsonb
language plpgsql security definer set search_path = public as $$
declare
	src public.cal_sources;
	it jsonb;
	uids text[] := '{}';
	n_up int := 0;
	n_del int := 0;
	v_cal text;
	v_kind text;
	v_dept text;
begin
	if p_provider not in ('apple', 'canvas') then raise exception 'unknown provider %', p_provider; end if;
	if jsonb_typeof(coalesce(p_items, '[]'::jsonb)) <> 'array' then raise exception 'items must be an array'; end if;
	if jsonb_array_length(coalesce(p_items, '[]'::jsonb)) > 3000 then raise exception 'too many items'; end if;

	insert into public.cal_sources (user_id, provider, label, department_map, kind_map)
	values (p_user, p_provider,
		case p_provider when 'apple' then 'Apple Calendar' else 'Canvas' end,
		case p_provider when 'apple'
			then '{"Courses":"academics","Study":"academics","Work":"career"}'::jsonb else '{}'::jsonb end,
		case p_provider when 'apple'
			then '{"Courses":"class","Work":"shift"}'::jsonb else '{}'::jsonb end)
	on conflict (user_id, provider) do nothing;
	select * into src from public.cal_sources where user_id = p_user and provider = p_provider;

	for it in select * from jsonb_array_elements(coalesce(p_items, '[]'::jsonb)) loop
		continue when coalesce(it->>'uid', '') = '' or coalesce(btrim(it->>'title'), '') = ''
			or it->>'start' is null;
		v_cal := nullif(it->>'calendar', '');
		v_kind := coalesce(nullif(it->>'kind', ''), src.kind_map->>v_cal, 'event');
		if v_kind not in ('event', 'class', 'shift', 'deadline', 'milestone', 'training') then v_kind := 'event'; end if;
		v_dept := coalesce(nullif(it->>'department', ''), src.department_map->>v_cal,
			case p_provider when 'canvas' then 'academics' else 'core' end);
		if v_dept !~ '^[a-z][a-z0-9_-]{1,31}$' then v_dept := 'core'; end if;

		insert into public.cal_items as c (
			user_id, title, starts_at, ends_at, all_day, kind, flex, status, department, project_ref,
			source, source_uid, calendar_name, location, notes, url, created_by)
		values (
			p_user, left(btrim(it->>'title'), 300), (it->>'start')::timestamptz,
			greatest(coalesce((it->>'end')::timestamptz, (it->>'start')::timestamptz), (it->>'start')::timestamptz),
			coalesce((it->>'all_day')::boolean, false), v_kind, 'fixed', 'planned', v_dept,
			-- a class from Apple Calendar named "STATS 120B ..." gets its course code too,
			-- so course filters and the timeline match it with that course's Canvas deadlines
			coalesce(nullif(left(it->>'project_ref', 60), ''),
				case when v_dept = 'academics'
					then substring(upper(btrim(it->>'title')) from '^([A-Z&]+(?: [A-Z&]+)* [0-9]+[A-Z]*)') end),
			p_provider, left(it->>'uid', 300), left(v_cal, 120),
			nullif(left(it->>'location', 300), ''), nullif(left(it->>'notes', 4000), ''),
			case when it->>'url' ~ '^https://' then left(it->>'url', 1000) end, p_provider)
		on conflict (user_id, source, source_uid) where source_uid is not null do update set
			title = excluded.title, starts_at = excluded.starts_at, ends_at = excluded.ends_at,
			all_day = excluded.all_day, kind = excluded.kind, department = excluded.department,
			project_ref = excluded.project_ref, calendar_name = excluded.calendar_name,
			location = excluded.location, notes = excluded.notes, url = excluded.url;
		uids := uids || (it->>'uid');
		n_up := n_up + 1;
	end loop;

	delete from public.cal_items
	where user_id = p_user and source = p_provider and source_uid is not null
	  and starts_at >= p_from and starts_at < p_to
	  and not (source_uid = any (uids));
	get diagnostics n_del = row_count;

	update public.cal_sources set last_synced_at = now(), last_error = null,
		item_count = (select count(*) from public.cal_items where user_id = p_user and source = p_provider)
	where id = src.id;

	return jsonb_build_object('upserted', n_up, 'removed', n_del);
end $$;
revoke all on function public.cal_ingest(uuid, text, timestamptz, timestamptz, jsonb) from public, anon, authenticated;
grant execute on function public.cal_ingest(uuid, text, timestamptz, timestamptz, jsonb) to service_role;

-- The Mac agent (anon key + device token) sends Apple Calendar events for a window.
create or replace function public.cal_device_sync(
	p_token text, p_from timestamptz, p_to timestamptz, p_items jsonb)
returns jsonb
language plpgsql security definer set search_path = public as $$
declare d public.hq_devices;
begin
	d := public.hq_device_for(p_token);
	if d.id is null then raise exception 'unknown device token' using errcode = '28000'; end if;
	if p_to <= p_from or p_to - p_from > interval '400 days' then raise exception 'bad window'; end if;
	update public.hq_devices set last_seen = now() where id = d.id;
	return public.cal_ingest(d.user_id, 'apple', p_from, p_to, p_items);
end $$;
revoke all on function public.cal_device_sync(text, timestamptz, timestamptz, jsonb) from public;
grant execute on function public.cal_device_sync(text, timestamptz, timestamptz, jsonb) to anon, authenticated;

-- ── CANVAS FEED (pasted once; the link carries a private token, so it lives in Vault) ──
create or replace function public.cal_canvas_set(p_feed_url text)
returns void
language plpgsql security definer set search_path = '' as $$
declare
	v_url text := btrim(coalesce(p_feed_url, ''));
	v_secret uuid;
begin
	if auth.uid() is null or not public.hq_is_owner() then raise exception 'HQ members only' using errcode = '42501'; end if;
	if v_url !~ '^https://[a-z0-9.-]+/feeds/calendars/[A-Za-z0-9_.-]+\.ics$' then
		raise exception 'That does not look like a Canvas calendar feed link (Calendar > Calendar Feed).';
	end if;
	insert into public.cal_sources (user_id, provider, label) values (auth.uid(), 'canvas', 'Canvas')
	on conflict (user_id, provider) do nothing;
	select secret_id into v_secret from public.cal_sources where user_id = auth.uid() and provider = 'canvas';
	if v_secret is null then
		v_secret := vault.create_secret(v_url, 'canvas-feed:' || auth.uid() || ':' || gen_random_uuid(),
			'Canvas calendar feed (Calendar page)');
		update public.cal_sources set secret_id = v_secret, last_error = null
		where user_id = auth.uid() and provider = 'canvas';
	else
		perform vault.update_secret(v_secret, v_url);
		update public.cal_sources set last_error = null where user_id = auth.uid() and provider = 'canvas';
	end if;
end $$;
revoke all on function public.cal_canvas_set(text) from public, anon;
grant execute on function public.cal_canvas_set(text) to authenticated;

create or replace function public.cal_canvas_remove()
returns void
language plpgsql security definer set search_path = '' as $$
declare v_secret uuid;
begin
	if auth.uid() is null or not public.hq_is_owner() then raise exception 'HQ members only' using errcode = '42501'; end if;
	select secret_id into v_secret from public.cal_sources where user_id = auth.uid() and provider = 'canvas';
	if v_secret is not null then delete from vault.secrets where id = v_secret; end if;
	update public.cal_sources set secret_id = null where user_id = auth.uid() and provider = 'canvas';
end $$;
revoke all on function public.cal_canvas_remove() from public, anon;
grant execute on function public.cal_canvas_remove() to authenticated;

-- Service role only: the feed links to sync (one user, or everyone with a feed).
create or replace function public.cal_canvas_feeds(p_user uuid default null)
returns table (user_id uuid, feed_url text)
language sql stable security definer set search_path = '' as $$
	select s.user_id, d.decrypted_secret
	from public.cal_sources s join vault.decrypted_secrets d on d.id = s.secret_id
	where s.provider = 'canvas' and (p_user is null or s.user_id = p_user)
$$;
revoke all on function public.cal_canvas_feeds(uuid) from public, anon, authenticated;
grant execute on function public.cal_canvas_feeds(uuid) to service_role;

-- Service role only: record a failed sync so the page can say what went wrong.
create or replace function public.cal_source_error(p_user uuid, p_provider text, p_error text)
returns void
language sql security definer set search_path = '' as $$
	update public.cal_sources set last_error = left(p_error, 300), last_synced_at = now()
	where user_id = p_user and provider = p_provider
$$;
revoke all on function public.cal_source_error(uuid, text, text) from public, anon, authenticated;
grant execute on function public.cal_source_error(uuid, text, text) to service_role;

-- What the Calendar page shows about its sources (never the feed link).
create or replace function public.cal_source_status()
returns table (provider text, label text, has_feed boolean, last_synced_at timestamptz,
	last_error text, item_count int, department_map jsonb)
language sql stable security definer set search_path = '' as $$
	select s.provider, s.label, s.secret_id is not null, s.last_synced_at, s.last_error,
		s.item_count, s.department_map
	from public.cal_sources s
	where s.user_id = auth.uid() and public.hq_is_owner()
	order by s.provider
$$;
revoke all on function public.cal_source_status() from public, anon;
grant execute on function public.cal_source_status() to authenticated;

-- ── PROPOSALS: an agent suggests, Jeff accepts or skips ─────────────────────
-- Accept: a new block becomes planned; a move copies its time onto the original
-- item and the proposal goes away. Skip: the proposal is kept as skipped (agents learn).
create or replace function public.cal_proposal_decide(p_id uuid, p_accept boolean)
returns void
language plpgsql security invoker set search_path = '' as $$
declare p public.cal_items;
begin
	select * into p from public.cal_items where id = p_id and status = 'proposed';
	if p.id is null then raise exception 'no such proposal'; end if;
	if not p_accept then
		update public.cal_items set status = 'skipped' where id = p.id;
	elsif p.replaces_id is null then
		update public.cal_items set status = 'planned' where id = p.id;
	else
		update public.cal_items set starts_at = p.starts_at, ends_at = p.ends_at
		where id = p.replaces_id and flex <> 'fixed';
		if not found then raise exception 'that item is fixed or gone; nothing moved'; end if;
		delete from public.cal_items where id = p.id;
	end if;
end $$;
revoke all on function public.cal_proposal_decide(uuid, boolean) from public, anon;
grant execute on function public.cal_proposal_decide(uuid, boolean) to authenticated;

-- ── CARRY OVER hq_events (the Today page's old table) ─────────────────────────
do $$
begin
	if to_regclass('public.hq_events') is not null then
		insert into public.cal_items (user_id, title, starts_at, ends_at, kind, flex, department, source, source_uid, created_by)
		select e.user_id, e.title, e.start, greatest(e."end", e.start),
			case e.kind when 'class' then 'class' when 'training' then 'training'
				when 'work' then 'shift' when 'study' then 'block' else 'event' end,
			case when e.kind = 'study' then 'locked' else 'fixed' end,
			case e.kind when 'class' then 'academics' when 'study' then 'academics'
				when 'training' then 'ironman' else 'core' end,
			'hub', 'hq_events:' || e.id, coalesce(e.source, 'jeff')
		from public.hq_events e
		on conflict (user_id, source, source_uid) where source_uid is not null do nothing;
	end if;
end $$;
