// Back issues: the days Shield already made, newest first.
import { supabase } from '$lib/supabase';
import { isMissing, loadContents } from './context.js';

export async function pastDays(before, limit = 30) {
	const { data, error } = await supabase
		.from('shield_days')
		.select('date,plan')
		.lt('date', before)
		.order('date', { ascending: false })
		.limit(limit);
	if (error) {
		if (isMissing(error)) return [];
		throw new Error(error.message);
	}
	return (data ?? []).filter((d) => d.date < before && d.plan?.v === 1);
}
export const notesFor = (day) =>
	loadContents(
		supabase,
		day.lessons.map((l) => l.key)
	);
