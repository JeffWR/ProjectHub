// Tutor (dummy-v1): grades an answer the moment it's given and says what to do next.
// Runs inline on the page, not from the queue. Rules come from specs/tutor.md.

export default {
	slug: 'tutor',
	impl: 'dummy-v1',
	kind: 'inline',
	defaults: {
		numeric_abs_tolerance: 0.005,
		numeric_rel_tolerance: 0.01,
		show_steps_on_miss: true,
		allow_retry: true,
		keyword_pass_ratio: 0.6,
		praise: ['Right.', 'Correct.', 'Nice, that’s it.'],
		nudge: 'Not quite.'
	},

	/** @returns {{correct: boolean|null, score: number|null, message: string, steps?: string[], explanation?: string, retry: boolean, answer?: string}} */
	grade(item, response, s) {
		const a = item?.activity ?? {};
		const pick = (arr, n) => (Array.isArray(arr) && arr.length ? arr[n % arr.length] : '');
		const miss = (answer) => ({
			correct: false,
			score: 0,
			message: s.nudge,
			answer,
			steps: s.show_steps_on_miss ? a.steps : undefined,
			explanation: a.explanation,
			retry: !!s.allow_retry
		});
		const hit = (score = 1) => ({
			correct: true,
			score,
			message: pick(s.praise, (item?.key ?? '').length),
			explanation: a.explanation,
			retry: false
		});

		switch (a.type) {
			case 'explain':
				return { correct: null, score: null, message: '', retry: false };
			case 'mcq': {
				const c = Number(response?.choice);
				return c === a.answer ? hit() : miss(a.choices?.[a.answer]);
			}
			case 'numeric': {
				const v = Number(
					String(response?.value ?? '')
						.replace(/,/g, '')
						.trim()
				);
				if (!Number.isFinite(v))
					return {
						...miss(String(a.answer)),
						message: 'Type a number.',
						retry: true,
						score: null,
						correct: null
					};
				const tol =
					a.tolerance ??
					Math.max(s.numeric_abs_tolerance, Math.abs(a.answer) * s.numeric_rel_tolerance);
				return Math.abs(v - a.answer) <= tol ? hit() : miss(fmt(a.answer, a.unit));
			}
			case 'text': {
				const said = String(response?.text ?? '').toLowerCase();
				const keys = a.keywords?.length ? a.keywords : [];
				if (!keys.length)
					return {
						correct: null,
						score: null,
						message: 'Compare with the model answer.',
						answer: a.model_answer,
						retry: false
					};
				const got = keys.filter((k) => said.includes(k.toLowerCase())).length / keys.length;
				return got >= s.keyword_pass_ratio
					? { ...hit(got), answer: a.model_answer }
					: { ...miss(a.model_answer), score: got };
			}
			default:
				return {
					correct: null,
					score: null,
					message: `No grader for "${a.type}" yet.`,
					retry: false
				};
		}
	}
};

const fmt = (n, unit) => `${+Number(n).toFixed(4)}${unit ? ` ${unit}` : ''}`;
