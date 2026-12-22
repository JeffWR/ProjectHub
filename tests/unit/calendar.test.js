// node --test tests/unit/*.test.js  (pure functions from src/lib/calendar-core.js and the
// Canvas feed reader in supabase/functions/_shared/ics.js)
process.env.TZ = 'America/Los_Angeles';
import test from 'node:test';
import assert from 'node:assert/strict';
import * as c from '../../src/lib/calendar-core.js';
import { parseIcs, parseIcsDate, canvasItems, courseCode } from '../../supabase/functions/_shared/ics.js';

const T = (s) => new Date(s).toISOString();
const item = (title, a, b, extra = {}) => ({
	id: title, title, starts_at: T(a), ends_at: T(b), all_day: false, kind: 'event', flex: 'fixed',
	status: 'planned', department: 'core', source: 'hub', ...extra
});

test('weeks start on Monday and ranges cover each view', () => {
	const wed = new Date(2027, 0, 6, 15, 0); // Wed Jan 6 2027
	assert.equal(c.startOfWeek(wed).getDay(), 1);
	assert.equal(c.startOfWeek(wed).getDate(), 4);
	const w = c.rangeFor('week', wed);
	assert.equal((w.to - w.from) / 864e5, 7);
	const m = c.rangeFor('month', wed);
	assert.equal(c.monthGrid(wed).length, 42);
	assert.ok(m.from <= new Date(2027, 0, 1) && m.to > new Date(2027, 0, 31));
	assert.equal((c.rangeFor('timeline', wed).to - c.rangeFor('timeline', wed).from) / 864e5, 56);
	assert.equal(c.shiftAnchor('month', new Date(2027, 0, 31), 1).getMonth(), 1);
});

test('lenses filter by department, group and course; proposals always show; skipped never', () => {
	const items = [
		item('class', '2027-01-05T09:00', '2027-01-05T10:00', { kind: 'class', department: 'academics', project_ref: 'STATS 120B' }),
		item('hw', '2027-01-08T23:59', '2027-01-08T23:59', { kind: 'deadline', department: 'academics', project_ref: 'STATS 120B' }),
		item('run', '2027-01-05T18:00', '2027-01-05T19:00', { kind: 'training', flex: 'flexible', department: 'ironman' }),
		item('prop', '2027-01-05T20:00', '2027-01-05T21:00', { status: 'proposed', department: 'ironman' }),
		item('gone', '2027-01-05T20:00', '2027-01-05T21:00', { status: 'skipped' })
	];
	const ids = (l) => c.visibleItems(items, l).map((i) => i.id).sort();
	assert.deepEqual(ids(c.EMPTY_LENS), ['class', 'hw', 'prop', 'run']);
	assert.deepEqual(ids({ departments: ['academics'] }), ['class', 'hw', 'prop']);
	assert.deepEqual(ids({ groups: ['deadlines'] }), ['hw', 'prop']);
	assert.deepEqual(ids({ groups: ['flexible'] }), ['prop', 'run']);
	assert.deepEqual(ids({ groups: ['fixed'] }), ['class', 'prop']);
	assert.deepEqual(ids({ refs: ['STATS 120B'], groups: ['deadlines'] }), ['hw', 'prop']);
	assert.deepEqual(c.chipOptions(items).refs, ['STATS 120B']);
	assert.deepEqual(c.toggle(['a'], 'a'), []);
	assert.ok(c.lensIsEmpty({ departments: [], groups: [], refs: [] }));
});

test('layoutDay puts overlapping items side by side and keeps the rest full width', () => {
	const day = new Date(2027, 0, 5);
	const items = [
		item('a', '2027-01-05T09:00', '2027-01-05T10:30'),
		item('b', '2027-01-05T10:00', '2027-01-05T11:00'),
		item('c', '2027-01-05T13:00', '2027-01-05T14:00'),
		item('other day', '2027-01-06T09:00', '2027-01-06T10:00'),
		item('all day', '2027-01-05T00:00', '2027-01-06T00:00', { all_day: true })
	];
	const L = Object.fromEntries(c.layoutDay(items, day, 6, 24).map((b) => [b.item.id, b]));
	assert.deepEqual(Object.keys(L).sort(), ['a', 'b', 'c']);
	assert.equal(L.a.cols, 2);
	assert.equal(L.b.cols, 2);
	assert.notEqual(L.a.col, L.b.col);
	assert.equal(L.c.cols, 1);
	assert.ok(Math.abs(L.a.top - 3 / 18) < 1e-9, '9 AM is 3 of 18 visible hours down');
	assert.ok(Math.abs(L.c.height - 1 / 18) < 1e-9);
	// a zero-length deadline still gets a visible box
	const dl = c.layoutDay([item('due', '2027-01-05T23:59', '2027-01-05T23:59', { kind: 'deadline' })], day, 6, 24)[0];
	assert.ok(dl.height > 0 && dl.top + dl.height <= 1 + 1e-9);
});

test('freeSlots finds gaps inside the day window and ignores proposals and deadlines', () => {
	const from = new Date(2027, 0, 5);
	const to = new Date(2027, 0, 6);
	const items = [
		item('class', '2027-01-05T09:00', '2027-01-05T10:30'),
		item('shift', '2027-01-05T11:00', '2027-01-05T13:00'),
		item('prop', '2027-01-05T14:00', '2027-01-05T15:00', { status: 'proposed' }),
		item('due', '2027-01-05T17:00', '2027-01-05T17:00', { kind: 'deadline' })
	];
	const slots = c.freeSlots(items, from, to, 45).map((s) => [s.start.getHours() + s.start.getMinutes() / 60, s.end.getHours()]);
	assert.deepEqual(slots, [[8, 9], [13, 22]], '10:30 to 11 is only 30 minutes, so it is left out');
	assert.equal(c.freeSlots(items, from, to, 30).length, 3);
});

test('dragging snaps to 15 minutes, moves across days, and locks a flexible block', () => {
	const it = item('block', '2027-01-05T13:00', '2027-01-05T14:00', { kind: 'block', flex: 'flexible' });
	const m = c.moved(it, 37, 1);
	assert.equal(new Date(m.starts_at).getDate(), 6);
	assert.equal(new Date(m.starts_at).getMinutes(), 30);
	assert.equal(+new Date(m.ends_at) - +new Date(m.starts_at), 3600000);
	assert.equal(m.flex, 'locked');
	assert.equal(c.moved({ ...it, flex: 'fixed' }, 15).flex, 'fixed');
	const r = c.resized(it, -90);
	assert.equal(+new Date(r.ends_at) - +new Date(it.starts_at), 15 * 60000, 'never shorter than 15 minutes');
	assert.equal(c.canDrag(item('x', '2027-01-05T09:00', '2027-01-05T10:00', { source: 'apple' })), false);
	assert.equal(c.canDrag(it), true);
});

test('timeline rows group by course, then department', () => {
	const rows = c.timelineRows([
		item('hw', '2027-01-08T23:59', '2027-01-08T23:59', { kind: 'deadline', department: 'academics', project_ref: 'STATS 120B' }),
		item('mid', '2027-02-03T10:00', '2027-02-03T11:00', { kind: 'milestone', department: 'academics', project_ref: 'STATS 120B' }),
		item('ride', '2027-01-09T08:00', '2027-01-09T11:00', { kind: 'training', department: 'ironman' }),
		item('dinner', '2027-01-09T19:00', '2027-01-09T20:00')
	]);
	assert.deepEqual(rows.map((r) => [r.label, r.items.length]), [['Ironman', 1], ['STATS 120B', 2]]);
});

test('Today page gets its old event shape', () => {
	const e = c.toTodayEvent(item('SSQLH', '2027-01-05T11:00', '2027-01-05T13:00', { kind: 'shift', source: 'apple' }));
	assert.equal(e.kind, 'work');
	assert.equal(e.source, 'Apple Calendar');
	assert.equal(c.todayKind({ kind: 'block', department: 'academics' }), 'study');
	assert.equal(c.todayKind({ kind: 'event', department: 'core' }), 'personal');
});

test('ICS dates: UTC, all day, named zones across daylight saving', () => {
	assert.equal(parseIcsDate('20270108T075900Z').iso, '2027-01-08T07:59:00.000Z');
	const ad = parseIcsDate('20270108', { VALUE: 'DATE' });
	assert.equal(ad.allDay, true);
	assert.equal(ad.iso, '2027-01-08T08:00:00.000Z', 'midnight in Irvine is 8 AM UTC in winter');
	assert.equal(parseIcsDate('20270108T235900', { TZID: 'America/Los_Angeles' }).iso, '2027-01-09T07:59:00.000Z');
	assert.equal(parseIcsDate('20270610T090000', { TZID: 'America/Los_Angeles' }).iso, '2027-06-10T16:00:00.000Z', 'PDT is UTC-7');
	assert.equal(parseIcsDate('nonsense'), null);
});

test('Canvas feed: unfolds lines, unescapes text, splits course from title, skips alarms', () => {
	const ics = [
		'BEGIN:VCALENDAR',
		'VERSION:2.0',
		'BEGIN:VEVENT',
		'DTSTART:20270109T075900Z',
		'DTEND:20270109T075900Z',
		'UID:event-assignment-123456',
		'SUMMARY:Homework 2\\, part A [STATS 120B LEC A: INTRO PROB',
		'  & STAT II]',
		'URL;VALUE=URI:https://canvas.eee.uci.edu/courses/1/assignments/123456',
		'BEGIN:VALARM',
		'SUMMARY:should be ignored',
		'END:VALARM',
		'END:VEVENT',
		'BEGIN:VEVENT',
		'DTSTART;VALUE=DATE:20270203',
		'DTEND;VALUE=DATE:20270204',
		'UID:event-calendar-event-99',
		'SUMMARY:Midterm Exam [I&C SCI 46 LEC B]',
		'LOCATION:SSL 270',
		'END:VEVENT',
		'BEGIN:VEVENT',
		'UID:no-start',
		'SUMMARY:dropped',
		'END:VEVENT',
		'END:VCALENDAR'
	].join('\r\n');
	const ev = parseIcs(ics);
	assert.equal(ev.length, 2);
	assert.equal(ev[0].summary, 'Homework 2, part A [STATS 120B LEC A: INTRO PROB & STAT II]');
	const items = canvasItems(ev);
	assert.deepEqual(
		items.map((i) => [i.title, i.kind, i.project_ref, i.all_day]),
		[
			['Homework 2, part A', 'deadline', 'STATS 120B', false],
			['Midterm Exam', 'milestone', 'I&C SCI 46', true]
		]
	);
	assert.equal(items[0].url, 'https://canvas.eee.uci.edu/courses/1/assignments/123456');
	assert.equal(items[1].location, 'SSL 270');
	assert.equal(courseCode('COMPSCI 121 LEC A'), 'COMPSCI 121');
});

test('the grid starts earlier when a practice starts before 6 AM', () => {
	const day = new Date(2027, 0, 6);
	const items = [item('boat', '2027-01-06T04:00', '2027-01-06T06:00'), item('class', '2027-01-06T09:00', '2027-01-06T10:00')];
	assert.equal(c.firstHour(items, [day]), 4);
	assert.equal(c.firstHour(items.slice(1), [day]), 6);
	const boat = c.layoutDay(items, day, 4, 24).find((b) => b.item.id === 'boat');
	assert.equal(boat.top, 0);
	assert.ok(Math.abs(boat.height - 2 / 20) < 1e-9, 'shows its real two hours');
});

test('an 11:59 PM deadline stays inside the grid', () => {
	const day = new Date(2027, 0, 8);
	const [b] = c.layoutDay([item('due', '2027-01-08T23:59', '2027-01-08T23:59', { kind: 'deadline' })], day, 6, 24);
	assert.ok(Math.abs(b.top + b.height - 1) < 1e-9);
	assert.ok(b.height * 18 * 60 >= 19.99, 'at least 20 minutes tall');
});
