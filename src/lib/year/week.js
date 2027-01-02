// Week grid: pure functions for the time grid on the Calendar page (no database).
// Timed events are hq_events rows (supabase-today.sql), the same table the Today page reads,
// so a block dragged onto the calendar shows on Today and counts as busy time for Shield.
// Minutes are minutes after local midnight (0 to 1440). Days are local 'YYYY-MM-DD'.
import { addDays, parseDay, toDay } from './core.js';
import { targetFor } from '../career/plan.js';

export const STEP = 15; // drag snaps to quarter hours
export const DAY_MIN = 1440;

// hq_events.kind is one of these five (a check in supabase-today.sql); the names are Jeff's.
export const KINDS = [
	{ id: 'study', name: 'Learning', color: '#4c8dff' },
	{ id: 'class', name: 'Class', color: '#9b7bff' },
	{ id: 'training', name: 'Training', color: '#ff7a1a' },
	{ id: 'work', name: 'Career', color: '#2fb36b' },
	{ id: 'personal', name: 'Personal', color: '#9aa4ae' }
];
export const kindOf = (id) => KINDS.find((k) => k.id === id) ?? KINDS[KINDS.length - 1];

const clamp = (n, lo, hi) => Math.min(hi, Math.max(lo, n));
export const snap = (min, step = STEP) => clamp(Math.round(min / step) * step, 0, DAY_MIN);
export const snapDown = (min, step = STEP) => clamp(Math.floor(min / step) * step, 0, DAY_MIN);

/** Minutes at a y position in a day column that is `hourPx` tall per hour. */
export const minutesAt = (y, hourPx) => clamp((y / hourPx) * 60, 0, DAY_MIN);

/** The span a drag from minute a to minute b covers, snapped, at least one step long. */
export function dragSpan(a, b, step = STEP) {
	const lo = clamp(Math.min(a, b), 0, DAY_MIN);
	const hi = clamp(Math.max(a, b), 0, DAY_MIN);
	const start = Math.min(snapDown(lo, step), DAY_MIN - step);
	return { start, end: Math.max(start + step, Math.min(DAY_MIN, Math.ceil(hi / step) * step)) };
}

/** Move a span by `by` minutes without changing its length, kept inside the day. */
export function shift(span, by, step = STEP) {
	const len = span.end - span.start;
	const start = clamp(snap(span.start + by, step), 0, DAY_MIN - len);
	return { start, end: start + len };
}

/** Drag the end of a span to minute `to`, at least one step long. */
export const stretch = (span, to, step = STEP) => ({
	start: span.start,
	end: clamp(snap(to, step), span.start + step, DAY_MIN)
});

/** "2 PM", "2:30 PM", "12 AM" */
export function fmtTime(min) {
	const h = Math.floor(min / 60) % 24;
	const m = min % 60;
	const ap = h < 12 ? 'AM' : 'PM';
	const h12 = h % 12 || 12;
	return `${h12}${m ? `:${String(m).padStart(2, '0')}` : ''} ${ap}`;
}
/** "2 to 5 PM", "11:30 AM to 1 PM" */
export function fmtSpan(start, end) {
	const [a, b] = [fmtTime(start), fmtTime(end % DAY_MIN)];
	const same = end < DAY_MIN && start < 720 === end < 720;
	return same ? `${a.replace(/ (AM|PM)$/, '')} to ${b}` : `${a} to ${b}`;
}
/** "1h 30m", "45 min", "2h" */
export function fmtLength(min) {
	const h = Math.floor(min / 60);
	const m = min % 60;
	return h ? `${h}h${m ? ` ${m}m` : ''}` : `${m} min`;
}

/** The ISO start and end of a span on a day, in local time. */
export function toRange(day, start, end) {
	const d = parseDay(day);
	const at = (min) => new Date(d.getFullYear(), d.getMonth(), d.getDate(), 0, min).toISOString();
	return { start: at(start), end: at(end) };
}
/** The local day and minute of an ISO time. */
export function fromIso(iso) {
	const d = new Date(iso);
	return { day: toDay(d), min: d.getHours() * 60 + d.getMinutes() };
}

/** hq_events rows -> day -> blocks { id, title, kind, source, start, end, ev }.
 *  An event that runs past midnight shows on each of its days, cut at the day's edge. */
export function blocksByDay(events, days) {
	const out = new Map(days.map((d) => [d, []]));
	for (const ev of events) {
		const a = fromIso(ev.start);
		const b = fromIso(ev.end);
		if (b.day < a.day || (b.day === a.day && b.min <= a.min)) continue; // empty or backwards
		for (let day = a.day, n = 0; day <= b.day && n < 14; day = addDays(day, 1), n++) {
			if (!out.has(day)) continue;
			const start = day === a.day ? a.min : 0;
			const end = day === b.day ? b.min : DAY_MIN;
			if (end <= start) continue;
			out
				.get(day)
				.push({
					id: ev.id,
					title: ev.title,
					kind: ev.kind,
					source: ev.source ?? null,
					start,
					end,
					ev
				});
		}
	}
	for (const list of out.values()) list.sort((x, y) => x.start - y.start || y.end - x.end);
	return out;
}

/** Side-by-side columns for blocks that overlap, like Apple Calendar: each block gets
 *  { col, cols } where cols is how many share its cluster of overlapping blocks. */
export function layout(blocks) {
	const sorted = [...blocks].sort((x, y) => x.start - y.start || y.end - x.end);
	const out = [];
	let cluster = [];
	let clusterEnd = -1;
	const close = () => {
		const cols = Math.max(1, ...cluster.map((b) => b.col + 1));
		for (const b of cluster) out.push({ ...b, cols });
		cluster = [];
	};
	for (const b of sorted) {
		if (cluster.length && b.start >= clusterEnd) close();
		const used = new Set(cluster.filter((c) => c.end > b.start).map((c) => c.col));
		let col = 0;
		while (used.has(col)) col++;
		cluster.push({ ...b, col });
		clusterEnd = Math.max(clusterEnd, b.end);
	}
	if (cluster.length) close();
	return out;
}

/** The first free span of `len` minutes on a day, from `from` (default 8 AM) to 10 PM,
 *  else the first free one after 6 AM, else `from`. */
export function firstFree(blocks, len, from = 480) {
	const busy = blocks.map((b) => [b.start, b.end]).sort((a, b) => a[0] - b[0]);
	const fits = (s) => busy.every(([a, b]) => s + len <= a || s >= b);
	for (const lo of [from, 360])
		for (let s = snap(lo, 30); s + len <= 1320; s += 30) if (fits(s)) return s;
	return Math.min(snap(from), DAY_MIN - len);
}

// ── Tasks from the modules: every one gets a place on its day ─────────────────
// key: stable id. A task is "placed" once an hq_events row has source = key; then it shows
// on the grid at its time instead of in the day's task strip.
//   training: training_plan rows (supabase-training.sql)
//   learning: the latest study_plans row per day, one task per block (supabase-study.sql)
//   career:   the day's application target, plus follow-ups and closing dates
//             (career_applications, supabase-career.sql)
const SPORT_KIND = 'training';

/** day -> [{ key, module, kind, title, sub, minutes, href, done, id? }] */
export function moduleTasks({ days, training = [], studyPlans = [], apps = [], today }) {
	const out = new Map(days.map((d) => [d, []]));
	const add = (day, t) => out.get(day)?.push(t);

	for (const s of training)
		add(s.date, {
			key: `training:${s.id}`,
			module: 'Training',
			kind: SPORT_KIND,
			title: s.title || s.sport,
			sub: [
				s.title && s.sport !== 'other' ? s.sport : '',
				s.target_minutes ? fmtLength(s.target_minutes) : ''
			]
				.filter(Boolean)
				.join(' · '),
			minutes: s.target_minutes || 60,
			href: '/training',
			done: !!s.done,
			id: s.id
		});

	const latest = new Map();
	for (const p of studyPlans)
		if (!latest.has(p.date) || p.created_at > latest.get(p.date).created_at) latest.set(p.date, p);
	for (const [day, p] of latest)
		for (const [i, b] of (Array.isArray(p.blocks) ? p.blocks : []).entries())
			add(day, {
				key: `learning:${p.id}:${b.id ?? i}`,
				module: 'Learning',
				kind: 'study',
				title: b.title || 'Study block',
				sub: b.minutes ? fmtLength(b.minutes) : '',
				minutes: b.minutes || 45,
				href: '/study',
				done: false
			});

	const open = apps.filter((a) => a.status === 'to_apply');
	for (const day of days) {
		const n = day >= today ? targetFor(day) : 0;
		if (n)
			add(day, {
				key: `career:apply:${day}`,
				module: 'Career',
				kind: 'work',
				title: `Apply to ${n} role${n === 1 ? '' : 's'}`,
				sub: 'morning applications',
				minutes: n * 15,
				href: '/career',
				done: false
			});
	}
	for (const a of apps) {
		const name = [a.company, a.role].filter(Boolean).join(', ');
		if (a.follow_up && a.status !== 'rejected' && a.status !== 'skipped')
			add(a.follow_up, {
				key: `career:follow:${a.id}`,
				module: 'Career',
				kind: 'work',
				title: `Follow up: ${name}`,
				sub: 'follow-up',
				minutes: 15,
				href: '/career',
				done: false
			});
		if (a.closes_on && open.includes(a))
			add(a.closes_on, {
				key: `career:closes:${a.id}`,
				module: 'Career',
				kind: 'work',
				title: `Last day to apply: ${name}`,
				sub: 'posting closes',
				minutes: 30,
				href: '/career',
				done: false
			});
	}
	return out;
}

/** The tasks on a day that have no block on the grid yet. */
export const unplaced = (tasks, events) => {
	const placed = new Set(events.map((e) => e.source).filter(Boolean));
	return tasks.filter((t) => !placed.has(t.key));
};
