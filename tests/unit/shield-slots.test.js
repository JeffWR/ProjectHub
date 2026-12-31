// Placing the day around the calendar, and the calendar file a phone reads.
import test from 'node:test';
import assert from 'node:assert/strict';
import * as T from '../../src/lib/shield/slots.js';
import { buildIcs, fold, lessonText, plain } from '../../src/lib/shield/ics.js';
import { serveFeed } from '../../src/lib/shield/feed.js';
import { sha256 } from '../../src/lib/shield/sha.js';
import { toLesson } from '../../src/lib/shield/lesson.js';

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

test('a slipped day is fitted into what is left, finished blocks stay where they were', () => {
	const ctx = { events: [{ title: 'Dinner', kind: 'personal', start: at(18), end: at(19) }], timeZone, hour: 7 };
	const d = T.schedule(day(), ctx);
	const done = new Set(['study:a/1', 'apply']);
	const n = T.refit(d, ctx, done, { hour: 15 });
	for (const r of done) assert.deepEqual(n.slots.find((s) => s.ref === r), d.slots.find((s) => s.ref === r));
	assert.ok(n.slots.filter((s) => !done.has(s.ref)).every((s) => s.start >= at(15)));
	assert.equal(n.slots.length + n.noSlot.length, 7);
	clean(n.slots, ctx.events);
	const one = T.refit(d, ctx, new Set(), { hour: 7, only: 'skills' });
	assert.ok(one.slots.find((s) => s.ref === 'skills').start > d.slots.find((s) => s.ref === 'skills').start);
	assert.deepEqual(one.slots.filter((s) => s.ref !== 'skills'), d.slots.filter((s) => s.ref !== 'skills'));
});

const content = {
	solves: 'How spread out is $\\bar{x}$?',
	sections: [{ heading: 'Idea', md: '## Idea\n**Spread** is $\\frac{\\sigma}{\\sqrt{n}}$; it, shrinks.\n- one\n- two' }],
	problems: '1. Find it.\n\n**Solution.** $\\alpha \\le 5$'
};

test('the lesson is written out in full, in symbols, with the answers last', () => {
	const t = lessonText(toLesson({ node_key: 'a/1', course: 'A 1', title: 'L1', content }, 'T'), 'https://x.test');
	assert.doesNotMatch(t, /\\frac|\\bar|\$|\*\*|^#/m);
	assert.match(t, /σ/);
	assert.ok(t.endsWith('https://x.test'));
	assert.ok(lessonText(toLesson({ node_key: 'a', title: 'a', content: { sections: [{ heading: 'x', md: 'word '.repeat(4000) }] } }, 'T'), 'u').length <= 7500);
	assert.equal(plain('costs [this](https://a.test/b)'), 'costs this https://a.test/b');
});

test('stacked fractions and arrows keep their meaning in symbols', () => {
	assert.equal(plain('$\\frac{a - b}{\\frac{\\sigma}{\\sqrt{n}}}$'), '(a - b)/(σ/√n)');
	assert.equal(plain('$\\frac{d}{dy}g$ and $X_n \\xrightarrow{d} N$'), 'd/dy g and Xₙ →ᵈ N');
});

test('the file is a valid calendar: escaped, folded at 75 bytes, one entry per block', () => {
	const d = T.schedule(day(), { events: [], timeZone, hour: 7 });
	const ics = buildIcs([{ plan: d, contents: { 'a/1': content }, done: new Set(['apply']), updated: '2027-01-05T15:10:00Z' }]);
	const lines = ics.split('\r\n');
	assert.equal(lines.at(-1), '');
	assert.ok(lines.every((l) => Buffer.byteLength(l) <= 75 && !/\n/.test(l)));
	const flat = ics.replace(/\r\n /g, '');
	assert.equal((flat.match(/BEGIN:VEVENT/g) ?? []).length, 7);
	assert.equal((flat.match(/BEGIN:VALARM/g) ?? []).length, 6, 'no alert for what is done');
	assert.match(flat, /DTSTART:20270105T163000Z/);
	assert.match(flat, /SUMMARY:✓ Apply to one role/);
	assert.match(flat, /\\; it\\, shrinks\.\\n/);
	assert.equal(new Set(flat.match(/^UID:.*$/gm)).size, 7);
	assert.ok(fold('é'.repeat(100)).split('\r\n').every((l) => Buffer.byteLength(l) <= 75));
	assert.equal(fold('é'.repeat(100)).replace(/\r\n /g, ''), 'é'.repeat(100));
});

test('a wrong key gets nothing, and never reaches the data', async () => {
	const asked = [];
	const sb = { from: (t) => (asked.push(t), { select: () => ({ eq: (_, v) => ({ maybeSingle: async () => (asked.push(v), { data: null, error: null }) }) }) }) };
	assert.equal(await serveFeed(sb, ''), null);
	assert.equal(await serveFeed(sb, null), null);
	assert.deepEqual(asked, []);
	const key = 'k'.repeat(43);
	assert.equal(await serveFeed(sb, key), null);
	assert.deepEqual(asked, ['shield_feeds', await sha256(key)]);
});
