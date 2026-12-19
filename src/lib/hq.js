// HQ data layer: thin wrappers over the hq_* tables (see supabase-hq.sql).
// Row Level Security limits every query to the signed-in user's rows.
import { supabase } from '$lib/supabase';

const ONLINE_MS = 20 * 60 * 1000; // a computer checks in every 10 min; 20 min of silence = offline

async function q(promise) {
	const { data, error } = await promise;
	if (error) throw new Error(error.message);
	return data;
}

export async function loadAll() {
	const { data: owner, error: ownerErr } = await supabase.rpc('hq_is_owner');
	if (ownerErr) throw new Error(ownerErr.message);
	if (!owner) {
		// Not a member: show their access request (if any) instead of HQ.
		const request = await q(supabase.from('hq_access_requests').select('*').maybeSingle()).catch(
			() => null
		);
		return { private: true, request };
	}
	const [agents, orders, rules, reports, devices, settings] = await Promise.all([
		q(supabase.from('hq_agents').select('*').order('created_at')),
		q(supabase.from('hq_orders').select('*').order('created_at', { ascending: false }).limit(60)),
		q(supabase.from('hq_rules').select('*').order('created_at')),
		q(
			supabase
				.from('hq_reports')
				.select('id,order_id,title,stop,spent,read,created_at')
				.order('created_at', { ascending: false })
				.limit(40)
		),
		q(
			supabase.from('hq_devices').select('id,name,last_seen,status,created_at').order('created_at')
		),
		q(supabase.from('hq_settings').select('*').maybeSingle())
	]);
	const admin = await isAdmin();
	const access = admin ? await loadAccess() : null;
	return {
		agents,
		orders,
		rules,
		reports,
		devices,
		settings: settings ?? (await initSettings()),
		admin,
		access
	};
}

// ── access (HQ is invite-only; admins approve requests) ──
async function isAdmin() {
	const { data, error } = await supabase.rpc('hq_is_admin');
	return !error && !!data; // false until supabase-multi-user.sql is applied
}
async function loadAccess() {
	const [requests, members] = await Promise.all([
		q(supabase.from('hq_access_requests').select('*').order('created_at', { ascending: false })),
		q(supabase.rpc('hq_members'))
	]);
	return { requests, members };
}
export const requestAccess = (note) =>
	q(
		supabase
			.from('hq_access_requests')
			.insert({ note: note?.trim() || null })
			.select()
			.single()
	);
export const approveAccess = (userId) => q(supabase.rpc('hq_approve_access', { p_user: userId }));
export const declineAccess = (userId) => q(supabase.rpc('hq_decline_access', { p_user: userId }));
export const removeMember = (userId) => q(supabase.rpc('hq_remove_member', { p_user: userId }));

async function initSettings() {
	const tz = Intl.DateTimeFormat().resolvedOptions().timeZone;
	return q(supabase.from('hq_settings').upsert({ tz }).select().single());
}

export const saveSettings = (userId, patch) =>
	q(
		supabase
			.from('hq_settings')
			.update({ ...patch, updated_at: new Date().toISOString() })
			.eq('user_id', userId)
			.select()
			.single()
	);

// ── orders ──
export function nextNight(nightAt) {
	const [h, m] = (nightAt || '23:30').split(':').map(Number);
	const d = new Date();
	d.setHours(h, m, 0, 0);
	if (d <= new Date()) d.setDate(d.getDate() + 1);
	return d;
}

export const addOrder = (o) => q(supabase.from('hq_orders').insert(o).select().single());
export const cancelOrder = (id) =>
	q(supabase.from('hq_orders').update({ status: 'cancelled' }).eq('id', id).select().single());
export const requeueOrder = (id) =>
	q(
		supabase
			.from('hq_orders')
			.update({
				status: 'queued',
				run_after: new Date().toISOString(),
				device_id: null,
				claimed_at: null,
				finished_at: null
			})
			.eq('id', id)
			.select()
			.single()
	);
export const deleteOrder = (id) => q(supabase.from('hq_orders').delete().eq('id', id));

// ── rules / focus / insights ──
export const addRule = (r) => q(supabase.from('hq_rules').insert(r).select().single());
export const setRuleActive = (id, active) =>
	q(supabase.from('hq_rules').update({ active }).eq('id', id).select().single());
export const deleteRule = (id) => q(supabase.from('hq_rules').delete().eq('id', id));

// ── agents (workers) ──
export const addAgent = (a) => q(supabase.from('hq_agents').insert(a).select().single());
export const setAgentStatus = (id, status) =>
	q(supabase.from('hq_agents').update({ status }).eq('id', id).select().single());
export const deleteAgent = (id) => q(supabase.from('hq_agents').delete().eq('id', id));

// ── reports ──
export async function openReport(id) {
	const r = await q(supabase.from('hq_reports').select('*').eq('id', id).single());
	if (!r.read) await supabase.from('hq_reports').update({ read: true }).eq('id', id);
	return r;
}

// ── computers ──
async function sha256hex(text) {
	const buf = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(text));
	return [...new Uint8Array(buf)].map((b) => b.toString(16).padStart(2, '0')).join('');
}

// Makes a device token, stores only its hash, and returns the token (shown once).
export async function connectDevice(name) {
	const bytes = crypto.getRandomValues(new Uint8Array(24));
	const token = 'phd_' + [...bytes].map((b) => b.toString(16).padStart(2, '0')).join('');
	await q(supabase.from('hq_devices').insert({ name, token_hash: await sha256hex(token) }));
	return token;
}
export const removeDevice = (id) => q(supabase.from('hq_devices').delete().eq('id', id));

export const isOnline = (d) =>
	!!d.last_seen && Date.now() - new Date(d.last_seen).getTime() < ONLINE_MS;

export function ago(ts) {
	if (!ts) return 'never';
	const s = Math.round((Date.now() - new Date(ts).getTime()) / 1000);
	if (s < 0) {
		const m = Math.round(-s / 60);
		return m < 60 ? `in ${m}m` : `in ${Math.round(m / 60)}h`;
	}
	if (s < 60) return 'just now';
	if (s < 3600) return `${Math.round(s / 60)}m ago`;
	if (s < 86400) return `${Math.round(s / 3600)}h ago`;
	return `${Math.round(s / 86400)}d ago`;
}

export const supabaseUrl = import.meta.env.VITE_SUPABASE_URL;
export const supabaseAnonKey = import.meta.env.VITE_SUPABASE_ANON_KEY;

// ── pitch desk (supabase-hq-pitches.sql) ──
// Returns null when the table isn't there yet, so HQ still works without it.
export async function loadPitches() {
	const { data, error } = await supabase
		.from('hq_pitches')
		.select('*')
		.order('created_at', { ascending: false })
		.limit(60);
	if (error) {
		if (/hq_pitches|does not exist|schema cache/i.test(error.message)) return null;
		throw new Error(error.message);
	}
	return data;
}

// Keep also queues a follow-up order, so the agent gets the branch merge-ready tonight.
export async function decidePitch(p, decision, note = '', nightAt = '23:30') {
	let order_id = p.order_id ?? null;
	// Undo / change of mind: call off the merge-prep order if no computer has picked it up yet.
	if (decision !== 'keep' && order_id) {
		await supabase.from('hq_orders').update({ status: 'cancelled' }).eq('id', order_id).eq('status', 'queued');
		order_id = null;
	}
	if (decision === 'keep' && !order_id) {
		const o = await addOrder({
			title: `Get "${p.title}" ready to merge`,
			instructions:
				`You pitched ${p.repo} ${p.branch}${p.pr_number ? ` (PR #${p.pr_number})` : ''} and I kept it.` +
				` Update it onto the latest main, fix conflicts and anything the review notes say, run the build,` +
				` and mark the PR ready for review. Do not merge.${note ? `\nMy notes: ${note}` : ''}`,
			skill: 'code',
			priority: 2,
			run_after: nextNight(nightAt).toISOString()
		});
		order_id = o.id;
	}
	return q(
		supabase
			.from('hq_pitches')
			.update({
				decision,
				note,
				order_id,
				decided_at: decision === 'pending' ? null : new Date().toISOString(),
				acted_at: null
			})
			.eq('id', p.id)
			.select()
			.single()
	);
}
