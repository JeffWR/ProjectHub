import { test } from 'node:test';
import assert from 'node:assert/strict';
import * as tw from '../../src/lib/trainingWeek.js';

const MON = tw.dayNo('2026-12-21');
const act = (o) => ({ id: o.start + o.sport, name: 'x', moving_time_s: 3600, distance_m: 0, elevation_m: 0, ...o });
const row = (date, title, target_minutes = 60, notes = '') => ({ date, title, target_minutes, notes, done: false });

test('weeks start on Monday, also across the 1970 epoch', () => {
	assert.equal(tw.mondayOf(tw.dayNo('2026-12-27')), MON);
	assert.equal(tw.mondayOf(MON), MON);
	assert.equal(tw.mondayOf(-3), -3); // Dec 29 1969 was a Monday
	assert.equal(tw.fmtDay(MON), 'Dec 21');
});

test('one session recorded by two devices counts once', () => {
	const l = tw.sessions([
		act({ id: 'watch', sport: 'bike', start: '2026-12-21T17:00:00', moving_time_s: 3500 }),
		act({ id: 'zwift', sport: 'bike', start: '2026-12-21T17:01:00', moving_time_s: 3600 }),
		act({ id: 'run', sport: 'run', start: '2026-12-21T17:30:00' })
	]);
	assert.deepEqual(l.map((a) => a.id).sort(), ['run', 'zwift']);
});

test('a day joins its plan rows, and a race day reads as one race', () => {
	const p = tw.planDay([row('2026-12-21', 'Key: Run 4 mi', 36, 'Easy.'), row('2026-12-21', 'Strength', 20)], MON);
	assert.deepEqual([p.title, p.key, p.minutes, p.notes], ['Run 4 mi + Strength', true, 56, 'Easy.']);
	assert.equal(tw.planDay([row('2026-12-21', 'Race: Swim'), row('2026-12-21', 'Race: Bike')], MON).title, 'Race: Swim + Bike');
	assert.equal(tw.planDay([], MON), null);
});

test('a week shows what is done, what is left, and a long run already covered', () => {
	const l = tw.sessions([act({ sport: 'run', start: '2026-12-25T09:00:00', distance_m: 21800, moving_time_s: 6600 })]);
	const plan = [row('2026-12-21', 'Easy run 4 mi'), row('2026-12-26', 'Key: Long run 8 mi', 72), row('2026-12-27', 'Ride', 90)];
	const w = tw.buildWeek(l, plan, MON, MON + 5);
	assert.equal(w.days[4].doneMin, 110);
	assert.equal(w.days[0].left, 0); // the past is not still to come
	assert.equal(w.days[5].left, 0);
	assert.equal(w.days[5].covered.day, MON + 4);
	assert.equal(w.days[6].left, 90);
	assert.equal(w.plannedHours, 3.7);
});

test('comparison uses the four weeks before', () => {
	const l = tw.sessions([0, 7, 14, 21, 28].map((k) => act({ sport: 'run', start: `${new Date((MON - k) * 864e5).toISOString().slice(0, 10)}T09:00:00`, moving_time_s: k ? 3600 : 7200 })));
	const c = tw.compareWeeks(l, MON);
	assert.equal(c.weeks.length, 13);
	assert.equal(c.average, 1);
	assert.equal(c.text, '2.0× your recent average');
	assert.equal(tw.compareWeeks([], MON).text, 'Week by week');
});

test('season counts weeks from the plan and finds the next race', () => {
	const s = tw.season([row('2026-12-14', 'Run'), row('2027-01-31', 'Race: Zot Trot'), row('2027-10-03', 'Race: Marathon')], MON + 6);
	assert.deepEqual([s.week, s.total, s.race], [2, 42, { name: 'Zot Trot', days: 35 }]);
	assert.equal(tw.season([], MON), null);
});
