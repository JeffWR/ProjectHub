import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { buildTree } from '../../src/lib/study/tree/layout.js';
import { toCommandTree, toMats, EXAMS } from '../../src/lib/study/viz/commandData.js';
import { createCommandSwarm, STYLES } from '../../src/lib/study/viz/command.js';

globalThis.performance ??= { now: () => Date.now() };
const outline = JSON.parse(
	readFileSync(new URL('../../src/lib/study/tree/outline.json', import.meta.url), 'utf8')
);
const { root } = buildTree(outline, 'Winter 2027');
const tree = toCommandTree(root);

test('the tree keeps every course, topic and subtopic with its key', () => {
	assert.equal(tree.length, root.children.length);
	const subs = tree.flatMap((c) => c.k.flatMap((t) => t.k));
	assert.equal(subs.length, outline.filter((r) => r.kind === 'subtopic').length);
	assert.ok(subs.every((s) => s.id && s.n));
});

test('notes become short plain study-material dots, without links', () => {
	const sb = tree[0].k[0].k[0];
	const m = toMats(tree, {
		[sb.id]: {
			solves: '**Idea** see [video](https://x.y)',
			check: '1. Try this',
			visual: { name: 'Map' }
		}
	});
	const dots = m[tree[0].n + '|' + sb.n];
	assert.deepEqual(
		dots.map((d) => d[2]),
		['Idea see video', 'Try this', 'Map']
	);
});

test('the swarm builds on the tree, selects by key and switches style', () => {
	const picked = [];
	const v = createCommandSwarm({ tree, exams: EXAMS, onSelect: (k) => picked.push(k) });
	const tk = tree[1].k[2].id;
	v.setSelected(tk);
	assert.equal(v.focus.key, tk);
	v.setFocus(v.focus.kids[0], true);
	assert.equal(picked.at(-1), tree[1].k[2].k[0].id);
	v.setStyle(STYLES[3].id);
	assert.equal(v.style(), STYLES[3].id);
	v.setFocus(v.ship, true);
	assert.equal(v.focus, v.ship);
});
