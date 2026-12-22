// Analysis (dummy-v1): wakes when results land. Turns answers into per-item memory
// (when each item should come back) and asks Content for more practice where Jeff keeps
// missing. A simple SM-2-style rule; specs/analysis.md holds every number.

const DAY = 86400000;

export default {
	slug: 'analysis',
	impl: 'dummy-v1',
	kind: 'job',
	needs: ['modules', 'items', 'mastery', 'attempts'],
	defaults: {
		first_interval_days: 1,
		second_interval_days: 3,
		ease_start: 2.5,
		ease_min: 1.3,
		ease_max: 3,
		ease_up: 0.1,
		ease_down: 0.2,
		lapse_minutes: 10,
		lesson_review_days: 4,
		request_more_after_misses: 2,
		request_count: 3,
		replan_after_results: false,
		count_retries: false
	},

	run(ctx, s) {
		const items = new Map(ctx.items.map((i) => [i.id, i]));
		const modules = new Map(ctx.modules.map((m) => [m.id, m]));
		const memory = new Map(
			Object.entries(ctx.mastery).map(([k, v]) => [k, { ...(v.state ?? {}) }])
		);
		const touched = new Map();
		const missesByUnit = new Map();
		let right = 0;
		let graded = 0;

		const attempts = [...ctx.attempts].sort(
			(a, b) => new Date(a.created_at) - new Date(b.created_at)
		);
		for (const at of attempts) {
			const item = items.get(at.item_id);
			if (!item) continue;
			if (at.response?.retry && !s.count_retries) continue; // a second try right after seeing the steps isn't recall
			const t = new Date(at.created_at).getTime();
			const st = {
				reps: 0,
				interval_days: 0,
				ease: s.ease_start,
				lapses: 0,
				seen: 0,
				...memory.get(at.item_id)
			};
			st.seen += 1;
			let due;
			if (at.correct === null || at.correct === undefined) {
				// a lesson read, or an answer nobody could grade: bring it back later
				st.interval_days = s.lesson_review_days;
				due = t + st.interval_days * DAY;
			} else if (at.correct) {
				graded++;
				right++;
				st.reps += 1;
				st.interval_days =
					st.reps === 1
						? s.first_interval_days
						: st.reps === 2
							? s.second_interval_days
							: Math.round(st.interval_days * st.ease);
				st.ease = Math.min(s.ease_max, st.ease + s.ease_up);
				due = t + st.interval_days * DAY;
			} else {
				graded++;
				st.reps = 0;
				st.lapses += 1;
				st.interval_days = 0;
				st.ease = Math.max(s.ease_min, st.ease - s.ease_down);
				due = t + s.lapse_minutes * 60000;
				const k = `${item.module_id}|${item.unit}`;
				missesByUnit.set(k, (missesByUnit.get(k) ?? 0) + 1);
			}
			st.last = at.correct ?? null;
			memory.set(at.item_id, st);
			touched.set(at.item_id, {
				item_id: at.item_id,
				state: st,
				due_at: new Date(due).toISOString(),
				strength: strength(st, item)
			});
		}

		const effects = [];
		if (touched.size) effects.push({ type: 'upsert_mastery', rows: [...touched.values()] });

		const requests = [...missesByUnit]
			.filter(([, n]) => n >= s.request_more_after_misses)
			.map(([k, n]) => {
				const [module_id, unit] = k.split('|');
				return {
					module_slug: modules.get(module_id)?.slug,
					unit,
					count: s.request_count,
					misses: n
				};
			})
			.filter((r) => r.module_slug);
		if (requests.length) effects.push({ type: 'queue_run', agent: 'content', input: { requests } });
		if (s.replan_after_results && touched.size)
			effects.push({ type: 'queue_run', agent: 'planner', input: {} });

		const weakest = requests.sort((a, b) => b.misses - a.misses)[0];
		const summary = attempts.length
			? `Looked at ${attempts.length} answers: ${right} of ${graded} right.` +
				(weakest ? ` Asked for ${weakest.count} more on ${weakest.unit}.` : '')
			: 'No new answers.';
		return { effects, summary };
	}
};

function strength(st, item) {
	if (item.kind === 'lesson') return 0.5;
	if (st.last === false) return 0.15;
	return Math.min(1, 0.35 + 0.15 * st.reps + 0.05 * Math.min(st.interval_days, 6));
}
