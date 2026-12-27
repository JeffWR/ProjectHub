// What /training shows, worked out from the raw rows (training_activities, training_plan).
// Pure functions, no Supabase: tested in tests/unit/training-week.test.js.
// Days are whole numbers (days since 1970, local calendar), weeks start on Monday.

export const DAYS = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];
export const SPORTS = {
	run: 'Run',
	bike: 'Bike',
	swim: 'Swim',
	other: 'Paddle and other',
	strength: 'Strength'
};
export const MILE = 1609.344;
const YARD = 0.9144;
/** A full Ironman, in miles. */
export const IRONMAN = { swim: 2.4, bike: 112, run: 26.2 };

/** Local calendar day of a Date, or of a "YYYY-MM-DD" string, as a whole number. */
export function dayNo(d) {
	if (typeof d === 'string')
		return Date.UTC(+d.slice(0, 4), +d.slice(5, 7) - 1, +d.slice(8, 10)) / 864e5;
	return Date.UTC(d.getFullYear(), d.getMonth(), d.getDate()) / 864e5;
}
/** The Monday on or before day n. (Day 0, Jan 1 1970, was a Thursday.) */
export const mondayOf = (n) => n - ((((n + 3) % 7) + 7) % 7);

export function fmtDay(n) {
	return new Date(n * 864e5).toLocaleDateString('en-US', {
		month: 'short',
		day: 'numeric',
		timeZone: 'UTC'
	});
}
export function fmtMins(m) {
	m = Math.round(m);
	return m >= 60 ? `${Math.floor(m / 60)}h ${String(m % 60).padStart(2, '0')}m` : `${m} min`;
}
/** Swims in yards, everything else in miles. '' when the session has no distance. */
export function fmtDistance(a) {
	if (!a.distance_m) return '';
	if (a.sport === 'swim') return `${Math.round(a.distance_m / YARD).toLocaleString('en-US')} yd`;
	const mi = a.distance_m / MILE;
	return `${mi.toFixed(mi < 20 ? 1 : 0)} mi`;
}
/** Seconds per mile as "8:05". */
export function fmtPace(metresPerSecond) {
	if (!(metresPerSecond > 0.6)) return '–';
	const s = Math.round(MILE / metresPerSecond);
	return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
}

/** Activities newest first, each with its day and minutes. A session recorded by two devices
 *  (same sport, more than half the time overlapping) counts once: the longer recording stays. */
export function sessions(activities) {
	const list = activities
		.map((a) => {
			const t = new Date(a.start);
			return {
				...a,
				distance_m: Number(a.distance_m) || 0,
				elevation_m: Number(a.elevation_m) || 0,
				day: dayNo(t),
				at: t.getTime() / 6e4,
				min: a.moving_time_s / 60
			};
		})
		.sort((a, b) => b.at - a.at);
	return list.filter(
		(a) =>
			!list.some((b) => {
				if (b === a || b.sport !== a.sport) return false;
				const overlap = Math.min(a.at + a.min, b.at + b.min) - Math.max(a.at, b.at);
				if (overlap <= 0 || overlap < 0.5 * Math.min(a.min, b.min)) return false;
				return a.min !== b.min ? a.min < b.min : String(a.id) > String(b.id);
			})
	);
}

/** Everything planned for one day as one entry, or null when the plan has nothing.
 *  Titles may start with "Key: " (a session that matters) or "Race: ". */
export function planDay(plan, day) {
	const rows = plan.filter((r) => dayNo(r.date) === day);
	if (!rows.length) return null;
	const race = rows.some((r) => /^Race: /.test(r.title));
	return {
		title: rows
			.map((r, i) => (race && i ? r.title.replace(/^Race: /, '') : r.title.replace(/^Key: /, '')))
			.join(' + '),
		key: rows.some((r) => /^Key: /.test(r.title)),
		notes: rows
			.map((r) => r.notes)
			.filter(Boolean)
			.join(' '),
		minutes: rows.reduce((s, r) => s + (r.target_minutes || 0), 0),
		done: rows.every((r) => r.done)
	};
}

/** Short label for inside a dashed bar: "8 mi", "1h30", "45 min". */
export function planTag(p) {
	const mi = /([\d.]+) mi\b/.exec(p.title);
	if (/^Race/.test(p.title)) return 'Race';
	if (mi) return `${mi[1]} mi`;
	const m = p.minutes;
	return m >= 60
		? `${Math.floor(m / 60)}h${m % 60 ? String(m % 60).padStart(2, '0') : ''}`
		: `${m} min`;
}

/** A planned long run that an earlier run this week already matched, so it needs no repeat. */
export function coveredBy(list, day, p) {
	const m = p && /long run ([\d.]+) mi/i.exec(p.title);
	const mon = mondayOf(day);
	return (
		(m &&
			list.find(
				(a) => a.sport === 'run' && a.day >= mon && a.day < day && a.distance_m / MILE >= +m[1]
			)) ||
		null
	);
}

const inWeek = (list, mon) => list.filter((a) => a.day >= mon && a.day < mon + 7);
export const weekHours = (list, mon) => inWeek(list, mon).reduce((s, a) => s + a.min, 0) / 60;

/** The week that starts on `mon`: one entry per day, done sessions and what is still to come. */
export function buildWeek(list, plan, mon, today) {
	const acts = inWeek(list, mon);
	const days = DAYS.map((name, i) => {
		const day = mon + i;
		const did = acts.filter((a) => a.day === day).reverse();
		const p = planDay(plan, day);
		const covered = day >= today && !did.length ? coveredBy(list, day, p) : null;
		const left = !p || day < today || did.length || covered || p.done ? 0 : p.minutes;
		return { name, day, did, plan: p, covered, left, doneMin: did.reduce((s, a) => s + a.min, 0) };
	});
	return {
		mon,
		days,
		acts,
		hours: acts.reduce((s, a) => s + a.min, 0) / 60,
		plannedHours: days.reduce((s, d) => s + (d.plan?.minutes ?? 0), 0) / 60,
		hasPlan: days.some((d) => d.plan),
		hardest: [...acts].sort((a, b) => (b.tss_est ?? 0) - (a.tss_est ?? 0))[0] ?? null,
		scale: Math.max(120, ...days.map((d) => d.doneMin + d.left))
	};
}

/** The last `count` weeks up to `mon`, with hours per sport, and how `mon` compares
 *  with the average of the four weeks before it. */
export function compareWeeks(list, mon, count = 13) {
	const weeks = Array.from({ length: count }, (_, i) => {
		const m = mon - 7 * (count - 1 - i);
		const acts = inWeek(list, m);
		const bySport = Object.keys(SPORTS)
			.map((sport) => ({
				sport,
				hours: acts.filter((a) => a.sport === sport).reduce((s, a) => s + a.min, 0) / 60
			}))
			.filter((x) => x.hours);
		return { mon: m, hours: weekHours(list, m), bySport };
	});
	const average = [1, 2, 3, 4].reduce((s, k) => s + weekHours(list, mon - 7 * k), 0) / 4;
	const ratio = average ? weekHours(list, mon) / average : 0;
	const text = !ratio
		? 'Week by week'
		: ratio >= 1.15
			? `${ratio.toFixed(1)}× your recent average`
			: ratio < 0.85
				? `${Math.round(100 * ratio)}% of your recent average`
				: 'In line with your recent average';
	return { weeks, average, text, top: Math.max(1, ...weeks.map((w) => w.hours)) };
}

/** Where the season stands: "week n of total" from the plan's first and last day, and the next race in it. */
export function season(plan, today) {
	if (!plan.length) return null;
	const days = plan.map((r) => dayNo(r.date));
	const first = mondayOf(Math.min(...days));
	const race = plan
		.filter((r) => /^Race: /.test(r.title) && dayNo(r.date) >= today)
		.sort((a, b) => a.date.localeCompare(b.date))[0];
	return {
		week: Math.floor((today - first) / 7) + 1,
		total: Math.floor((Math.max(...days) - first) / 7) + 1,
		lastMonday: mondayOf(Math.max(...days)),
		race: race ? { name: race.title.slice(6), days: dayNo(race.date) - today } : null
	};
}
