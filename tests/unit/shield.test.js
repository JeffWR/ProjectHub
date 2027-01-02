// Shield's engine: what a day can hold, what is on it, and why the rest waits.
import test from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import * as S from '../../src/lib/shield/engine.js';
import { RULES } from '../../src/lib/shield/rules.js';
import {
	parseQuestions,
	toLesson,
	lessonSteps,
	lessonMinutes
} from '../../src/lib/shield/lesson.js';

const date = '2027-01-05'; // a Tuesday
const node = (course, key, parent, title, position, solves = 'x') => ({
	node_key: key,
	parent_key: parent,
	course,
	kind: 'subtopic',
	title,
	position,
	solves
});
const nodes = [
	node('A 1', 'a', null, 'A 1', 0, null),
	node('A 1', 'a/t2', 'a', 'Second topic', 1, null),
	node('A 1', 'a/t1', 'a', 'First topic', 0, null),
	node('A 1', 'a/t2/x', 'a/t2', 'A3', 0),
	node('A 1', 'a/t1/y', 'a/t1', 'A2', 1),
	node('A 1', 'a/t1/x', 'a/t1', 'A1', 0),
	node('B 2', 'b', null, 'B 2', 0, null),
	...[1, 2, 3, 4, 5].map((i) => node('B 2', `b/${i}`, 'b', `B${i}`, i))
];
const task = (id, minutes, priority = 'Medium') => ({
	id,
	title: id,
	status: 'todo',
	priority,
	est_time: minutes,
	created_at: '2027-01-01T00:00:00Z'
});
const nights = (today, hrv = 70, rhr = 48) => [
	{ date, sleep_hours: today, hrv, resting_hr: rhr },
	...Array.from({ length: 10 }, (_, i) => ({
		date: S.addDays(date, -1 - i),
		sleep_hours: 7.5,
		hrv: 70,
		resting_hr: 48
	}))
];
const ctx = (o = {}) => ({
	date,
	timeZone: 'America/Los_Angeles',
	sleep: nights(7.5),
	training: [],
	activities: [],
	landmarks: [],
	apps: [],
	tasks: [],
	nodes,
	events: [],
	marks: [],
	asks: [],
	contents: {},
	...o
});

test('a normal day has the normal room; sleep, recovery and training each take their share and say so', () => {
	assert.deepEqual([S.capacity(ctx()).room, S.capacity(ctx()).level], [240, 'full']);
	assert.equal(S.capacity(ctx({ sleep: nights(6.5) })).room, 205);
	assert.equal(S.capacity(ctx({ sleep: nights(5.5) })).level, 'steady');
	const bad = S.capacity(ctx({ sleep: nights(4.5) }));
	assert.equal(bad.room, 120);
	assert.equal(bad.level, 'light');
	assert.match(bad.signals[0].text, /Slept 4\.5 h/);
	assert.ok(
		S.capacity(ctx({ sleep: nights(7.5, 50) })).signals.some((s) =>
			/HRV 50, usually 70/.test(s.text)
		)
	);
	assert.ok(
		S.capacity(ctx({ sleep: nights(7.5, 70, 55) })).signals.some((s) =>
			/Resting HR 55, usually 48/.test(s.text)
		)
	);
	assert.equal(S.capacity(ctx({ training: [{ date, target_minutes: 105 }] })).room, 165);
});

test("yesterday's sleep is never read as last night's", () => {
	const c = S.capacity(ctx({ sleep: nights(4).slice(1) }));
	assert.equal(c.room, 240);
	assert.match(c.signals[0].text, /No sleep data yet/);
});

test('a race takes most of its day and part of the day before', () => {
	const race = [{ kind: 'landmark', area: 'tri', day: date, title: 'Race' }];
	assert.equal(S.capacity(ctx({ landmarks: race })).room, 60);
	assert.equal(S.capacity(ctx({ landmarks: [{ ...race[0], day: S.addDays(date, 1) }] })).room, 145);
});

test('calendar time is counted once, in the right time zone, training not twice', () => {
	const ev = (a, b, kind = 'class') => ({
		start: `2027-01-05T${a}:00-08:00`,
		end: `2027-01-05T${b}:00-08:00`,
		kind
	});
	assert.equal(
		S.busyMinutes(
			[ev('09:00', '11:00'), ev('10:00', '12:00'), ev('06:00', '09:00', 'training')],
			date,
			'America/Los_Angeles'
		),
		180
	);
	const c = S.capacity(ctx({ events: [ev('08:00', '18:00')] }));
	assert.equal(c.room, 120); // 4 free hours, half of them work
});

test('lessons follow the course order, and the nearest exam goes first', () => {
	assert.deepEqual(
		S.courseOrder(nodes)
			.get('A 1')
			.map((n) => n.title),
		['A1', 'A2', 'A3']
	);
	const exam = { kind: 'landmark', area: 'acad', day: S.addDays(date, 6), title: 'A 1 Midterm' };
	const l = S.nextLessons(ctx({ landmarks: [exam] }));
	assert.equal(l[0].title, 'A1');
	assert.match(l[0].why, /3 left, Midterm in 6 days/);
	const soon = S.nextLessons(ctx({ landmarks: [{ ...exam, day: S.addDays(date, 2) }] }));
	assert.deepEqual(
		soon.map((x) => x.course),
		['A 1', 'A 1', 'A 1']
	);
});

test('done lessons never come back as new, every course gets its turn, and all are finished', () => {
	const marks = [];
	let d = date;
	const seen = [];
	for (let i = 0; i < 10; i++, d = S.addDays(d, 1))
		for (const l of S.nextLessons(ctx({ date: d, marks }), 3)) {
			seen.push(l.key);
			marks.push({ date: d, ref: `study:${l.key}`, mark: 'done' });
		}
	assert.equal(seen.length, 8);
	assert.equal(new Set(seen).size, 8);
});

test('finished lessons come back for a look after 1, 3 and 7 days', () => {
	const done = (n, key) => ({ date: S.addDays(date, -n), ref: `study:${key}`, mark: 'done' });
	const r = S.recallToday(ctx({ marks: [done(1, 'b/1'), done(2, 'b/2'), done(7, 'b/3')] }));
	assert.deepEqual(
		r.map((x) => x.key),
		['b/1', 'b/3']
	);
});

test('the worst day still has the whole floor and one lesson, and no picks', () => {
	const day = S.composeDay(
		ctx({
			sleep: nights(4),
			training: [{ id: 't', date, target_minutes: 120, title: 'Key: Long run', notes: '' }],
			tasks: [task('t1', 15)]
		})
	);
	assert.deepEqual(
		day.floor.map((f) => f.ref),
		['apply', 'skills', 'train']
	);
	assert.equal(day.lessons.length, 1);
	assert.equal(day.picks.n, 0);
	assert.equal(day.floor[2].easy, true);
	assert.match(day.floor[2].detail, /Your plan is unchanged/);
	assert.match(day.held[0].reason, /today has no room left/);
});

test('what does not fit is held with a reason and a day; priority decides order, not holding', () => {
	const day = S.composeDay(
		ctx({
			tasks: [
				task('low', 20, 'Low'),
				task('big', 130, 'High'),
				task('huge', 400, 'High'),
				task('mid', 30)
			]
		})
	);
	assert.deepEqual(
		day.picks.options.map((o) => o.title),
		['mid', 'low']
	);
	const big = day.held.find((h) => h.title === 'big');
	assert.equal(big.priority, 1);
	assert.match(big.reason, /Needs 2 h 10 min, today has .* left\. Fits Saturday\./);
	assert.equal(big.back, '2027-01-09');
	assert.match(day.held.find((h) => h.title === 'huge').reason, /split it/);
});

test('dropped by Jeff stays gone; nothing else drops', () => {
	const c = ctx({
		tasks: [task('a', 20), task('b', 20)],
		marks: [{ date: '2027-01-01', ref: 'task:a', mark: 'dropped' }]
	});
	assert.deepEqual(
		S.candidates(c).map((x) => x.ref),
		['task:b']
	);
	assert.ok(!S.candidates(ctx({ tasks: [{ ...task('c', 20), status: 'archived' }] })).length);
});

test('every candidate is either offered or held, never lost', () => {
	const tasks = Array.from({ length: 12 }, (_, i) => task(`t${i}`, 10 + i * 12));
	const day = S.composeDay(ctx({ tasks }));
	assert.equal(day.picks.options.length + day.held.length, 12);
	assert.ok(day.picks.options.length <= RULES.picks.offered && day.picks.n <= RULES.picks.max);
});

test('picking stops at N and at the minutes left', () => {
	const day = {
		picks: {
			n: 2,
			minutes: 60,
			options: [
				{ ref: 'a', minutes: 40 },
				{ ref: 'b', minutes: 30 },
				{ ref: 'c', minutes: 10 },
				{ ref: 'd', minutes: 10 }
			]
		}
	};
	assert.equal(S.canPick(day, ['a'], 'b').ok, false);
	assert.match(S.canPick(day, ['a'], 'b').why, /20 min left, this needs 30 min/);
	assert.equal(S.canPick(day, ['a'], 'c').ok, true);
	assert.match(S.canPick(day, ['a', 'c'], 'd').why, /That's your 2/);
});

test('done comes from the tools first', () => {
	const training = [{ id: 't', date, target_minutes: 40, title: 'Run', done: false }];
	const app = { id: 'x', company: 'Acme', role: 'Intern', status: 'to_apply', position: 0 };
	const c = ctx({ training, apps: [app] });
	const day = S.composeDay(c);
	assert.equal(S.liveStatus(day, c).finished, 0);
	const later = {
		...c,
		activities: [{ date, minutes: 42 }],
		apps: [{ ...app, status: 'applied', applied_on: date }]
	};
	const live = S.liveStatus(day, later);
	assert.deepEqual([...live.done].sort(), ['apply', 'train']);
	assert.equal(live.auto.train, 'from Strava');
});

test('a saved day is final, unless sleep arrived later and nothing was touched', () => {
	const c = ctx();
	const before = S.composeDay({ ...c, sleep: [] });
	assert.equal(S.shouldRecompose(before, c), true);
	assert.equal(
		S.shouldRecompose(before, { ...c, marks: [{ date, ref: 'skills', mark: 'done' }] }),
		false
	);
	assert.equal(S.shouldRecompose(S.composeDay(c), c), false);
	assert.equal(S.shouldRecompose({ ...before, date: '2027-01-04' }, c), true);
});

test('zoned: the same instant is Monday evening in Los Angeles and Tuesday in UTC', () => {
	const t = new Date('2027-01-05T03:30:00Z');
	assert.deepEqual(S.zoned(t, 'America/Los_Angeles'), { date: '2027-01-04', hour: 19.5 });
	assert.equal(S.zoned(t, 'UTC').date, '2027-01-05');
});

test('answers are split from questions in every style the notes use', () => {
	const q = parseQuestions(
		'**Problem 1 [BANK Q1].** Sort it.\n\n**A:** Done.\n\n---\n\n**Problem 2 [AI].** Prove it.\n\n**Solution (by hand):**\nLike so.\n\n**Problem 3.** No answer here.'
	);
	assert.deepEqual(
		q.map((x) => x.q),
		['Sort it.', 'Prove it.', 'No answer here.']
	);
	assert.deepEqual(
		q.map((x) => x.a),
		['Done.', 'Like so.', null]
	);
	assert.deepEqual(
		parseQuestions('1. One?\n2. Two?').map((x) => x.q),
		['One?', 'Two?']
	);
	assert.equal(parseQuestions('**Q1.** Trace\n```\na\n---\nb\n```\n**A:** ok').length, 1);
});

test('a lesson keeps every part of the notes and an honest time', () => {
	const content = {
		solves: 's',
		sections: [{ heading: 'H', md: 'w '.repeat(400) }],
		problems: Array(5).fill('**Problem 1.** q\n\n**A:** a').join('\n\n'),
		traps: 't',
		check: null,
		video: { url: 'https://x' }
	};
	const l = toLesson({ node_key: 'k', course: 'c', title: 't', content });
	assert.equal(l.problems.length + l.extra.length, 5);
	assert.deepEqual(
		lessonSteps(l).map((s) => s.id),
		['why', 'learn', 'work', 'traps']
	);
	assert.equal(lessonMinutes(content), 25);
});

test('the Edge Function bundle matches the source', () => {
	execFileSync(process.execPath, ['scripts/bundle-shield.mjs', '--check']);
});
