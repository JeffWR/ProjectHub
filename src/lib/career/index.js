// Career data layer: thin wrappers over career_applications (see supabase-career.sql).
// The career branch is this folder, src/routes/career and supabase-career.sql: copy those
// three to hand the tracker to someone else.
import { supabase } from '$lib/supabase';
import { PLAN_ROLES } from './planRoles.js';
import { planChanges } from './plan.js';

export * from './plan.js';

async function q(promise) {
	const { data, error } = await promise;
	if (error) throw new Error(error.message);
	return data;
}

/** Every application row of the signed-in user (RLS keeps it to theirs). */
export async function loadApplications() {
	const rows = await q(
		supabase.from('career_applications').select('*').order('created_at').order('position')
	);
	return rows ?? [];
}

/** Keep the log in step with the plan list (planRoles.js). Returns the rows to show.
 *  - Roles missing from the log are added. The unique (user_id, source_key) key means a
 *    second tab or a reload adds nothing twice.
 *  - Plan rows you haven't acted on (no applied date, follow-up or referral, and not moved or
 *    skipped by you) take the list's newer order, notes and held status. A row you applied to,
 *    skipped, un-held or moved along is left exactly as it is, and a note you edited by hand is
 *    kept. Nothing is ever deleted. */
export async function syncPlanRoles(existing) {
	const { missing, stale } = planChanges(existing, PLAN_ROLES);
	let rows = existing;
	if (stale.length) {
		const fresh = await q(
			supabase.from('career_applications').upsert(stale, { onConflict: 'user_id,source_key' }).select()
		);
		const got = new Map((fresh ?? []).map((a) => [a.id, a]));
		rows = rows.map((a) => got.get(a.id) ?? a);
	}
	if (missing.length) {
		const added = await q(
			supabase
				.from('career_applications')
				.upsert(missing, { onConflict: 'user_id,source_key', ignoreDuplicates: true })
				.select()
		);
		rows = [...rows, ...(added ?? [])];
	}
	return rows;
}

export async function updateApplication(id, patch) {
	return q(supabase.from('career_applications').update(patch).eq('id', id).select().single());
}

/** A role found somewhere else: company, role and link are all it asks for. */
export async function addApplication({ company, role, url }) {
	return q(
		supabase
			.from('career_applications')
			.insert({ company, role, url, source: 'manual', category: 'Added by you' })
			.select()
			.single()
	);
}
