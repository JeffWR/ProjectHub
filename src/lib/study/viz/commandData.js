// Study tree and notes -> the shapes the command swarm draws from.
import { mathToText } from '../../math/text.js';
import { ANIMATIONS, animationsFor } from './animations.js';

/**
 * buildTree root -> [{ n, id, k: [{ n, id, a, k: [{ n, id, a }] }] }] (course > topic > subtopic).
 * a lists the node's animations as [{ id, n }]; it stays empty without the animation library.
 * A topic whose animations all sit in its subtopics gets the first of them, so that every
 * topic opens with one.
 */
export function toCommandTree(root, lib = null) {
	const named = (ids) => (lib ? (ids || []).map((id) => ({ id, n: lib.info(id).title })) : []);
	return (root?.children || []).map((c) => ({
		n: c.title,
		id: c.node_key,
		k: c.children.map((tp) => ({
			n: tp.title,
			id: tp.node_key,
			a: named(ANIMATIONS[tp.node_key] || animationsFor(tp).slice(0, 1)),
			k: tp.children.map((sb) => ({
				n: sb.title,
				id: sb.node_key,
				a: named(ANIMATIONS[sb.node_key])
			}))
		}))
	}));
}

// first plain line of a markdown field, without links or markup, cut to a short phrase
const plain = (v, max = 140) => {
	if (!v) return '';
	if (typeof v === 'object' && !Array.isArray(v)) v = v.name || v.title || v.md || '';
	if (Array.isArray(v)) v = v[0];
	const s = mathToText(v)
		.replace(/\[([^\]]*)\]\([^)]*\)/g, '$1')
		.replace(/https?:\/\/\S+/g, '')
		.replace(/[#*_`>]/g, '')
		.split('\n')
		.map((x) => x.replace(/^\s*[-\d.)]+\s*/, '').trim())
		.find((x) => x.length > 2);
	if (!s) return '';
	return s.length > max ? s.slice(0, max - 1) + '…' : s;
};

/** notes by subtopic key ({ [node_key]: content }) -> { "Course|Subtopic": [[kind, label, text]] } */
export function toMats(tree, notes = {}) {
	const out = {};
	tree.forEach((c) =>
		c.k.forEach((tp) =>
			tp.k.forEach((sb) => {
				const n = notes[sb.id];
				if (!n) return;
				const m = [
					['why', 'Key idea', plain(n.solves || n.summary)],
					['check', 'Practice', plain(n.check || n.problems)],
					['visual', 'Diagram', plain(n.visual)]
				].filter((x) => x[2]);
				if (m.length) out[c.n + '|' + sb.n] = m;
			})
		)
	);
	return out;
}

/** Final exams for Winter 2027, from your course dossiers. */
export const EXAMS = {
	'Stats 120B': { label: 'Final · Fri Mar 19, 8 AM', known: true },
	'CS 161': { label: 'Final · Mon Mar 15, 4 PM', known: true },
	'CS 171': { label: 'Final · Thu Mar 18, 8 AM', known: true }
};
