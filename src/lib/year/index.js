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
