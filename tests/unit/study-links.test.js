import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { linkMap } from '../../src/lib/study/viz/links.js';

const topics = [
	{ key: 'cs-171/uninformed-search', n: 'Uninformed Search' },
	{ key: 'cs-161/graphs', n: 'Graphs' },
	{ key: 'cs-161/heaps', n: 'Heaps' }
];

test('links both ways by title, ignoring case and punctuation', () => {
	const m = linkMap(topics, [['uninformed search!', 'GRAPHS']]);
	assert.deepEqual(m.get('cs-171/uninformed-search'), ['cs-161/graphs']);
	assert.deepEqual(m.get('cs-161/graphs'), ['cs-171/uninformed-search']);
});

test('skips titles that are not in the tree, and self links', () => {
	const m = linkMap(topics, [
		['Heaps', 'Nowhere'],
		['Heaps', 'Heaps']
	]);
	assert.equal(m.size, 0);
});

test('finds the default links in the real outline', () => {
	const rows = JSON.parse(fs.readFileSync('src/lib/study/tree/outline.json', 'utf8'));
	const m = linkMap(
		rows.filter((r) => r.kind === 'topic').map((r) => ({ key: r.node_key, n: r.title }))
	);
	assert.ok(m.size > 8);
});
