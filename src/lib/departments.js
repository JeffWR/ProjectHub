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

import { Activity, Clapperboard, CalendarDays, Building2, ListTodo, Timer, BarChart3 } from 'lucide-svelte';

export const ORG = {
	ceo: {
		name: 'Jeff',
		page: '/hq',
		// The CEO's office: staff who work for Jeff directly rather than for one department.
		staff: [
			{
				id: 'secretary',
				name: 'Secretary',
				status: 'live',
				pages: [{ href: '/today', label: 'Today' }],
				lib: 'src/lib/secretary.js',
				ui: 'src/lib/components/Secretary.svelte',
				sql: null, // uses the existing tables, nothing of its own
				workers: [
					'hq-secretary edge function: reads the hub and acts as Jeff (Claude API)',
					'hq-voice edge function: speaks the replies'
				],
				// Reads every branch through its tables; writes only tasks, calendar blocks,
				// orders and memos, so any branch can still be lifted out on its own.
				uses: { orders: 'hq_orders', memos: 'hq_memos', calendar: 'hq_events', tasks: 'tasks' }
			}
		]
	},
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
			manager: 'study skill (Mac agent)',
			// Held 2026-12-19: the Study page asked Jeff to type in every course, deadline
			// and study session by hand. It comes back once a tool (Canvas, calendar)
			// can fill it. Code: PR 7 / branch claude/project-thread-t67mea-study.
			status: 'held',
			pages: [],
			provides: {},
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
