// Which Study map notes go with which topic of a planned course. The engine doesn't know the
// Study map, so the match is kept here. Topics left out have no notes yet.
const S = 'stats-120b';
const NOTES = {
	'stats120b-T01': ['120a-review/common-distributions', '120a-review/random-variables'],
	'stats120b-T02': ['120a-review/joint-distributions'],
	'stats120b-T03': ['120a-review/transformations'],
	'stats120b-T04': [
		'sampling-distributions/sample-mean-and-variance',
		'sampling-distributions/chi-square-t-and-f'
	],
	'stats120b-T05': [
		'limit-theorems/law-of-large-numbers',
		'limit-theorems/central-limit-theorem',
		'limit-theorems/normal-approximation'
	],
	'stats120b-T06': ['point-estimation/bias-variance-and-mse'],
	'stats120b-T07': ['point-estimation/consistency'],
	'stats120b-T08': ['point-estimation/method-of-moments'],
	'stats120b-T09': ['point-estimation/maximum-likelihood'],
	'stats120b-T12': ['interval-estimation/pivots'],
	'stats120b-T13': [
		'interval-estimation/cis-for-means',
		'interval-estimation/cis-for-proportions',
		'interval-estimation/cis-for-variances'
	],
	'stats120b-T14': [
		'hypothesis-testing/test-setup-and-p-values',
		'hypothesis-testing/type-i-and-ii-errors'
	],
	'stats120b-T15': ['hypothesis-testing/test-setup-and-p-values'],
	'stats120b-T16': ['hypothesis-testing/power'],
	'stats120b-T17': [
		'bayesian-inference/prior-and-posterior',
		'bayesian-inference/conjugate-priors',
		'bayesian-inference/credible-intervals'
	],
	'stats120b-T18': ['simulation/monte-carlo'],
	'stats120b-T19': ['bootstrap/resampling', 'bootstrap/bootstrap-intervals']
};

/** Study map keys for a topic, in reading order. */
export const noteKeys = (topicId) => (NOTES[topicId] ?? []).map((k) => `${S}/${k}`);
