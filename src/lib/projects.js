// Projects data layer: thin wrappers over projects, research_notes, and related hq_* tables.
// Row Level Security limits every query to the signed-in owner's rows (via hq_is_owner).
import { supabase } from '$lib/supabase';

async function q(promise) {
	const { data, error } = await promise;
	if (error) throw new Error(error.message);
	return data;
}

export async function loadAll() {
	const { data: owner, error: ownerErr } = await supabase.rpc('hq_is_owner');
	if (ownerErr) throw new Error(ownerErr.message);
	if (!owner) return { private: true };

	const [projects, notes, reports, orders] = await Promise.all([
		q(supabase.from('projects').select('*').order('created_at')),
		q(
			supabase
				.from('research_notes')
				.select('*')
				.order('created_at', { ascending: false })
				.limit(100)
		),
		q(
			supabase
				.from('hq_reports')
				.select('id,order_id,title,body,stop,spent,read,created_at')
				.order('created_at', { ascending: false })
				.limit(60)
		),
		q(
			supabase
				.from('hq_orders')
				.select('id,title,status,skill,priority,summary,project_id,created_at,finished_at,claimed_at')
				.not('project_id', 'is', null)
				.order('created_at', { ascending: false })
				.limit(200)
		)
	]);

	return { projects, notes, reports, orders };
}

// ── projects ──

export const addProject = (p) =>
	q(supabase.from('projects').insert(p).select().single());

export const updateProject = (id, patch) =>
	q(
		supabase
			.from('projects')
			.update({ ...patch, updated_at: new Date().toISOString() })
			.eq('id', id)
			.select()
			.single()
	);

export const deleteProject = (id) => q(supabase.from('projects').delete().eq('id', id));

// ── research notes ──

export const addNote = (n) =>
	q(supabase.from('research_notes').insert(n).select().single());

export const updateNote = (id, patch) =>
	q(
		supabase
			.from('research_notes')
			.update({ ...patch, updated_at: new Date().toISOString() })
			.eq('id', id)
			.select()
			.single()
	);

export const deleteNote = (id) => q(supabase.from('research_notes').delete().eq('id', id));

export async function saveReportAsNote(report, projectId) {
	return addNote({
		title: report.title,
		body_md: report.body ?? '',
		from_report_id: report.id,
		project_id: projectId ?? null,
		tags: []
	});
}

// ── area / status display ──

export const AREAS = ['ironman', 'study', 'career', 'business', 'content', 'personal'];
export const AREA_LABEL = {
	ironman: 'Ironman',
	study: 'Study',
	career: 'Career',
	business: 'Business',
	content: 'Content',
	personal: 'Personal'
};
export const AREA_COLOR = {
	ironman: '#f97316',
	study: '#6366f1',
	career: '#0ea5e9',
	business: '#10b981',
	content: '#f59e0b',
	personal: '#ec4899'
};

export const STATUSES = ['active', 'paused', 'done', 'shelved'];
export const STATUS_LABEL = {
	active: 'Active',
	paused: 'Paused',
	done: 'Done',
	shelved: 'Shelved'
};

export function formatDate(iso) {
	if (!iso) return '';
	const d = new Date(iso);
	return d.toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' });
}
