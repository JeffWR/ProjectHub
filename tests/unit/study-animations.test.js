import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { buildTree } from '../../src/lib/study/tree/layout.js';
import { ANIMATIONS, animationsFor, loadAnimations } from '../../src/lib/study/viz/animations.js';
import { toCommandTree } from '../../src/lib/study/viz/commandData.js';
import { createCommandSwarm } from '../../src/lib/study/viz/command.js';

const outline = JSON.parse(
	readFileSync(new URL('../../src/lib/study/tree/outline.json', import.meta.url), 'utf8')
);
const { root, byKey } = buildTree(outline, 'Winter 2027');

test('every animation has a place, and every place exists', async () => {
	const lib = await loadAnimations();
	const used = new Set(Object.values(ANIMATIONS).flat());
	assert.deepEqual(
		lib.ids().filter((id) => !used.has(id)),
		[]
	);
	for (const id of used) assert.ok(lib.info(id), id);
	for (const key of Object.keys(ANIMATIONS)) assert.ok(byKey.has(key), key);
});

test('every topic and subtopic has an animation; a topic lists its subtopics too', () => {
	for (const n of byKey.values())
		if (n.kind === 'topic' || n.kind === 'subtopic') assert.ok(animationsFor(n).length, n.node_key);
	assert.deepEqual(animationsFor(byKey.get('cs-161/heaps')), ['CS161-T10', 'CS161-T11']);
});

test('the swarm gets a body for each animation, and it selects its own topic', async () => {
	const lib = await loadAnimations();
	const tree = toCommandTree(root, lib);
	const picked = [];
	const v = createCommandSwarm({ tree, anim: lib.swarm(), onSelect: (k) => picked.push(k) });
	const topic = v.nodes.find((n) => n.key === 'cs-161/heaps');
	assert.equal(topic.kids[0].anim, 'CS161-T10');
	v.setFocus(topic.kids[0], true);
	assert.equal(picked.at(-1), 'cs-161/heaps');
	const sub = v.nodes.find((n) => n.key === 'cs-161/divide-and-conquer/strassen-method');
	assert.deepEqual(sub.kids[0].mat.slice(0, 2), ['anim', 'Animation']);
});
