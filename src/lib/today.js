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
		events: events ?? [],
		activeOrders: activeOrders ?? [],
		focusRules: focusRules ?? []
	};
}

export const addEvent = (ev) => q(supabase.from('hq_events').insert(ev).select().single());
export const updateEvent = (id, patch) =>
	q(supabase.from('hq_events').update(patch).eq('id', id).select().single());
export const deleteEvent = (id) => q(supabase.from('hq_events').delete().eq('id', id));
