// The level week: seven days planned together, so a big training day carries fewer lessons,
// an open one carries more, and work too big for one day is spread over several.
import {
	addDays,
	capacity,
	composeDay,
	daysBetween,
	fmtMinutes,
	monthDay,
	nextExam,
	nextLessons,
	weekday
} from './engine.js';
import { RULES } from './rules.js';
import { lessonMinutes } from './lesson.js';
import { plannedLessons } from '../academic/plan.js';

export const WEEK = {
	days: 7,
	lessons: 21, // three a day on average
	perDay: 4,
	upTo: 0.85, // lessons past the first stop here, so every day keeps some slack
	part: { min: 30, max: 90 }
};
const FLOOR = RULES.floor.apply + RULES.floor.skills + RULES.floor.train;
const PART = /^part:(\d+):(.+)$/;
export const partRef = (minutes, ref) => `part:${minutes}:${ref}`;

/** Minutes already put into work that is being done in parts: ref -> minutes. */
export function progress(marks) {
	const out = new Map();
	for (const m of marks ?? []) {
		const p = m.mark === 'done' && PART.exec(m.ref);
		if (p) out.set(p[2], (out.get(p[2]) ?? 0) + Number(p[1]));
	}
	return out;
}

/** The same context with finished parts taken off what is left to do. */
export function withProgress(ctx) {
	const done = progress(ctx.marks);
	if (!done.size) return ctx;
	const less = (list, kind, field, normal) =>
		(list ?? [])
			.map((x) => ({
				...x,
				[field]: (Number(x[field]) || normal) - (done.get(`${kind}:${x.id}`) ?? 0)
			}))
			.filter((x) => x[field] > 0);
	return {
		...ctx,
		asks: less(ctx.asks, 'ask', 'minutes', RULES.taskMinutes),
		tasks: less(ctx.tasks, 'task', 'est_time', RULES.taskMinutes)
	};
}

/** How many lessons each day takes. The next one always goes to the day with the most room to spare. */
export function level(days, sizes) {
	const counts = days.map(() => 0);
	const own = days.map((d) => d.planned ?? []); // already there, from a course with its own plan
	const load = own.map((l) => FLOOR + l.reduce((s, x) => s + x.minutes, 0));
	let used = 0;
	const give = (i) => {
		load[i] += sizes[used++] ?? 25;
		counts[i]++;
	};
	for (let i = 0; i < days.length && used < sizes.length; i++) if (!own[i].length) give(i);
	while (used < sizes.length) {
		const size = sizes[used];
		const open = days
			.map((d, i) => ({ i, after: d.room ? (load[i] + size) / d.room : Infinity }))
			.filter((x) => counts[x.i] + own[x.i].length < WEEK.perDay && x.after <= WEEK.upTo)
			.sort((a, b) => a.after - b.after || a.i - b.i);
		if (!open.length) break;
		give(open[0].i);
	}
	return counts;
}

/** Today again, with the week's share of lessons, and the seven days it sits in. */
export function levelWeek(ctx0) {
	const ctx = withProgress(ctx0);
	const { date } = ctx;
	const days = Array.from({ length: WEEK.days }, (_, i) => {
		const d = addDays(date, i);
		const cap = i ? capacity({ ...ctx, sleep: [] }, d) : capacity(ctx);
		const sessions = (ctx.training ?? []).filter((t) => t.date === d && t.target_minutes > 0);
		return {
			date: d,
			base: cap.base,
			room: cap.room,
			why: cap.signals.filter((s) => s.minutes < 0).map((s) => s.text),
			training: sessions.map((t) => ({
				title: (t.title || t.sport).replace(/^(Key|Race): /, ''),
				minutes: t.target_minutes
			})),
			flags: (ctx.landmarks ?? [])
				.filter((l) => l.kind === 'landmark' && l.day <= d && (l.end_day || l.day) >= d)
				.map((l) => l.title),
			planned: plannedLessons(ctx.plans, d),
			booked: []
		};
	});
	const queue = nextLessons(ctx, WEEK.lessons).map((l) => ({
		...l,
		ref: `study:${l.key}`,
		minutes: ctx.contents?.[l.key] ? lessonMinutes(ctx.contents[l.key]) : 25
	}));
	const counts = level(
		days,
		queue.map((l) => l.minutes)
	);
	const day = composeDay(ctx, { maxLessons: counts[0] });

	// today holds what composeDay kept; the rest follows in order
	let at = day.lessons.filter((l) => !l.planned).length;
	days[0].lessons = day.lessons;
	for (let i = 1; i < days.length; i++) {
		days[i].lessons = [...days[i].planned, ...queue.slice(at, at + counts[i])];
		at += counts[i];
	}
	for (const d of days) delete d.planned;
	for (const d of days) d.load = FLOOR + d.lessons.reduce((s, l) => s + l.minutes, 0);

	const free = (d) => d.room - d.load;
	const book = (d, h, minutes, part) => {
		d.booked.push({ ref: h.ref, title: h.title, minutes, area: h.area, part });
		d.load += minutes;
	};
	let options = [...day.picks.options];
	const held = [];
	for (const h of day.held) {
		const fits = days.slice(1).find((d) => free(d) >= h.minutes);
		if (fits) {
			book(fits, h, h.minutes, false);
			held.push({
				...h,
				back: fits.date,
				reason: `Needs ${fmtMinutes(h.minutes)}. Booked for ${daysBetween(date, fits.date) === 1 ? 'tomorrow' : weekday(fits.date)}.`
			});
			continue;
		}
		// too big for any one day: a part today if there is room, the rest over the week
		let left = h.minutes;
		const chunk = (room) => {
			const m = Math.floor(Math.min(room, left, WEEK.part.max) / 5) * 5;
			return m >= Math.min(WEEK.part.min, left) && m > 0 ? m : 0;
		};
		const when = [];
		const now = options.some((o) => PART.test(o.ref)) ? 0 : chunk(day.picks.minutes);
		if (now) {
			options.push({
				...h,
				ref: partRef(now, h.ref),
				minutes: now,
				why: `a part of ${fmtMinutes(h.minutes)}`
			});
			when.push(`${fmtMinutes(now)} today`);
			left -= now;
		}
		for (const d of days.slice(1)) {
			const m = left > 0 ? chunk(free(d)) : 0;
			if (!m) continue;
			book(d, h, m, true);
			when.push(`${fmtMinutes(m)} ${weekday(d.date)}`);
			left -= m;
		}
		held.push({
			...h,
			reason: when.length
				? `Needs ${fmtMinutes(h.minutes)}, too big for one day, so it is in parts: ${when.join(', ')}.${left > 0 ? ` ${fmtMinutes(left)} goes into next week.` : ''}`
				: `Needs ${fmtMinutes(h.minutes)}. This week is full, so it waits for the next one.`
		});
	}
	options = options.sort((a, b) => a.priority - b.priority).slice(0, RULES.picks.offered);
	let n = 0;
	let sum = 0;
	for (const o of options)
		if (n < RULES.picks.max && sum + o.minutes <= day.picks.minutes) {
			n++;
			sum += o.minutes;
		}
	return { ...day, picks: { ...day.picks, n, options }, held, week: days, pace: pace(ctx, days) };
}

const examName = (title, course) => {
	const t = title.replace(course, '').trim() || 'exam';
	return t[0].toUpperCase() + t.slice(1);
};

/**
 * Per course: how many are left, how many this week takes, and about when it is finished if the
 * weeks after go like this one. Each week is played forward with the same rule that picks lessons.
 */
export function pace(ctx, days) {
	const isLesson = (m) => m.mark === 'done' && m.ref.startsWith('study:');
	const done = new Set((ctx.marks ?? []).filter(isLesson).map((m) => m.ref.slice(6)));
	const left = new Map();
	for (const n of ctx.nodes ?? [])
		if (n.solves && !done.has(n.node_key)) left.set(n.course, (left.get(n.course) ?? 0) + 1);

	const last = new Map(); // course -> day of its last lesson
	const marks = [...(ctx.marks ?? [])];
	const take = (l, date) => {
		last.set(l.course, date);
		marks.push({ date, ref: `study:${l.key}`, mark: 'done' });
	};
	const mine = (d) => d.lessons.filter((l) => !l.planned);
	for (const d of days) for (const l of mine(d)) take(l, d.date);
	const rate = days.reduce((s, d) => s + mine(d).length, 0);
	for (let w = 1; rate && w <= 26; w++) {
		const from = addDays(ctx.date, w * days.length);
		const next = nextLessons({ ...ctx, marks: [...marks] }, rate, from);
		if (!next.length) break;
		next.forEach((l, i) => take(l, addDays(from, Math.floor((i / rate) * days.length))));
	}
	return [...left]
		.map(([course, count]) => {
			const exam = nextExam(ctx.landmarks, course, ctx.date);
			const by = last.get(course) ?? null;
			return {
				course,
				left: count,
				week: days.flatMap((d) => d.lessons).filter((l) => l.course === course).length,
				by,
				exam: exam && { title: examName(exam.title, course), day: exam.day },
				late: !!exam && (!by || by >= exam.day)
			};
		})
		.sort((a, b) => a.course.localeCompare(b.course));
}
export const paceText = (p) =>
	`${p.course}: ${p.left} left, ${p.week} this week${p.by ? `, done about ${monthDay(p.by)}` : ''}${p.exam ? `. ${p.exam.title} is ${monthDay(p.exam.day)}` : ''}`;
