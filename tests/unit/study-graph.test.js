import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { buildTree } from '../../src/lib/study/tree/layout.js';
import { buildGraph } from '../../src/lib/study/viz/graph.js';

const outline = JSON.parse(
	readFileSync(new URL('../../src/lib/study/tree/outline.json', import.meta.url), 'utf8')
);

test('graph has a core per course and a point per topic', () => {
	const { root } = buildTree(outline, 'Winter 2027');
	const { cores, topics } = buildGraph(root);
	assert.equal(cores.length, root.children.length);
	assert.equal(
		topics.length,
		root.children.reduce((a, c) => a + c.children.length, 0)
	);
	for (const n of topics) assert.ok(Number.isFinite(n.r) && Number.isFinite(n.th));
});

test('no two topic orbits overlap', () => {
	const { root } = buildTree(outline, 'Winter 2027');
	const { topics } = buildGraph(root);
	for (let i = 0; i < topics.length; i++)
		for (let k = i + 1; k < topics.length; k++) {
			const A = topics[i],
				B = topics[k];
			assert.ok(Math.hypot(A.x - B.x, A.y - B.y) >= A.ro + B.ro, `${A.n} / ${B.n}`);
		}
});
