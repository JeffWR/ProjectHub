-- wellness_daily: admin-only reads, no browser writes, one cron job that calls the function.
insert into auth.users (id) values ('00000000-0000-0000-0000-00000000000a'), ('00000000-0000-0000-0000-00000000000b');
insert into public.hq_owners values ('00000000-0000-0000-0000-00000000000a', 'admin'), ('00000000-0000-0000-0000-00000000000b', 'member');
-- the Edge Function's write (service role skips RLS; here: the table owner)
insert into public.wellness_daily (date, sleep_hours, sleep_score, resting_hr, hrv)
values ('2026-12-31', 7.5, 82, 48, 71.4)
on conflict (date) do update set sleep_hours = excluded.sleep_hours, synced_at = now();
insert into public.wellness_daily (date, sleep_hours) values ('2026-12-31', 6.25)
on conflict (date) do update set sleep_hours = excluded.sleep_hours, synced_at = now();

do $$
declare n int; h numeric; j record; c record;
begin
	select count(*), max(sleep_hours) into n, h from public.wellness_daily;
	if n <> 1 or h <> 6.25 then raise exception 'upsert by date failed: % rows, % h', n, h; end if;

	perform set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-00000000000a', true);
	set local role authenticated;
	select count(*) into n from public.wellness_daily;
	if n <> 1 then raise exception 'LEAK? admin should read 1 row, got %', n; end if;
	begin
		insert into public.wellness_daily (date) values ('2027-01-01');
		raise exception 'LEAK: admin wrote from the browser';
	exception when insufficient_privilege then null;
	end;

	perform set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-00000000000b', true);
	select count(*) into n from public.wellness_daily;
	if n <> 0 then raise exception 'LEAK: member read % rows', n; end if;

	set local role anon;
	begin
		perform * from public.wellness_daily;
		raise exception 'LEAK: anon read the table';
	exception when insufficient_privilege then null;
	end;
	reset role;

	select count(*) into n from cron.job where jobname = 'wellness-daily-sync';
	if n <> 1 then raise exception 'expected one cron job, got %', n; end if;
	select * into j from cron.job where jobname = 'wellness-daily-sync';
	if j.schedule <> '0 14,15 * * *' then raise exception 'schedule is %', j.schedule; end if;

	insert into vault.secrets (name, secret) values ('project_url', 'https://example.supabase.co'), ('wellness_sync_secret', 'test-secret');
	execute j.command;
	select * into c from net.calls order by id desc limit 1;
	if c.url <> 'https://example.supabase.co/functions/v1/intervals-sync' then raise exception 'url is %', c.url; end if;
	if c.headers->>'Authorization' <> 'Bearer test-secret' then raise exception 'auth header wrong'; end if;
	raise notice 'WELLNESS TESTS PASSED';
end $$;
