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

test('weeks run Monday to Sunday and read plainly', () => {
	const w = y.weekDays('2027-01-03'); // a Sunday
	assert.deepEqual([w[0], w[6], w.length], ['2026-12-28', '2027-01-03', 7]);
	assert.equal(y.weekLabel(w), 'Dec 28 to Jan 3, 2027');
	assert.equal(y.weekLabel(y.weekDays('2027-01-04')), 'Jan 4 to 10, 2027');
	assert.equal(y.weekDays('2027-03-14')[6], '2027-03-14'); // the clocks change that day
});

test('a training session reads as sport and length', () => {
	assert.equal(y.sessionLine({ sport: 'bike', title: 'Long ride', target_minutes: 75 }), 'bike · 1h 15m');
	assert.equal(y.sessionLine({ sport: 'swim', title: '', target_minutes: 45 }), '45 min');
	assert.equal(y.sessionLine({ sport: 'rest', title: 'Rest day', target_minutes: null }), 'rest');
	assert.equal(y.sessionLine({ sport: 'other', title: 'Flex day', target_minutes: 0 }), '');
});

test("a race leads its day; students' contests are notes and never count down", () => {
	const contest = it({ title: 'contest', area: 'usaco', day: '2027-01-29', end_day: '2027-02-01' });
	const exam = it({ title: 'exam', area: 'acad', day: '2027-01-31' });
	const race = it({ title: 'race', area: 'tri', day: '2027-01-31' });
	const d = y.onDay(y.byDay([contest, exam, race]), '2027-01-31');
	assert.deepEqual(d.landmark.map((i) => i.title), ['race', 'exam']);
	assert.deepEqual(d.note.map((i) => i.title), ['contest']);
	assert.deepEqual(y.upcoming([contest, race], '2027-01-01').map((i) => i.title), ['race']);
	assert.equal(y.onDay(y.byDay([it({ kind: 'plan', area: 'usaco', day: '2027-01-05' })]), '2027-01-05').plan.length, 1);
});
