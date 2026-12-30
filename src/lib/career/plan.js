// Career logic with no database or Svelte in it, so it can be unit tested and lifted out
// with the rest of the career branch. Days are local "YYYY-MM-DD" strings throughout.

export const STATUSES = [
	{ value: 'to_apply', label: 'To apply' },
	{ value: 'applied', label: 'Applied' },
	{ value: 'oa', label: 'OA' },
	{ value: 'interview', label: 'Interview' },
	{ value: 'offer', label: 'Offer' },
	{ value: 'rejected', label: 'Rejected' },
	{ value: 'skipped', label: 'Skipped' }
];
export const STATUS_LABEL = Object.fromEntries(STATUSES.map((s) => [s.value, s.label]));

// Still waiting on the company, so a follow-up date matters.
const OPEN = new Set(['applied', 'oa', 'interview']);
// Days after applying before a follow-up note (the plan says 5 to 7).
export const FOLLOW_UP_DAYS = 7;

// Application targets from the plan doc's calendar: [first day, last day, per day].
// Weekends are off unless a day is named on its own. February and March give weekly
// totals in the doc, spread here over the five weekdays (20 a week = 4 a day).
// The week of Mar 15 is finals: no target.
export const TARGETS = [
	['2027-01-03', '2027-01-03', 5], // Sun: first 5 (Rubrik, Microsoft, Amazon, Tinder, Zoox)
	['2027-01-04', '2027-01-04', 3], // Mon: 3, plus the ICS 192 email
	['2027-01-05', '2027-01-08', 5],
	['2027-01-11', '2027-01-15', 5],
	['2027-01-18', '2027-01-18', 10], // MLK Day, no classes
	['2027-01-19', '2027-01-22', 5],
	['2027-01-25', '2027-01-29', 5],
	['2027-02-01', '2027-02-05', 4],
	['2027-02-08', '2027-02-12', 3], // midterm season: 15 that week
	['2027-02-15', '2027-02-19', 4],
	['2027-02-22', '2027-02-26', 4],
	['2027-03-01', '2027-03-05', 3],
	['2027-03-08', '2027-03-12', 2]
];
export const FIRST_DAY = TARGETS[0][0];
const LAST_DAY = TARGETS[TARGETS.length - 1][1];

const pad = (n) => String(n).padStart(2, '0');
/** "YYYY-MM-DD" in the browser's time zone (toISOString would be UTC: tomorrow by evening). */
export function localDay(d = new Date()) {
	return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
}
const toDate = (s) => new Date(+s.slice(0, 4), +s.slice(5, 7) - 1, +s.slice(8, 10));
export function addDays(day, n) {
	const d = toDate(day);
	d.setDate(d.getDate() + n);
	return localDay(d);
}
/** "Sun, Jan 3" */
export function fmtDay(day) {
	return toDate(day).toLocaleDateString('en-US', { weekday: 'short', month: 'short', day: 'numeric' });
}
/** "Jan 3" */
export function fmtShort(day) {
	return toDate(day).toLocaleDateString('en-US', { month: 'short', day: 'numeric' });
}

/** How many applications the plan asks for on this day. */
export function targetFor(day) {
	for (const [from, to, n] of TARGETS) {
		if (day < from || day > to) continue;
		const dow = toDate(day).getDay();
		const named = from === to; // a single day in the list counts even on a weekend
		return named || (dow !== 0 && dow !== 6) ? n : 0;
	}
	return 0;
}

/** Sum of targets from `from` to `to`, both included. */
export function sumTargets(from, to) {
	let total = 0;
	for (let d = from; d <= to; d = addDays(d, 1)) total += targetFor(d);
	return total;
}

/** The next day (today included) with a target, or null once the plan is over. */
export function nextTarget(today) {
	for (let d = today < FIRST_DAY ? FIRST_DAY : today; d <= LAST_DAY; d = addDays(d, 1)) {
		const n = targetFor(d);
		if (n) return { day: d, n };
	}
	return null;
}

/** Monday to Sunday around this day. */
export function weekOf(day) {
	const dow = (toDate(day).getDay() + 6) % 7; // Mon = 0
	const mon = addDays(day, -dow);
	return { from: mon, to: addDays(mon, 6) };
}

const sentBetween = (apps, from, to) => apps.filter((a) => a.applied_on && a.applied_on >= from && a.applied_on <= to).length;

/** Everything the headline and the side panel need about the daily target. */
export function progress(apps, today) {
	const week = weekOf(today);
	const done = sentBetween(apps, today, today);
	const started = today >= FIRST_DAY;
	const since = started ? sentBetween(apps, FIRST_DAY, today) : 0;
	const due = started ? sumTargets(FIRST_DAY, today) : 0;
	return {
		today: { done, target: targetFor(today) },
		week: { done: sentBetween(apps, week.from, week.to), target: sumTargets(week.from, week.to) },
		pace: started && today <= LAST_DAY ? { done: since, due, behind: Math.max(0, due - since) } : null,
		next: nextTarget(addDays(today, 1))
	};
}

/** Rows still waiting on the company whose follow-up day has come, oldest first. */
export function followUpsDue(apps, today) {
	return apps
		.filter((a) => OPEN.has(a.status) && a.follow_up && a.follow_up <= today)
		.sort((a, b) => a.follow_up.localeCompare(b.follow_up));
}

export function counts(apps) {
	const c = Object.fromEntries(STATUSES.map((s) => [s.value, 0]));
	for (const a of apps) if (a.status in c) c[a.status]++;
	return c;
}

/** The change to save when a row moves to `status`: dates follow by themselves. */
export function patchForStatus(app, status, today) {
	if (status === 'to_apply') return { status, applied_on: null, follow_up: null };
	if (status === 'skipped') return { status, follow_up: null }; // not applying: no dates to set
	const patch = { status };
	const applied = app.applied_on || today;
	if (!app.applied_on) patch.applied_on = applied;
	if (OPEN.has(status)) {
		if (app.status === 'to_apply' || !app.follow_up) patch.follow_up = addDays(applied, FOLLOW_UP_DAYS);
	} else {
		patch.follow_up = null; // offer or rejected: nothing to chase
	}
	return patch;
}

/** A link we are willing to put in an href, or null. */
export function cleanUrl(s) {
	const t = (s || '').trim();
	if (!t) return null;
	try {
		const u = new URL(/^[a-z][a-z0-9+.-]*:/i.test(t) ? t : 'https://' + t);
		return u.protocol === 'https:' || u.protocol === 'http:' ? u.href : null;
	} catch {
		return null;
	}
}

/** Order inside a status filter: follow-ups due first, then newest applied, then the plan's order. */
export function sortApps(apps, today) {
	const due = (a) => (OPEN.has(a.status) && a.follow_up && a.follow_up <= today ? 0 : 1);
	return [...apps].sort(
		(a, b) =>
			due(a) - due(b) ||
			(b.applied_on || '').localeCompare(a.applied_on || '') ||
			(a.created_at || '').localeCompare(b.created_at || '') ||
			(a.position ?? 0) - (b.position ?? 0)
	);
}

// ── Morning applications ─────────────────────────────────────────────────────
// No fixed count: the list is every open role closing within a week, every new posting
// from the last 3 days, and then plan roles up to the day's target. A heavy day comes out
// long and a quiet one short. Before the plan starts it shows the first day's roles.
export const CLOSING_DAYS = 7;
export const NEW_DAYS = 3;

/** Held back by the plan (wants 2028 grads, no sponsorship, closed to F-1), not skipped by Jeff. */
export const isHeld = (a) => a.status === 'skipped' && (a.category || '').startsWith('Held');

/** Why a role is on today's list ahead of the plan order, or null. */
export function urgency(a, today) {
	if (a.closes_on && a.closes_on >= today && a.closes_on <= addDays(today, CLOSING_DAYS)) return 'closing';
	if (a.source === 'simplify' && a.created_at && localDay(new Date(a.created_at)) >= addDays(today, -NEW_DAYS)) return 'new';
	return null;
}

/** How many plan roles the day asks for at least (the plan's target; the first day's before it starts). */
export function dayFloor(today) {
	return targetFor(today) || (today < FIRST_DAY ? targetFor(FIRST_DAY) : 0);
}

/** Today's list: { todo, sent, skipped }. todo rows carry `why` ('closing', 'new' or null). */
export function morningList(apps, today) {
	const onDay = (ts) => !!ts && localDay(new Date(ts)) === today;
	const sent = apps.filter((a) => a.applied_on === today && a.status !== 'to_apply' && a.status !== 'skipped');
	const skipped = apps.filter((a) => a.status === 'skipped' && !isHeld(a) && onDay(a.updated_at));
	const open = sortApps(
		apps.filter((a) => a.status === 'to_apply' && !(a.closes_on && a.closes_on < today)),
		today
	);
	const urgent = open
		.map((a) => ({ ...a, why: urgency(a, today) }))
		.filter((a) => a.why)
		.sort((a, b) => (a.why === b.why ? (a.closes_on || '').localeCompare(b.closes_on || '') : a.why === 'closing' ? -1 : 1));
	const room = Math.max(0, dayFloor(today) - sent.length - urgent.length);
	const fill = open.filter((a) => !urgency(a, today)).slice(0, room).map((a) => ({ ...a, why: null }));
	return { todo: [...urgent, ...fill], sent, skipped };
}

// ── Keeping the log in step with the plan list ───────────────────────────────
const SYNCED = ['position', 'status', 'category', 'cpt_note', 'location', 'closes_on', 'fit', 'talking_points', 'role', 'url'];
const held = (a) => (a.category || '').startsWith('Held');

/** A plan row still as the plan left it: waiting to apply, or held back by the plan and not
 *  un-held. Anything Jeff applied to, skipped, moved along or gave a referral is his. */
export function untouched(a) {
	if (a.source !== 'plan' || a.applied_on || a.follow_up || a.referral) return false;
	return (a.status === 'to_apply' && !held(a)) || (a.status === 'skipped' && held(a));
}
const neverEdited = (a) => !a.updated_at || Math.abs(new Date(a.updated_at) - new Date(a.created_at)) < 1000;
const differs = (a, r) => SYNCED.some((k) => JSON.stringify(a[k] ?? null) !== JSON.stringify(r[k] ?? null));

/** What to write so the log matches the plan list: { missing (to add), stale (to refresh) }.
 *  Untouched plan rows take the list's order, notes and held status; a note edited by hand
 *  is kept. Rows Jeff acted on, and rows not from the plan, are never in either list. */
export function planChanges(existing, planRoles) {
	const plan = planRoles.map((r, i) => ({ status: 'to_apply', closes_on: null, ...r, position: i, source: 'plan' }));
	const byKey = new Map(existing.filter((a) => a.source_key).map((a) => [a.source_key, a]));
	const missing = plan.filter((r) => !byKey.has(r.source_key));
	const stale = [];
	for (const r of plan) {
		const a = byKey.get(r.source_key);
		if (!a || !untouched(a)) continue;
		const next = neverEdited(a) ? r : { ...r, cpt_note: a.cpt_note };
		if (differs(a, next)) stale.push(next);
	}
	return { missing, stale };
}
