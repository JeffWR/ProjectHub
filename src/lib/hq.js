// HQ data layer: thin wrappers over the hq_* tables (see supabase-hq.sql).
// Row Level Security limits every query to the signed-in user's rows.
import { supabase } from '$lib/supabase';
import { treeRows, buildTree, payroll, tally, upgradePlan } from '$lib/company';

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
		// standing workers (company model) live on /hq/company, not in HQ's agent lists
		agents: agents.filter((a) => a.kind !== 'worker'),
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

// ── company: departments, pitches, meetings, memos (supabase-hq-company.sql) ──

const missing = (error) =>
	/hq_pitches|hq_meetings|hq_memos|column .* does not exist|does not exist|schema cache/i.test(
		error?.message ?? ''
	);

// Returns null when supabase-hq-company.sql hasn't been run, so HQ still works without it.
// tree = branches with their managers; orders = recent work, for the workers view.
export async function loadCompany({ upgrade = true } = {}) {
	const [nodes, pitches, memos, meetings, orders, settings] = await Promise.all([
		supabase.from('hq_agents').select('*').not('slug', 'is', null).order('created_at'),
		supabase.from('hq_pitches').select('*').order('created_at', { ascending: false }).limit(200),
		supabase.from('hq_memos').select('*').order('created_at', { ascending: false }).limit(30),
		supabase.from('hq_meetings').select('*').order('held_at', { ascending: false }).limit(10),
		supabase
			.from('hq_orders')
			.select('id,agent_id,parent_id,title,skill,status,spent,summary,created_at,finished_at')
			.order('created_at', { ascending: false })
			.limit(150),
		supabase.from('hq_settings').select('*').maybeSingle()
	]);
	for (const r of [nodes, pitches, memos, meetings]) {
		if (r.error) {
			if (missing(r.error)) return null;
			throw new Error(r.error.message);
		}
	}
	// A team hired before personas and standing workers: bring it up to date once.
	if (upgrade && nodes.data.length && (await upgradeCompany(nodes.data))) return loadCompany({ upgrade: false });
	return {
		nodes: nodes.data,
		tree: buildTree(nodes.data),
		pitches: pitches.data,
		memos: memos.data,
		meetings: meetings.data,
		orders: orders.data ?? [],
		settings: settings.data
	};
}

// First visit: create the default branches, then their managers under them.
export async function seedTree() {
	const { branches, managers, workers } = treeRows();
	const pay = payroll(
		branches.map((b) => ({ ...b, managers: managers.filter((m) => m._branch === b.slug) })),
		[]
	);
	const made = await q(
		supabase
			.from('hq_agents')
			.insert(branches.map((b) => ({ ...b, pay_share: pay[b.slug].share })))
			.select()
	);
	const idOf = Object.fromEntries(made.map((b) => [b.slug, b.id]));
	const mgrs = await q(
		supabase
			.from('hq_agents')
			.insert(
				managers.map(({ _branch, ...m }) => ({
					...m,
					parent_id: idOf[_branch],
					pay_share: pay[m.slug].share
				}))
			)
			.select()
	);
	const mid = Object.fromEntries(mgrs.map((m) => [m.slug, m.id]));
	if (workers.length)
		await q(supabase.from('hq_agents').insert(workers.map(({ _manager, ...w }) => ({ ...w, parent_id: mid[_manager] }))));
}

// Bring a team hired before personas/workers up to date (see upgradePlan). Quietly does
// nothing when the profile column / worker kind isn't in the database yet.
export async function upgradeCompany(nodes) {
	const { patches, workers } = upgradePlan(nodes);
	if (!patches.length && !workers.length) return false;
	for (const { id, patch } of patches) {
		const { error } = await supabase.from('hq_agents').update(patch).eq('id', id);
		if (error) return false;
	}
	if (workers.length) {
		const { error } = await supabase.from('hq_agents').insert(workers);
		if (error) return false;
	}
	return true;
}

export const saveNode = (id, patch) =>
	q(supabase.from('hq_agents').update(patch).eq('id', id).select().single());

// Recompute pay from priorities + votes and store it on every branch and manager.
export async function applyPayroll(tree, pitches) {
	const pay = payroll(tree, pitches);
	const nodes = tree.flatMap((b) => [b, ...(b.managers ?? [])]);
	await Promise.all(
		nodes.map((n) =>
			q(
				supabase
					.from('hq_agents')
					.update({ pay_share: pay[n.slug]?.share ?? 0, pay_note: pay[n.slug]?.note ?? null })
					.eq('id', n.id)
			)
		)
	);
	return pay;
}

export async function saveMeeting(managers, decided, payBefore, payAfter) {
	return q(
		supabase
			.from('hq_meetings')
			.insert({ managers, votes: tally(decided), pay_before: payBefore, pay_after: payAfter })
			.select()
			.single()
	);
}

// Keep also queues a follow-up order for code work, so the agent gets the branch
// merge-ready tonight. Non-code keeps go back to the manager as a verdict only.
export async function decidePitch(p, decision, note = '', nightAt = '23:30', extra = {}) {
	let order_id = p.order_id ?? null;
	// Undo / change of mind: call off the merge-prep order if no computer has picked it up yet.
	if (decision !== 'keep' && order_id) {
		await supabase.from('hq_orders').update({ status: 'cancelled' }).eq('id', order_id).eq('status', 'queued');
		order_id = null;
	}
	if (decision === 'keep' && !order_id && p.repo) {
		const o = await addOrder({
			title: `Get "${p.title}" ready to merge`,
			instructions:
				`You pitched ${p.repo} ${p.branch}${p.pr_number ? ` (PR #${p.pr_number})` : ''} and I kept it.` +
				` Update it onto the latest main, fix conflicts and anything the review notes say, run the build,` +
				` and mark the PR ready for review. Do not merge.${note ? `\nMy notes: ${note}` : ''}`,
			skill: 'code',
			priority: 2,
			agent_id: extra.agent_id ?? null,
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
				standout: decision === 'keep' && !!extra.standout,
				meeting_id: extra.meeting_id ?? p.meeting_id ?? null,
				decided_at: decision === 'pending' ? null : new Date().toISOString(),
				acted_at: null
			})
			.eq('id', p.id)
			.select()
			.single()
	);
}
