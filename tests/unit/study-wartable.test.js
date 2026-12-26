import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { buildTree } from '../../src/lib/study/tree/layout.js';
import { buildTable, trace, weekNow } from '../../src/lib/study/viz/wartable.js';

const outline = JSON.parse(
	readFileSync(new URL('../../src/lib/study/tree/outline.json', import.meta.url), 'utf8')
);

test('a deck per course and a slot per topic, inside the quarter', () => {
	const { root } = buildTree(outline, 'Winter 2027');
	const L = buildTable(root);
	assert.equal(L.D.length, root.children.length);
	const topics = root.children.flatMap((c) => c.children);
	assert.equal(Object.keys(L.P).length, topics.length);
	for (const p of Object.values(L.P)) assert.ok(p.wk >= 0 && p.wk <= 10);
});

test('no two topics share a slot', () => {
	const { root } = buildTree(outline, 'Winter 2027');
	const L = buildTable(root);
	const seen = new Set();
	for (const p of Object.values(L.P)) {
		const k = p.x.toFixed(3) + ',' + p.z.toFixed(3);
		assert.ok(!seen.has(k), p.n);
		seen.add(k);
	}
});

test('trace finds what a topic rests on and what it leads to', () => {
	const { root } = buildTree(outline, 'Winter 2027');
	const c = root.children[0].children;
	const L = buildTable(root);
	const tr = trace(L, c[1].node_key);
	assert.ok(tr.up.has(c[0].node_key));
	assert.ok(tr.dn.has(c[c.length - 1].node_key));
});

test('week of the quarter', () => {
	const start = new Date(2027, 0, 4);
	assert.equal(weekNow(start, new Date(2026, 11, 25)), 0);
	assert.equal(weekNow(start, new Date(2027, 0, 6)), 1);
	assert.equal(weekNow(start, new Date(2027, 0, 20)), 3);
	assert.equal(weekNow(start, new Date(2027, 5, 1)), 10);
});
