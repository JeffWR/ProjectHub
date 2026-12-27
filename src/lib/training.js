// Training data layer: thin wrappers over the training_* tables (see supabase-training.sql).
import { supabase } from '$lib/supabase';

async function q(promise) {
	const { data, error } = await promise;
	if (error) throw new Error(error.message);
	return data;
}

/** Load everything the /training page needs in one shot. */
export async function loadAll() {
	// 26 weeks of workouts (the page compares 13 and can step back 12), and the whole plan:
	// the page steps through it week by week.
	const halfYearAgo = new Date();
	halfYearAgo.setDate(halfYearAgo.getDate() - 182);
	const yearAgo = new Date();
	yearAgo.setDate(yearAgo.getDate() - 365);

	const [settings, activities, plan] = await Promise.all([
		q(supabase.from('training_settings').select('*').maybeSingle()),
		q(
			supabase
				.from('training_activities')
				.select('*')
				.gte('start', halfYearAgo.toISOString())
				.order('start', { ascending: false })
		),
		q(
			supabase
				.from('training_plan')
				.select('*')
				.gte('date', localDate(yearAgo))
				.order('date')
				.order('created_at')
		)
	]);

	return {
		settings: settings ?? {},
		activities: activities ?? [],
		plan: plan ?? []
	};
}

/** "YYYY-MM-DD" in the browser's time zone (toISOString would give UTC,
 *  which is already tomorrow on a California evening). */
export function localDate(d = new Date()) {
	const p = (n) => String(n).padStart(2, '0');
	return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}`;
}

/** A plan row's date column ("YYYY-MM-DD") as a local Date. */
export function parseDay(s) {
	return new Date(s + 'T00:00:00');
}

/** Rough TSS from duration and effort (RPE 1-10), for workouts logged by hand.
 *  TSS = hours x IF^2 x 100, with RPE 5 ~ IF 0.75 (endurance) and RPE 10 ~ IF 1.0. */
export function estimateTss(minutes, rpe) {
	const intensity = 0.5 + Math.min(10, Math.max(1, rpe)) * 0.05;
	return Math.round((minutes / 60) * intensity * intensity * 100);
}

// ── Strava (the only way activities get in: no hand logging) ────────────────
// Workers: the strava-sync edge function (supabase/functions/strava-sync).

/** Pull new activities from Strava. Quiet: returns false if Strava isn't
 *  connected yet or the function isn't deployed, so the page still renders. */
export async function syncStrava() {
	try {
		const { error } = await supabase.functions.invoke('strava-sync', { method: 'POST', body: {} });
		return !error;
	} catch {
		return false;
	}
}

/** One-time: get the Strava authorize URL for this user. */
export async function connectStravaUrl() {
	const { data, error } = await supabase.functions.invoke('strava-sync?action=connect', { method: 'POST' });
	if (error || !data?.url) throw new Error(await fnError(error, 'Strava isn\'t set up yet.'));
	return data.url;
}

/** Called by /strava/callback: trade the one-time code for a token, then first sync.
 *  Returns how many workouts were imported. */
export async function finishStravaConnect(code, state) {
	if (!code || !state) throw new Error('Strava did not send a code. Try Connect Strava again.');
	const { data, error } = await supabase.functions.invoke('strava-sync', { method: 'POST', body: { code, state } });
	if (error) throw new Error(await fnError(error, 'Could not connect Strava.'));
	return data?.upserted ?? 0;
}

const tracks = new Map(); // strava_id -> track, so stepping back to a session is instant

/** One session's route for the 3D view: { x, y (metres from the start), a (altitude), v (speed),
 *  d (distance), h (heart rate or null) }. null when it has no GPS. Throws if Strava or the
 *  edge function can't answer. */
export async function loadTrack(stravaId) {
	if (tracks.has(stravaId)) return tracks.get(stravaId);
	const { data, error } = await supabase.functions.invoke('strava-sync?action=track', {
		method: 'POST',
		body: { strava_id: stravaId }
	});
	if (error) throw new Error(await fnError(error, 'Could not load the route.'));
	// An older deployed function doesn't know this action and just syncs.
	if (!data || !('track' in data)) throw new Error('The strava-sync function needs an update.');
	tracks.set(stravaId, data.track);
	return data.track;
}

async function fnError(error, fallback) {
	try {
		const t = await error?.context?.text?.();
		return t ? `${fallback} ${t}` : fallback;
	} catch {
		return fallback;
	}
}

// ── Connection point for other departments ──────────────────────────────────
/** Recent workouts, for other departments (Social media links posts to them).
 *  Returns [] if the Ironman tables aren't there, so the caller never breaks. */
export async function recentActivities(limit = 20) {
	const { data, error } = await supabase
		.from('training_activities')
		.select('id, name, sport, start, moving_time_s, distance_m')
		.order('start', { ascending: false })
		.limit(limit);
	return error ? [] : data ?? [];
}

export async function deleteActivity(id) {
	return q(supabase.from('training_activities').delete().eq('id', id).is('strava_id', null));
}

/** Returns the most recent Sunday (00:00:00 local) on or before d. */
export function startOfWeek(d) {
	const copy = new Date(d);
	copy.setDate(copy.getDate() - copy.getDay());
	copy.setHours(0, 0, 0, 0);
	return copy;
}

export async function saveSettings(patch) {
	return q(supabase.from('training_settings').upsert(patch).select().single());
}

export async function upsertPlan(row) {
	return q(supabase.from('training_plan').upsert(row, { onConflict: 'id' }).select().single());
}

export async function deletePlan(id) {
	return q(supabase.from('training_plan').delete().eq('id', id));
}

export async function toggleDone(id, done) {
	return q(supabase.from('training_plan').update({ done }).eq('id', id).select().single());
}

/** Days from today until dateStr (positive = future). */
export function daysUntil(dateStr) {
	if (!dateStr) return null;
	const race = new Date(dateStr + 'T00:00:00');
	const today = new Date();
	today.setHours(0, 0, 0, 0);
	return Math.round((race - today) / 86400000);
}

/** Seconds → "Xh Ym" or "Ym". */
export function fmtDuration(secs) {
	const h = Math.floor(secs / 3600);
	const m = Math.floor((secs % 3600) / 60);
	if (h > 0) return `${h}h ${m}m`;
	return `${m}m`;
}

/** Metres → "X.X km" or "X m". */
export function fmtDist(m) {
	if (m >= 1000) return `${(m / 1000).toFixed(1)} km`;
	return `${Math.round(m)} m`;
}

// ── Training load: fitness (CTL), fatigue (ATL), form (TSB) ─────────────────
// The classic performance-management model: exponentially weighted averages of
// daily TSS over 42 days (fitness) and 7 days (fatigue); form = fitness - fatigue.

/** TSS for one activity: the stored estimate, else ~50 per hour (moderate endurance). */
export function activityTss(a) {
	if (a.tss_est != null) return Number(a.tss_est);
	if (a.sport === 'strength') return Math.round((a.moving_time_s / 3600) * 40);
	return Math.round((a.moving_time_s / 3600) * 50);
}

/** One row per local day for the last `days` days: { date, tss, ctl, atl, tsb }. */
export function trainingLoad(activities, days = 84, now = new Date()) {
	const byDay = new Map();
	let first = null;
	for (const a of activities) {
		const k = localDate(new Date(a.start));
		byDay.set(k, (byDay.get(k) ?? 0) + activityTss(a));
		if (!first || k < first) first = k;
	}
	const end = new Date(now.getFullYear(), now.getMonth(), now.getDate());
	const start = first ? parseDay(first) : new Date(end);
	const kC = 1 - Math.exp(-1 / 42);
	const kA = 1 - Math.exp(-1 / 7);
	let ctl = 0;
	let atl = 0;
	const out = [];
	for (let d = new Date(start); d <= end; d.setDate(d.getDate() + 1)) {
		const k = localDate(d);
		const tss = byDay.get(k) ?? 0;
		const tsb = ctl - atl; // form uses yesterday's numbers: how fresh you are this morning
		ctl += (tss - ctl) * kC;
		atl += (tss - atl) * kA;
		out.push({ date: k, tss, ctl, atl, tsb });
	}
	return out.slice(-days);
}

/** Plain-words reading of form (TSB) and the weekly fitness ramp. */
export function loadAdvice(rows) {
	if (!rows.length) return null;
	const t = rows[rows.length - 1];
	const weekAgo = rows[Math.max(0, rows.length - 8)];
	const ramp = t.ctl - weekAgo.ctl;
	let form;
	if (t.tsb > 15) form = { tone: 'fresh', text: 'Very fresh. Good for a race or a test; fitness slips if it lasts.' };
	else if (t.tsb > 5) form = { tone: 'fresh', text: 'Fresh. A good day for a key session.' };
	else if (t.tsb >= -10) form = { tone: 'ok', text: 'Neutral. Normal training.' };
	else if (t.tsb >= -30) form = { tone: 'build', text: 'Building. Productive fatigue; keep easy days easy.' };
	else form = { tone: 'risk', text: 'Deep fatigue. Plan a recovery day.' };
	const rampNote =
		ramp > 8
			? 'Fitness is rising fast (over 8 a week). Injury risk goes up; hold the load.'
			: ramp < -5
				? 'Fitness is dropping. Fine in a taper or rest week.'
				: 'Ramp rate is in a safe range.';
	return { ...t, ramp, form, rampNote };
}
