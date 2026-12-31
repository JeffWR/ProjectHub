/**
 * shield-feed Edge Function: Shield's blocks as a private calendar any phone can subscribe to.
 * GET ?key=<key>. The key is made on Today ("Put it on your phone"); shield_feeds keeps only
 * its SHA-256. A wrong or replaced key gets 404. Read-only: it can't change anything but
 * making today's day if the morning job hasn't.
 *
 * Setup: apply supabase-shield.sql, then
 *   supabase functions deploy shield-feed --no-verify-jwt
 * (a calendar app can't sign in, so the key in the link is the whole login: keep it private).
 */
import { createClient } from 'npm:@supabase/supabase-js@2';
import { serveFeed } from './shield.bundle.js';

Deno.serve(async (req: Request) => {
	if (req.method !== 'GET' && req.method !== 'HEAD') return new Response('GET only', { status: 405 });
	const admin = createClient(Deno.env.get('SUPABASE_URL')!, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!);
	try {
		const ics = await serveFeed(admin, new URL(req.url).searchParams.get('key'));
		if (ics === null) return new Response('Not found', { status: 404 });
		return new Response(ics, {
			headers: { 'Content-Type': 'text/calendar; charset=utf-8', 'Cache-Control': 'private, no-store', 'Content-Disposition': 'inline; filename="shield.ics"' }
		});
	} catch (e) {
		console.error((e as Error).message);
		return new Response('Something went wrong', { status: 500 });
	}
});
