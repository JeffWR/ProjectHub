/**
 * shield-daily Edge Function: decides the day at 7:10 AM Pacific and saves it in shield_days,
 * so today's lessons and picks are waiting before Project Hub is opened.
 * The deciding code is src/lib/shield/, bundled into shield.bundle.js by
 * `node scripts/bundle-shield.mjs` (a unit test fails if the bundle is out of date).
 *
 * Auth: deployed with --no-verify-jwt. Every call must send
 *   Authorization: Bearer <SHIELD_SECRET>; anything else gets 401.
 *
 * Setup, in this order (project_url already exists if the sleep sync is set up):
 *   1. Edge Function secret SHIELD_SECRET: any long random string.
 *   2. supabase functions deploy shield-daily --no-verify-jwt
 *   3. SQL editor, once: select vault.create_secret('<same value>', 'shield_secret');
 *   4. Apply supabase-shield.sql.
 *   5. Optional first run now: POST {"force": true} with the Bearer secret.
 */
import { createClient } from 'npm:@supabase/supabase-js@2';
import { runMorning, zoned, TZ } from './shield.bundle.js';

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
	const secret = Deno.env.get('SHIELD_SECRET') ?? '';
	if (!secret) return json({ error: 'not configured' }, 503);
	if (!sameSecret(req.headers.get('Authorization') ?? '', `Bearer ${secret}`))
		return json({ error: 'unauthorized' }, 401);

	const body = await req.json().catch(() => ({}));
	const now = new Date();
	if (body?.force !== true && Math.floor(zoned(now, TZ).hour) !== 7)
		return json({ ok: true, skipped: 'not 7 AM in Los Angeles' });

	const admin = createClient(
		Deno.env.get('SUPABASE_URL')!,
		Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!
	);
	// sleep data is one person's, so the day is made for the HQ admin only
	const { data: owners, error } = await admin
		.from('hq_owners')
		.select('user_id')
		.eq('role', 'admin');
	if (error) return json({ error: `read hq_owners: ${error.message}` }, 500);
	const out = [];
	for (const o of owners ?? []) {
		try {
			const r = await runMorning(admin, o.user_id, now);
			out.push({
				date: r.date,
				made: r.made,
				lessons: r.day.lessons.length,
				picks: r.day.picks.n,
				held: r.day.held.length
			});
		} catch (e) {
			return json({ error: (e as Error).message }, 500);
		}
	}
	return json({ ok: true, days: out });
});
