// Calendar: pure functions (no database), shared by the Calendar page, Today and the
// unit tests. The data layer is src/lib/calendar.js; the tables are supabase-calendar.sql.
//
// Three kinds of time:
//   fixed     from Apple Calendar or Canvas (or an event Jeff added); agents never move it
//   flexible  study, review, training and task blocks; the Coordinator may move them
//   locked    a flexible block Jeff dragged by hand; it stays where he put it

export const DEPARTMENTS = {
	core: { label: 'Life', color: '#8b93a7' },
	academics: { label: 'Academics', color: '#7b8cde' },
	ironman: { label: 'Ironman', color: '#f59e0b' },
	social: { label: 'Content', color: '#e879f9' },
	career: { label: 'Career', color: '#34d399' },
	finance: { label: 'Finances', color: '#38bdf8' }
};
export const deptOf = (id) => DEPARTMENTS[id] ?? { label: id, color: '#8b93a7' };

export const KIND_LABEL = {
	event: 'Event',
	class: 'Class',
	shift: 'Shift',
	deadline: 'Deadline',
	block: 'Block',
	milestone: 'Exam or milestone',
	training: 'Training',
	review: 'Review',
	focus_log: 'Focus record'
};

// Items that come from an outside calendar are changed there, not here.
const SYNCED = new Set(['apple', 'canvas', 'strava']);
export const isSynced = (it) => SYNCED.has(it.source);
export const canDrag = (it) => !isSynced(it) && it.kind !== 'focus_log';
export const isPoint = (it) => it.kind === 'deadline' || it.kind === 'milestone' ? +new Date(it.ends_at) - +new Date(it.starts_at) < 60000 : false;

// ── dates (local time) ──────────────────────────────────────────────────────
export const MIN = 60000;
export function startOfDay(d) {
	const x = new Date(d);
	x.setHours(0, 0, 0, 0);
	return x;
}
export function addDays(d, n) {
	const x = new Date(d);
	x.setDate(x.getDate() + n);
	return x;
}
/** Monday-first weeks. */
export function startOfWeek(d) {
	const x = startOfDay(d);
	return addDays(x, -((x.getDay() + 6) % 7));
}
export function sameDay(a, b) {
	return startOfDay(a).getTime() === startOfDay(b).getTime();
}
export function weekDays(anchor) {
	const s = startOfWeek(anchor);
	return Array.from({ length: 7 }, (_, i) => addDays(s, i));
}
/** 6 rows x 7 days covering the anchor's month, Monday first. */
export function monthGrid(anchor) {
	const first = new Date(anchor.getFullYear(), anchor.getMonth(), 1);
	const s = startOfWeek(first);
	return Array.from({ length: 42 }, (_, i) => addDays(s, i));
}
/** The [from, to) range a view needs loaded. */
export function rangeFor(view, anchor) {
	if (view === 'day') return { from: startOfDay(anchor), to: addDays(startOfDay(anchor), 1) };
	if (view === 'week') {
		const s = startOfWeek(anchor);
		return { from: s, to: addDays(s, 7) };
	}
	if (view === 'month') {
		const g = monthGrid(anchor);
		return { from: g[0], to: addDays(g[41], 1) };
	}
	// timeline: this week and the next 7
	const s = startOfWeek(anchor);
	return { from: s, to: addDays(s, 56) };
}
export function shiftAnchor(view, anchor, dir) {
	if (view === 'day') return addDays(anchor, dir);
	if (view === 'week') return addDays(anchor, 7 * dir);
	if (view === 'month') return new Date(anchor.getFullYear(), anchor.getMonth() + dir, 1);
	return addDays(anchor, 28 * dir);
}

export function fmtTime(d) {
	return new Date(d).toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' });
}
export function fmtHour(h) {
	const hh = ((h + 11) % 12) + 1;
	return `${hh} ${h < 12 || h === 24 ? 'AM' : 'PM'}`;
}
export function fmtRange(it) {
	if (it.all_day) return 'All day';
	if (isPoint(it)) return `Due ${fmtTime(it.starts_at)}`;
	return `${fmtTime(it.starts_at)} to ${fmtTime(it.ends_at)}`;
}

// ── filters (lenses) ─────────────────────────────────────────────────────────
// A lens is { departments: [], groups: [], refs: [] }; an empty list means "any".
// groups: 'fixed' | 'flexible' | 'deadlines'
export const GROUPS = {
	fixed: { label: 'Fixed', test: (it) => it.flex === 'fixed' && it.kind !== 'deadline' && it.kind !== 'milestone' },
	flexible: { label: 'Flexible', test: (it) => it.flex === 'flexible' || it.flex === 'locked' },
	deadlines: { label: 'Deadlines', test: (it) => it.kind === 'deadline' || it.kind === 'milestone' }
};
export const EMPTY_LENS = Object.freeze({ departments: [], groups: [], refs: [] });

export function matchesLens(it, lens = EMPTY_LENS) {
	const l = { ...EMPTY_LENS, ...(lens ?? {}) };
	if (l.departments.length && !l.departments.includes(it.department)) return false;
	if (l.refs.length && !l.refs.includes(it.project_ref)) return false;
	if (l.groups.length && !l.groups.some((g) => GROUPS[g]?.test(it))) return false;
	return true;
}
/** What the page draws: not skipped, matches the lens. Proposals always show (they need an answer). */
export function visibleItems(items, lens) {
	return items.filter((it) => it.status !== 'skipped' && (it.status === 'proposed' || matchesLens(it, lens)));
}
export function toggle(list, v) {
	return list.includes(v) ? list.filter((x) => x !== v) : [...list, v];
}
export function lensIsEmpty(l) {
	return !l || (!l.departments?.length && !l.groups?.length && !l.refs?.length);
}
/** The departments and course/project refs present, for the chip row. */
export function chipOptions(items) {
	const departments = [...new Set(items.map((i) => i.department))].sort((a, b) =>
		deptOf(a).label.localeCompare(deptOf(b).label)
	);
	const refs = [...new Set(items.map((i) => i.project_ref).filter(Boolean))].sort();
	return { departments, refs };
}

// ── placing items on a day ──────────────────────────────────────────────────
/** Items that touch this local day (an all-day or multi-day item shows on each day). */
export function itemsOnDay(items, day) {
	const s = startOfDay(day).getTime();
	const e = s + 24 * 60 * MIN;
	return items.filter((it) => {
		const a = +new Date(it.starts_at);
		const b = Math.max(+new Date(it.ends_at), a + 1);
		return a < e && b > s;
	});
}
const isTimed = (it) => !it.all_day;

/**
 * Lay out a day's timed items between startHour and endHour. Overlapping items share
 * the width side by side. Returns [{ item, top, height, col, cols }] with top/height in
 * fractions of the visible span (0..1). Deadlines get a short marker height.
 */
export function layoutDay(items, day, startHour = 6, endHour = 24) {
	const d0 = startOfDay(day).getTime();
	const v0 = d0 + startHour * 60 * MIN;
	const v1 = d0 + endHour * 60 * MIN;
	const span = v1 - v0;
	const minH = 20 * MIN; // a deadline or a tiny event still gets a readable box
	const rows = itemsOnDay(items, day)
		.filter(isTimed)
		.map((item) => {
			let a = Math.max(+new Date(item.starts_at), v0);
			let b = Math.min(Math.max(+new Date(item.ends_at), a + minH), v1);
			// keep a short box inside the grid: an 11:59 PM deadline sits just above midnight
			if (b - a < minH) {
				b = Math.min(v1, a + minH);
				a = Math.max(v0, b - minH);
			}
			return { item, a, b };
		})
		.sort((x, y) => x.a - y.a || y.b - x.b);

	// group into clusters of overlapping items, then give each a column
	const out = [];
	let cluster = [];
	let clusterEnd = -Infinity;
	const flush = () => {
		const colEnds = [];
		for (const r of cluster) {
			let c = colEnds.findIndex((end) => end <= r.a);
			if (c < 0) {
				c = colEnds.length;
				colEnds.push(r.b);
			} else colEnds[c] = r.b;
			r.col = c;
		}
		for (const r of cluster) out.push({ ...r, cols: colEnds.length });
		cluster = [];
	};
	for (const r of rows) {
		if (r.a >= clusterEnd && cluster.length) flush();
		cluster.push(r);
		clusterEnd = Math.max(clusterEnd, r.b);
	}
	if (cluster.length) flush();
	return out.map((r) => ({
		item: r.item,
		top: (r.a - v0) / span,
		height: (r.b - r.a) / span,
		col: r.col,
		cols: r.cols
	}));
}

/** The grid's first hour: 6 AM, or earlier when something starts earlier (a 4 AM practice). */
export function firstHour(items, days, floor = 6) {
	let h = floor;
	for (const d of days)
		for (const it of itemsOnDay(items, d)) {
			if (it.all_day) continue;
			const a = new Date(it.starts_at);
			if (sameDay(a, d)) h = Math.min(h, a.getHours());
		}
	return h;
}

// ── free time (Calendar's connection point for other departments) ──────────
/**
 * Gaps of at least `minutes` between busy items, inside each day's window
 * (default 8 AM to 10 PM local). Proposed and skipped items don't count as busy.
 */
export function freeSlots(items, from, to, minutes = 30, { dayStart = 8, dayEnd = 22 } = {}) {
	const busy = items
		.filter((it) => it.status !== 'proposed' && it.status !== 'skipped' && !it.all_day && !isPoint(it))
		.map((it) => [+new Date(it.starts_at), +new Date(it.ends_at)])
		.sort((x, y) => x[0] - y[0]);
	const out = [];
	for (let d = startOfDay(from); d < to; d = addDays(d, 1)) {
		let cur = Math.max(d.getTime() + dayStart * 60 * MIN, +new Date(from));
		const end = Math.min(d.getTime() + dayEnd * 60 * MIN, +new Date(to));
		for (const [a, b] of busy) {
			if (b <= cur || a >= end) continue;
			if (a - cur >= minutes * MIN) out.push({ start: new Date(cur), end: new Date(a) });
			cur = Math.max(cur, b);
		}
		if (end - cur >= minutes * MIN) out.push({ start: new Date(cur), end: new Date(end) });
	}
	return out;
}

// ── dragging ────────────────────────────────────────────────────────────────
export function snap(ms, stepMin = 15) {
	const step = stepMin * MIN;
	return Math.round(ms / step) * step;
}
/** Move by whole days and snapped minutes. A flexible block Jeff moves becomes locked. */
export function moved(it, deltaMin, deltaDays = 0) {
	const shift = snap(deltaMin * MIN);
	const a = addDays(new Date(+new Date(it.starts_at) + shift), deltaDays);
	const b = addDays(new Date(+new Date(it.ends_at) + shift), deltaDays);
	return {
		starts_at: a.toISOString(),
		ends_at: b.toISOString(),
		flex: it.flex === 'flexible' ? 'locked' : it.flex
	};
}
/** Change the end time, at least 15 minutes long. */
export function resized(it, deltaMin) {
	const a = +new Date(it.starts_at);
	const b = Math.max(a + 15 * MIN, +new Date(it.ends_at) + snap(deltaMin * MIN));
	return { ends_at: new Date(b).toISOString(), flex: it.flex === 'flexible' ? 'locked' : it.flex };
}

// ── timeline (one row per course or project) ────────────────────────────────
/** Rows keyed by project_ref, else department. Each row: { key, label, color, items }. */
export function timelineRows(items) {
	const rows = new Map();
	for (const it of items) {
		if (it.status === 'skipped') continue;
		if (!['deadline', 'milestone', 'block', 'review', 'training'].includes(it.kind) && !it.project_ref) continue;
		const key = it.project_ref || it.department;
		if (!rows.has(key))
			rows.set(key, {
				key,
				label: it.project_ref || deptOf(it.department).label,
				color: deptOf(it.department).color,
				items: []
			});
		rows.get(key).items.push(it);
	}
	return [...rows.values()]
		.map((r) => ({ ...r, items: r.items.sort((a, b) => +new Date(a.starts_at) - +new Date(b.starts_at)) }))
		.sort((a, b) => a.label.localeCompare(b.label));
}

// ── Today page compatibility (its colors are keyed by the old hq_events kinds) ──
export function todayKind(it) {
	if (it.kind === 'class') return 'class';
	if (it.kind === 'training') return 'training';
	if (it.kind === 'shift') return 'work';
	if (it.department === 'academics' || it.kind === 'review') return 'study';
	if (it.department === 'career') return 'work';
	return 'personal';
}
export function toTodayEvent(it) {
	return {
		id: it.id,
		title: it.title,
		start: it.starts_at,
		end: it.ends_at,
		kind: todayKind(it),
		source: it.source === 'apple' ? 'Apple Calendar' : it.source === 'canvas' ? 'Canvas' : it.proposed_by || null
	};
}
