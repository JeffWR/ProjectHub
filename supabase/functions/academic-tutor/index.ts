/**
 * academic-tutor Edge Function: the study page's line to Claude.
 * It holds the API key, so the key never reaches the browser.
 *
 * POST with the signed-in user's JWT. Only the HQ admin may use it, because every message
 * costs money and the tables hold one person's course.
 *   { action: 'open', course_id, topic_id, session_id? }          the item, and its session
 *   { action: 'send', course_id, topic_id, day, media? }          start a session; media is what
 *                                the page can show: { videos: [title], animation: title }
 *   { action: 'send', session_id, turn, day, text?, wrap_up? }    answer, or ask for the result
 *   { action: 'stop', session_id }                                leave without a score
 * 'send' answers with one JSON object per line while Claude writes:
 *   {t:'text',v}  {t:'restart'} drop the text so far  {t:'wait'} still working
 *   {t:'done',...session}  {t:'error',message}
 *
 * Setup: the secret ANTHROPIC_API_KEY, the engine's tables, supabase-academic.sql, then
 *   supabase functions deploy academic-tutor
 */
import { createClient } from 'npm:@supabase/supabase-js@2';
import Anthropic from 'npm:@anthropic-ai/sdk@1.25.0';
import { createTutor, claudeSender, Problem } from './tutor.js';

const CORS = {
	'Access-Control-Allow-Origin': '*',
	'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
	'Access-Control-Allow-Methods': 'POST, OPTIONS'
};
const json = (body: unknown, status = 200) =>
	new Response(JSON.stringify(body), {
		status,
		headers: { ...CORS, 'Content-Type': 'application/json' }
	});

// deno-lint-ignore no-explicit-any
function database(admin: any) {
	// deno-lint-ignore no-explicit-any
	const q = async (query: any) => {
		const { data, error } = await query;
		if (error) throw new Error(error.message);
		return data;
	};
	return {
		item: (course: string, topic: string) =>
			q(
				admin
					.from('academic_items')
					.select('title,activity,content_type,instructions')
					.eq('course_id', course)
					.eq('topic_id', topic)
					.maybeSingle()
			),
		openSession: async (course: string, topic: string) =>
			(
				await q(
					admin
						.from('academic_sessions')
						.select('*')
						.eq('course_id', course)
						.eq('topic_id', topic)
						.eq('status', 'open')
						.order('started_at', { ascending: false })
						.limit(1)
				)
			)[0] ?? null,
		session: (id: string) =>
			q(admin.from('academic_sessions').select('*').eq('session_id', id).maybeSingle()),
		create: (row: unknown) => q(admin.from('academic_sessions').insert(row).select('*').single()),
		save: async (id: string, turn: number, changes: unknown) =>
			(
				await q(
					admin
						.from('academic_sessions')
						.update(changes)
						.eq('session_id', id)
						.eq('turn', turn)
						.eq('status', 'open')
						.select('session_id')
				)
			).length === 1
	};
}

Deno.serve(async (req: Request) => {
	if (req.method === 'OPTIONS') return new Response('ok', { headers: CORS });
	if (req.method !== 'POST') return json({ error: 'POST only' }, 405);

	const url = Deno.env.get('SUPABASE_URL')!;
	const asUser = createClient(url, Deno.env.get('SUPABASE_ANON_KEY')!, {
		global: { headers: { Authorization: req.headers.get('Authorization') ?? '' } }
	});
	const { data: isAdmin, error: denied } = await asUser.rpc('hq_is_admin');
	if (denied || isAdmin !== true) return json({ error: 'Sign in with your own account first.' }, 403);

	const apiKey = Deno.env.get('ANTHROPIC_API_KEY');
	if (!apiKey) return json({ error: 'The Claude key is not set up yet (ANTHROPIC_API_KEY).' }, 503);

	const tutor = createTutor({
		db: database(createClient(url, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!)),
		send: claudeSender(new Anthropic({ apiKey }))
	});
	try {
		const body = await req.json().catch(() => ({}));
		if (body.action === 'open') return json(await tutor.open(body));
		if (body.action === 'stop') return json(await tutor.stop(body));
		if (body.action !== 'send') return json({ error: 'Unknown action' }, 400);

		const turn = await tutor.prepare(body);
		const encoder = new TextEncoder();
		let gone = false; // the tab was closed: finish and save anyway
		const stream = new ReadableStream({
			start(controller) {
				const emit = (event: unknown) => {
					if (gone) return;
					try {
						controller.enqueue(encoder.encode(JSON.stringify(event) + '\n'));
					} catch {
						gone = true;
					}
				};
				const waiting = setInterval(() => emit({ t: 'wait' }), 10000);
				const work = tutor
					.reply(turn, emit)
					.catch((e: Error) => {
						if (!(e instanceof Problem)) console.error(e);
						emit({
							t: 'error',
							message: e instanceof Problem ? e.message : 'Something went wrong. Send it again.'
						});
					})
					.finally(() => {
						clearInterval(waiting);
						if (!gone) controller.close();
					});
				// deno-lint-ignore no-explicit-any
				(globalThis as any).EdgeRuntime?.waitUntil(work);
			},
			cancel() {
				gone = true;
			}
		});
		return new Response(stream, {
			headers: { ...CORS, 'Content-Type': 'application/x-ndjson', 'Cache-Control': 'no-store' }
		});
	} catch (e) {
		if (e instanceof Problem) return json({ error: e.message }, e.status);
		console.error(e);
		return json({ error: 'Something went wrong. Try again.' }, 500);
	}
});
