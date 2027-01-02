// Shield: decides how much today can hold, what is on it, and what waits (with a reason).
// Pure functions over plain rows, so the site, the 7 AM job and the tests run the same code.
// Nothing here asks Jeff for data: everything comes from tables other tools already fill.
//
//   composeDay(ctx) -> the day (saved once in shield_days, then left alone)
//   liveStatus(day, ctx) -> what is done, worked out from the tools first, taps second
//   canPick(day, picked, ref) -> whether one more pick still fits
//
// Rules in one line each: the floor is always there; at least one lesson always arrives;
// waiting is about room, never about importance; only Jeff drops something.
import { RULES } from './rules.js';
import { lessonMinutes } from './lesson.js';
import { morningList, followUpsDue, targetFor } from '../career/plan.js';
import { plannedLessons, finishedRefs } from '../academic/plan.js';

// ── days as "YYYY-MM-DD" strings, no time zones ──────────────────────────────
const utc = (s) => new Date(`${s}T12:00:00Z`);
export const addDays = (s, n) => {
	const d = utc(s);
	d.setUTCDate(d.getUTCDate() + n);
	return d.toISOString().slice(0, 10);
};
export const daysBetween = (a, b) => Math.round((utc(b) - utc(a)) / 864e5);
const isWeekend = (s) => [0, 6].includes(utc(s).getUTCDay());
export const weekday = (s, style = 'long') =>
	utc(s).toLocaleDateString('en-US', { weekday: style, timeZone: 'UTC' });
export const monthDay = (s) =>
	utc(s).toLocaleDateString('en-US', { month: 'short', day: 'numeric', timeZone: 'UTC' });
/** Today's date and clock hour in one time zone, wherever the code runs. */
export function zoned(now = new Date(), timeZone = 'America/Los_Angeles') {
	const p = Object.fromEntries(
		new Intl.DateTimeFormat('en-CA', {
			timeZone,
			year: 'numeric',
			month: '2-digit',
			day: '2-digit',
			hour: '2-digit',
			minute: '2-digit',
			hourCycle: 'h23'
		})
			.formatToParts(now)
			.map((x) => [x.type, x.value])
	);
	return { date: `${p.year}-${p.month}-${p.day}`, hour: +p.hour + +p.minute / 60 };
}
export const fmtMinutes = (m) => {
	m = Math.max(0, Math.round(m));
	return m < 60 ? `${m} min` : `${Math.floor(m / 60)} h${m % 60 ? ` ${m % 60} min` : ''}`;
};
const median = (a) => {
	const s = a
		.filter((x) => x != null)
		.map(Number)
		.sort((x, y) => x - y);
	return s.length ? s[s.length >> 1] : null;
};

// ── what the body and the calendar say ───────────────────────────────────────
const isRace = (t) => /^Race: /.test(t.title ?? '');
const isRaceDay = (l, day) => l.kind === 'landmark' && l.area === 'tri' && l.day === day;

/** Hours of the waking day already taken by dated events, overlaps counted once. */
export function busyMinutes(events, date, timeZone) {
	const { from, to } = RULES.awake;
	const spans = (events ?? [])
		.filter((e) => e.kind !== 'training' && e.kind !== 'study')
		.map((e) => {
			const a = zoned(new Date(e.start), timeZone);
			const b = zoned(new Date(e.end), timeZone);
			if (a.date > date || b.date < date) return null;
			return [a.date < date ? 0 : a.hour, b.date > date ? 24 : b.hour];
		})
		.filter(Boolean)
		.map(([a, b]) => [Math.max(from, a), Math.min(to, b)])
		.filter(([a, b]) => b > a)
		.sort((x, y) => x[0] - y[0]);
	let total = 0;
	let end = 0;
	for (const [a, b] of spans) {
		if (b <= end) continue;
		total += b - Math.max(a, end);
		end = b;
	}
	return Math.round(total * 60);
}

/**
 * Minutes of work the day can hold, and every reason it isn't the normal number.
 * `sleep` is newest first; a row counts as last night's only if it is dated `date`.
 */
export function capacity(ctx, date = ctx.date) {
	const base = isWeekend(date) ? RULES.base.weekend : RULES.base.weekday;
	const signals = [];
	let room = base;

	const nights = (ctx.sleep ?? []).filter((s) => s.date <= date);
	const last = nights.find((s) => s.date === date);
	if (last?.sleep_hours != null) {
		const h = Number(last.sleep_hours);
		const hit = RULES.sleep.find((r) => h < r.under);
		const cut = hit ? Math.round(room * (1 - hit.keep)) : 0;
		signals.push({ kind: 'sleep', text: `Slept ${h.toFixed(1)} h`, minutes: 0 - cut });
		room -= cut;
		const before = nights.filter((s) => s.date < date).slice(0, 14);
		const r = RULES.recovery;
		const hrv = median(before.map((s) => s.hrv));
		const rhr = median(before.map((s) => s.resting_hr));
		const low = before.length >= r.nights && last.hrv != null && hrv && last.hrv < hrv * r.hrvBelow;
		const high =
			before.length >= r.nights &&
			last.resting_hr != null &&
			rhr &&
			last.resting_hr >= rhr + r.rhrAbove;
		if (low || high) {
			const c = Math.round(room * (1 - r.keep));
			signals.push({
				kind: 'recovery',
				text: low
					? `HRV ${Math.round(last.hrv)}, usually ${Math.round(hrv)}`
					: `Resting HR ${last.resting_hr}, usually ${rhr}`,
				minutes: 0 - c
			});
			room -= c;
		}
	} else if (date === ctx.date)
		signals.push({
			kind: 'sleep',
			text: 'No sleep data yet, planned as a normal night',
			minutes: 0
		});

	const today = (ctx.training ?? []).filter((t) => t.date === date);
	const race = today.some(isRace) || (ctx.landmarks ?? []).some((l) => isRaceDay(l, date));
	const next = addDays(date, 1);
	const raceNext =
		(ctx.training ?? []).some((t) => t.date === next && isRace(t)) ||
		(ctx.landmarks ?? []).some((l) => isRaceDay(l, next));
	if (race || raceNext) {
		const c = Math.round(room * (1 - (race ? RULES.race.day : RULES.race.dayBefore)));
		signals.push({ kind: 'race', text: race ? 'Race day' : 'Race tomorrow', minutes: 0 - c });
		room -= c;
	} else {
		const over = today.reduce((s, t) => s + (t.target_minutes || 0), 0) - RULES.floor.train;
		if (over > 0) {
			signals.push({
				kind: 'training',
				text: `${fmtMinutes(over + RULES.floor.train)} of training`,
				minutes: 0 - over
			});
			room -= over;
		}
	}

	const busy = busyMinutes(ctx.events, date, ctx.timeZone);
	if (busy) {
		const { from, to, share } = RULES.awake;
		const cap = Math.round(((to - from) * 60 - busy) * share);
		const c = Math.max(0, Math.round(room - cap));
		signals.push({
			kind: 'calendar',
			text: `${fmtMinutes(busy)} on your calendar`,
			minutes: 0 - c
		});
		room -= c;
	}
	room = Math.max(0, Math.round(room / 5) * 5);
	const share = room / base;
	return {
		base,
		room,
		signals,
		level: share >= 0.85 ? 'full' : share >= 0.55 ? 'steady' : 'light'
	};
}

// ── which lessons are next ───────────────────────────────────────────────────
const doneRefs = (marks, prefix) =>
	new Map(
		(marks ?? [])
			.filter((m) => m.mark === 'done' && m.ref.startsWith(prefix))
			.map((m) => [m.ref.slice(prefix.length), m.date])
	);

/** Each course's lessons in the order the course teaches them. */
export function courseOrder(nodes) {
	const byKey = new Map(nodes.map((n) => [n.node_key, n]));
	const path = (n) => {
		const out = [];
		for (let k = n; k; k = byKey.get(k.parent_key)) out.unshift(k.position ?? 0);
		return out;
	};
	const cmp = (a, b) => {
		for (let i = 0; i < Math.max(a.length, b.length); i++)
			if ((a[i] ?? -1) !== (b[i] ?? -1)) return (a[i] ?? -1) - (b[i] ?? -1);
		return 0;
	};
	const courses = new Map();
	for (const n of nodes) {
		if (!n.solves) continue; // only nodes with notes are lessons
		if (!courses.has(n.course)) courses.set(n.course, []);
		courses
			.get(n.course)
			.push({ ...n, topic: byKey.get(n.parent_key)?.title ?? '', path: path(n) });
	}
	for (const list of courses.values())
		list.sort((a, b) => cmp(a.path, b.path) || a.title.localeCompare(b.title));
	return courses;
}

/** The next exam of a course, from the calendar's Academics landmarks. */
export function nextExam(landmarks, course, date) {
	const name = course.toLowerCase().replace(/\s+/g, '');
	return (landmarks ?? [])
		.filter(
			(l) =>
				l.area === 'acad' &&
				l.day >= date &&
				l.title.toLowerCase().replace(/\s+/g, '').startsWith(name) &&
				/midterm|final|exam|quiz/i.test(l.title)
		)
		.sort((a, b) => a.day.localeCompare(b.day))[0];
}

/**
 * The next `count` lessons. The course that needs the most lessons per day to be ready for
 * its next exam goes first; one that hasn't had a lesson for days moves up, so none is forgotten.
 */
export function nextLessons(ctx, count = RULES.lessons.max, date = ctx.date) {
	const done = doneRefs(ctx.marks, 'study:');
	const pools = [...courseOrder(ctx.nodes ?? [])].map(([course, list]) => {
		const left = list.filter((n) => !done.has(n.node_key));
		const exam = nextExam(ctx.landmarks, course, date);
		const last = list
			.map((n) => done.get(n.node_key))
			.filter(Boolean)
			.sort()
			.at(-1);
		const days = exam ? Math.max(1, daysBetween(date, exam.day)) : 70;
		return {
			course,
			left,
			exam,
			days,
			need: left.length / days,
			idle: last ? daysBetween(last, date) : 7
		};
	});
	const soon = pools.filter((p) => p.exam && p.days <= RULES.examSoonDays && p.left.length);
	const out = [];
	const used = new Map();
	for (let i = 0; i < count; i++) {
		const live = (soon.some((p) => p.left.length) ? soon : pools).filter((p) => p.left.length);
		if (!live.length) break;
		const score = (p) => p.need + Math.min(0.5, 0.05 * p.idle) - (used.get(p.course) ?? 0);
		const p = live.sort((a, b) => score(b) - score(a) || a.course.localeCompare(b.course))[0];
		const n = p.left.shift();
		used.set(p.course, (used.get(p.course) ?? 0) + 0.5);
		out.push({
			key: n.node_key,
			course: p.course,
			topic: n.topic,
			title: n.title,
			why: p.exam
				? `${p.left.length + 1} left, ${p.exam.title.replace(p.course, '').trim() || 'exam'} ${p.days === 1 ? 'tomorrow' : `in ${daysBetween(date, p.exam.day)} days`}`
				: `${p.left.length + 1} left in ${p.course}`
		});
	}
	return out;
}

/** Finished lessons that are due for a one-question look back today. */
export function recallToday(ctx) {
	const titles = new Map((ctx.nodes ?? []).map((n) => [n.node_key, n]));
	return [...doneRefs(ctx.marks, 'study:')]
		.map(([key, on]) => ({ key, days: daysBetween(on, ctx.date) }))
		.filter((r) => RULES.recallDays.includes(r.days) && titles.has(r.key))
		.sort((a, b) => a.days - b.days || a.key.localeCompare(b.key))
		.slice(0, RULES.recallMax)
		.map((r) => ({ ...r, title: titles.get(r.key).title, course: titles.get(r.key).course }));
}

// ── everything else that wants a place today ─────────────────────────────────
const PRIORITY = { High: 1, Medium: 2, Low: 3 };

/** Work already waiting somewhere on the site, most important first. Never typed in for Shield. */
export function candidates(ctx) {
	const { date } = ctx;
	const dropped = new Set((ctx.marks ?? []).filter((m) => m.mark === 'dropped').map((m) => m.ref));
	const finished = new Set((ctx.marks ?? []).filter((m) => m.mark === 'done').map((m) => m.ref));
	const out = [];
	const apps = ctx.apps ?? [];
	for (const a of followUpsDue(apps, date))
		out.push({
			ref: `follow:${a.id}:${a.follow_up}`,
			title: `Follow up with ${a.company}`,
			minutes: RULES.apply.followUp,
			priority: 1,
			area: 'Career',
			why: `due ${monthDay(a.follow_up)}`,
			href: '/career',
			since: a.follow_up
		});
	const sent = apps.filter((a) => a.applied_on === date).length;
	const more = Math.min(targetFor(date) - 1, morningList(apps, date).todo.length + sent - 1);
	// two at a time, so a long target still fits a short day in part
	for (let i = 0; i < more; i += 2) {
		const k = Math.min(2, more - i);
		out.push({
			ref: `apply-more:${date}:${i / 2 + 1}`,
			title: `${k} more application${k > 1 ? 's' : ''}`,
			minutes: k * RULES.apply.more,
			priority: 2,
			area: 'Career',
			why: `your plan asks for ${targetFor(date)} today`,
			href: '/career',
			since: date
		});
	}
	for (const t of ctx.tasks ?? []) {
		if (t.status !== 'todo' && t.status !== 'inprogress') continue;
		out.push({
			ref: `task:${t.id}`,
			title: t.title,
			minutes: Number(t.est_time) || RULES.taskMinutes,
			priority: t.is_hero ? 1 : (PRIORITY[t.priority] ?? 2),
			area: 'Tasks',
			why: t.status === 'inprogress' ? 'already started' : '',
			href: '/tasks',
			since: String(t.created_at ?? '').slice(0, 10)
		});
	}
	for (const p of ctx.landmarks ?? [])
		if (p.kind === 'plan' && !p.done && p.day <= date)
			out.push({
				ref: `year:${p.id}`,
				title: p.title,
				minutes: RULES.taskMinutes,
				priority: 2,
				area: 'Calendar',
				why: p.day < date ? `planned for ${monthDay(p.day)}` : 'planned for today',
				href: '/calendar',
				since: p.day
			});
	for (const a of ctx.asks ?? []) {
		if (a.not_before && a.not_before > date) continue;
		out.push({
			ref: `ask:${a.id}`,
			title: a.title,
			minutes: a.minutes,
			priority: a.priority ?? 2,
			area: a.source || 'Agents',
			why: a.why || '',
			href: a.url || null,
			since: String(a.created_at ?? '').slice(0, 10)
		});
	}
	return out
		.filter((c) => !dropped.has(c.ref) && !finished.has(c.ref))
		.sort(
			(a, b) =>
				a.priority - b.priority ||
				(a.since || '').localeCompare(b.since || '') ||
				a.minutes - b.minutes ||
				a.ref.localeCompare(b.ref)
		);
}

/** Room left for picks on a later day, as far as it is known now (no sleep data yet). */
function roomOn(ctx, date) {
	const c = capacity({ ...ctx, sleep: [] }, date);
	const f = RULES.floor;
	return c.room - (f.apply + f.skills + f.train) - RULES.lessons.max * 25;
}
export function firstDayFor(ctx, minutes, days = 7) {
	for (let i = 1; i <= days; i++)
		if (roomOn(ctx, addDays(ctx.date, i)) >= minutes) return addDays(ctx.date, i);
	return null;
}

// ── the day ──────────────────────────────────────────────────────────────────
function floorItems(ctx, cap, lessons) {
	const f = RULES.floor;
	const todo = morningList(ctx.apps ?? [], ctx.date).todo;
	const app = todo[0] ?? null;
	const sessions = (ctx.training ?? []).filter(
		(t) => t.date === ctx.date && (t.target_minutes || 0) > 0
	);
	const planned = sessions.reduce((s, t) => s + t.target_minutes, 0);
	const race = sessions.some(isRace);
	const tired =
		!race &&
		planned > f.train &&
		cap.signals.some((s) => ['sleep', 'recovery'].includes(s.kind) && s.minutes < 0) &&
		cap.level === 'light';
	// drill what is already learned; on the first day there is only today's lesson
	const done = [...doneRefs(ctx.marks, 'study:')].sort((a, b) => b[1].localeCompare(a[1]));
	const drill =
		(ctx.nodes ?? []).find((n) => n.node_key === done[1]?.[0]) ??
		(ctx.nodes ?? []).find((n) => n.node_key === done[0]?.[0]);
	const from = drill
		? { key: drill.node_key, title: drill.title }
		: lessons[0] && { key: lessons[0].key, title: lessons[0].title };
	return [
		{
			ref: 'apply',
			title: app ? `Apply to ${app.company}` : '1 application',
			minutes: f.apply,
			detail: app ? app.role : 'Nothing is waiting on Career. Add a role you found.',
			href: '/career',
			app: app && {
				id: app.id,
				company: app.company,
				role: app.role,
				url: app.url,
				fit: app.fit,
				say: app.talking_points ?? [],
				note: app.cpt_note
			}
		},
		{
			ref: 'skills',
			title: '20 min of skills',
			minutes: f.skills,
			detail: from
				? `Problems from ${from.title}, no notes`
				: 'Pick up where you left off on Study',
			href: '/study',
			from: from ?? null
		},
		{
			ref: 'train',
			title: sessions.length
				? sessions.map((t) => (t.title || t.sport).replace(/^(Key|Race): /, '')).join(' + ')
				: 'Easy 30 min, any sport',
			minutes: planned || f.train,
			detail: tired
				? `Low recovery: 30 easy minutes counts today. Your plan is unchanged.`
				: sessions
						.map((t) => t.notes)
						.filter(Boolean)
						.join(' ') ||
					(sessions.length ? 'From your training plan' : 'Nothing on the plan, so keep it easy'),
			href: '/training',
			easy: tired,
			plan: sessions.map((t) => t.id)
		}
	];
}

const headline = (cap, lessons, n) => {
	const cut = cap.signals.filter((s) => s.minutes < 0).sort((a, b) => a.minutes - b.minutes)[0];
	const what = `${lessons ? `${lessons} lesson${lessons === 1 ? '' : 's'}` : 'review only, every lesson is done'}${n ? ` and ${n} pick${n > 1 ? 's' : ''}` : ''}`;
	if (cap.level === 'light')
		return `A light day: the floor, ${what}. ${cut ? cut.text + '.' : ''}`.trim();
	if (cap.level === 'steady')
		return `A steady day: the floor, ${what}. ${cut ? cut.text + '.' : ''}`.trim();
	return `Room for a full day: the floor, ${what}.`;
};

/**
 * One day, decided. `ctx.contents` maps lesson key -> notes, for honest minutes; a lesson
 * whose notes aren't loaded counts as 25. `maxLessons` lets a design ask for more or fewer.
 */
export function composeDay(ctx, { maxLessons = RULES.lessons.max } = {}) {
	const { date } = ctx;
	const cap = capacity(ctx);
	const queue = nextLessons(ctx, maxLessons).map((l) => ({
		...l,
		ref: `study:${l.key}`,
		minutes: ctx.contents?.[l.key] ? lessonMinutes(ctx.contents[l.key]) : 25
	}));
	const f = RULES.floor;
	let left = cap.room - f.apply - f.skills - f.train; // training past 30 min is already out of the room
	// a course with its own plan comes first, and always fits: its days were already counted out
	const lessons = plannedLessons(ctx.plans, date);
	left -= lessons.reduce((s, l) => s + l.minutes, 0);
	for (const l of queue) {
		if (lessons.length >= RULES.lessons.min && l.minutes > left) break;
		lessons.push(l);
		left -= l.minutes;
	}
	left = Math.max(0, left);

	const options = [];
	const held = [];
	for (const c of candidates(ctx)) {
		if (c.minutes > left || left < RULES.picks.smallest) {
			const back = c.minutes <= 0 ? null : firstDayFor(ctx, c.minutes);
			held.push({
				...c,
				back,
				reason: `Needs ${fmtMinutes(c.minutes)}, today has ${left ? fmtMinutes(left) : 'no room'} left. ${back ? `Fits ${daysBetween(date, back) === 1 ? 'tomorrow' : weekday(back)}.` : 'Too big for any day this week: split it.'}`
			});
		} else if (options.length < RULES.picks.offered) options.push(c);
		else
			held.push({
				...c,
				back: addDays(date, 1),
				reason: `Today's list is full. It keeps its place in line.`
			});
	}
	let n = 0;
	let sum = 0;
	for (const o of options) {
		if (n >= RULES.picks.max) break;
		if (sum + o.minutes <= left) {
			n++;
			sum += o.minutes;
		}
	}
	return {
		v: 1,
		date,
		base: cap.base,
		room: cap.room,
		level: cap.level,
		signals: cap.signals,
		headline: headline(cap, lessons.length, n),
		floor: floorItems(ctx, cap, lessons.filter((l) => !l.planned)),
		lessons,
		recall: recallToday(ctx),
		picks: { n, minutes: left, options },
		held
	};
}

/** Can this one still be picked? { ok, why } */
export function canPick(day, picked, ref) {
	if (picked.includes(ref)) return { ok: true, why: '' };
	const o = day.picks.options.find((x) => x.ref === ref);
	if (!o) return { ok: false, why: 'Not on today' };
	if (picked.length >= day.picks.n)
		return { ok: false, why: `That's your ${day.picks.n} for today` };
	const used = picked.reduce(
		(s, r) => s + (day.picks.options.find((x) => x.ref === r)?.minutes ?? 0),
		0
	);
	if (used + o.minutes > day.picks.minutes)
		return {
			ok: false,
			why: `${fmtMinutes(day.picks.minutes - used)} left, this needs ${fmtMinutes(o.minutes)}`
		};
	return { ok: true, why: '' };
}

/** What is done. Tools answer first (Career, Training, Strava, Tasks); a tap covers the rest. */
export function liveStatus(day, ctx) {
	const mine = (ctx.marks ?? []).filter((m) => m.date === day.date);
	const tapped = new Set(mine.filter((m) => m.mark === 'done').map((m) => m.ref));
	const picked = day.picks.options
		.map((o) => o.ref)
		.filter((r) => mine.some((m) => m.mark === 'picked' && m.ref === r));
	const auto = {};
	if ((ctx.apps ?? []).some((a) => a.applied_on === day.date)) auto.apply = 'from Career';
	const train = day.floor.find((f) => f.ref === 'train');
	const planned = (ctx.training ?? []).filter((t) => train?.plan?.includes(t.id));
	if (planned.length && planned.every((t) => t.done)) auto.train = 'from Training';
	else if ((ctx.activities ?? []).some((a) => a.date === day.date && a.minutes >= 20))
		auto.train = 'from Strava';
	for (const ref of finishedRefs(ctx.sessions, day.date)) auto[ref] = 'from your study session';
	for (const o of [...day.picks.options, ...day.held]) {
		const [kind, id] = o.ref.split(':');
		if (
			kind === 'task' &&
			['archived', 'done', 'review'].includes((ctx.tasks ?? []).find((t) => t.id === id)?.status)
		)
			auto[o.ref] = 'from Tasks';
		if (kind === 'year' && (ctx.landmarks ?? []).find((l) => l.id === id)?.done)
			auto[o.ref] = 'from Calendar';
		if (kind === 'follow') {
			const a = (ctx.apps ?? []).find((x) => x.id === id);
			if (a && a.follow_up !== o.ref.split(':')[2]) auto[o.ref] = 'from Career';
		}
	}
	const all = [...day.floor.map((f) => f.ref), ...day.lessons.map((l) => l.ref), ...picked];
	const done = new Set([...tapped, ...Object.keys(auto)]);
	return {
		done,
		auto,
		picked,
		dropped: new Set((ctx.marks ?? []).filter((m) => m.mark === 'dropped').map((m) => m.ref)),
		total: all.length,
		finished: all.filter((r) => done.has(r)).length,
		allDone: all.every((r) => done.has(r))
	};
}

/** Done because a tool said so, so a tap here can't undo it. */
export const isLocked = (live, ref) =>
	['from Strava', 'from Tasks', 'from Calendar', 'from your study session'].includes(live?.auto?.[ref]);

/** A saved day is final, except when it was made before last night's sleep arrived and nothing on it has been touched. */
export function shouldRecompose(day, ctx) {
	if (!day || day.date !== ctx.date) return true;
	const touched = (ctx.marks ?? []).some((m) => m.date === day.date);
	const hadSleep = day.signals.some((s) => s.kind === 'sleep' && /^Slept/.test(s.text));
	const hasSleep = (ctx.sleep ?? []).some((s) => s.date === ctx.date && s.sleep_hours != null);
	return !touched && !hadSleep && hasSleep;
}
