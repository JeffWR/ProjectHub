// ─── THE CORE'S 4 PORTS ───────────────────────────────────────────────────────
// Project Hub is built one department at a time around one core (HQ, Jeff as CEO).
// A department talks to the core through these 4 ports and nothing else. What happens
// inside a department (its managers, workers, tables, prompts) is its own business.
// Spec and examples: docs/core-ports.md.
//
//   orders    core -> department   Jeff's goals and focus, as HQ orders for its managers
//   calendar  both ways            time blocks in free time, as proposals Jeff accepts
//   report    department -> core   short check-ins while work runs, then the daily pitch card
//                                  for the morning meeting + one score
//   budget    both ways            token salary in, tokens spent out
//
// Departments never read each other's tables. When one needs another's data (Content
// uses Ironman's rides), it reads what that department published through the core:
// its reports, or a reader it lists under `provides` in src/lib/departments.js.
//
// This file is pure (no database calls), so it is shared by the site, the Mac agent's
// tests and a packaged department.

export const PORTS = {
	orders: {
		direction: 'in',
		carries: "Jeff's goals and focus for the department, as work for its managers",
		tables: ['hq_orders', 'hq_rules'],
		status: 'live'
	},
	calendar: {
		direction: 'both',
		carries: 'Time blocks the department places in free time; changes arrive as proposals',
		tables: ['cal_items'],
		via: 'place() / propose() in src/lib/calendar.js',
		status: 'PR 25'
	},
	report: {
		direction: 'out',
		carries:
			'Short check-ins while work runs, then a daily pitch card for the morning meeting, plus one score',
		tables: ['hq_reports', 'hq_pitches'],
		status: 'pitches live; check-ins and score: Dec 26'
	},
	budget: {
		direction: 'both',
		carries: 'Token salary in (pay share of the nightly budget), tokens spent out',
		tables: ['hq_agents.pay_share', 'hq_orders.share', 'hq_orders.spent'],
		via: 'payroll() in src/lib/company.js',
		status: 'live'
	}
};

export const PORT_NAMES = Object.keys(PORTS);

// Where a score may come from. Jeff's rule: no extra work for him, so never 'manual'.
export const SCORE_SOURCES = ['strava', 'canvas', 'calendar', 'github', 'hq', 'study'];

// Each department's plug: what it sends or takes on each port, and its one score.
// A department is "plugged in" when all 4 ports are listed and its score comes from a tool.
export const PLUGS = {
	academics: {
		orders: 'Course goals and exam focus',
		calendar:
			'Study and review blocks; classes and deadlines come in from Apple Calendar and Canvas',
		report: 'Study system progress and what to review next',
		budget: 'Salary from the nightly budget',
		score: { name: 'Study hours done / planned this week', source: 'calendar', target: 1 }
	},
	ironman: {
		orders: 'Race goals (Oceanside 70.3)',
		calendar: 'Training blocks',
		report: 'Weekly training report and coaching notes',
		budget: 'Salary from the nightly budget',
		score: { name: 'Planned sessions done this week', source: 'strava', target: 1 }
	},
	social: {
		orders: 'Content goals',
		calendar: 'Filming and posting slots',
		report: 'Post ideas and drafts',
		budget: 'Salary from the nightly budget',
		score: { name: 'Posts published / planned this week', source: 'hq', target: 1 }
	}
};

// Problems with a plug, as plain sentences. [] = plugged in correctly.
export function checkPlug(id, plug = PLUGS[id]) {
	if (!plug) return [`${id} has no plug.`];
	const errors = [];
	for (const port of PORT_NAMES)
		if (!plug[port]) errors.push(`${id} does not say what it does on the ${port} port.`);
	for (const key of Object.keys(plug))
		if (key !== 'score' && !PORT_NAMES.includes(key))
			errors.push(`${id} uses "${key}", which is not one of the 4 ports.`);
	const s = plug.score;
	if (!s || !s.name) errors.push(`${id} has no score.`);
	else if (!SCORE_SOURCES.includes(s.source))
		errors.push(
			`${id}'s score must come from a tool (${SCORE_SOURCES.join(', ')}), not from typing.`
		);
	else if (!(Number(s.target) > 0)) errors.push(`${id}'s score needs a target above 0.`);
	return errors;
}

// ── Check-ins ──
// Managers send short check-ins along the way, not just a final report, so work that
// goes off track is caught the same night instead of at the morning meeting.
// A check-in is one state and one plain line, tied to the HQ order it is about.
export const CHECKIN_STATES = ['on_track', 'off_track', 'blocked', 'done'];

// A clean check-in, or null if it can't be one (unknown state, no line).
export function checkIn({ state, line, order_id = null, at = null } = {}) {
	const text = String(line ?? '')
		.trim()
		.replace(/\s+/g, ' ');
	if (!CHECKIN_STATES.includes(state) || !text) return null;
	return { state, line: text.slice(0, 280), order_id, at };
}

// Does the latest check-in on an order need Jeff? Off track or blocked does; anything
// else stays out of his way until the morning meeting.
export function needsCeo(checkins = []) {
	const latest = [...checkins]
		.filter(Boolean)
		.sort((a, b) => new Date(b.at ?? 0) - new Date(a.at ?? 0))[0];
	return latest ? latest.state === 'off_track' || latest.state === 'blocked' : false;
}

// One score, as the morning meeting and payroll see it: value against target,
// capped at 1.5 so one great week can't buy the whole budget. null value = no data yet.
export function scoreRatio(value, target = 1) {
	if (value == null || !(Number(target) > 0)) return null;
	return Math.max(0, Math.min(1.5, Number(value) / Number(target)));
}

// The plug as it goes into a packaged department (packageBranch), so someone else
// can plug the same branch into their own core.
export function plugForPackage(id) {
	const plug = PLUGS[id];
	if (!plug) return null;
	return {
		ports: Object.fromEntries(
			PORT_NAMES.map((p) => [
				p,
				{ does: plug[p], direction: PORTS[p].direction, tables: PORTS[p].tables }
			])
		),
		score: plug.score
	};
}
