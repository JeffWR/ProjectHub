// Career data layer: thin wrappers over career_applications (see supabase-career.sql).
// The career branch is this folder, src/routes/career and supabase-career.sql: copy those
// three to hand the tracker to someone else.
import { supabase } from '$lib/supabase';
import { PLAN_ROLES } from './planRoles.js';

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

/** Add the plan doc's roles that aren't in the log yet. Returns the new rows.
 *  The unique (user_id, source_key) key means a second tab or a reload adds nothing twice. */
export async function seedPlanRoles(existing) {
	const have = new Set(existing.map((a) => a.source_key).filter(Boolean));
	const missing = PLAN_ROLES.map((r, i) => ({ ...r, position: i, source: 'plan' })).filter(
		(r) => !have.has(r.source_key)
	);
	if (!missing.length) return [];
	const rows = await q(
		supabase
			.from('career_applications')
			.upsert(missing, { onConflict: 'user_id,source_key', ignoreDuplicates: true })
			.select()
	);
	return rows ?? [];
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
