// ─── THE COMPANY TREE ─────────────────────────────────────────────────────────
// Jeff is the CEO. Each department has a manager (an agent skill on the Mac), and
// workers under it (edge functions, skills, syncs). Everything a department owns is
// listed on its node, so one department can be lifted out and handed to someone
// else as a standalone tool: copy its pages, lib file, SQL file and workers.
//
// Departments talk to each other only through the "provides" / "uses" connection
// points below (a function exported from the providing department's lib file).
// Example: Social media uses Ironman's recentActivities() to link a post to a workout.
//
// House rule for every node: no extra work for Jeff. A page shows what tools and
// agents already collected; it does not ask him to type in data a tool already has.
//
// The nav is built from this file, so a new department page is one entry here.
//
// This is the CODE side of the tree. The AGENT side (the managers Jeff talks to, their
// personas, voices and pay) lives in the database and src/lib/company.js; branch slugs
// there use the same ids as departments here, and /hq/company shows both.

import { Activity, Clapperboard, CalendarDays, ListTodo, Timer, BarChart3, CalendarRange, GraduationCap, Presentation, Briefcase } from 'lucide-svelte';

export const ORG = {
	ceo: { name: 'Jeff', page: '/today' },
	departments: [
		{
			id: 'ironman',
			name: 'Ironman training',
			manager: 'coach skill (Mac agent)',
			status: 'live',
			pages: [{ href: '/training', label: 'Training', icon: Activity }],
			lib: 'src/lib/training.js',
			sql: 'supabase-training.sql',
			workers: [
				'strava-sync edge function: pulls activities and routes from Strava (no hand logging)',
				'coach skill: writes the weekly training_plan'
			],
			provides: { recentActivities: 'src/lib/training.js' },
			uses: {}
		},
		{
			id: 'social',
			name: 'Social media',
			manager: 'content skill (Mac agent)',
			// Archived 2026-12-21: the Content page moved to archive/routes/content (Jeff's
			// cleanup). Its code and connection points stay so it can be plugged back in.
			status: 'archived',
			pages: [{ href: '/content', label: 'Content', icon: Clapperboard }],
			lib: 'src/lib/content.js',
			sql: 'supabase-content.sql',
			workers: ['script drafts and shot lists, sent as HQ orders'],
			provides: {},
			uses: { recentActivities: 'ironman' }
		},
		{
			id: 'academics',
			name: 'Academics',
			manager: 'study agents (Content, Analysis, Planner, Tutor)',
			// Live again 2026-12-22 as the adaptive study system: nothing to type in.
			// Agents build the material, plan blocks into free calendar time and grade
			// answers; the old held Study page (PR 7) asked for typed-in courses.
			status: 'live',
			pages: [
				{ href: '/study', label: 'Study', icon: GraduationCap },
				{ href: '/study/session', label: 'Lecture', icon: Presentation }
			],
			// /study is the map of every course (hover a topic for its path, click for its
			// notes); the agents' control room moved to /study/system.
			widgets: [
				'src/lib/components/academic/PlanCard.svelte (on Today)',
				'src/lib/components/study/LearningCard.svelte (on /study/system)'
			],
			lib: 'src/lib/study/',
			sql: 'supabase-study.sql, supabase-study-tree.sql, supabase-academic.sql',
			workers: [
				'content agent: lessons and questions per chapter (spec: src/lib/study/specs/content.md)',
				'analysis agent: wakes on new answers, spaces reviews (specs/analysis.md)',
				'planner agent: picks today’s blocks to fit free time (specs/planner.md)',
				'tutor agent: grades answers in place (specs/tutor.md)'
			],
			provides: { studyPlanToday: 'src/lib/study/core.js (loadToday)' },
			uses: { calendar: 'cal_items when Calendar is set up, else hq_events (src/lib/study/core.js busyToday)' }
		},
		{
			id: 'career',
			name: 'Career',
			manager: 'none yet (the page works on its own)',
			// Added 2026-12-30: the Summer 2027 internship log. The plan doc's roles fill in
			// by themselves; a tap moves a role along and the dates follow on their own.
			status: 'live',
			pages: [{ href: '/career', label: 'Career', icon: Briefcase }],
			lib: 'src/lib/career/',
			sql: 'supabase-career.sql',
			workers: [
				'job-search script (/mnt/project-files/job-search/new_postings.py): can later add new Simplify postings as rows with source "simplify" and category "New on Simplify"'
			],
			provides: { applicationsToday: 'src/lib/career/plan.js (progress)' },
			uses: {}
		},
		{
			// Shield sits between every department and Jeff's day: departments ask, it decides
			// what fits today and holds the rest with a reason. It has no tab; it shows on Today.
			id: 'shield',
			name: 'Shield',
			manager: 'Shield, the daily load guard (src/lib/shield/engine.js)',
			status: 'live',
			pages: [],
			widgets: ['src/lib/components/shield/ (on Today)'],
			lib: 'src/lib/shield/',
			sql: 'supabase-shield.sql',
			workers: [
				'capacity reader: sleep, recovery, training, calendar and races into minutes of room',
				'lesson courier: picks the next lessons and brings the whole lesson, not a link',
				'gatekeeper: offers what fits, holds the rest with a reason and a day',
				'shield-daily edge function: has the day ready at 7:10 AM'
			],
			provides: { today: 'shield_days.plan (one decided day)', addAsk: 'a row in shield_asks' },
			uses: {
				sleep: 'wellness_daily (supabase-wellness.sql)',
				training: 'ironman',
				lessons: 'academics (study_tree_nodes)',
				applications: 'career'
			}
		}
	]
};

// Pages that belong to the CEO, not to one department.
const CEO_PAGES = [{ href: '/today', label: 'Today', icon: CalendarDays, personal: true }];
// The original productivity app, open to every signed-in user.
const CORE_PAGES = [
	{ href: '/calendar', label: 'Calendar', icon: CalendarRange }, // the year (src/lib/year, supabase-year.sql)
	{ href: '/tasks', label: 'Tasks', icon: ListTodo },
	{ href: '/timer', label: 'Timer', icon: Timer },
	{ href: '/stats', label: 'Stats', icon: BarChart3 }
];

// Department and CEO pages are personal (agent HQ), so only HQ members see them.
export function navFor(isHqMember) {
	const dept = ORG.departments
		.filter((d) => d.status === 'live')
		.flatMap((d) => d.pages.map((p) => ({ ...p, department: d.id, personal: true })));
	const all = [
		...CEO_PAGES,
		...CORE_PAGES,
		...dept
		// HQ (/hq, company board, morning meeting) archived 2026-12-21: archive/routes/hq.
	];
	return all.filter((p) => !p.personal || isHqMember);
}
