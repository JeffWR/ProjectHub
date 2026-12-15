// Career data layer: jobs, resumes, contacts.
// Row Level Security in supabase-career.sql scopes everything to the signed-in user.
import { supabase } from '$lib/supabase';

async function q(promise) {
	const { data, error } = await promise;
	if (error) throw new Error(error.message);
	return data;
}

// ── load ──────────────────────────────────────────────────────────────────────

export async function loadAll() {
	const [jobs, resumes, contacts] = await Promise.all([
		q(supabase.from('career_jobs').select('*').order('created_at', { ascending: false })),
		q(supabase.from('career_resumes').select('*').order('created_at')),
		q(supabase.from('career_contacts').select('*').order('next_followup', { nullsFirst: false }))
	]);
	return { jobs, resumes, contacts };
}

// ── jobs ──────────────────────────────────────────────────────────────────────

export const addJob = (j) =>
	q(supabase.from('career_jobs').insert(j).select().single());

export const updateJob = (id, patch) =>
	q(supabase.from('career_jobs').update(patch).eq('id', id).select().single());

export const setJobStage = (id, stage) => updateJob(id, { stage });

export const deleteJob = (id) => q(supabase.from('career_jobs').delete().eq('id', id));

// ── resumes ───────────────────────────────────────────────────────────────────

export const addResume = (r) =>
	q(supabase.from('career_resumes').insert(r).select().single());

export const updateResume = (id, patch) =>
	q(supabase.from('career_resumes').update(patch).eq('id', id).select().single());

export const deleteResume = (id) => q(supabase.from('career_resumes').delete().eq('id', id));

// Ensure only one resume is marked is_base at a time.
export async function setBaseResume(id) {
	await q(supabase.from('career_resumes').update({ is_base: false }).neq('id', id));
	return updateResume(id, { is_base: true });
}

// ── contacts ──────────────────────────────────────────────────────────────────

export const addContact = (c) =>
	q(supabase.from('career_contacts').insert(c).select().single());

export const updateContact = (id, patch) =>
	q(supabase.from('career_contacts').update(patch).eq('id', id).select().single());

export const deleteContact = (id) => q(supabase.from('career_contacts').delete().eq('id', id));

// ── helpers ───────────────────────────────────────────────────────────────────

// Returns true if date string (YYYY-MM-DD) is within the next 7 days (inclusive today).
export function dueThisWeek(dateStr) {
	if (!dateStr) return false;
	const today = new Date();
	today.setHours(0, 0, 0, 0);
	const target = new Date(dateStr + 'T00:00:00');
	const diff = (target - today) / 86400000;
	return diff >= 0 && diff <= 7;
}

export function formatDate(dateStr) {
	if (!dateStr) return '';
	const d = new Date(dateStr + 'T00:00:00');
	return d.toLocaleDateString('en-US', { month: 'short', day: 'numeric' });
}

export const STAGES = ['saved', 'applied', 'interview', 'offer', 'rejected'];

export const STAGE_LABEL = {
	saved: 'Saved',
	applied: 'Applied',
	interview: 'Interview',
	offer: 'Offer',
	rejected: 'Rejected'
};
