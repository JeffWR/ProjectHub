import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { buildTree } from '../../src/lib/study/tree/layout.js';
import { buildSwarm } from '../../src/lib/study/viz/swarm.js';

const outline = JSON.parse(
	readFileSync(new URL('../../src/lib/study/tree/outline.json', import.meta.url), 'utf8')
);

test('swarm has one body per tree node, nested the same way', () => {
	const { root } = buildTree(outline, 'Winter 2027');
	const { root: s, nodes } = buildSwarm(root);
	assert.equal(nodes.length, outline.length);
	assert.equal(s.kids.length, root.children.length);
	s.kids.forEach((c, i) => {
		assert.equal(c.key, root.children[i].node_key);
		assert.equal(c.kids.length, root.children[i].children.length);
	});
});

test('bodies keep their tree keys and depth', () => {
	const { root } = buildTree(outline, 'Winter 2027');
	const { nodes } = buildSwarm(root);
	const keys = new Set(outline.map((r) => r.node_key));
	for (const n of nodes) {
		assert.ok(keys.has(n.key));
		assert.ok(n.depth >= 0 && n.depth <= 2);
		assert.equal(n.base.length, 3);
		assert.ok(n.base.every(Number.isFinite));
	}
});
