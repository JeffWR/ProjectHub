// Which course animations belong to which node of the Study tree, and how to load them.
// The library is large, so it is only fetched when the Study page needs it.

/** node_key -> animation ids, best one first. A topic lists only what no subtopic of its own has. */
export const ANIMATIONS = {
	'stats-120b/120a-review/random-variables': ['STATS120B-T01.random-variable'],
	'stats-120b/120a-review/common-distributions': ['STATS120B-T01'],
	'stats-120b/120a-review/joint-distributions': ['STATS120B-T02'],
	'stats-120b/120a-review/transformations': ['STATS120B-T03'],
	'stats-120b/sampling-distributions/sample-mean-and-variance': ['STATS120B-T04'],
	'stats-120b/sampling-distributions/chi-square-t-and-f': ['STATS120B-T04'],
	'stats-120b/limit-theorems/law-of-large-numbers': ['STATS120B-T07'],
	'stats-120b/limit-theorems/central-limit-theorem': ['STATS120B-T05'],
	'stats-120b/limit-theorems/normal-approximation': ['STATS120B-T05'],
	'stats-120b/point-estimation': ['STATS120B-T11'],
	'stats-120b/point-estimation/method-of-moments': ['STATS120B-T08'],
	'stats-120b/point-estimation/maximum-likelihood': ['STATS120B-T09', 'STATS120B-T10'],
	'stats-120b/point-estimation/bias-variance-and-mse': ['STATS120B-T06'],
	'stats-120b/point-estimation/consistency': ['STATS120B-T07'],
	'stats-120b/interval-estimation/pivots': ['STATS120B-T12'],
	'stats-120b/interval-estimation/cis-for-means': ['STATS120B-T13', 'STATS120B-T12'],
	'stats-120b/interval-estimation/cis-for-proportions': ['STATS120B-T13'],
	'stats-120b/interval-estimation/cis-for-variances': ['STATS120B-T13'],
	'stats-120b/hypothesis-testing/test-setup-and-p-values': ['STATS120B-T15'],
	'stats-120b/hypothesis-testing/type-i-and-ii-errors': ['STATS120B-T14'],
	'stats-120b/hypothesis-testing/power': ['STATS120B-T16', 'STATS120B-T14'],
	'stats-120b/hypothesis-testing/likelihood-ratio-tests': ['STATS120B-T15.likelihood-ratio'],
	'stats-120b/bayesian-inference/prior-and-posterior': ['STATS120B-T17'],
	'stats-120b/bayesian-inference/conjugate-priors': ['STATS120B-T17'],
	'stats-120b/bayesian-inference/credible-intervals': ['STATS120B-T17'],
	'stats-120b/simulation/monte-carlo': ['STATS120B-T18'],
	'stats-120b/bootstrap/resampling': ['STATS120B-T19'],
	'stats-120b/bootstrap/bootstrap-intervals': ['STATS120B-T19'],

	'cs-161/math-background': ['CS161-T03'],
	'cs-161/math-background/asymptotic-notation': ['CS161-T01'],
	'cs-161/math-background/sums-and-logs': ['CS161-T02'],
	'cs-161/math-background/induction-proofs': ['CS161-T02.induction'],
	'cs-161/data-structures/hash-tables': ['CS161-T04.hash-table'],
	'cs-161/data-structures/binary-trees': ['CS161-T04'],
	'cs-161/searching/binary-search': ['CS161-T05'],
	'cs-161/comparison-sorting/insertion-and-selection-sort': ['CS161-T06'],
	'cs-161/comparison-sorting/quicksort': ['CS161-T08'],
	'cs-161/comparison-sorting/merge-sort': ['CS161-T07'],
	'cs-161/comparison-sorting/counting-inversions': ['CS161-T09'],
	'cs-161/heaps/binary-heaps': ['CS161-T10'],
	'cs-161/heaps/heapify': ['CS161-T11'],
	'cs-161/heaps/heap-sort': ['CS161-T11'],
	'cs-161/sorting-theory/stable-sorting': ['CS161-T13'],
	'cs-161/sorting-theory/sorting-lower-bound': ['CS161-T12'],
	'cs-161/non-comparison-sorting/counting-sort': ['CS161-T13.counting-sort'],
	'cs-161/non-comparison-sorting/radix-sort': ['CS161-T13'],
	'cs-161/non-comparison-sorting/external-sorting': ['CS161-T14'],
	'cs-161/divide-and-conquer': ['CS161-T34'],
	'cs-161/divide-and-conquer/master-method': ['CS161-T15'],
	'cs-161/divide-and-conquer/integer-multiplication': ['CS161-T16'],
	'cs-161/divide-and-conquer/strassen-method': ['CS161-T16.strassen'],
	'cs-161/dynamic-programming': ['CS161-T17'],
	'cs-161/dynamic-programming/weighted-interval-scheduling': ['CS161-T18'],
	'cs-161/dynamic-programming/0-1-knapsack': ['CS161-T19'],
	'cs-161/dynamic-programming/matrix-chain': ['CS161-T21'],
	'cs-161/dynamic-programming/lcs': ['CS161-T20'],
	'cs-161/dynamic-programming/bellman-ford': ['CS161-T22'],
	'cs-161/greedy-algorithms/fractional-knapsack': ['CS161-T23'],
	'cs-161/greedy-algorithms/interval-scheduling': ['CS161-T24'],
	'cs-161/greedy-algorithms/huffman-coding': ['CS161-T25'],
	'cs-161/graphs': ['CS161-T28'],
	'cs-161/graphs/bfs-and-dfs': ['CS161-T26'],
	'cs-161/graphs/topological-sort': ['CS161-T27'],
	'cs-161/graphs/strong-connectivity': ['CS161-T27.kosaraju'],
	'cs-161/weighted-graphs/dijkstra': ['CS161-T29'],
	'cs-161/weighted-graphs/prim-jarnik': ['CS161-T30.prim'],
	'cs-161/weighted-graphs/kruskal': ['CS161-T30'],
	'cs-161/weighted-graphs/max-flow': ['CS161-T31', 'CS161-T32'],
	'cs-161/weighted-graphs/np-completeness': ['CS161-T33'],

	'cs-171/intelligent-agents': ['CS171-T01'],
	'cs-171/uninformed-search': ['CS171-T02'],
	'cs-171/heuristic-search': ['CS171-T03', 'CS171-T04'],
	'cs-171/constraint-satisfaction': ['CS171-T06'],
	'cs-171/adversarial-search': ['CS171-T07'],
	'cs-171/propositional-logic': ['CS171-T08'],
	'cs-171/first-order-logic': ['CS171-T09', 'CS171-T10', 'CS171-T11'],
	'cs-171/planning-and-strips': ['CS171-T12'],
	'cs-171/local-search': ['CS171-T05'],
	'cs-171/probabilities': ['CS171-T13'],
	'cs-171/bayesian-networks': ['CS171-T14'],
	'cs-171/learning-decision-trees-perceptrons-neural-nets': ['CS171-T15', 'CS171-T16', 'CS171-T17'],
	'cs-171/mdps-and-decision-theory': ['CS171-T19', 'CS171-T18'],
	'cs-171/ai-ethics': ['CS171-T20']
};

/** Animations for a tree node: its own, then those of everything under it. Each once, in tree order. */
export function animationsFor(node) {
	if (!node || node.kind === 'root' || node.kind === 'course') return [];
	const out = new Set(ANIMATIONS[node.node_key] || []);
	for (const kid of node.children || []) animationsFor(kid).forEach((id) => out.add(id));
	return [...out];
}

let library = null;
/** The animation library (see course-animations.js): info(id), player(id), swarm(), setStyle(name). */
export function loadAnimations() {
	library ??= import('./course-animations.js').then(
		(m) => m.default,
		(e) => {
			library = null; // a dropped connection can be retried
			throw e;
		}
	);
	return library;
}
