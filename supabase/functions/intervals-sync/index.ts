/**
 * intervals-sync Edge Function
 *
 * Pulls Intervals.icu wellness (sleep, sleep score, resting HR, HRV) and upserts it into
 * public.wellness_daily, one row per day, so the Shield agent can read sleep from Supabase.
 * Table and daily schedule: supabase-wellness.sql.
 *
 * When it runs
 *   pg_cron calls it at 14:00 and 15:00 UTC. It only syncs when it is 7 AM in Los Angeles,
 *   so exactly one of the two calls does the work, in both PST and PDT. POST { "force": true }
 *   to sync now at any hour.
 *
 * What it fetches
 *   First run (table empty): the last 14 days. After that: today and the 2 days before,
 *   so a late watch upload still lands. Intervals files a night's sleep under the day you
 *   woke up, so today's row is last night's sleep.
 *
 * Auth
 *   Deployed with --no-verify-jwt. Every call must send
 *   Authorization: Bearer <WELLNESS_SYNC_SECRET>; anything else gets 401.
 *
 * Edge Function secrets (Dashboard > Edge Functions > Secrets, or `supabase secrets set`):
 *   INTERVALS_API_KEY      Intervals.icu > Settings > Developer Settings > API key
 *   INTERVALS_ATHLETE_ID   your athlete id, e.g. i123456 (same page)
 *   WELLNESS_SYNC_SECRET   any long random string; the same value goes in Vault below
 *
 * Setup, in this order
 *   1. Set the three secrets above.
 *   2. supabase functions deploy intervals-sync --no-verify-jwt
 *   3. SQL editor, once (Vault secrets the cron job reads):
 *        select vault.create_secret('https://<project-ref>.supabase.co', 'project_url');
 *        select vault.create_secret('<same value as WELLNESS_SYNC_SECRET>', 'wellness_sync_secret');
 *   4. Apply supabase-wellness.sql in the SQL editor.
 *   5. Optional first run now: POST {"force": true} with the Bearer secret.
 */

import { createClient } from 'https://esm.sh/@supabase/supabase-js@2';
import { pacificDate, pacificHour, syncWindow, toRows } from './map.js';

const INTERVALS_API = 'https://intervals.icu/api/v1';

const json = (body: unknown, status = 200) =>
	new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } });

/** Compares without stopping at the first different character. */
function sameSecret(a: string, b: string): boolean {
	if (a.length !== b.length) return false;
	let diff = 0;
	for (let i = 0; i < a.length; i++) diff |= a.charCodeAt(i) ^ b.charCodeAt(i);
	return diff === 0;
}

Deno.serve(async (req: Request) => {
	if (req.method !== 'POST') return json({ error: 'POST only' }, 405);

	const secret = Deno.env.get('WELLNESS_SYNC_SECRET') ?? '';
	if (!secret) return json({ error: 'not configured' }, 503);
	if (!sameSecret(req.headers.get('Authorization') ?? '', `Bearer ${secret}`)) {
		return json({ error: 'unauthorized' }, 401);
	}

	const body = await req.json().catch(() => ({}));
	const now = new Date();
	if (body?.force !== true && pacificHour(now) !== 7) {
		return json({ ok: true, skipped: 'not 7 AM in Los Angeles' });
	}

	const apiKey = Deno.env.get('INTERVALS_API_KEY') ?? '';
	const athleteId = Deno.env.get('INTERVALS_ATHLETE_ID') ?? '';
	if (!apiKey || !athleteId) return json({ error: 'Intervals.icu secrets not set' }, 503);

	// Service-role client: bypasses RLS so it can write wellness_daily.
	const admin = createClient(
		Deno.env.get('SUPABASE_URL')!,
		Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!
	);

	const { count, error: countError } = await admin
		.from('wellness_daily')
		.select('date', { count: 'exact', head: true });
	if (countError) return json({ error: `read wellness_daily: ${countError.message}` }, 500);
	const firstRun = (count ?? 0) === 0;
	const { oldest, newest } = syncWindow(pacificDate(now), firstRun);

	const url = `${INTERVALS_API}/athlete/${encodeURIComponent(athleteId)}/wellness?oldest=${oldest}&newest=${newest}`;
	const res = await fetch(url, {
		headers: { Authorization: `Basic ${btoa(`API_KEY:${apiKey}`)}`, Accept: 'application/json' }
	});
	if (!res.ok) return json({ error: `Intervals.icu answered ${res.status}` }, 502);

	const rows = toRows(await res.json(), now.toISOString());
	if (rows.length) {
		const { error } = await admin.from('wellness_daily').upsert(rows, { onConflict: 'date' });
		if (error) return json({ error: `upsert wellness_daily: ${error.message}` }, 500);
	}

	return json({ ok: true, first_run: firstRun, oldest, newest, upserted: rows.length });
});
