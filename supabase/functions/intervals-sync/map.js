// Pure helpers for intervals-sync, kept in plain JS so the Edge Function (Deno) and the
// unit tests (node --test tests/unit/wellness.test.js) share the same code.

const TZ = 'America/Los_Angeles';
export const BACKFILL_DAYS = 14; // first run: today and the 13 days before it
export const DAILY_DAYS = 3; // later runs: today and 2 days back, for late watch uploads

const num = (v) => (typeof v === 'number' && Number.isFinite(v) ? v : null);
const round = (v, digits) => (v === null ? null : Number(v.toFixed(digits)));

/** One Intervals.icu wellness record → one wellness_daily row. Missing values → null. */
export function toRow(w, syncedAt) {
	const secs = num(w.sleepSecs);
	return {
		date: w.id, // Intervals uses the ISO date (YYYY-MM-DD) as the record id
		sleep_hours: secs === null ? null : round(secs / 3600, 2),
		sleep_score: round(num(w.sleepScore), 0),
		resting_hr: round(num(w.restingHR), 0),
		hrv: round(num(w.hrv), 1),
		synced_at: syncedAt
	};
}

/** Records → rows, skipping days with none of the four values (no row beats an empty one). */
export function toRows(list, syncedAt) {
	return (Array.isArray(list) ? list : [])
		.filter((w) => typeof w?.id === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(w.id))
		.map((w) => toRow(w, syncedAt))
		.filter((r) => [r.sleep_hours, r.sleep_score, r.resting_hr, r.hrv].some((v) => v !== null));
}

/** Today's date in Los Angeles as YYYY-MM-DD. */
export function pacificDate(now = new Date()) {
	return new Intl.DateTimeFormat('en-CA', { timeZone: TZ }).format(now);
}

/** The hour (0–23) in Los Angeles. */
export function pacificHour(now = new Date()) {
	const h = new Intl.DateTimeFormat('en-US', { timeZone: TZ, hour: 'numeric', hourCycle: 'h23' })
		.format(now);
	return Number(h);
}

/** YYYY-MM-DD plus n days (n may be negative). */
export function addDays(date, n) {
	const d = new Date(`${date}T00:00:00Z`);
	d.setUTCDate(d.getUTCDate() + n);
	return d.toISOString().slice(0, 10);
}

/** Dates to ask Intervals for: 14 days on the first run, else the last 3. */
export function syncWindow(today, firstRun) {
	return { oldest: addDays(today, -((firstRun ? BACKFILL_DAYS : DAILY_DAYS) - 1)), newest: today };
}
