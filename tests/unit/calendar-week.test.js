import { test } from 'node:test';
import assert from 'node:assert/strict';
import * as w from '../../src/lib/year/week.js';

test('a drag snaps to quarter hours and runs either way', () => {
	assert.deepEqual(w.dragSpan(14 * 60 + 7, 17 * 60 - 4), { start: 840, end: 1020 }); // 2 to 5 PM
	assert.deepEqual(w.dragSpan(17 * 60, 14 * 60), { start: 840, end: 1020 }); // dragged upwards
	assert.deepEqual(w.dragSpan(600, 600), { start: 600, end: 615 }); // at least one step
	assert.deepEqual(w.dragSpan(1430, 1500), { start: 1425, end: 1440 }); // kept inside the day
	assert.equal(w.minutesAt(48 * 2.5, 48), 150);
	assert.equal(w.minutesAt(-10, 48), 0);
});

test('moving keeps the length, stretching keeps the start', () => {
	assert.deepEqual(w.shift({ start: 540, end: 600 }, 38), { start: 585, end: 645 });
	assert.deepEqual(w.shift({ start: 1380, end: 1440 }, 120), { start: 1380, end: 1440 });
	assert.deepEqual(w.stretch({ start: 540, end: 600 }, 700), { start: 540, end: 705 });
	assert.deepEqual(w.stretch({ start: 540, end: 600 }, 500), { start: 540, end: 555 });
});

test('times read the way people say them', () => {
	assert.equal(w.fmtTime(0), '12 AM');
	assert.equal(w.fmtTime(870), '2:30 PM');
	assert.equal(w.fmtSpan(840, 1020), '2 to 5 PM');
	assert.equal(w.fmtSpan(690, 780), '11:30 AM to 1 PM');
	assert.equal(w.fmtSpan(1320, 1440), '10 PM to 12 AM');
	assert.equal(w.fmtLength(90), '1h 30m');
	assert.equal(w.fmtLength(45), '45 min');
});

test('a block saves as local times and reads back on the same day', () => {
	const r = w.toRange('2027-01-04', 840, 1020);
	assert.deepEqual(w.fromIso(r.start), { day: '2027-01-04', min: 840 });
	assert.deepEqual(w.fromIso(r.end), { day: '2027-01-04', min: 1020 });
	const m = w.toRange('2027-01-04', 0, 1440); // to midnight
	assert.deepEqual(w.fromIso(m.end), { day: '2027-01-05', min: 0 });
});

test('blocks land on their days, cut at midnight', () => {
	const days = ['2027-01-04', '2027-01-05'];
	const late = {
		id: 'a',
		title: 'Late',
		kind: 'personal',
		...w.toRange('2027-01-04', 1380, 1440 + 60)
	};
	late.end = w.toRange('2027-01-05', 60, 60).start;
	const map = w.blocksByDay(
		[late, { id: 'b', title: 'Empty', kind: 'work', ...w.toRange('2027-01-04', 600, 600) }],
		days
	);
	assert.deepEqual(
		map.get('2027-01-04').map((b) => [b.id, b.start, b.end]),
		[['a', 1380, 1440]]
	);
	assert.deepEqual(
		map.get('2027-01-05').map((b) => [b.id, b.start, b.end]),
		[['a', 0, 60]]
	);
});

test('blocks that overlap sit side by side', () => {
	const b = (id, start, end) => ({ id, start, end });
	const out = w.layout([b('a', 540, 660), b('b', 600, 720), b('c', 690, 750), b('d', 800, 860)]);
	const get = (id) => out.find((x) => x.id === id);
	assert.deepEqual([get('a').col, get('b').col, get('c').col], [0, 1, 0]);
	assert.equal(get('a').cols, 2);
	assert.deepEqual([get('d').col, get('d').cols], [0, 1]);
});

test('the first free time skips what is already there', () => {
	const busy = [
		{ start: 480, end: 600 },
		{ start: 630, end: 700 }
	];
	assert.equal(w.firstFree(busy, 30), 600);
	assert.equal(w.firstFree(busy, 60), 720);
	assert.equal(w.firstFree([], 45, 900), 900);
});

test('every module task gets a day, and a placed one leaves the strip', () => {
	const days = ['2027-01-04', '2027-01-05', '2027-01-09'];
	const tasks = w.moduleTasks({
		days,
		today: '2027-01-05',
		training: [
			{
				id: 't1',
				date: '2027-01-04',
				sport: 'bike',
				title: 'Long ride',
				target_minutes: 150,
				done: false
			}
		],
		studyPlans: [
			{
				id: 'old',
				date: '2027-01-05',
				blocks: [{ id: 'x', title: 'Old plan', minutes: 20 }],
				created_at: '2027-01-05T07:00:00Z'
			},
			{
				id: 'p1',
				date: '2027-01-05',
				blocks: [{ id: 'b1', title: 'Law of large numbers', minutes: 40 }],
				created_at: '2027-01-05T08:00:00Z'
			}
		],
		apps: [
			{
				id: 'c1',
				company: 'Acme',
				role: 'SWE intern',
				status: 'applied',
				follow_up: '2027-01-09',
				closes_on: null
			},
			{
				id: 'c2',
				company: 'Beta',
				role: '',
				status: 'to_apply',
				follow_up: null,
				closes_on: '2027-01-05'
			}
		]
	});
	const titles = (d) => tasks.get(d).map((t) => t.title);
	assert.deepEqual(titles('2027-01-04'), ['Long ride']); // past day: no application target
	assert.deepEqual(titles('2027-01-05'), [
		'Law of large numbers',
		'Apply to 5 roles',
		'Last day to apply: Beta'
	]);
	assert.deepEqual(titles('2027-01-09'), ['Follow up: Acme, SWE intern']); // Saturday: no target
	assert.equal(tasks.get('2027-01-04')[0].minutes, 150);
	const placed = [{ id: 'e', source: 'learning:p1:b1' }];
	assert.deepEqual(
		w.unplaced(tasks.get('2027-01-05'), placed).map((t) => t.title),
		['Apply to 5 roles', 'Last day to apply: Beta']
	);
});
