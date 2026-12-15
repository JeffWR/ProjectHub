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
				.gte('date', ws.toISOString().slice(0, 10))
				.lt('date', we.toISOString().slice(0, 10))
				.order('date')
		)
	]);

	return {
		settings: settings ?? {},
		activities: activities ?? [],
		plan: plan ?? []
	};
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
