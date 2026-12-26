import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { buildTree } from '../../src/lib/study/tree/layout.js';
import { KnowledgeGraph } from '../../src/lib/study/viz/knowledge-graph.js';
import { COURSE_GRAPH } from '../../src/lib/study/viz/course-graph-data.js';
import { graphIdOf, notesKeyOf } from '../../src/lib/study/viz/graphKeys.js';

const outline = JSON.parse(
	readFileSync(new URL('../../src/lib/study/tree/outline.json', import.meta.url), 'utf8')
);
const { byKey } = buildTree(outline, 'Winter 2027');
const graph = KnowledgeGraph.create({ data: COURSE_GRAPH });

test('the graph holds the whole course graph, with every link joined at both ends', () => {
	assert.equal(graph.topics.length, 73);
	assert.ok(graph.ideas.length > 300 && graph.links.length > 450);
	assert.ok(graph.links.every((l) => l.a && l.b));
	assert.ok(graph.topics.every((t) => Number.isFinite(t.x) && Number.isFinite(t.y)));
});

test('every node of the study tree opens something in the graph', () => {
	for (const n of byKey.values())
		if (n.kind !== 'root') assert.ok(graph.byId[graphIdOf(n)], `${n.node_key} ${graphIdOf(n)}`);
	assert.equal(graphIdOf(byKey.get('cs-161/divide-and-conquer')), 'CS161-T15');
});

test('every topic and idea in the graph leads to notes in the same course', () => {
	for (const n of [...graph.topics, ...graph.ideas]) {
		const key = notesKeyOf(n.id);
		assert.ok(byKey.has(key), n.id);
		assert.equal(graphIdOf(byKey.get(key.split('/')[0])), n.course.id);
	}
	assert.equal(notesKeyOf('CS161-T29.relaxation'), 'cs-161/weighted-graphs/dijkstra');
});
