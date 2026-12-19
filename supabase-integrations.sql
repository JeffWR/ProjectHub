-- ProjectHub Integrations: app keys (Strava now; Garmin, calendar later) entered once
-- in HQ > Integrations by an HQ admin, instead of in the Supabase dashboard.
--
-- Security
--   * The client secret is stored encrypted in Supabase Vault. No table or function
--     ever returns it to the browser: integration_set is write-only, and only
--     integration_credentials (service role = edge functions) can read it back.
--   * public.integrations has RLS on and no policies, and no grants for anon or
--     authenticated, so the browser can't read it directly either.
--   * Every browser-callable function checks hq_is_admin().
-- Safe to run twice.

alter table public.strava_tokens add column if not exists athlete_name text;

create table if not exists public.integrations (
	provider text primary key check (provider ~ '^[a-z0-9_-]{2,32}$'),
	client_id text not null check (char_length(client_id) between 1 and 200),
	secret_id uuid,                 -- vault.secrets id of the client secret
	updated_by uuid references auth.users on delete set null,
	updated_at timestamptz not null default now()
);
alter table public.integrations enable row level security;
revoke all on public.integrations from anon, authenticated;

-- Admin: save or replace keys. Pass p_client_secret null/'' to keep the stored one.
create or replace function public.integration_set(p_provider text, p_client_id text, p_client_secret text default null)
returns void
language plpgsql security definer set search_path = '' as $$
declare
	v_secret_id uuid;
begin
	if not public.hq_is_admin() then raise exception 'admins only' using errcode = '42501'; end if;
	if p_client_id is null or btrim(p_client_id) = '' then raise exception 'Client ID is required'; end if;
	select secret_id into v_secret_id from public.integrations where provider = p_provider;
	if coalesce(btrim(p_client_secret), '') <> '' then
		if v_secret_id is null then
			v_secret_id := vault.create_secret(btrim(p_client_secret), 'integration:' || p_provider || ':' || gen_random_uuid(),
				'Client secret for ' || p_provider || ' (HQ > Integrations)');
		else
			perform vault.update_secret(v_secret_id, btrim(p_client_secret));
		end if;
	elsif v_secret_id is null then
		raise exception 'Client Secret is required';
	end if;
	insert into public.integrations as i (provider, client_id, secret_id, updated_by, updated_at)
	values (p_provider, btrim(p_client_id), v_secret_id, auth.uid(), now())
	on conflict (provider) do update set
		client_id = excluded.client_id, secret_id = excluded.secret_id,
		updated_by = excluded.updated_by, updated_at = now();
end $$;

-- Admin: what is set up (never the secret).
create or replace function public.integration_status()
returns table (provider text, client_id text, has_secret boolean, updated_at timestamptz)
language sql stable security definer set search_path = '' as $$
	select i.provider, i.client_id, i.secret_id is not null, i.updated_at
	from public.integrations i
	where public.hq_is_admin()
	order by i.provider
$$;

-- Admin: forget an app's keys (and its vault secret).
create or replace function public.integration_remove(p_provider text)
returns void
language plpgsql security definer set search_path = '' as $$
declare v_secret_id uuid;
begin
	if not public.hq_is_admin() then raise exception 'admins only' using errcode = '42501'; end if;
	delete from public.integrations where provider = p_provider returning secret_id into v_secret_id;
	if v_secret_id is not null then delete from vault.secrets where id = v_secret_id; end if;
end $$;

-- Edge functions only (service role): the decrypted keys.
create or replace function public.integration_credentials(p_provider text)
returns table (client_id text, client_secret text)
language sql stable security definer set search_path = '' as $$
	select i.client_id, s.decrypted_secret
	from public.integrations i
	join vault.decrypted_secrets s on s.id = i.secret_id
	where i.provider = p_provider
$$;

-- Signed-in user: is my Strava connected, and as whom (no tokens).
create or replace function public.strava_status()
returns table (connected boolean, athlete_name text, updated_at timestamptz)
language sql stable security definer set search_path = '' as $$
	select true, t.athlete_name, t.updated_at from public.strava_tokens t where t.user_id = auth.uid()
$$;

revoke all on function public.integration_set(text, text, text) from public, anon;
revoke all on function public.integration_status() from public, anon;
revoke all on function public.integration_remove(text) from public, anon;
revoke all on function public.strava_status() from public, anon;
grant execute on function public.integration_set(text, text, text) to authenticated;
grant execute on function public.integration_status() to authenticated;
grant execute on function public.integration_remove(text) to authenticated;
grant execute on function public.strava_status() to authenticated;
revoke all on function public.integration_credentials(text) from public, anon, authenticated;
grant execute on function public.integration_credentials(text) to service_role;
