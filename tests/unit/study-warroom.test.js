import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createWarRoom } from '../../src/lib/study/viz/warroom.js';
import { COURSE_GRAPH } from '../../src/lib/study/viz/course-graph-data.js';

globalThis.performance ??= { now: () => Date.now() };

test('the war table reads every topic and its prerequisites from the course graph', () => {
	const t = createWarRoom({ graph: COURSE_GRAPH });
	const L = t.topo();
	assert.equal(Object.keys(L.P).length, COURSE_GRAPH.topics.length);
	assert.ok(L.E.length > 80);
	assert.ok(L.E.every(([a, b]) => L.P[a] && L.P[b]));
});

test('selecting by graph id marks that topic, and tracing finds what it rests on', () => {
	const t = createWarRoom({ graph: COURSE_GRAPH });
	const gid = 'STATS120B-T05';
	t.selectGraphId(gid);
	assert.equal(t.gidOf[t.sel], gid);
	assert.ok(t.trace(t.sel).up.size > 1);
});
