// Training data layer: thin wrappers over the training_* tables (see supabase-training.sql).
import { supabase } from '$lib/supabase';

async function q(promise) {
	const { data, error } = await promise;
	if (error) throw new Error(error.message);
	return data;
}

/** Load everything the /training page needs in one shot. */
export async function loadAll() {
	const twelveWeeksAgo = new Date();
	twelveWeeksAgo.setDate(twelveWeeksAgo.getDate() - 84);

	const ws = startOfWeek(new Date());
	const we = new Date(ws);
	we.setDate(ws.getDate() + 7);

	const [settings, activities, plan] = await Promise.all([
		q(supabase.from('training_settings').select('*').maybeSingle()),
		q(
			supabase
				.from('training_activities')
				.select('*')
				.gte('start', twelveWeeksAgo.toISOString())
				.order('start', { ascending: false })
		),
		q(
			supabase
				.from('training_plan')
				.select('*')
				.gte('date', localDate(ws))
				.lt('date', localDate(we))
				.order('date')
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
		const { error } = await supabase.functions.invoke('strava-sync', { method: 'POST' });
		return !error;
	} catch {
		return false;
	}
}

/** One-time: get the Strava authorize URL for this user. */
export async function connectStravaUrl() {
	const { data, error } = await supabase.functions.invoke('strava-sync?action=connect', { method: 'POST' });
	if (error || !data?.url) throw new Error('Strava sync is not deployed yet (needs the Strava API app keys).');
	return data.url;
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
