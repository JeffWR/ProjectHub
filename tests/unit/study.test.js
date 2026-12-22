// Study system: spec files, the activity contract, the four dummy agents and the runner,
// end to end against an in-memory database (no Supabase needed).
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { readSettings, writeSettings, checkSpec, settingsFor } from '../../src/lib/study/spec.js';
import { activityProblem } from '../../src/lib/study/activities.js';
import { runPending, gradeWith } from '../../src/lib/study/runner.js';
import { AGENTS } from '../../src/lib/study/agents/index.js';
import planner, { freeMinutes } from '../../src/lib/study/agents/planner.js';
import analysis from '../../src/lib/study/agents/analysis.js';
import tutor from '../../src/lib/study/agents/tutor.js';
import stats from '../../src/lib/study/packs/stats120b.js';
import { rng } from '../../src/lib/study/packs/mathutil.js';

const spec = (name) =>
	readFileSync(new URL(`../../src/lib/study/specs/${name}.md`, import.meta.url), 'utf8');

test('spec settings read, write and validate', () => {
	const md = '# A\n\n## Settings\n\n```json\n{ "x": 1 }\n```\n';
	assert.deepEqual(readSettings(md), { x: 1 });
	assert.deepEqual(readSettings(writeSettings(md, { x: 2, y: [1] })), { x: 2, y: [1] });
	assert.deepEqual(readSettings(writeSettings('# B', { z: true })), { z: true });
	assert.deepEqual(readSettings('# no block'), {});
	assert.match(checkSpec('# A\n## Settings\n```json\n{oops}\n```')[0], /valid JSON/);
	assert.deepEqual(settingsFor(md, { x: 0, y: 5 }), { x: 1, y: 5 });
});

test('default specs carry exactly the settings each dummy agent reads', () => {
	for (const slug of Object.keys(AGENTS)) {
		const impl = AGENTS[slug]['dummy-v1'];
		const s = readSettings(spec(slug));
		assert.deepEqual(checkSpec(spec(slug)), [], slug);
		for (const k of Object.keys(s))
			assert.ok(k in impl.defaults, `${slug} spec has unknown setting ${k}`);
	}
});

test('Stats 120B pack: every item fits the activity contract and keys are unique', () => {
	const keys = new Set();
	for (const i of stats.items) {
		assert.equal(activityProblem(i.activity), '', i.key);
		assert.ok(!keys.has(i.key), `duplicate ${i.key}`);
		keys.add(i.key);
		assert.ok(
			stats.meta.units.some((u) => u.key === i.unit),
			`${i.key} unit`
		);
		if (i.activity.type === 'numeric') assert.ok(i.activity.steps?.length, `${i.key} has steps`);
	}
	assert.equal(stats.meta.units.length, 6);
	// spot-check worked answers
	const ans = (k) => stats.items.find((i) => i.key === k).activity.answer;
	assert.ok(Math.abs(ans('ch1-q3') - 0.1587) < 1e-3);
	assert.ok(Math.abs(ans('ch1-q4') - 0.6915) < 1e-3);
	assert.ok(Math.abs(ans('ch3-q3') - 0.096) < 1e-3);
	assert.ok(Math.abs(ans('ch4-q3') - 0.1096) < 1e-3);
	assert.ok(Math.abs(ans('ch4-q5') - 0.6387) < 2e-3);
	for (const [unit, gens] of Object.entries(stats.generators))
		for (const g of gens)
			for (let n = 0; n < 20; n++) assert.equal(activityProblem(g(rng(`${unit}${n}`))), '', unit);
});

test('Tutor grades each activity type with the spec’s tolerance', () => {
	const s = settingsFor(spec('tutor'), tutor.defaults);
	const num = { key: 'k', activity: { type: 'numeric', prompt: '', answer: 0.1587, steps: ['a'] } };
	assert.equal(tutor.grade(num, { value: '0.159' }, s).correct, true);
	const miss = tutor.grade(num, { value: '0.2' }, s);
	assert.equal(miss.correct, false);
	assert.deepEqual(miss.steps, ['a']);
	assert.equal(tutor.grade(num, { value: 'abc' }, s).correct, null);
	const mcq = { key: 'k', activity: { type: 'mcq', prompt: '', choices: ['a', 'b'], answer: 1 } };
	assert.equal(tutor.grade(mcq, { choice: 1 }, s).correct, true);
	assert.equal(tutor.grade(mcq, { choice: 0 }, s).answer, 'b');
	const txt = {
		key: 'k',
		activity: { type: 'text', prompt: '', model_answer: 'm', keywords: ['normal', 'mean', 'large'] }
	};
	assert.equal(tutor.grade(txt, { text: 'X bar is Normal when n is large' }, s).correct, true);
	assert.equal(tutor.grade(txt, { text: 'no idea' }, s).correct, false);
	assert.equal(tutor.grade({ activity: { type: 'drag-sort' } }, {}, s).correct, null);
	// a spec change changes grading, with no code change
	const strict = settingsFor(
		writeSettings(spec('tutor'), {
			...readSettings(spec('tutor')),
			numeric_rel_tolerance: 0,
			numeric_abs_tolerance: 0
		}),
		tutor.defaults
	);
	assert.equal(tutor.grade(num, { value: '0.159' }, strict).correct, false);
	assert.equal(
		gradeWith({ impl: 'dummy-v1', spec_md: spec('tutor') }, num, { value: 0.1587 }).graded_by,
		'tutor:dummy-v1'
	);
});

test('freeMinutes subtracts calendar events from the rest of the day', () => {
	const now = new Date(2027, 0, 6, 20, 0);
	assert.equal(freeMinutes(now, [], '07:00', '23:00'), 180);
	const ev = (h1, h2) => ({ start: new Date(2027, 0, 6, h1), end: new Date(2027, 0, 6, h2) });
	assert.equal(freeMinutes(now, [ev(20, 22)], '07:00', '23:00'), 60);
	assert.equal(freeMinutes(now, [ev(20, 22), ev(21, 23)], '07:00', '23:00'), 0);
	assert.equal(freeMinutes(new Date(2027, 0, 6, 6), [ev(9, 17)], '07:00', '23:00'), 480);
});

// ── a tiny in-memory database with the runner's adapter interface ──
function memoryDb(now) {
	let n = 0;
	const id = () => `id${++n}`;
	const t = {
		agents: Object.keys(AGENTS).map((slug) => ({
			slug,
			impl: 'dummy-v1',
			spec_md: spec(slug),
			version: 1,
			active: true
		})),
		modules: [],
		items: [],
		mastery: {},
		attempts: [],
		plans: [],
		runs: [],
		directives: [],
		events: []
	};
	const db = {
		t,
		tick: async () => 0,
		claim: async (runner, agents) => {
			const r = t.runs.find((x) => x.status === 'pending' && agents.includes(x.agent));
			if (r) r.status = 'running';
			return r ?? null;
		},
		finish: async (rid, output) =>
			Object.assign(
				t.runs.find((r) => r.id === rid),
				{ status: 'done', output }
			),
		fail: async (rid, error) =>
			Object.assign(
				t.runs.find((r) => r.id === rid),
				{ status: 'failed', error }
			),
		agent: async (slug) => t.agents.find((a) => a.slug === slug),
		context: async (needs, run) => {
			const last = t.runs
				.filter((r) => r.agent === run.agent && r.status === 'done' && r.output?.through)
				.at(-1);
			const attempts = t.attempts.filter((a) => !last || a.created_at > last.output.through);
			return {
				today: '2027-01-06',
				modules: t.modules,
				items: t.items,
				mastery: t.mastery,
				directives: t.directives,
				calendar: { events: t.events },
				attempts,
				through: attempts.at(-1)?.created_at ?? last?.output?.through ?? null
			};
		},
		upsertModule: async (m) => {
			let row = t.modules.find((x) => x.slug === m.slug);
			if (!row) t.modules.push((row = { id: id(), active: true }));
			return Object.assign(row, m);
		},
		moduleBySlug: async (slug) => t.modules.find((m) => m.slug === slug),
		upsertItems: async (mid, items) => {
			for (const i of items) {
				const row = t.items.find((x) => x.module_id === mid && x.key === i.key);
				if (row) Object.assign(row, i);
				else t.items.push({ id: id(), module_id: mid, retired: false, ...i });
			}
		},
		upsertMastery: async (rows) => rows.forEach((r) => (t.mastery[r.item_id] = r)),
		writePlan: async (p, by) => {
			const row = { id: id(), ...p, made_by: by };
			t.plans.push(row);
			return row;
		},
		queueRun: async (agent, reason, input = {}) =>
			t.runs.push({ id: id(), agent, reason, input, status: 'pending' }),
		answer: (item, correct, at) =>
			t.attempts.push({ item_id: item.id, correct, created_at: at.toISOString() })
	};
	return db;
}

test('end to end: setup, plan, answers, analysis, more practice, replan across modules', async () => {
	const now = new Date(2027, 0, 6, 19, 0);
	const db = memoryDb(now);
	await db.queueRun('content', 'setup');
	await db.queueRun('planner', 'setup');
	const ran = await runPending(db, { now: () => now });
	assert.deepEqual(
		ran.map((r) => r.status),
		['done', 'done']
	);
	assert.equal(db.t.items.length, stats.items.length);

	// the plan fits the time: 19:00 to 23:00 free but capped at 45 min a day
	let plan = db.t.plans.at(-1);
	const total = plan.blocks.reduce((s, b) => s + b.minutes, 0);
	assert.ok(plan.blocks.length >= 2 && total <= 45, `${plan.blocks.length} blocks, ${total} min`);
	assert.equal(db.t.items.find((i) => i.id === plan.blocks[0].steps[0]).key, 'ch1-l1');

	// a busy evening (20 free minutes) gets only what fits
	db.t.events.push({ start: new Date(2027, 0, 6, 19, 0), end: new Date(2027, 0, 6, 22, 40) });
	await db.queueRun('planner', 'manual');
	await runPending(db, { now: () => now });
	plan = db.t.plans.at(-1);
	assert.ok(plan.blocks.length >= 1 && plan.blocks.reduce((s, b) => s + b.minutes, 0) <= 20);
	// a full one gets none
	db.t.events.push({ start: new Date(2027, 0, 6, 22, 40), end: new Date(2027, 0, 6, 23, 0) });
	await db.queueRun('planner', 'manual');
	await runPending(db, { now: () => now });
	assert.equal(db.t.plans.at(-1).blocks.length, 0);
	assert.match(db.t.plans.at(-1).notes, /calendar is full/);
	db.t.events.length = 0;

	// answer two ch1 questions wrong and one right: Analysis spaces them and asks Content for more
	const q = (k) => db.t.items.find((i) => i.key === k);
	db.answer(q('ch1-q2'), false, new Date(2027, 0, 6, 19, 5));
	db.answer(q('ch1-q3'), false, new Date(2027, 0, 6, 19, 6));
	db.answer(q('ch1-q1'), true, new Date(2027, 0, 6, 19, 7));
	await db.queueRun('analysis', 'results');
	await runPending(db, { now: () => now });
	const m2 = db.t.mastery[q('ch1-q2').id];
	assert.equal(new Date(m2.due_at).getTime(), new Date(2027, 0, 6, 19, 15).getTime());
	assert.equal(
		new Date(db.t.mastery[q('ch1-q1').id].due_at).getTime(),
		new Date(2027, 0, 7, 19, 7).getTime()
	);
	const gen = db.t.items.filter((i) => i.key.startsWith('gen:ch1'));
	assert.equal(gen.length, 3, 'content made 3 fresh ch1 questions');
	assert.ok(
		db.t.runs.find(
			(r) => r.reason === 'agent:analysis' && r.agent === 'content' && r.status === 'done'
		)
	);

	// a second analysis run only sees new answers
	await db.queueRun('analysis', 'results');
	const [again] = await runPending(db, { now: () => now });
	assert.equal(again.output.summary, 'No new answers.');

	// a directive and a second module: the planner shares the time and honours the focus
	await db.upsertModule({
		slug: 'econ',
		title: 'Econ',
		priority: 3,
		meta: { units: [{ key: 'u1', title: 'Supply' }] }
	});
	const econ = db.t.modules.find((m) => m.slug === 'econ');
	await db.upsertItems(
		econ.id,
		[1, 2, 3, 4, 5].map((k) => ({
			key: `e${k}`,
			unit: 'u1',
			kind: 'question',
			position: k,
			est_seconds: 60,
			activity: { type: 'mcq', prompt: '?', choices: ['a', 'b'], answer: 0 }
		}))
	);
	db.t.directives.push({
		text: 'quiz on chapters 3 to 4 next week',
		params: planner.interpret('quiz on chapters 3 to 4 next week', { today: '2027-01-06' }),
		active: true
	});
	await db.queueRun('planner', 'manual');
	await runPending(db, { now: () => now });
	plan = db.t.plans.at(-1);
	assert.ok(new Set(plan.blocks.map((b) => b.module_id)).size === 2, 'both modules get time');
	const first = db.t.items.find((i) => i.id === plan.blocks[0].steps[0]);
	assert.ok(
		['ch1', 'ch3', 'ch4'].includes(first.unit),
		'due reviews or the focus chapters come first'
	);
	assert.ok(plan.blocks[0].reason.includes('focus'));
});

test('planner reads plain-words directives', () => {
	assert.deepEqual(
		planner.interpret('quiz on chapters 1 to 3 next week', { today: '2027-01-06' }),
		{
			units: ['ch1', 'ch2', 'ch3'],
			until: '2027-01-17',
			kind: 'exam_prep'
		}
	);
	assert.deepEqual(planner.interpret('focus ch 2, 5', { today: '2027-01-06' }).units, [
		'ch2',
		'ch5'
	]);
	assert.equal(planner.interpret('midterm in 3 days', { today: '2027-01-06' }).until, '2027-01-09');
});

test('analysis: right answers spread out, wrong ones come back soon', () => {
	const s = settingsFor(spec('analysis'), analysis.defaults);
	const item = { id: 'i', module_id: 'm', unit: 'ch1', kind: 'question' };
	const day = (d) => new Date(2027, 0, d, 9).toISOString();
	const run = (attempts, mastery = {}) =>
		analysis.run({ items: [item], modules: [{ id: 'm', slug: 's' }], mastery, attempts }, s)
			.effects[0].rows[0];
	let st = run([{ item_id: 'i', correct: true, created_at: day(1) }]);
	assert.equal(st.state.interval_days, 1);
	st = run([{ item_id: 'i', correct: true, created_at: day(2) }], { i: st });
	assert.equal(st.state.interval_days, 3);
	st = run([{ item_id: 'i', correct: true, created_at: day(5) }], { i: st });
	assert.equal(st.state.interval_days, Math.round(3 * 2.7));
	st = run([{ item_id: 'i', correct: false, created_at: day(13) }], { i: st });
	assert.equal(st.state.lapses, 1);
	assert.equal(st.strength, 0.15);
});
