// The course graph has its own topic ids ('CS161-T29'); the Study tree has node keys.
// These translate between them, using the animation pairs that already link the two.
import { ANIMATIONS } from './animations.js';

const COURSES = { 'stats-120b': 'STATS120B', 'cs-161': 'CS161', 'cs-171': 'CS171' };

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

/** Study tree node key -> a graph topic id, or null. */
export function graphIdOf(key) {
	if (!key) return null;
	if (COURSES[key]) return COURSES[key];
	const ids = ANIMATIONS[key];
	if (ids?.length) return String(ids[0]).split('.')[0];
	// a topic: try its subtopics' animations
	for (const [k, v] of Object.entries(ANIMATIONS))
		if (k.startsWith(key + '/') && v.length) return String(v[0]).split('.')[0];
	return null;
}
