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

import { Activity, Clapperboard, CalendarDays, CalendarRange, Building2, ListTodo, Timer, BarChart3, GraduationCap } from 'lucide-svelte';

export const ORG = {
	ceo: { name: 'Jeff', page: '/hq' },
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
				'strava-sync edge function: pulls activities from Strava (no hand logging)',
				'coach skill: writes the weekly training_plan'
			],
			provides: { recentActivities: 'src/lib/training.js' },
			uses: {}
		},
		{
			id: 'social',
			name: 'Social media',
			manager: 'content skill (Mac agent)',
			status: 'live',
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
			pages: [{ href: '/study', label: 'Study', icon: GraduationCap }],
			widgets: ['src/lib/components/study/LearningCard.svelte (on Today)'],
			lib: 'src/lib/study/',
			sql: 'supabase-study.sql',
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
			// The foundation module: every department writes its time here (plan: "Project Hub:
			// Calendar and study cycle plan", Phase 1). Works on its own with Apple Calendar
			// and Canvas when nothing else is plugged in.
			id: 'calendar',
			name: 'Calendar',
			manager: 'Coordinator (places flexible blocks, Phase 3)',
			status: 'live',
			pages: [{ href: '/calendar', label: 'Calendar', icon: CalendarRange }],
			lib: 'src/lib/calendar.js',
			sql: 'supabase-calendar.sql',
			workers: [
				'calendar-sync edge function: Canvas calendar feed, nightly (no hand entry)',
				'scripts/mac/apple-calendar-sync.swift: copies Apple Calendar in from the Mac every 15 min'
			],
			provides: {
				items: 'src/lib/calendar.js',
				freeSlots: 'src/lib/calendar.js',
				place: 'src/lib/calendar.js',
				propose: 'src/lib/calendar.js'
			},
			uses: {}
		}
	]
};

// Pages that belong to the CEO, not to one department.
const CEO_PAGES = [{ href: '/today', label: 'Today', icon: CalendarDays, personal: true }];
// The original productivity app, open to every signed-in user.
const CORE_PAGES = [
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
		...dept,
		{ href: '/hq', label: 'HQ', icon: Building2, personal: true }
	];
	return all.filter((p) => !p.personal || isHqMember);
}
