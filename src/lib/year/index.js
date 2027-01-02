// Year calendar data layer: thin wrappers over year_items (see supabase-year.sql).
import { supabase } from '$lib/supabase';
export * from './core.js';

const COLS = 'id,kind,day,end_day,area,title,detail,note,done,created_at';

async function q(promise) {
	const { data, error } = await promise;
	if (error) {
		const e = new Error(error.message);
		// the table isn't there yet: the page says so instead of showing a raw error
		e.notSetUp = error.code === 'PGRST205' || error.code === '42P01' || /does not exist/.test(error.message);
		throw e;
	}
	return data;
}

/** Every item of the signed-in user (row level security keeps it to theirs). */
export const loadItems = async () =>
	(await q(supabase.from('year_items').select(COLS).order('day').order('created_at'))) ?? [];
export const addItem = (it) => q(supabase.from('year_items').insert(it).select(COLS).single());
export const setDone = (id, done) =>
	q(supabase.from('year_items').update({ done }).eq('id', id).select(COLS).single());
export const deleteItem = (id) => q(supabase.from('year_items').delete().eq('id', id));

// ── the Training plan's sessions (supabase-training.sql), shown in the week view ──
/** Sessions from one day to another. Empty when Training isn't set up for this user. */
export async function loadTraining(from, to) {
	const { data, error } = await supabase
		.from('training_plan')
		.select('id,date,sport,title,target_minutes,done')
		.gte('date', from)
		.lte('date', to)
		.order('created_at');
	return error ? [] : (data ?? []);
}
export const setTrainingDone = (id, done) => q(supabase.from('training_plan').update({ done }).eq('id', id));

// ── the week grid: timed blocks in hq_events (supabase-today.sql), the table Today reads ──
const EV = 'id,title,start,end,kind,source';
/** Blocks that overlap from one ISO time to another. */
export const loadEvents = async (from, to) =>
	(await q(supabase.from('hq_events').select(EV).lt('start', to).gt('end', from).order('start'))) ?? [];
export const addEvent = (ev) => q(supabase.from('hq_events').insert(ev).select(EV).single());
export const updateEvent = (id, patch) => q(supabase.from('hq_events').update(patch).eq('id', id).select(EV).single());
export const deleteEvent = (id) => q(supabase.from('hq_events').delete().eq('id', id));

// ── the modules' tasks, each read on its own so one missing table hides only its tasks ──
const rows = async (promise) => {
	const { data, error } = await promise;
	return error ? [] : (data ?? []);
};
/** The Study planner's plans for these days (the latest per day wins). */
export const loadStudyPlans = (from, to) =>
	rows(supabase.from('study_plans').select('id,date,blocks,created_at').gte('date', from).lte('date', to));
/** Career rows with a date that can land on the calendar. */
export const loadCareer = () => rows(supabase.from('career_applications').select('id,company,role,status,follow_up,closes_on'));
