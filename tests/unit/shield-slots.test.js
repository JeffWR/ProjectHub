// Placing the day around the calendar, and keeping it current as the day goes.
import test from 'node:test';
import assert from 'node:assert/strict';
import * as T from '../../src/lib/shield/slots.js';

const timeZone = 'America/Los_Angeles';
const date = '2027-01-05';
const at = (h, d = date) => T.instant(d, h, timeZone);
const day = (o = {}) => ({
	date,
	floor: [
		{ ref: 'apply', title: 'Apply to one role', minutes: 20 },
		{ ref: 'skills', title: '20 min of skills', minutes: 20 },
		{ ref: 'train', title: 'Easy run', minutes: 30 }
	],
	lessons: [1, 2, 3].map((i) => ({ ref: `study:a/${i}`, key: `a/${i}`, course: 'A 1', topic: 'T', title: `L${i}`, minutes: 25 })),
	picks: { n: 2, minutes: 60, options: [{ ref: 'ask:1', title: 'Report', minutes: 20 }] },
	held: [],
	...o
});
const overlap = (a, b) => a.start < b.end && b.start < a.end;
const clean = (slots, events) => {
	for (const [i, a] of slots.entries()) {
		for (const b of slots.slice(i + 1)) assert.ok(!overlap(a, b), `${a.ref} overlaps ${b.ref}`);
		for (const e of events) assert.ok(a.fixed || !overlap(a, { start: new Date(e.start).toISOString(), end: new Date(e.end).toISOString() }), `${a.ref} overlaps ${e.title}`);
	}
};

test('local hours turn into the right instant, on both sides of a clock change', () => {
	assert.equal(at(8.5), '2027-01-05T16:30:00.000Z');
	assert.equal(at(8.5, '2027-07-05'), '2027-07-05T15:30:00.000Z');
	assert.equal(at(1, '2027-03-14'), '2027-03-14T09:00:00.000Z');
	assert.equal(at(8, '2027-03-14'), '2027-03-14T15:00:00.000Z');
});

test('everything gets a time in the gaps, never over an event or lunch', () => {
	const events = [
		{ title: 'Class', kind: 'class', start: at(9), end: at(11) },
		{ title: 'Lab', kind: 'class', start: at(13), end: at(16.5) },
		{ title: 'Yesterday', kind: 'personal', start: at(9, '2027-01-04'), end: at(20, '2027-01-04') }
	];
	const d = T.schedule(day(), { events, timeZone, hour: 7 });
	assert.equal(d.slots.length, 7);
	assert.deepEqual(d.noSlot, []);
	clean(d.slots, [...events, { title: 'lunch', start: at(12), end: at(13) }]);
	assert.equal(d.slots[0].ref, 'study:a/1');
	assert.equal(d.slotsNote, '');
});

test('a day made late starts from now, and says what no longer fits', () => {
	const d = T.schedule(day(), { events: [], timeZone, hour: 20 });
	assert.ok(d.slots.every((s) => s.start >= at(20) && s.end <= at(22)));
	assert.ok(d.noSlot.length >= 2 && d.slots.length + d.noSlot.length === 7);
	assert.equal(T.schedule(day(), { events: [], timeZone, hour: 22.5 }).slots.length, 0);
});

test('a session already on the calendar is used as it is', () => {
	const events = [{ title: 'Swim', kind: 'training', start: at(6), end: at(7) }];
	const s = T.schedule(day(), { events, timeZone, hour: 5 }).slots.find((x) => x.ref === 'train');
	assert.deepEqual([s.start, s.fixed], [at(6), true]);
	assert.ok(!T.schedule(day(), { events, timeZone, hour: 9 }).slots.find((x) => x.ref === 'train').fixed);
});

const live = (done = [], picked = []) => ({ done: new Set(done), picked, auto: {} });

test('a block whose time passed unfinished moves to the next free time; done blocks stay', () => {
	const ctx = { events: [{ title: 'Dinner', kind: 'personal', start: at(18), end: at(19) }], timeZone, hour: 7 };
	const d = T.schedule(day(), ctx);
	const now = new Date(at(15));
	const p = T.livePlan(d, ctx, live(['study:a/1', 'apply']), now);
	for (const r of ['study:a/1', 'apply'])
		assert.deepEqual(p.slots.find((s) => s.ref === r).start, d.slots.find((s) => s.ref === r).start);
	const open = p.slots.filter((s) => !['study:a/1', 'apply'].includes(s.ref));
	assert.ok(open.every((s) => new Date(s.end) > now), 'nothing open is left in the past');
	assert.ok(p.slots.find((s) => s.ref === 'skills').moved);
	assert.equal(p.slots.length + p.noSlot.length, 7);
	clean(p.slots, ctx.events);
});

test('picked tasks take the time kept for picks, each with its own block', () => {
	const ctx = { events: [], timeZone, hour: 7 };
	const d = T.schedule(day({ picks: { n: 2, minutes: 60, options: [{ ref: 'ask:1', title: 'Report', minutes: 20 }, { ref: 'task:2', title: 'Fix bug', minutes: 25 }] } }), ctx);
	assert.ok(d.slots.some((s) => s.ref === 'picks'));
	const p = T.livePlan(d, ctx, live([], ['ask:1', 'task:2']), new Date(at(7)));
	assert.ok(!p.slots.some((s) => s.ref === 'picks'));
	const kept = d.slots.find((s) => s.ref === 'picks');
	assert.equal(p.slots.find((s) => s.ref === 'ask:1').start, kept.start);
	assert.ok(p.slots.find((s) => s.ref === 'task:2').start >= kept.start);
	clean(p.slots, []);
});

test('a day saved before slots existed still gets times', () => {
	const p = T.livePlan(day(), { events: [], timeZone }, live(), new Date(at(9)));
	assert.ok(p.slots.length >= 6 && p.slots.every((s) => s.start >= at(9)));
});

test('next up is the block on now, then the next one, then one with no time', () => {
	const d = T.schedule(day(), { events: [], timeZone, hour: 7 });
	const first = d.slots[0];
	const during = new Date(new Date(first.start).getTime() + 6e4);
	assert.deepEqual([T.nextUp(d, live(), during).ref, T.nextUp(d, live(), during).now], [first.ref, true]);
	assert.notEqual(T.nextUp(d, live([first.ref]), during).ref, first.ref);
	assert.equal(T.nextUp({ slots: [], noSlot: ['apply'] }, live(), during).ref, 'apply');
	assert.equal(T.nextUp({ slots: [], noSlot: ['apply'] }, live(['apply']), during), null);
});

test('a light day with a fourth lesson places it too', () => {
	const lessons = [1, 2, 3, 4].map((i) => ({ ref: `study:a/${i}`, key: `a/${i}`, title: `L${i}`, minutes: 20 }));
	const d = T.schedule(day({ lessons }), { events: [], timeZone, hour: 7 });
	assert.ok(d.slots.some((s) => s.ref === 'study:a/4'));
});
