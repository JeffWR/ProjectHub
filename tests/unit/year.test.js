import { test } from 'node:test';
import assert from 'node:assert/strict';
import * as y from '../../src/lib/year/core.js';

const it = (o) => ({ id: o.title, kind: 'landmark', end_day: null, area: 'life', title: 'x', ...o });

test('a year has every day once, leap years included', () => {
	assert.equal(y.yearDays(2027).length, 365);
	assert.equal(y.yearDays(2028).length, 366);
	assert.equal(new Set(y.yearDays(2028).map((d) => d.day)).size, 366);
	assert.deepEqual(y.yearDays(2027)[0], { day: '2027-01-01', month: 0, date: 1, weekend: false });
	assert.equal(y.yearDays(2027)[1].weekend, true); // Saturday
});

test('an item that runs several days is on each of them, across a month end', () => {
	const m = y.byDay([it({ day: '2027-01-29', end_day: '2027-02-01' }), it({ kind: 'win', day: '2027-01-29' })]);
	assert.deepEqual([...m.keys()], ['2027-01-29', '2027-01-30', '2027-01-31', '2027-02-01']);
	assert.equal(y.onDay(m, '2027-01-29').win.length, 1);
	assert.equal(y.onDay(m, '2027-05-05').landmark.length, 0);
});

test('dates step over daylight saving and short months', () => {
	assert.equal(y.addDays('2027-03-13', 2), '2027-03-15');
	assert.equal(y.addDays('2026-12-31', 1), '2027-01-01');
	assert.equal(y.addMonths('2027-01-31', 1), '2027-02-28');
	assert.equal(y.addMonths('2027-01-15', -1), '2026-12-15');
	assert.equal(y.daysBetween('2027-03-13', '2027-03-15'), 2);
});

test('opens on the year of the next landmark, else this year', () => {
	assert.equal(y.openingYear([it({ day: '2027-01-04' })], '2026-12-30'), 2027);
	assert.equal(y.openingYear([it({ day: '2026-10-01' })], '2026-12-30'), 2026);
	assert.equal(y.openingYear([], '2026-12-30'), 2026);
});

test('upcoming keeps a landmark until its last day; countdown reads plainly', () => {
	const run = it({ title: 'run', day: '2027-01-08', end_day: '2027-01-11' });
	assert.equal(y.upcoming([run], '2027-01-11').length, 1);
	assert.equal(y.upcoming([run], '2027-01-12').length, 0);
	assert.equal(y.countdown(run, '2027-01-10'), 'Now');
	assert.equal(y.countdown(run, '2027-01-08'), 'Today');
	assert.equal(y.countdown(run, '2027-01-07'), 'Tomorrow');
	assert.equal(y.countdown(run, '2027-01-01'), '7 days');
});
