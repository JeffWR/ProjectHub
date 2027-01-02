// One study session with Claude, one message at a time. The conversation lives in
// academic_sessions, so a closed tab or a lost connection loses nothing.
//
// Pure of Deno and Supabase: index.ts passes in the database calls and the Claude client,
// and the unit tests pass in stand-ins.

import { pageNote } from './page.js';

export const MODEL = 'claude-opus-5-6';
const MAX_TOKENS = 16000; // room for one reply, including Claude's thinking
const MAX_BAD = 3; // unusable results in a row before giving up
export const LIMITS = { text: 8000, replies: 80 };
export const OPENING = "I'm ready. Let's start.";
export const WRAP_UP = 'Please wrap up now and give me my result.';

const MARKS = ['right', 'partly', 'wrong'];
const mark = (description) => ({ type: 'string', enum: MARKS, ...(description && { description }) });

export const FINISH_TOOL = {
	name: 'finish_session',
	description:
		'End the session and save the result. Call it once, when the method says to finish or the ' +
		'student asks to wrap up, and only after at least two questions (one for homework).',
	strict: true,
	eager_input_streaming: true,
	input_schema: {
		type: 'object',
		properties: {
			questions: {
				type: 'array',
				description:
					'Every question you marked, in order. Leave out the opening check of what they know.',
				items: {
					type: 'object',
					properties: {
						question: { type: 'string', description: 'The question in a few words' },
						first_try: mark(),
						final: mark('After retests. The same as first_try if there was none.')
					},
					required: ['question', 'first_try', 'final'],
					additionalProperties: false
				}
			},
			feedback: {
				type: 'string',
				description:
					'Two to four sentences to the student: what is solid, what is shaky and why, and ' +
					'what to do next. It is shown now and given to the tutor next time.'
			}
		},
		required: ['questions', 'feedback'],
		additionalProperties: false
	}
};

/** Something to tell the student in plain words. Anything else is a bug and stays in the log. */
export class Problem extends Error {
	constructor(message, status = 400) {
		super(message);
		this.status = status;
	}
}

/** What is wrong with a finish_session result, or null. Same rules as the engine's lesson.py. */
export function resultProblem(result, activity) {
	const least = activity === 'practice' ? 1 : 2;
	const q = result?.questions;
	if (!Array.isArray(q) || q.length < least)
		return `the result needs a list of at least ${least} questions`;
	for (const x of q) {
		if (typeof x?.question !== 'string' || !x.question)
			return "every question needs its text in 'question'";
		for (const k of ['first_try', 'final'])
			if (!MARKS.includes(x[k])) return `'${k}' must be right, partly or wrong`;
	}
	return typeof result.feedback === 'string' ? null : "'feedback' must be text";
}

/** The conversation as the page shows it: no thinking, no tool calls, no opening line. */
export function visible(messages) {
	return messages
		.map((m, i) => ({
			role: m.role,
			text:
				i === 0
					? ''
					: typeof m.content === 'string'
						? m.content
						: m.content
								.filter((b) => b.type === 'text')
								.map((b) => b.text)
								.join('\n')
								.trim()
		}))
		.filter((m) => m.text);
}

/**
 * Claude's reply as it has to be sent back: unchanged, unless another model took over midway.
 * Then the first model's thinking and tool calls must go, and the switch marker must stay.
 */
export function forHistory(content) {
	const at = content.findLastIndex((b) => b.type === 'fallback');
	return content.filter(
		(b, i) => i >= at || !['thinking', 'redacted_thinking', 'tool_use'].includes(b.type)
	);
}

/** A failed Claude call, in plain words. */
export function plain(error) {
	const s = error?.status;
	if (s === 401) return "Claude didn't accept the API key. Check ANTHROPIC_API_KEY in Supabase.";
	if (s === 403) return "The API key isn't allowed to do this.";
	if (s === 429) return "Claude's limit is reached for now. Wait a minute and send it again.";
	if (/credit|spend|usage limit/i.test(error?.message ?? ''))
		return 'The Claude account is out of credit or at its spending limit.';
	if (s >= 500) return 'Claude is busy right now. Send it again in a moment.';
	if (s) return `Claude couldn't take that message (error ${s}).`;
	return 'The connection to Claude broke. Send it again.';
}

const view = (s) => ({
	session_id: s.session_id,
	status: s.status,
	turn: s.turn,
	messages: visible(s.messages),
	result: s.result ?? null
});

/**
 * db: item(course, topic), openSession(course, topic), session(id), create(row),
 *     save(id, turn, changes) -> true, or false when another tab got there first
 * send(system, messages, onText) -> Claude's finished reply
 */
export function createTutor({ db, send, now = () => new Date() }) {
	/**
	 * The item, and the session to carry on with if one was left open. Costs nothing.
	 * With a session_id it is that session, over or not: how the page catches up after
	 * losing its connection.
	 */
	async function open({ course_id, topic_id, session_id }) {
		const item = await db.item(course_id, topic_id);
		if (!item) throw new Problem("This topic isn't published yet. Run publish on your Mac first.", 404);
		const s = session_id
			? await db.session(session_id)
			: await db.openSession(course_id, topic_id);
		return {
			item: { title: item.title, activity: item.activity, content_type: item.content_type },
			session: s ? view(s) : null
		};
	}

	/** Check a message and find its session, before anything is streamed. */
	async function prepare(body) {
		const day = checkedDay(body.day, now());
		const text = String(body.text ?? '').trim();
		if (text.length > LIMITS.text)
			throw new Problem(`That message is too long. Keep it under ${LIMITS.text} characters.`);

		if (!body.session_id) {
			const item = await db.item(body.course_id, body.topic_id);
			if (!item) throw new Problem("This topic isn't published yet. Run publish on your Mac first.", 404);
			const left = await db.openSession(body.course_id, body.topic_id);
			if (left?.turn) throw new Problem('You already have this session open. Reload the page.', 409);
			const s =
				left ??
				(await db.create({
					course_id: body.course_id,
					topic_id: body.topic_id,
					activity: item.activity,
					instructions: `${item.instructions}\n\n${pageNote(body.media)}`,
					day
				}));
			return { s, day, messages: [{ role: 'user', content: OPENING }] };
		}

		const s = await db.session(body.session_id);
		if (!s) throw new Problem("That session doesn't exist.", 404);
		if (s.status !== 'open') throw new Problem('This session is over. Start a new one.', 409);
		if (s.turn !== body.turn) throw new Problem('This session went on in another tab. Reload the page.', 409);
		if (s.turn >= LIMITS.replies && !body.wrap_up)
			throw new Problem('This session is very long. Wrap it up and start a new one.');
		const content = body.wrap_up ? [text, WRAP_UP].filter(Boolean).join('\n\n') : text;
		if (!content) throw new Problem('Type an answer first.');
		return { s, day, messages: [...s.messages, { role: 'user', content }] };
	}

	/** Claude's turn. Everything is saved together at the end, so a failed turn can just be resent. */
	async function reply({ s, day, messages }, emit) {
		let bad = 0;
		const giveUp = () => {
			if (++bad >= MAX_BAD)
				throw new Problem("Claude couldn't write a usable result. Send your message again.");
			emit({ t: 'restart' });
		};
		for (;;) {
			let r;
			try {
				r = await send(s.instructions, messages, (v) => emit({ t: 'text', v }));
			} catch (e) {
				console.error('claude', e?.status ?? '', e?.name ?? '', e?.message ?? e);
				throw new Problem(plain(e), 502);
			}
			if (r.stop_reason === 'schema_enforcement_failed') {
				giveUp();
				continue;
			}
			if (!['end_turn', 'tool_use'].includes(r.stop_reason))
				throw new Problem(
					r.stop_reason === 'refusal'
						? "Claude wouldn't answer that. Try saying it another way."
						: "Claude's reply was cut off. Send your message again.",
					502
				);
			messages = [...messages, { role: 'assistant', content: forHistory(r.content) }];
			const calls = r.stop_reason === 'tool_use' ? r.content.filter((b) => b.type === 'tool_use') : [];
			const changes = { messages, turn: s.turn + 1, day };
			if (calls.length) {
				const result = calls[0].input;
				const problem = resultProblem(result, s.activity);
				if (problem) {
					messages.push({
						role: 'user',
						content: calls.map((c) => ({
							type: 'tool_result',
							tool_use_id: c.id,
							is_error: true,
							content: `Not saved: ${problem}. Fix it, or carry on teaching.`
						}))
					});
					giveUp();
					continue;
				}
				Object.assign(changes, { status: 'finished', result, ended_at: now().toISOString() });
			}
			if (!(await db.save(s.session_id, s.turn, changes)))
				throw new Problem('This session went on in another tab. Reload the page.', 409);
			emit({ t: 'done', ...view({ ...s, ...changes }) });
			return;
		}
	}

	/** Leave without a score. What was said is kept. */
	async function stop({ session_id }) {
		const s = await db.session(session_id);
		if (s?.status === 'open')
			await db.save(s.session_id, s.turn, { status: 'stopped', ended_at: now().toISOString() });
		return { ok: true };
	}

	return { open, prepare, reply, stop };
}

/** The student's own date. It decides the review dates, so it has to be about today. */
export function checkedDay(day, now) {
	const t = /^\d{4}-\d{2}-\d{2}$/.test(day ?? '') ? Date.parse(`${day}T12:00:00Z`) : NaN;
	if (!(Math.abs(t - now.getTime()) <= 36 * 36e5)) throw new Problem("The date on this device looks wrong.");
	return day;
}

/** The real Claude. Streams, so the page fills in as Claude writes. */
export const claudeSender = (client) => async (system, messages, onText) => {
	const stream = client.beta.messages.stream({
		model: MODEL,
		max_tokens: MAX_TOKENS,
		system,
		messages,
		tools: [FINISH_TOOL],
		output_config: { effort: 'medium' },
		// Keeps the lesson cached for an hour, since working on paper takes longer than the
		// usual five minutes. Repeats then cost a fraction of the price.
		cache_control: { type: 'ephemeral', ttl: '1h' },
		// If a safety filter wrongly stops a reply, another Claude model answers instead.
		betas: ['server-side-fallback-2026-07-01'],
		fallbacks: 'default'
	});
	stream.on('text', onText);
	return stream.finalMessage();
};
