// Option 3: the day as a budget. The bar always adds up, and trades are honest.
import test from 'node:test';
import assert from 'node:assert/strict';
import { budget, tradeFor, backRef, sizeRef } from '../../src/lib/shield/budget.js';

const date = '2027-01-05';
const day = {
	date,
	base: 240,
	room: 200,
	floor: [{ ref: 'apply', minutes: 20 }, { ref: 'skills', minutes: 20 }, { ref: 'train', minutes: 75 }],
	lessons: [{ ref: 'study:a', title: 'a', minutes: 30 }, { ref: 'study:b', title: 'b', minutes: 20 }],
	picks: { n: 2, minutes: 80, options: [{ ref: 'p', title: 'p', minutes: 50, priority: 2 }] },
	held: [{ ref: 'h', title: 'h', minutes: 100, priority: 1, reason: 'x' }]
};
const on = (...refs) => refs.map((ref) => ({ date, ref, mark: 'picked' }));

test('the bar adds up to the room, and long training is not charged twice', () => {
	const b = budget(day, []);
	assert.equal(b.used, 120); // floor 70 (30 of the 75 min session), lessons 50
	assert.equal(b.free, 80);
	assert.equal(b.segments.reduce((t, s) => t + s.minutes, 0), b.room);
	assert.equal(b.scale, 240);
});
test('spending, and what is short', () => {
	const b = budget(day, on('p'));
	assert.equal(b.free, 30);
	assert.equal(b.asks.find((a) => a.ref === 'h').short, 70);
	assert.equal(b.asks[0].ref, 'h', 'priority order, even while held');
});
test('a trade offers the smallest lesson that is enough, and never the last one', () => {
	const b = budget(day, []);
	assert.equal(tradeFor(b, b.asks[0]).ref, 'study:b');
	const after = budget(day, on(backRef('study:b'), 'h'));
	assert.equal(after.free, 0);
	assert.equal(tradeFor(budget(day, on(backRef('study:b'))), { short: 10 }), null);
	assert.equal(tradeFor(b, { short: 500 }), null);
});
test('the size of the day scales the room only; going over shows as negative', () => {
	assert.equal(budget(day, on(sizeRef('lighter'))).room, 150);
	assert.equal(budget(day, on(sizeRef('fuller'))).room, 250);
	const over = budget(day, on(sizeRef('lighter'), 'p'));
	assert.equal(over.free, -20);
	assert.ok(!over.segments.some((s) => s.id === 'free'));
});
test("yesterday's choices don't carry over, a dropped ask does", () => {
	assert.equal(budget(day, [{ date: '2027-01-04', ref: 'p', mark: 'picked' }]).asks.find((a) => a.ref === 'p').on, false);
	assert.equal(budget(day, [{ date: '2027-01-04', ref: 'p', mark: 'dropped' }]).asks.find((a) => a.ref === 'p').dropped, true);
});
