// The level week: seven days planned together.
import test from 'node:test';
import assert from 'node:assert/strict';
import * as W from '../../src/lib/shield/week.js';
import { addDays, weekday } from '../../src/lib/shield/engine.js';

const date = '2027-01-05'; // a Tuesday
const node = (course, key, position) => ({ node_key: key, parent_key: null, course, kind: 'subtopic', title: key, position, solves: 'x' });
const nodes = ['A 1', 'B 2'].flatMap((c) => Array.from({ length: 20 }, (_, i) => node(c, `${c}/${i}`, i)));
const ctx = (o = {}) => ({ date, timeZone: 'America/Los_Angeles', sleep: [], training: [], activities: [], landmarks: [], apps: [], tasks: [], nodes, events: [], marks: [], asks: [], contents: {}, ...o });
const train = (n, minutes) => ({ id: `t${n}`, date: addDays(date, n), sport: 'bike', title: 'Key: Long ride', target_minutes: minutes });
const ask = (minutes, o = {}) => ({ id: 'a1', title: 'Edit', minutes, priority: 2, source: 'Content', created_at: '2027-01-01', ...o });

test('lessons go where the room is: fewest on the long training day, order kept, none twice', () => {
	const d = W.levelWeek(ctx({ training: [train(4, 200)] }));
	assert.equal(d.week.length, 7);
	const counts = d.week.map((x) => x.lessons.length);
	assert.equal(counts[4], Math.min(...counts));
	assert.ok(counts.every((c) => c >= 1 && c <= W.WEEK.perDay));
	assert.equal(counts.reduce((a, b) => a + b), W.WEEK.lessons);
	const keys = d.week.flatMap((x) => x.lessons.map((l) => l.key));
	assert.equal(new Set(keys).size, keys.length);
	for (const c of ['A 1', 'B 2']) {
		const n = keys.filter((k) => k.startsWith(c)).map((k) => Number(k.split('/')[1]));
		assert.deepEqual(n, [...n].sort((a, b) => a - b), 'taught in order');
	}
	assert.deepEqual(d.week[0].lessons, d.lessons);
	assert.ok(d.week.every((x) => x.lessons.length === 1 || x.load <= x.room * W.WEEK.upTo));
	assert.deepEqual(d.week[4].training, [{ title: 'Long ride', minutes: 200 }]);
});

test('a bad night moves lessons off today and the week picks them up', () => {
	const good = W.levelWeek(ctx());
	const bad = W.levelWeek(ctx({ sleep: [{ date, sleep_hours: 4.5 }] }));
	assert.ok(bad.lessons.length < good.lessons.length);
	assert.ok(bad.week.slice(1).flatMap((d) => d.lessons).length > good.week.slice(1).flatMap((d) => d.lessons).length);
	const all = (d) => d.week.flatMap((x) => x.lessons.map((l) => l.key)).sort();
	assert.ok(all(bad).length >= all(good).length - 1, 'the week still takes nearly all of them');
});

test('held work is booked on the first later day with room, and says which', () => {
	const events = [{ title: 'Class', start: '2027-01-05T16:00:00Z', end: '2027-01-06T05:00:00Z', kind: 'class' }];
	const d = W.levelWeek(ctx({ events, asks: [ask(60)] }));
	const day = d.week.find((x) => x.booked.length);
	assert.equal(d.held[0].back, day.date);
	assert.match(d.held[0].reason, /Booked for (tomorrow|\w+day)\./);
	assert.ok(d.week.slice(1).every((x) => x.load <= x.room));
});

test('work too big for any day is split over the week, and finished parts come off it', () => {
	const c = ctx({ asks: [ask(260)] });
	const d = W.levelWeek(c);
	const now = d.picks.options.find((o) => o.ref.startsWith('part:'));
	const later = d.week.flatMap((x) => x.booked).reduce((s, b) => s + b.minutes, 0);
	assert.equal(now.minutes + later, 260);
	assert.match(d.held[0].reason, new RegExp(`in parts: .* today, .*${weekday(d.week.find((x) => x.booked.length).date)}`));
	assert.ok(d.week.slice(1).every((x) => x.load <= x.room));
	const next = W.withProgress({ ...c, marks: [{ date, ref: now.ref, mark: 'done' }] });
	assert.equal(next.asks[0].minutes, 260 - now.minutes);
	assert.equal(W.withProgress({ ...c, marks: [{ date, ref: W.partRef(260, 'ask:a1'), mark: 'done' }] }).asks.length, 0);
});

test('the pace says when each course is done, against its exam', () => {
	const landmarks = [{ kind: 'landmark', area: 'acad', title: 'A 1 Midterm 1', day: addDays(date, 12) }];
	const [a, b] = W.levelWeek(ctx({ landmarks })).pace;
	assert.equal(a.left, 20);
	assert.ok(a.week > b.week, 'the course with the exam gets more of the week');
	assert.ok(a.by && a.by <= addDays(date, 14));
	assert.match(W.paceText(a), /^A 1: 20 left, \d+ this week, done about Jan \d+\. Midterm 1 is Jan 17$/);
	assert.equal(W.levelWeek(ctx({ landmarks: [{ ...landmarks[0], day: addDays(date, 2) }] })).pace[0].late, true);
});

test('nothing left to teach is a quiet week, not an error', () => {
	const d = W.levelWeek(ctx({ nodes: [] }));
	assert.deepEqual([d.lessons.length, d.pace.length, d.week.length], [0, 0, 7]);
});

test("Today's design: the week is levelled and today's part has a time for everything", async () => {
	const { design } = await import('../../src/lib/shield/design.js');
	const d = design.finish(null, { ...ctx(), hour: 7 });
	assert.equal(d.week.length, 7);
	const refs = new Set([...d.slots.map((s) => s.ref), ...d.noSlot]);
	for (const x of [...d.floor, ...d.lessons]) assert.ok(refs.has(x.ref), `${x.ref} has a time or is listed`);
});
