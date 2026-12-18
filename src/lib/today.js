// /today data layer: hq_events + today's slice of orders, reports, and rules.
import { supabase } from '$lib/supabase';

async function q(promise) {
	const { data, error } = await promise;
	if (error) throw new Error(error.message);
	return data;
}

function todayRange() {
	const now = new Date();
	const start = new Date(now.getFullYear(), now.getMonth(), now.getDate());
	const end = new Date(start);
	end.setDate(end.getDate() + 1);
	return { start: start.toISOString(), end: end.toISOString() };
}

export async function loadToday() {
	const { start, end } = todayRange();

	const [brief, events, activeOrders, focusRules] = await Promise.all([
		q(
			supabase
				.from('hq_reports')
				.select('id,title,body,created_at')
				.like('title', 'Daily brief%')
				.order('created_at', { ascending: false })
				.limit(1)
				.maybeSingle()
		),
		q(
			supabase
				.from('hq_events')
				.select('*')
				.gte('start', start)
				.lt('start', end)
				.order('start')
		),
		q(
			supabase
				.from('hq_orders')
				.select('id,title,skill,status,priority,run_after,claimed_at,agent_id')
				.in('status', ['queued', 'claimed', 'running'])
				.order('priority')
				.order('created_at', { ascending: false })
				.limit(20)
		),
		q(
			supabase
				.from('hq_rules')
				.select('id,text')
				.eq('kind', 'focus')
				.eq('active', true)
				.order('created_at')
		)
	]);

	return {
		brief,
		plan: await loadPlanToday(),
		events: events ?? [],
		activeOrders: activeOrders ?? [],
		focusRules: focusRules ?? []
	};
}

// Today's sessions from the Training plan (supabase-training.sql). Empty if Training isn't set up.
async function loadPlanToday() {
	const n = new Date();
	const day = `${n.getFullYear()}-${String(n.getMonth() + 1).padStart(2, '0')}-${String(n.getDate()).padStart(2, '0')}`;
	const { data, error } = await supabase
		.from('training_plan')
		.select('id,sport,title,target_minutes,done')
		.eq('date', day)
		.order('created_at');
	return error ? [] : (data ?? []);
}

export const setPlanDone = (id, done) =>
	q(supabase.from('training_plan').update({ done }).eq('id', id).select().single());

export const addEvent = (ev) => q(supabase.from('hq_events').insert(ev).select().single());
export const updateEvent = (id, patch) =>
	q(supabase.from('hq_events').update(patch).eq('id', id).select().single());
export const deleteEvent = (id) => q(supabase.from('hq_events').delete().eq('id', id));
