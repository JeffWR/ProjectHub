// The week strips and the month of dots beside Today.
import test from 'node:test';
import assert from 'node:assert/strict';
import { instant } from '../../src/lib/shield/slots.js';
import { dayBars, barBox, eventBars } from '../../src/lib/shield/strips.js';
import { monthDots, nextDates } from '../../src/lib/shield/month.js';

const timeZone = 'America/Los_Angeles';
const date = '2027-01-06'; // a Wednesday
const at = (h, d = date) => instant(d, h, timeZone);
const ctx = (events = []) => ({ timeZone, events });
const wed = {
	date,
	lessons: [1, 2].map((i) => ({ ref: `study:a/${i}`, title: `L${i}`, minutes: 25 })),
	training: [{ title: 'Tempo run', minutes: 50 }],
	booked: [{ ref: 'ask:1', title: 'Edit video', minutes: 60 }]
};

test('a future day places its lessons, training and booked work around the calendar', () => {
	const bars = dayBars(
		wed,
		ctx([{ title: 'Lecture', start: at(9), end: at(10.5), kind: 'class' }])
	);
	assert.deepEqual(bars.map((b) => b.kind).sort(), [
		'booked',
		'event',
		'lesson',
		'lesson',
		'train'
	]);
	const lecture = bars.find((b) => b.kind === 'event');
	assert.deepEqual([lecture.a, lecture.b], [9, 10.5]);
	for (const b of bars.filter((b) => b.kind !== 'event'))
		assert.ok(b.b <= 9 || b.a >= 10.5, `${b.title} overlaps the lecture`);
});

test('training already on the calendar is not placed twice', () => {
	const bars = dayBars(wed, ctx([{ title: 'Run', start: at(17), end: at(18), kind: 'training' }]));
	assert.equal(bars.filter((b) => b.kind === 'train').length, 1);
	assert.equal(bars.find((b) => b.kind === 'train').a, 17);
});

test('today uses its live plan', () => {
	const plan = { slots: [{ ref: 'train', title: 'Run', start: at(16), end: at(17) }] };
	const bars = dayBars(wed, ctx(), plan, (s) => s.ref);
	assert.deepEqual(bars, [{ a: 16, b: 17, kind: 'train', title: 'Run' }]);
});

test('an event that runs past midnight is cut at the day edge', () => {
	const [b] = eventBars(
		[{ title: 'Late', start: at(23), end: at(1, '2027-01-07') }],
		date,
		timeZone
	);
	assert.deepEqual([b.a, b.b], [23, 24]);
});

test('bars sit inside the strip', () => {
	assert.deepEqual(barBox({ a: 6, b: 14 }), { left: 0, width: 50 });
	assert.deepEqual(barBox({ a: 3, b: 4 }).left, 0);
	assert.ok(barBox({ a: 21.9, b: 23 }).left + barBox({ a: 21.9, b: 23 }).width <= 100.7);
});

test('the month is two rows of dots, coloured by the calendar', () => {
	const items = [
		{ kind: 'landmark', day: '2027-01-05', end_day: null, area: 'acad', title: 'Quiz' },
		{ kind: 'plan', day: '2027-01-20', end_day: null, area: 'tri', title: 'Zot Trot' },
		{ kind: 'landmark', day: '2027-01-08', end_day: '2027-01-11', area: 'usaco', title: 'Contest' }
	];
	const [a, b] = monthDots(items, '2027-01-02');
	assert.equal(a.length, 16);
	assert.equal(b.length, 15);
	assert.ok(a[1].today);
	assert.ok(a[0].past);
	assert.equal(a[4].color, '#4c8dff');
	assert.ok(a[4].big);
	assert.ok(!b[3].big, 'a plan is a plain coloured dot');
	assert.equal(a.filter((d) => d.items[0]?.title === 'Contest').length, 4);
	assert.deepEqual(
		nextDates([a, b], '2027-01-02').map((d) => d.n),
		[5, 8, 9]
	);
});

test('February has 28 dots', () => {
	const [a, b] = monthDots([], '2027-02-10');
	assert.equal(a.length + b.length, 28);
});
