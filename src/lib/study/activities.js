// The activity contract between agents and the page. An agent emits an item whose
// "activity" is { type, ...fields }; the page looks the type up in a renderer registry
// (src/lib/components/study/activities). A new question style = a new type + renderer,
// with no change to the core, the tables or the other agents.

export const ACTIVITY_TYPES = {
	explain: {
		label: 'Explain',
		graded: false,
		fields: { title: 'string?', body: 'string', example: 'string?' }
	},
	mcq: {
		label: 'Multiple choice',
		graded: true,
		fields: { prompt: 'string', choices: 'string[]', answer: 'number', explanation: 'string?' }
	},
	numeric: {
		label: 'Calculation',
		graded: true,
		fields: {
			prompt: 'string',
			answer: 'number',
			tolerance: 'number?', // absolute; the Tutor's spec sets the default
			unit: 'string?',
			steps: 'string[]?', // the procedure, shown after a miss
			explanation: 'string?'
		}
	},
	text: {
		label: 'Short answer',
		graded: true,
		fields: { prompt: 'string', model_answer: 'string', keywords: 'string[]?' }
	}
};

/** Why an activity can't be shown, or '' when it's fine. Unknown types are allowed (the page shows a fallback). */
export function activityProblem(a) {
	if (!a || typeof a !== 'object') return 'activity is not an object';
	if (typeof a.type !== 'string' || !a.type) return 'activity has no type';
	const spec = ACTIVITY_TYPES[a.type];
	if (!spec) return '';
	for (const [k, t] of Object.entries(spec.fields)) {
		const optional = t.endsWith('?');
		const base = t.replace('?', '');
		const v = a[k];
		if (v == null) {
			if (!optional) return `${a.type}: missing ${k}`;
			continue;
		}
		if (
			base === 'string[]'
				? !(Array.isArray(v) && v.every((x) => typeof x === 'string'))
				: typeof v !== base
		)
			return `${a.type}: ${k} should be ${base}`;
	}
	if (a.type === 'mcq' && !(a.answer >= 0 && a.answer < a.choices.length))
		return 'mcq: answer out of range';
	return '';
}

export const isGraded = (a) => ACTIVITY_TYPES[a?.type]?.graded ?? true;
