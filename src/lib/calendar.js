// Calendar data layer: cal_items and friends (supabase-calendar.sql).
// Pure helpers (layout, free time, filters) live in calendar-core.js.
//
// Connection points other departments use (see departments.js):
//   items(from, to, lens)        what is on the calendar
//   freeSlots(from, to, minutes) free time, for placing blocks
//   place(block)                 add a flexible block now (a department's own block)
//   propose(block)               suggest a block or a move; Jeff accepts or skips it
import { supabase } from '$lib/supabase';
import * as core from './calendar-core.js';
export * from './calendar-core.js';

async function q(promise) {
	const { data, error } = await promise;
	if (error) throw new Error(error.message);
	return data;
}

const COLS =
	'id,title,starts_at,ends_at,all_day,kind,flex,priority,status,department,project_ref,source,calendar_name,location,notes,url,task_id,proposed_by,replaces_id,reason,created_by';

/** Everything touching [from, to). */
export async function loadRange(from, to) {
	// gte on ends_at keeps zero-length deadlines that sit exactly at `from`
	return (
		(await q(
			supabase
				.from('cal_items')
				.select(COLS)
				.lt('starts_at', new Date(to).toISOString())
				.gte('ends_at', new Date(from).toISOString())
				.order('starts_at')
				.limit(2000)
		)) ?? []
	);
}

export const addItem = (it) =>
	q(supabase.from('cal_items').insert({ source: 'hub', created_by: 'jeff', ...it }).select(COLS).single());
export const updateItem = (id, patch) =>
	q(supabase.from('cal_items').update(patch).eq('id', id).select(COLS).single());
export const deleteItem = (id) => q(supabase.from('cal_items').delete().eq('id', id));
export const decideProposal = (id, accept) =>
	q(supabase.rpc('cal_proposal_decide', { p_id: id, p_accept: accept }));

// ── lenses ──
export const loadLenses = async () =>
	(await q(supabase.from('cal_lenses').select('*').order('position').order('created_at'))) ?? [];
export const saveLens = (name, rules) =>
	q(supabase.from('cal_lenses').insert({ name, rules }).select('*').single());
export const deleteLens = (id) => q(supabase.from('cal_lenses').delete().eq('id', id));

// ── sources ──
export async function sourceStatus() {
	const rows = (await q(supabase.rpc('cal_source_status'))) ?? [];
	return Object.fromEntries(rows.map((r) => [r.provider, r]));
}
/** The feed link is write-only: it goes to Vault and is never sent back. */
export const setCanvasFeed = (url) => q(supabase.rpc('cal_canvas_set', { p_feed_url: url }));
export const removeCanvasFeed = () => q(supabase.rpc('cal_canvas_remove'));
export async function syncCanvas() {
	const { data, error } = await supabase.functions.invoke('calendar-sync', { method: 'POST', body: {} });
	if (error) {
		let msg = error.message;
		try {
			msg = (await error.context?.json())?.message ?? (await error.context?.json())?.error ?? msg;
		} catch {
			/* keep the generic message */
		}
		throw new Error(msg);
	}
	return data;
}

// ── connection points ──
export async function items(from, to, lens) {
	return core.visibleItems(await loadRange(from, to), lens);
}
export async function freeSlots(from, to, minutes = 30, opts) {
	return core.freeSlots(await loadRange(from, to), from, to, minutes, opts);
}
/** A department places its own flexible block (e.g. Academics' review block). */
export const place = ({ title, starts_at, ends_at, department, kind = 'block', project_ref = null, by = 'agent' }) =>
	addItem({ title, starts_at, ends_at, department, kind, project_ref, flex: 'flexible', source: 'agent', created_by: by });
/** An agent suggests a new block, or a move of `replaces_id`, with a one-line reason. */
export const propose = ({ title, starts_at, ends_at, department, kind = 'block', replaces_id = null, reason = '', by }) =>
	addItem({
		title, starts_at, ends_at, department, kind, replaces_id, reason,
		flex: 'flexible', status: 'proposed', source: 'agent', proposed_by: by, created_by: by
	});

/** Proposals still waiting for an answer, soonest first. */
export const loadProposals = async () =>
	(await q(
		supabase
			.from('cal_items')
			.select(COLS)
			.eq('status', 'proposed')
			.gte('ends_at', new Date().toISOString())
			.order('starts_at')
			.limit(20)
	)) ?? [];
