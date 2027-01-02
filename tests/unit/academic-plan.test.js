// Courses planned by the academic engine, inside Shield's day.
import test from 'node:test';
import assert from 'node:assert/strict';
import * as A from '../../src/lib/academic/plan.js';
import { noteKeys } from '../../src/lib/academic/notes.js';
import { levelWeek } from '../../src/lib/shield/week.js';
import { liveStatus, isLocked, addDays } from '../../src/lib/shield/engine.js';
import { schedule } from '../../src/lib/shield/slots.js';
import outline from '../../src/lib/study/tree/outline.json' with { type: 'json' };

const date = '2027-01-04';
const item = (n, topic, activity = 'learn') => ({
	day: addDays(date, n),
	topic_id: `stats120b-${topic}`,
	activity,
	title: topic,
	minutes: 30,
	why: ''
});
const row = {
	course_id: 'stats120b',
	plan: { date, week: [item(0, 'T01'), item(2, 'T01'), item(2, 'T02', 'review')] }
};
const nodes = ['Stats 120B', 'Econ 1'].flatMap((course) =>
	Array.from({ length: 12 }, (_, i) => ({
		node_key: `${course}/${i}`,
		parent_key: null,
		course,
		title: `${i}`,
		position: i,
		solves: 'x'
	}))
);
const context = (rows = [row], on = date, o = {}) => {
	const plans = A.activePlans(rows, nodes, on);
	return {
		date: on,
		timeZone: 'America/Los_Angeles',
		sleep: [], training: [], activities: [], landmarks: [], apps: [], tasks: [],
		events: [], marks: [], asks: [], contents: {}, sessions: [],
		nodes: A.unplanned(nodes, plans),
		plans,
		...o
	};
};
const stats = (d) => d.lessons.filter((l) => l.course === 'Stats 120B');

test('a planned course shows only its own items, on its own days', () => {
	const day = levelWeek(context());
	assert.deepEqual(day.week.map((d) => stats(d).map((l) => l.title)), [['T01'], [], ['T01', 'T02'], [], [], [], []]);
	assert.ok(day.week.flatMap(stats).every((l) => l.planned));
	assert.ok(day.week.flatMap((d) => d.lessons).some((l) => l.course === 'Econ 1'), 'other courses still get lessons');
	assert.ok(day.week.every((d) => d.lessons.length >= 1 && d.lessons.length <= 4));
	const econ = day.week.flatMap((d) => d.lessons).filter((l) => !l.planned).map((l) => l.key);
	assert.equal(new Set(econ).size, econ.length, 'none twice');
	assert.deepEqual(day.week[0].lessons, day.lessons);
	assert.ok(!day.pace.some((p) => p.course === 'Stats 120B'));
});

test('its item comes first, gets a time and opens its session', () => {
	const day = schedule(levelWeek(context()), context());
	assert.equal(day.lessons[0].ref, 'class:stats120b-T01');
	assert.equal(day.lessons[0].href, '/study/session?course=stats120b&topic=stats120b-T01');
	assert.ok(day.slots.some((s) => s.ref === 'class:stats120b-T01'));
	assert.ok(!day.floor.some((f) => f.from?.key.startsWith('stats120b')));
});

test('a day with no room still keeps the planned item', () => {
	const events = [{ title: 'x', start: '2027-01-04T16:00:00Z', end: '2027-01-05T06:00:00Z', kind: 'class' }];
	const day = levelWeek(context([row], date, { events }));
	assert.deepEqual(day.lessons.map((l) => l.title), ['T01']);
	assert.equal(day.picks.minutes, 0);
});

test('a finished session ticks the item, and a tap cannot undo it', () => {
	const sessions = [
		{ topic_id: 'stats120b-T01', day: date, status: 'finished' },
		{ topic_id: 'stats120b-T02', day: date, status: 'open' }
	];
	const ctx = context([row], date, { sessions });
	const live = liveStatus(levelWeek(ctx), ctx);
	assert.ok(live.done.has('class:stats120b-T01') && !live.done.has('class:stats120b-T02'));
	assert.ok(isLocked(live, 'class:stats120b-T01'));
});

test('without a current plan Shield teaches the course itself again', () => {
	assert.equal(A.activePlans([row], nodes, addDays(date, 6)).length, 1);
	for (const c of [context([row], addDays(date, 7)), context(null), context([])]) {
		assert.equal(c.plans.length, 0);
		assert.ok(levelWeek(c).week.flatMap(stats).length > 0);
	}
});

test('every note a topic points to exists in the Study map', () => {
	const keys = new Set(outline.map((n) => n.node_key));
	for (let i = 1; i <= 19; i++)
		for (const k of noteKeys(`stats120b-T${String(i).padStart(2, '0')}`)) assert.ok(keys.has(k), k);
	assert.deepEqual(noteKeys('stats120b-T10'), []);
});
