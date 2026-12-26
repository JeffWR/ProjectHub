// Topics in one course that build on, or share an idea with, a topic in another course.
// Pairs of topic titles from the Winter 2027 plan. A title that isn't in the tree is
// skipped, so the list can grow or go stale without breaking anything.
export const LINKS = [
	['Uninformed Search', 'Graphs'],
	['Heuristic Search', 'Weighted Graphs'],
	['Heuristic Search', 'Heaps'],
	['Local Search', 'Greedy Algorithms'],
	['MDPs and Decision Theory', 'Dynamic Programming'],
	['Probabilities', '120A Review'],
	['Bayesian Networks', 'Bayesian Inference'],
	['Bayesian Networks', 'Simulation'],
	['Learning: Decision Trees, Perceptrons, Neural Nets', 'Point Estimation'],
	['Learning: Decision Trees, Perceptrons, Neural Nets', 'Bootstrap']
];

const norm = (s) =>
	String(s)
		.toLowerCase()
		.replace(/[^a-z0-9]+/g, ' ')
		.trim();

/** topics: [{ key, n }] (n is the title) -> Map of key -> partner keys, both ways. */
export function linkMap(topics, links = LINKS) {
	const byTitle = new Map(topics.map((t) => [norm(t.n), t.key]));
	const m = new Map();
	const add = (a, b) => (m.get(a) || m.set(a, []).get(a)).push(b);
	for (const [a, b] of links) {
		const A = byTitle.get(norm(a)),
			B = byTitle.get(norm(b));
		if (!A || !B || A === B) continue;
		add(A, B);
		add(B, A);
	}
	return m;
}
