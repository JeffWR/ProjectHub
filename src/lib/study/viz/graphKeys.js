// The Knowledge graph covers more than the Study tree: 73 topics and 315 ideas, with their own
// ids ('CS161-T29.relaxation'). These two functions translate between it and the tree.
// Animation ids are graph ids, so ANIMATIONS already pairs most of them.
import { ANIMATIONS } from './animations.js';

const COURSES = { 'stats-120b': 'STATS120B', 'cs-161': 'CS161', 'cs-171': 'CS171' };

// where the best graph topic is not the one whose animation fits best
const GRAPH_ID = {
	'stats-120b/limit-theorems/law-of-large-numbers': 'STATS120B-T05',
	'cs-161/dynamic-programming': 'CS161-T17'
};

/** Study tree node -> graph id, or null. A topic with subtopics opens at its first one. */
export function graphIdOf(node) {
	if (!node) return null;
	const key = node.node_key;
	if (COURSES[key]) return COURSES[key];
	if (GRAPH_ID[key]) return GRAPH_ID[key];
	const kid = node.children?.[0];
	return (kid && graphIdOf(kid)) || ANIMATIONS[key]?.[0] || null;
}

const byGraphId = new Map();
for (const first of [true, false])
	for (const [key, ids] of Object.entries(ANIMATIONS))
		ids.forEach((id, i) => {
			if ((i === 0) === first && !byGraphId.has(id)) byGraphId.set(id, key);
		});
for (const [key, id] of Object.entries(COURSES)) byGraphId.set(id, key);

/** Graph id of a course, topic or idea -> node_key of the notes that cover it, or null. */
export const notesKeyOf = (id) =>
	byGraphId.get(id) ?? byGraphId.get(String(id).split('.')[0]) ?? null;
