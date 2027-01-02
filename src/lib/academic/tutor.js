// The study page's line to the academic-tutor Edge Function.
import { supabase } from '$lib/supabase';
import { readLines } from './lines.js';

const URL = `${import.meta.env.VITE_SUPABASE_URL}/functions/v1/academic-tutor`;

async function post(body) {
	const { data } = await supabase.auth.getSession();
	const r = await fetch(URL, {
		method: 'POST',
		headers: {
			'Content-Type': 'application/json',
			apikey: import.meta.env.VITE_SUPABASE_ANON_KEY,
			Authorization: `Bearer ${data.session?.access_token ?? ''}`
		},
		body: JSON.stringify(body)
	});
	if (r.ok) return r;
	if (r.status === 404 && !r.headers.get('content-type')?.includes('json'))
		throw new Error("The study function isn't online yet.");
	const problem = await r.json().catch(() => ({}));
	throw new Error(problem.error ?? problem.message ?? `The study function failed (${r.status}).`);
}

export const openSession = async (course_id, topic_id, session_id) =>
	(await post({ action: 'open', course_id, topic_id, session_id })).json();

export const stopSession = async (session_id) =>
	(await post({ action: 'stop', session_id })).json();

/** Send a message. onText gets the reply so far; the saved session comes back at the end. */
export async function say(body, onText) {
	const r = await post({ action: 'send', ...body });
	let text = '';
	for await (const e of readLines(r.body)) {
		if (e.t === 'text') onText((text += e.v));
		else if (e.t === 'restart') onText((text = ''));
		else if (e.t === 'error') throw new Error(e.message);
		else if (e.t === 'done') return e;
	}
	throw Object.assign(new Error('The connection dropped.'), { dropped: true });
}
