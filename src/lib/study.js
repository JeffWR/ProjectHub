// Study data layer: thin wrappers over study_courses, study_deadlines, study_sessions.
// RLS restricts everything to the owner (hq_is_owner).
import { supabase } from '$lib/supabase';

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

	const [courses, deadlines, sessions] = await Promise.all([
		q(supabase.from('study_courses').select('*').order('term').order('code')),
		q(
			supabase
				.from('study_deadlines')
				.select('*')
				.order('due')
		),
		q(
			supabase
				.from('study_sessions')
				.select('*')
				.order('start', { ascending: false })
				.limit(200)
		)
	]);
	return { courses, deadlines, sessions };
}

// ── courses ───────────────────────────────────────────────────────────────────

export const addCourse = (c) =>
	q(supabase.from('study_courses').insert(c).select().single());

export const updateCourse = (id, patch) =>
	q(supabase.from('study_courses').update(patch).eq('id', id).select().single());

export const deleteCourse = (id) =>
	q(supabase.from('study_courses').delete().eq('id', id));

// ── deadlines ─────────────────────────────────────────────────────────────────

export const addDeadline = (d) =>
	q(supabase.from('study_deadlines').insert(d).select().single());

export const toggleDone = (id, done) =>
	q(supabase.from('study_deadlines').update({ done }).eq('id', id).select().single());

export const deleteDeadline = (id) =>
	q(supabase.from('study_deadlines').delete().eq('id', id));

// ── sessions ──────────────────────────────────────────────────────────────────

export const logSession = (s) =>
	q(supabase.from('study_sessions').insert(s).select().single());

export const deleteSession = (id) =>
	q(supabase.from('study_sessions').delete().eq('id', id));

// ── derived helpers ───────────────────────────────────────────────────────────

// Returns deadlines due within the next 7 days (not done).
export function thisWeek(deadlines) {
	const now = new Date();
	const end = new Date(now.getTime() + 7 * 24 * 60 * 60 * 1000);
	return deadlines
		.filter((d) => !d.done && new Date(d.due) <= end)
		.sort((a, b) => new Date(a.due) - new Date(b.due));
}

// Spaced-review list: topics with low confidence (<=2) or not studied in 3/7/14 days.
export function spacedReview(sessions) {
	const topicMap = new Map();
	for (const s of sessions) {
		const key = `${s.course_id}::${s.topic}`;
		const existing = topicMap.get(key);
		if (!existing || new Date(s.start) > new Date(existing.start)) {
			topicMap.set(key, s);
		}
	}
	const now = Date.now();
	const result = [];
	for (const s of topicMap.values()) {
		const daysSince = (now - new Date(s.start).getTime()) / (1000 * 60 * 60 * 24);
		const lowConf = s.confidence <= 2;
		const overdue = (s.confidence <= 2 && daysSince >= 3)
			|| (s.confidence === 3 && daysSince >= 7)
			|| (s.confidence >= 4 && daysSince >= 14);
		if (lowConf || overdue) {
			result.push({ ...s, daysSince: Math.round(daysSince) });
		}
	}
	return result.sort((a, b) => a.confidence - b.confidence || b.daysSince - a.daysSince);
}

export const KIND_LABEL = { hw: 'HW', exam: 'Exam', project: 'Project', quiz: 'Quiz' };
export const KIND_COLOR = {
	hw: 'rgba(120,170,255,0.3)',
	exam: 'rgba(255,100,100,0.3)',
	project: 'rgba(110,231,160,0.3)',
	quiz: 'rgba(255,210,80,0.3)'
};
