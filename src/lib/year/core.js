// Year calendar: pure functions (no database), used by the Calendar page and the unit
// tests. The data layer is src/lib/year/index.js; the table is supabase-year.sql.
//
// Three kinds of item: a landmark (race, exam, contest; colours its days), a plan (a dot,
// can be ticked off) and a win (a record or result; shows a star).
// Days are plain 'YYYY-MM-DD' strings in local time, so no time zone can shift them.

// `notes: true` marks an area whose events are other people's (a student's contest): its
// landmarks show as a small note, never colour a day and never count down.
export const AREAS = [
	{ id: 'acad', name: 'Academics', color: '#4c8dff' },
	{ id: 'tri', name: 'Races', color: '#ff7a1a' },
	{ id: 'boat', name: 'Dragon boat', color: '#19b8a6' },
	{ id: 'usaco', name: 'USACO', color: '#9b7bff', notes: true },
	{ id: 'work', name: 'Work', color: '#2fb36b' },
	{ id: 'hub', name: 'Project Hub', color: '#14b8d4' },
	{ id: 'content', name: 'Content', color: '#ec5fa8' },
	{ id: 'life', name: 'Life', color: '#9aa4ae' }
];
const LIFE = AREAS[AREAS.length - 1];
export const areaOf = (id) => AREAS.find((a) => a.id === id) ?? LIFE;

export const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

const pad = (n) => String(n).padStart(2, '0');
export const toDay = (d) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
export function parseDay(s) {
	const [y, m, d] = s.split('-').map(Number);
	return new Date(y, m - 1, d);
}
export function addDays(s, n) {
	const d = parseDay(s);
	d.setDate(d.getDate() + n);
	return toDay(d);
}
/** Same day n months on, held to the last day of a shorter month. */
export function addMonths(s, n) {
	const d = parseDay(s);
	const last = new Date(d.getFullYear(), d.getMonth() + n + 1, 0);
	return toDay(new Date(last.getFullYear(), last.getMonth(), Math.min(d.getDate(), last.getDate())));
}
/** Whole days from a to b (rounded, so a daylight-saving hour doesn't matter). */
export const daysBetween = (a, b) => Math.round((parseDay(b) - parseDay(a)) / 864e5);
export const fmtDay = (s, opts = { month: 'short', day: 'numeric' }) => parseDay(s).toLocaleDateString('en-US', opts);

/** Every day of a year: { day, month (0-11), date (1-31), weekend }. */
export function yearDays(year) {
	const out = [];
	for (let m = 0; m < 12; m++) {
		const len = new Date(year, m + 1, 0).getDate();
		for (let d = 1; d <= len; d++) {
			const wd = new Date(year, m, d).getDay();
			out.push({ day: `${year}-${pad(m + 1)}-${pad(d)}`, month: m, date: d, weekend: wd === 0 || wd === 6 });
		}
	}
	return out;
}

const isNote = (it) => it.kind === 'landmark' && !!areaOf(it.area).notes;

const EMPTY = { landmark: [], note: [], plan: [], win: [] };
export const onDay = (map, day) => map.get(day) ?? EMPTY;

/** day -> { landmark, note, plan, win }. An item with an end date is on each of its days.
 *  A day's races come before its other landmarks, so a race gives the day its colour. */
export function byDay(items) {
	const map = new Map();
	for (const it of items) {
		const end = it.end_day && it.end_day > it.day ? it.end_day : it.day;
		for (let d = it.day, n = 0; d <= end && n < 366; d = addDays(d, 1), n++) {
			if (!map.has(d)) map.set(d, { landmark: [], note: [], plan: [], win: [] });
			map.get(d)[isNote(it) ? 'note' : it.kind]?.push(it);
		}
	}
	for (const d of map.values()) d.landmark.sort((a, b) => (b.area === 'tri') - (a.area === 'tri'));
	return map;
}

/** Landmarks still running or ahead, soonest first. */
export const upcoming = (items, today) =>
	items
		.filter((i) => i.kind === 'landmark' && !isNote(i) && (i.end_day || i.day) >= today)
		.sort((a, b) => a.day.localeCompare(b.day));

/** The year to open on: the next landmark's, so late December opens on the year ahead. */
export const openingYear = (items, today) => Number((upcoming(items, today)[0]?.day ?? today).slice(0, 4));

/** "Today", "Now" (inside a span), "Tomorrow" or "12 days". */
export function countdown(it, today) {
	const n = daysBetween(today, it.day);
	return n < 0 ? 'Now' : n === 0 ? 'Today' : n === 1 ? 'Tomorrow' : `${n} days`;
}

/** The seven days of the week `day` is in, Monday first. */
export function weekDays(day) {
	const monday = addDays(day, -((parseDay(day).getDay() + 6) % 7));
	return Array.from({ length: 7 }, (_, i) => addDays(monday, i));
}
/** "Jan 4 to 10, 2027", "Dec 28 to Jan 3, 2027". */
export function weekLabel(days) {
	const [a, b] = [days[0], days[days.length - 1]];
	return `${fmtDay(a)} to ${a.slice(0, 7) === b.slice(0, 7) ? Number(b.slice(8)) : fmtDay(b)}, ${b.slice(0, 4)}`;
}
/** The line under a training session: "bike · 1h 15m". */
export function sessionLine(t) {
	const m = t.target_minutes || 0;
	const time = m >= 60 ? `${Math.floor(m / 60)}h${m % 60 ? ` ${m % 60}m` : ''}` : m ? `${m} min` : '';
	return [t.title && t.sport !== 'other' ? t.sport : '', time].filter(Boolean).join(' · ');
}
