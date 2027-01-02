// Courses planned by the academic engine, a separate program that publishes one week at a
// time to academic_plan (one row per course). Shield gives those items their place in the
// day and leaves the rest of that course alone, so no course is ever planned twice.
// Pure, no database: shared by the site, the morning job and the tests.

const squash = (s) => String(s ?? '').toLowerCase().replace(/[^a-z0-9]/g, '');
const DAY = 864e5;

const LABEL = { learn: 'New topic', review: 'Review', practice: 'Practice' };
const GO = { learn: 'Learn it', review: 'Review it', practice: 'Practice' };
export const activityLabel = (a) => LABEL[a] ?? 'Study';

/** A published week covers its own date and the six days after. An older one counts for nothing. */
export const isCurrent = (row, date) => {
	const age = (Date.parse(date) - Date.parse(row?.plan?.date)) / DAY;
	return age >= 0 && age < 7;
};

/** The plans still in charge of their course on `date`, each with the course's name on the site. */
export function activePlans(rows, nodes, date) {
	return (rows ?? [])
		.filter((r) => isCurrent(r, date))
		.map((r) => ({
			...r,
			course: nodes?.find((n) => squash(n.course) === squash(r.course_id))?.course ?? r.course_id
		}));
}

/** The Study map without the courses that have a plan of their own. */
export const unplanned = (nodes, plans) => {
	const taken = new Set((plans ?? []).map((p) => p.course));
	return (nodes ?? []).filter((n) => !taken.has(n.course));
};

/** The Lecture page is the one way into a session: everything else on the site links to it. */
export const LECTURES = '/study/session';
export const sessionHref = (courseId, topicId) =>
	`${LECTURES}?course=${encodeURIComponent(courseId)}&topic=${encodeURIComponent(topicId)}`;

/** One day's items as Shield lessons. `planned` marks them as not Shield's to move. */
export function plannedLessons(plans, date) {
	return (plans ?? []).flatMap((p) =>
		(p.plan.week ?? [])
			.filter((i) => i.day === date)
			.map((i) => ({
				key: i.topic_id,
				ref: `class:${i.topic_id}`,
				course: p.course,
				topic: activityLabel(i.activity),
				title: i.title,
				minutes: i.minutes || 30,
				why: i.why,
				href: LECTURES,
				go: GO[i.activity] ?? 'Study it',
				planned: true
			}))
	);
}

/** Refs of today's items with a finished session. */
export const finishedRefs = (sessions, date) =>
	new Set(
		(sessions ?? [])
			.filter((s) => s.status === 'finished' && s.day === date)
			.map((s) => `class:${s.topic_id}`)
	);

const PACE = { on_track: 'On track', behind: 'Behind', lock_in: 'Lock in' };
export const paceLabel = (flag) => PACE[flag] ?? flag ?? '';
