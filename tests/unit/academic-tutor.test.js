// The study page's server side, with stand-ins for the database and for Claude.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readLines } from '../../src/lib/academic/lines.js';
import * as T from '../../supabase/functions/academic-tutor/tutor.js';

const now = () => new Date('2027-01-04T20:00:00Z');
const day = '2027-01-04';
const at = { course_id: 'c', topic_id: 'T01', day };
const GOOD = {
	questions: [
		{ question: 'a', first_try: 'right', final: 'right' },
		{ question: 'b', first_try: 'wrong', final: 'right' }
	],
	feedback: 'Good.'
};
const says = (text) => ({
	stop_reason: 'end_turn',
	content: [{ type: 'thinking', thinking: '', signature: 's' }, { type: 'text', text }]
});
const finishes = (input, id = 't1') => ({
	stop_reason: 'tool_use',
	content: [{ type: 'tool_use', id, name: 'finish_session', input }]
});

function setup(...replies) {
	const rows = new Map();
	const sent = [];
	const db = {
		item: async (c, t) =>
			t === 'T01' ? { title: 'One', activity: 'learn', content_type: 'lecture', instructions: 'SECRET' } : null,
		openSession: async () => [...rows.values()].find((s) => s.status === 'open') ?? null,
		session: async (id) => structuredClone(rows.get(id) ?? null),
		create: async (row) => {
			const s = { session_id: `s${rows.size + 1}`, status: 'open', turn: 0, messages: [], result: null, ...row };
			rows.set(s.session_id, s);
			return structuredClone(s);
		},
		save: async (id, turn, changes) => {
			const s = rows.get(id);
			if (s.turn !== turn || s.status !== 'open') return false;
			Object.assign(s, structuredClone(changes));
			return true;
		}
	};
	const send = async (system, messages, onText) => {
		sent.push(structuredClone({ system, messages }));
		const r = replies.shift();
		if (r instanceof Error) throw r;
		for (const b of r.content) if (b.type === 'text') onText(b.text);
		return r;
	};
	const tutor = T.createTutor({ db, send, now });
	const say = async (body) => {
		const events = [];
		await tutor.reply(await tutor.prepare({ day, ...body }), (e) => events.push(e));
		return events;
	};
	return { tutor, rows, sent, say };
}
const quiet = async (fn) => {
	const old = console.error;
	console.error = () => {};
	try {
		return await fn();
	} finally {
		console.error = old;
	}
};

test('a whole session: start, answer, finish', async () => {
	const { rows, sent, say, tutor } = setup(says('1. What is an MGF?'), finishes(GOOD));
	assert.deepEqual((await tutor.open(at)).session, null);
	assert.equal(rows.size, 0, 'looking at a topic starts nothing');
	const first = await say(at);
	assert.deepEqual(first.map((e) => e.t), ['text', 'done']);
	assert.deepEqual(first.at(-1).messages, [{ role: 'assistant', text: '1. What is an MGF?' }]);
	assert.deepEqual((await tutor.open(at)).session.turn, 1, 'a reload carries on');
	const last = (await say({ session_id: 's1', turn: 1, text: 'E e^tX' })).at(-1);
	assert.equal(last.status, 'finished');
	assert.deepEqual(last.result, GOOD);
	assert.equal((await tutor.open(at)).session, null, 'a finished session is not carried on with');
	assert.equal((await tutor.open({ ...at, session_id: 's1' })).session.status, 'finished');
	const s = rows.get('s1');
	assert.equal(s.ended_at, now().toISOString());
	assert.equal(s.day, day);
	assert.deepEqual(sent[1].messages.slice(0, 2), s.messages.slice(0, 2), 'history only ever grows');
	assert.equal(s.messages[1].content[0].type, 'thinking', 'and goes back unchanged');
	assert.ok(!JSON.stringify([first, last, await tutor.open(at)]).includes('SECRET'));
});

test('a failed turn saves nothing and can be sent again', async () => {
	const down = Object.assign(new Error('overloaded'), { status: 529 });
	const { rows, say } = setup(says('Q'), down, says('Next'));
	await say(at);
	await quiet(() => assert.rejects(say({ session_id: 's1', turn: 1, text: 'x' }), /busy/));
	assert.equal(rows.get('s1').turn, 1);
	const again = await say({ session_id: 's1', turn: 1, text: 'x' });
	assert.equal(again.at(-1).turn, 2);
	assert.equal(rows.get('s1').messages.length, 4);
});

test('a start that failed is picked up instead of leaving a second session', async () => {
	const { rows, say } = setup(new Error('network'), says('Q'));
	await quiet(() => assert.rejects(say(at), /connection/));
	await say(at);
	assert.equal(rows.size, 1);
});

test('two tabs cannot both answer', async () => {
	const { say } = setup(says('Q'), says('R'));
	await say(at);
	await say({ session_id: 's1', turn: 1, text: 'x' });
	await assert.rejects(say({ session_id: 's1', turn: 1, text: 'y' }), /another tab/);
	await assert.rejects(say(at), /already/);
});

test('an unusable result goes back to Claude, three times at most', async () => {
	const few = { ...GOOD, questions: [] };
	const a = setup(says('Q'), finishes(few), finishes(GOOD, 't2'));
	await a.say(at);
	const events = await a.say({ session_id: 's1', turn: 1, text: '', wrap_up: true });
	assert.deepEqual(events.map((e) => e.t), ['restart', 'done']);
	const error = a.sent[2].messages.at(-1).content[0];
	assert.ok(error.is_error && error.tool_use_id === 't1' && /at least 2/.test(error.content));
	const b = setup(says('Q'), finishes(few), { stop_reason: 'schema_enforcement_failed', content: [] }, finishes(few));
	await b.say(at);
	await assert.rejects(b.say({ session_id: 's1', turn: 1, text: 'x' }), /usable/);
	assert.equal(b.rows.get('s1').turn, 1);
});

test('leaving keeps the conversation and gives no score', async () => {
	const { tutor, rows, say } = setup(says('Q'));
	await say(at);
	await tutor.stop({ session_id: 's1' });
	assert.equal(rows.get('s1').status, 'stopped');
	assert.equal(rows.get('s1').result, null);
	await assert.rejects(say({ session_id: 's1', turn: 1, text: 'x' }), /over/);
});

test('what is refused before Claude is asked', async () => {
	const { say, sent } = setup(says('Q'));
	await assert.rejects(say({ ...at, topic_id: 'nope' }), /publish/);
	for (const d of ['2027-01-09', 'x', undefined]) await assert.rejects(say({ ...at, day: d }), /date/);
	await say(at);
	await assert.rejects(say({ session_id: 's1', turn: 1, text: ' ' }), /Type an answer/);
	await assert.rejects(say({ session_id: 's1', turn: 1, text: 'x'.repeat(8001) }), /too long/);
	assert.equal(sent.length, 1);
});

test('after another model took over, only its own thinking goes back', () => {
	const c = ['thinking', 'text', 'fallback', 'thinking', 'text'].map((type, i) => ({ type, i }));
	assert.deepEqual(T.forHistory(c).map((b) => b.i), [1, 2, 3, 4]);
	assert.deepEqual(T.forHistory(c.slice(3)).map((b) => b.i), [3, 4]);
});

test('lines survive being cut anywhere, even inside a letter', async () => {
	const bytes = new TextEncoder().encode('{"v":"θ̂ = x̄"}\n\n{"v":2}\n{"v":3}');
	const stream = new ReadableStream({
		start(c) {
			for (const b of bytes) c.enqueue(new Uint8Array([b]));
			c.close();
		}
	});
	const got = [];
	for await (const e of readLines(stream)) got.push(e.v);
	assert.deepEqual(got, ['θ̂ = x̄', 2, 3]);
});
