// Study map: the vault parser, the radial layout and the note renderer.
import test from 'node:test';
import assert from 'node:assert/strict';
import { parsePlan, parseNote, buildCourse, findVideo } from '../../src/lib/study/tree/vault.js';
import { buildTree, pathTo, radialLayout, ROOT } from '../../src/lib/study/tree/layout.js';
import { renderMarkdown } from '../../src/lib/study/tree/markdown.js';

const STATS_PLAN = `# Stats 120B Research Plan
## 5. Interval Estimation
- [x] Interval Estimation (overview) → \`05 Overview.md\`
  - [x] Pivots → \`05 Pivots.md\`
  - [x] CIs for Means → \`05 CIs for Means.md\`
---
## Exam sources used
- PRACTICE_BANK.md — 38 problems
`;
const CS161_PLAN = `# CS 161
## Status Key
- \`[x]\` done
### T04 Comparison Sorting
- [x] \`T04 Overview.md\`
- [x] \`T04 Quicksort.md\` ← Q11-Q12
`;
const CS171_PLAN = `# CS 171
## Topic Status
- [x] T01 — Intelligent Agents (L01) → \`T01 Intelligent Agents.md\`
- [x] T07 — First Order Logic (L03 + handout) → \`T07 FOL.md\` (**extra depth**)
## Exam-weight ranking (high → low)
1. Heuristic Search
`;
const NOTE = `# 05 CIs for Means

## What it solves
An interval for the mean.

## Intro video
**"Confidence Intervals for a Population Mean" — jbstatistics playlist**
URL: https://www.youtube.com/playlist?list=PL1
Start with the first video.

## Article / reading
**Wackerly 8.2**

## Visual tool
**Seeing Theory — Frequentist Inference** — https://seeing-theory.brown.edu/frequentist-inference/index.html
Watch intervals miss.

## Formulas
$$\\bar X \\pm z s$$

## Exam-style problems
**Problem 1.** Build a CI.

## Common traps
- t not Z
`;

test('plans: numbered groups, flat lists and skipped sections', () => {
	const s = parsePlan(STATS_PLAN);
	assert.equal(s.length, 1);
	assert.equal(s[0].title, 'Interval Estimation');
	assert.equal(s[0].overview, '05 Overview.md');
	assert.deepEqual(
		s[0].items.map((i) => i.title),
		['Pivots', 'CIs for Means']
	);
	const c = parsePlan(CS161_PLAN);
	assert.equal(c.length, 1);
	assert.deepEqual(
		[c[0].title, c[0].items[0].title, c[0].flat],
		['Comparison Sorting', 'Quicksort', false]
	);
	const f = parsePlan(CS171_PLAN);
	assert.equal(f.length, 1);
	assert.equal(f[0].flat, true);
	assert.deepEqual(
		f[0].items.map((i) => i.title),
		['Intelligent Agents', 'First Order Logic']
	);
});

test('notes: video, visual, reading, notes and traps', () => {
	const n = parseNote(NOTE);
	assert.equal(n.solves, 'An interval for the mean.');
	assert.deepEqual(
		[n.video.url, n.video.title, n.video.channel, n.video.note],
		[
			'https://www.youtube.com/playlist?list=PL1',
			'Confidence Intervals for a Population Mean',
			'jbstatistics',
			'Start with the first video.'
		]
	);
	assert.equal(n.visual.url, 'https://seeing-theory.brown.edu/frequentist-inference/index.html');
	assert.match(n.visual.name, /^Seeing Theory/);
	assert.equal(n.reading, '**Wackerly 8.2**');
	assert.deepEqual(
		n.sections.map((s) => s.heading),
		['Formulas']
	);
	assert.match(n.problems, /Problem 1/);
	assert.equal(n.traps, '- t not Z');
	const v = findVideo(
		'**Video:** https://www.youtube.com/watch?v=abc — "Quick Sort" by CS50 (timestamp 0:00–8:00)'
	);
	assert.deepEqual([v.title, v.channel, v.timestamp], ['Quick Sort', 'CS50', '0:00–8:00']);
	assert.equal(findVideo('no links here'), null);
});

test('course nodes: keys, parents, outline has no note text', () => {
	const notes = {
		'05 Overview.md': '## Topic Summary\nIntervals.',
		'05 Pivots.md': '## What it solves\nP',
		'05 CIs for Means.md': NOTE
	};
	const { nodes, missing } = buildCourse('Stats 120B', { plan: STATS_PLAN, notes });
	assert.deepEqual(missing, []);
	assert.deepEqual(
		nodes.map((n) => n.node_key),
		[
			'stats-120b',
			'stats-120b/interval-estimation',
			'stats-120b/interval-estimation/pivots',
			'stats-120b/interval-estimation/cis-for-means'
		]
	);
	assert.equal(nodes[1].content.summary, 'Intervals.');
	assert.equal(nodes[3].parent_key, 'stats-120b/interval-estimation');
	const outline = buildCourse('Stats 120B', { plan: STATS_PLAN, notes }, { outline: true }).nodes;
	assert.ok(outline.every((n) => Object.keys(n.content).length === 0));
	const flat = buildCourse('CS 171', { plan: CS171_PLAN, notes: {} });
	assert.equal(flat.nodes[1].parent_key, 'cs-171');
	assert.equal(flat.missing.length, 2);
});

test('tree: path to root and radial layout', () => {
	const rows = [
		{ node_key: 'a', parent_key: null, title: 'A', position: 0 },
		{ node_key: 'a/x', parent_key: 'a', title: 'X', position: 0 },
		{ node_key: 'a/x/1', parent_key: 'a/x', title: '1', position: 0 },
		{ node_key: 'a/x/2', parent_key: 'a/x', title: '2', position: 1 },
		{ node_key: 'b', parent_key: null, title: 'B', position: 1 },
		{ node_key: 'b/y', parent_key: 'b', title: 'Y', position: 0 }
	];
	const { root, byKey } = buildTree(rows);
	assert.deepEqual(pathTo(byKey, 'a/x/2'), ['a/x/2', 'a/x', 'a', ROOT]);
	const pos = radialLayout(root, { rings: [0, 100, 200, 300] });
	assert.equal(pos.get(ROOT).r, 0);
	assert.equal(pos.get('a').r, 100);
	// leaves sit on the outer ring, even a shallow one
	assert.equal(pos.get('a/x/1').r, 300);
	assert.equal(pos.get('b/y').r, 300);
	// a parent sits between its first and last leaf
	const mid = (pos.get('a/x/1').angle + pos.get('a/x/2').angle) / 2;
	assert.ok(Math.abs(pos.get('a/x').angle - mid) < 1e-9);
	// leaves are spread round the circle, in order
	const angles = ['a/x/1', 'a/x/2', 'b/y'].map((k) => pos.get(k).angle);
	assert.ok(angles[0] < angles[1] && angles[1] < angles[2] && angles[2] < 2 * Math.PI);
	// a course at the centre: its own subtree lays out from depth 0
	const sub = radialLayout(byKey.get('a'), { rings: [0, 150, 330] });
	assert.equal(sub.get('a').r, 0);
	assert.equal(sub.get('a/x/1').r, 330);
});

test('markdown: escapes HTML and only links http(s)', () => {
	const html = renderMarkdown(
		'<script>alert(1)</script> **bold** [x](javascript:alert(1)) [ok](https://a.b/c)'
	);
	assert.ok(!html.includes('<script>'));
	assert.ok(html.includes('&lt;script&gt;'));
	assert.ok(html.includes('<strong>bold</strong>'));
	assert.ok(!html.includes('href="javascript'));
	assert.ok(html.includes('href="https://a.b/c"'));
	assert.match(renderMarkdown('- a\n- b'), /<ul>\n<li>a<\/li>\n<li>b<\/li>\n<\/ul>/);
	assert.match(renderMarkdown('$$\nx^2\n$$', (tex) => tex), /math-block">x\^2</);
	assert.match(renderMarkdown('```\n<b>\n```'), /<pre><code>&lt;b&gt;<\/code><\/pre>/);
	assert.match(renderMarkdown('| a | b |\n|---|---|\n| 1 | 2 |'), /<td>1<\/td><td>2<\/td>/);
	assert.match(
		renderMarkdown('see https://seeing-theory.brown.edu/x.'),
		/href="https:\/\/seeing-theory.brown.edu\/x"/
	);
});

test('video channel stays on its own line', () => {
	const v = findVideo(
		'## Intro resource\n**Video:** https://www.youtube.com/watch?v=x — "Big O" by Back To Back SWE\n'
	);
	assert.deepEqual([v.title, v.channel], ['Big O', 'Back To Back SWE']);
});
