// Planner (dummy-v1): picks today's learning blocks across every module and fits them
// into the time Jeff actually has (his calendar), so a free hour gets one or two
// blocks, not everything. Weights, block length and the daily cap live in specs/planner.md.

export default {
	slug: 'planner',
	impl: 'dummy-v1',
	kind: 'job',
	needs: ['modules', 'items', 'mastery', 'directives', 'calendar'],
	defaults: {
		daily_minutes: 45,
		block_minutes: 15,
		min_block_minutes: 10,
		max_blocks: 4,
		new_per_block: 4,
		day_start: '07:00',
		day_end: '23:00',
		use_calendar: true,
		seconds_buffer: 1.25,
		exam_soon_days: 14,
		weights: { priority: 1, due: 1.5, weak: 1, focus: 3, exam_soon: 2 },
		turn_penalty: 0.5
	},

	run(ctx, s) {
		const now = new Date(ctx.now);
		const w = { ...this.defaults.weights, ...(s.weights ?? {}) };
		const free = s.use_calendar
			? freeMinutes(now, ctx.calendar?.events ?? [], s.day_start, s.day_end)
			: Infinity;
		let budget = Math.min(s.daily_minutes, free);
		const endOfDay = new Date(now.getFullYear(), now.getMonth(), now.getDate() + 1).getTime();
		const todayStr = ctx.today;

		const focus = (ctx.directives ?? []).filter(
			(d) =>
				d.active !== false &&
				(!d.until_date || d.until_date >= todayStr) &&
				(!d.agent || d.agent === 'planner')
		);

		const pools = ctx.modules
			.filter((m) => m.active !== false)
			.map((m) => {
				const units = (m.meta?.units ?? []).map((u) => u.key);
				const unitOrder = (u) => units.indexOf(u) + 1 || 999;
				const mine = ctx.items.filter((i) => i.module_id === m.id && !i.retired);
				const focusUnits = new Set(
					focus
						.filter((d) => !d.module_id || d.module_id === m.id)
						.flatMap((d) => d.params?.units ?? [])
				);
				const inFocus = (i) => focusUnits.has(i.unit);
				const mem = (i) => ctx.mastery[i.id];
				const due = mine
					.filter((i) => mem(i)?.due_at && new Date(mem(i).due_at).getTime() <= endOfDay)
					.sort(
						(a, b) => inFocus(b) - inFocus(a) || new Date(mem(a).due_at) - new Date(mem(b).due_at)
					);
				const fresh = mine
					.filter((i) => !mem(i))
					.sort(
						(a, b) =>
							inFocus(b) - inFocus(a) ||
							unitOrder(a.unit) - unitOrder(b.unit) ||
							a.position - b.position
					);
				const seen = mine.filter((i) => mem(i));
				const avgStrength = seen.length
					? seen.reduce((t, i) => t + (mem(i).strength ?? 0), 0) / seen.length
					: 0.5;
				const exam = (m.meta?.exams ?? [])
					.map((e) => new Date(e.date).getTime())
					.filter((t) => t >= now.getTime())
					.sort()[0];
				const examSoon = exam && exam - now.getTime() <= s.exam_soon_days * 86400000;
				const score =
					w.priority * ((m.priority ?? 3) / 5) +
					w.due * Math.min(1, due.length / 10) +
					w.weak * (1 - avgStrength) +
					w.focus * (focusUnits.size ? 1 : 0) +
					w.exam_soon * (examSoon ? 1 : 0);
				const why = [
					due.length && `${due.length} due`,
					focusUnits.size && `focus on ${[...focusUnits].join(', ')}`,
					examSoon && 'exam soon',
					!due.length && fresh.length && 'new material'
				].filter(Boolean);
				return {
					m,
					due,
					fresh,
					score,
					why,
					unitTitle: (u) => m.meta?.units?.find((x) => x.key === u)?.title ?? u
				};
			})
			.filter((p) => p.due.length || p.fresh.length);

		const blocks = [];
		while (budget >= s.min_block_minutes && blocks.length < s.max_blocks) {
			const p = pools
				.filter((x) => x.due.length || x.fresh.length)
				.sort((a, b) => b.score - a.score)[0];
			if (!p) break;
			const cap = Math.min(s.block_minutes, budget) * 60;
			const steps = [];
			let secs = 0;
			let newCount = 0;
			const take = (list, isNew) => {
				while (list.length) {
					const i = list[0];
					const cost = (i.est_seconds ?? 60) * s.seconds_buffer;
					if (steps.length && secs + cost > cap) return;
					if (isNew && newCount >= s.new_per_block) return;
					list.shift();
					steps.push(i);
					secs += cost;
					if (isNew) newCount++;
				}
			};
			take(p.due, false);
			take(p.fresh, true);
			if (!steps.length) break;
			const minutes = Math.max(1, Math.round(secs / 60));
			const units = [...new Set(steps.map((i) => i.unit))];
			const reviewOnly = steps.every((i) => ctx.mastery[i.id]);
			blocks.push({
				id: `b${blocks.length + 1}`,
				module_id: p.m.id,
				module_title: p.m.title,
				title: reviewOnly ? `Review: ${units.map(p.unitTitle).join(', ')}` : p.unitTitle(units[0]),
				minutes,
				steps: steps.map((i) => i.id),
				reason: p.why.join(', ')
			});
			budget -= minutes;
			p.score *= s.turn_penalty;
		}

		const notes =
			free < s.min_block_minutes
				? 'Your calendar is full today, so no study blocks.'
				: `${blocks.reduce((t, b) => t + b.minutes, 0)} of ${Math.round(Math.min(s.daily_minutes, free))} available minutes planned.`;
		return {
			effects: [{ type: 'write_plan', date: todayStr, blocks, notes }],
			summary: blocks.length
				? `Planned ${blocks.length} block${blocks.length > 1 ? 's' : ''}. ${notes}`
				: notes
		};
	},

	// Reads a plain-words directive into params the run above understands. Anything it
	// can't read is still kept as text for a smarter planner.
	interpret(text, { today, units = [] } = {}) {
		const t = String(text).toLowerCase();
		const params = {};
		const range = /(?:ch(?:apters?|s?\.?)?|units?)\s*(\d+)\s*(?:-|–|to|through)\s*(\d+)/.exec(t);
		const list = /(?:ch(?:apters?|s?\.?)?|units?)\s*((?:\d+\s*(?:,|and|&)\s*)*\d+)/.exec(t);
		let nums = [];
		if (range) for (let n = +range[1]; n <= +range[2]; n++) nums.push(n);
		else if (list)
			nums = list[1]
				.split(/,|and|&/)
				.map((x) => +x.trim())
				.filter(Boolean);
		if (nums.length) {
			params.units = nums.map((n) => units.find((u) => u.endsWith(`${n}`)) ?? `ch${n}`);
		}
		let until = null;
		const base = today ? new Date(`${today}T12:00:00`) : new Date();
		const toSunday = (7 - base.getDay()) % 7; // weeks end on Sunday
		if (/next week/.test(t)) until = addDays(base, toSunday + 7);
		else if (/this week/.test(t)) until = addDays(base, toSunday);
		else if (/tomorrow/.test(t)) until = addDays(base, 1);
		const inDays = /in (\d+) days?/.exec(t);
		if (inDays) until = addDays(base, +inDays[1]);
		if (until) params.until = until.toISOString().slice(0, 10);
		if (/quiz|exam|midterm|final|test/.test(t)) params.kind = 'exam_prep';
		return params;
	}
};

const addDays = (d, n) => new Date(d.getFullYear(), d.getMonth(), d.getDate() + n, 12);

function minutesOf(hhmm) {
	const [h, m] = String(hhmm).split(':').map(Number);
	return h * 60 + (m || 0);
}

/** Minutes between now (or day start) and day end that no calendar event covers. */
export function freeMinutes(now, events, dayStart = '07:00', dayEnd = '23:00') {
	const base = new Date(now.getFullYear(), now.getMonth(), now.getDate()).getTime();
	const from = Math.max(now.getTime(), base + minutesOf(dayStart) * 60000);
	const to = base + minutesOf(dayEnd) * 60000;
	if (to <= from) return 0;
	const busy = events
		.map((e) => [
			Math.max(from, new Date(e.start).getTime()),
			Math.min(to, new Date(e.end).getTime())
		])
		.filter(([a, b]) => b > a)
		.sort((a, b) => a[0] - b[0]);
	let covered = 0;
	let cur = from;
	for (const [a, b] of busy) {
		if (b <= cur) continue;
		covered += b - Math.max(a, cur);
		cur = b;
	}
	return Math.round((to - from - covered) / 60000);
}
