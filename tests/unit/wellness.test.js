import { test } from 'node:test';
import assert from 'node:assert/strict';
import * as w from '../../supabase/functions/intervals-sync/map.js';

const SYNCED = '2026-12-31T15:00:00.000Z';

// Shaped like GET /api/v1/athlete/{id}/wellness (extra fields Intervals sends are ignored).
const FAKE = [
	{ id: '2026-12-29', sleepSecs: 27000, sleepScore: 82, restingHR: 48, hrv: 71.36, ctl: 40, weight: 70 },
	{ id: '2026-12-30', sleepSecs: 25321, sleepScore: 77.6, restingHR: 51.4, hrv: 64 },
	{ id: '2026-12-31', sleepSecs: null, sleepScore: null, restingHR: 50, hrv: null },
	{ id: '2027-01-01', ctl: 41, weight: 70 }, // no sleep fields at all: skipped
	{ sleepSecs: 1000 }, // no date: skipped
	{ id: 'bad-date', sleepSecs: 1000 } // not a date: skipped
];

test('maps sleepSecs to hours and copies score, resting HR and HRV', () => {
	assert.deepEqual(w.toRows(FAKE, SYNCED), [
		{ date: '2026-12-29', sleep_hours: 7.5, sleep_score: 82, resting_hr: 48, hrv: 71.4, synced_at: SYNCED },
		{ date: '2026-12-30', sleep_hours: 7.03, sleep_score: 78, resting_hr: 51, hrv: 64, synced_at: SYNCED },
		{ date: '2026-12-31', sleep_hours: null, sleep_score: null, resting_hr: 50, hrv: null, synced_at: SYNCED }
	]);
});

test('bad input gives no rows instead of throwing', () => {
	assert.deepEqual(w.toRows(null, SYNCED), []);
	assert.deepEqual(w.toRows({ error: 'x' }, SYNCED), []);
	assert.equal(w.toRow({ id: '2026-12-29', sleepSecs: '27000' }, SYNCED).sleep_hours, null);
});

test('Pacific date and hour, across daylight saving', () => {
	// 14:00 UTC is 6 AM in winter (PST) and 7 AM in summer (PDT); 15:00 UTC the reverse.
	assert.equal(w.pacificHour(new Date('2026-12-31T14:00:00Z')), 6);
	assert.equal(w.pacificHour(new Date('2026-12-31T15:00:00Z')), 7);
	assert.equal(w.pacificHour(new Date('2027-07-01T14:00:00Z')), 7);
	assert.equal(w.pacificHour(new Date('2027-07-01T15:00:00Z')), 8);
	assert.equal(w.pacificHour(new Date('2027-01-01T07:30:00Z')), 23);
	assert.equal(w.pacificDate(new Date('2027-01-01T07:30:00Z')), '2026-12-31'); // still Dec 31 in LA
	assert.equal(w.pacificDate(new Date('2027-01-01T15:00:00Z')), '2027-01-01');
});

test('first run backfills 14 days, later runs fetch the last 3', () => {
	assert.deepEqual(w.syncWindow('2027-01-05', true), { oldest: '2026-12-23', newest: '2027-01-05' });
	assert.deepEqual(w.syncWindow('2027-01-05', false), { oldest: '2027-01-03', newest: '2027-01-05' });
	assert.equal(w.addDays('2027-03-01', -1), '2027-02-28');
});
