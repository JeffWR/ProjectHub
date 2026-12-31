-- shield_*: owner-only, invite-only, one day per date, one cron job at 7:10.
insert into auth.users (id) values ('00000000-0000-0000-0000-00000000000a'), ('00000000-0000-0000-0000-00000000000b'), ('00000000-0000-0000-0000-00000000000c');
insert into public.hq_owners (user_id) values ('00000000-0000-0000-0000-00000000000a'), ('00000000-0000-0000-0000-00000000000b');

do $$
declare n int; j record; c record;
begin
	perform set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-00000000000a', true);
	set local role authenticated;
	insert into public.shield_days (date, plan) values ('2027-01-04', '{"v":1}');
	insert into public.shield_days (date, plan) values ('2027-01-04', '{"v":1,"again":true}')
		on conflict (user_id, date) do update set plan = excluded.plan;
	insert into public.shield_marks (date, ref, mark) values ('2027-01-04', 'skills', 'done');
	insert into public.shield_asks (title, minutes) values ('Edit the reel', 45);
	select count(*) into n from public.shield_days where plan ? 'again';
	if n <> 1 then raise exception 'one day per date failed: %', n; end if;
	begin
		insert into public.shield_marks (date, ref, mark) values ('2027-01-04', 'skills', 'liked');
		raise exception 'bad mark was accepted';
	exception when check_violation then null; end;
	begin
		insert into public.shield_asks (title, url) values ('x', 'javascript:alert(1)');
		raise exception 'bad link was accepted';
	exception when check_violation then null; end;

	insert into public.shield_feeds (token_hash) values (repeat('a', 64));
	begin
		update public.shield_feeds set token_hash = 'the key itself';
		raise exception 'a plain key was accepted';
	exception when check_violation then null; end;

	-- another member sees and changes nothing of it
	perform set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-00000000000b', true);
	select (select count(*) from public.shield_days) + (select count(*) from public.shield_marks) + (select count(*) from public.shield_asks) + (select count(*) from public.shield_feeds) into n;
	if n <> 0 then raise exception 'LEAK: another member read % rows', n; end if;
	delete from public.shield_marks;
	begin
		insert into public.shield_marks (user_id, date, ref, mark) values ('00000000-0000-0000-0000-00000000000a', '2027-01-04', 'x', 'done');
		raise exception 'LEAK: wrote as someone else';
	exception when insufficient_privilege then null; end;

	-- signed in but not invited to HQ: can't even write their own
	perform set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-00000000000c', true);
	begin
		insert into public.shield_marks (date, ref, mark) values ('2027-01-04', 'x', 'done');
		raise exception 'LEAK: a non-member wrote';
	exception when insufficient_privilege then null; end;

	set local role anon;
	begin
		perform * from public.shield_days;
		raise exception 'LEAK: anon read the table';
	exception when insufficient_privilege then null; end;
	reset role;
	select count(*) into n from public.shield_marks;
	if n <> 1 then raise exception 'LEAK: a member deleted another''s mark'; end if;

	select * into j from cron.job where jobname = 'shield-daily';
	if j.schedule <> '10 14,15 * * *' then raise exception 'schedule is %', j.schedule; end if;
	insert into vault.secrets (name, secret) values ('project_url', 'https://example.supabase.co'), ('shield_secret', 'test-secret');
	execute j.command;
	select * into c from net.calls order by id desc limit 1;
	if c.url <> 'https://example.supabase.co/functions/v1/shield-daily' or c.headers->>'Authorization' <> 'Bearer test-secret' then raise exception 'job calls %', c.url; end if;
	raise notice 'SHIELD TESTS PASSED';
end $$;
