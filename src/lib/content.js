// Content pipeline data layer: thin wrappers over content_items.
// RLS restricts everything to the owner (hq_is_owner).
import { supabase } from '$lib/supabase';
// Connection point: Social media reads workouts from the Ironman department.
import { recentActivities } from '$lib/training';

async function q(promise) {
	const { data, error } = await promise;
	if (error) throw new Error(error.message);
	return data;
}

// ── load ──────────────────────────────────────────────────────────────────────

export async function loadAll() {
	const { data: owner, error: ownerErr } = await supabase.rpc('hq_is_owner');
	if (ownerErr) throw new Error(ownerErr.message);
	if (!owner) return { private: true };

	const [items, activities] = await Promise.all([q(
		supabase
			.from('content_items')
			.select('*')
			.order('due', { nullsLast: true })
			.order('created_at', { ascending: false })
	), recentActivities(20)]);
	return { items, activities };
}

// ── CRUD ──────────────────────────────────────────────────────────────────────

export const addItem = (item) =>
	q(supabase.from('content_items').insert(item).select().single());

export const updateItem = (id, patch) =>
	q(
		supabase
			.from('content_items')
			.update({ ...patch, updated_at: new Date().toISOString() })
			.eq('id', id)
			.select()
			.single()
	);

export const deleteItem = (id) => q(supabase.from('content_items').delete().eq('id', id));

// ── constants ─────────────────────────────────────────────────────────────────

export const CHANNELS = ['instagram', 'tiktok', 'youtube', 'x', 'linkedin'];
export const STATUSES = ['idea', 'scripted', 'filmed', 'edited', 'posted'];

export const CHANNEL_LABEL = {
	instagram: 'Instagram',
	tiktok: 'TikTok',
	youtube: 'YouTube',
	x: 'X',
	linkedin: 'LinkedIn'
};

export const CHANNEL_COLOR = {
	instagram: 'rgba(225,48,108,0.4)',
	tiktok: 'rgba(0,201,183,0.4)',
	youtube: 'rgba(255,60,60,0.4)',
	x: 'rgba(255,255,255,0.2)',
	linkedin: 'rgba(10,102,194,0.5)'
};

export const STATUS_COLOR = {
	idea: 'rgba(255,255,255,0.12)',
	scripted: 'rgba(120,170,255,0.35)',
	filmed: 'rgba(255,196,0,0.35)',
	edited: 'rgba(200,140,255,0.35)',
	posted: 'rgba(110,231,160,0.35)'
};

export const STATUS_LABEL = {
	idea: 'Idea',
	scripted: 'Scripted',
	filmed: 'Filmed',
	edited: 'Edited',
	posted: 'Posted'
};

// ── derived helpers ───────────────────────────────────────────────────────────

// Returns items due in the given ISO week. Items without a due date are excluded.
export function weekItems(items, weekStart) {
	const start = new Date(weekStart);
	const end = new Date(weekStart);
	end.setDate(end.getDate() + 7);
	return items.filter((item) => {
		if (!item.due) return false;
		const d = new Date(item.due);
		return d >= start && d < end;
	});
}

// Monday of the week containing the given date.
export function weekStart(date = new Date()) {
	const d = new Date(date);
	const day = d.getDay();
	const diff = (day === 0 ? -6 : 1 - day);
	d.setDate(d.getDate() + diff);
	d.setHours(0, 0, 0, 0);
	return d;
}

// Array of 7 Date objects for the week starting at weekStartDate.
export function weekDays(weekStartDate) {
	return Array.from({ length: 7 }, (_, i) => {
		const d = new Date(weekStartDate);
		d.setDate(d.getDate() + i);
		return d;
	});
}

// Items by status (for kanban).
export function byStatus(items) {
	const map = {};
	for (const s of STATUSES) map[s] = [];
	for (const item of items) (map[item.status] ??= []).push(item);
	return map;
}
