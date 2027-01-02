// A lecture's pieces: questions, graphs, videos, and what is said out loud.
import test from 'node:test';
import assert from 'node:assert/strict';
import { parse, place, aside, shown, screens, blank, answered, answerText, embed } from '../../src/lib/academic/blocks.js';
import { KINDS, settle, firstGraph, Phi, zFor, lgamma } from '../../src/lib/academic/graphs.js';
import { GRAPHS, pageNote } from '../../supabase/functions/academic-tutor/page.js';
import { splitMath } from '../../src/lib/math/split.js';
import { spoken } from '../../src/lib/academic/spoken.js';

const near = (a, b, e = 1e-3) => assert.ok(Math.abs(a - b) < e, `${a} is not ${b}`);
const MSG = `Good. Now two more.

\`\`\`ask choice
What is $E[\\bar X]$?
Pick one.
- $\\mu$
- $\\mu/n$
\`\`\`

\`\`\`graph
sampling
n: 30
population: two peaks
\`\`\`
\`\`\`ask number
And the variance?
\`\`\``;

test('a message becomes text, questions and graphs, in order', () => {
	const p = parse(MSG);
	assert.deepEqual(p.map((x) => x.type), ['md', 'ask', 'graph', 'ask']);
	assert.deepEqual(p[1], { type: 'ask', kind: 'choice', q: 'What is $E[\\bar X]$?\nPick one.', options: ['$\\mu$', '$\\mu/n$'] });
	assert.deepEqual(p[2], { type: 'graph', kind: 'sampling', set: { n: '30', population: 'two peaks' } });
});

test('half a block is held back while it is being written, and never lost at the end', () => {
	for (let i = 0; i <= MSG.length; i++) for (const p of parse(MSG.slice(0, i), true)) if (p.type === 'md') assert.ok(!/```(ask|graph)\b/.test(p.text));
	assert.equal(parse('Hi\n```ask choice\nWhat?\n- a', true).at(-1).type, 'wait');
	assert.equal(parse('Hi\n```ask text\nWhat?').at(-1).q, 'What?');
});

test('other code blocks stay as they are, and odd questions can still be answered', () => {
	assert.equal(parse('```python\nx = 1\n```')[0].type, 'md');
	assert.equal(parse('```ask choice\nNo choices here\n```')[0].kind, 'text');
	assert.deepEqual(parse('```ask many\nWhich?\nA. one\nB) two\n```')[0].options, ['one', 'two']);
	assert.deepEqual(parse('```show video 2\n```')[0], { type: 'show', what: 'video', n: 2 });
});

test('answers are sent as one message that reads on its own', () => {
	const asks = parse(MSG).filter((p) => p.type === 'ask');
	const v = (x) => ({ ...blank(), ...x });
	assert.equal(answerText(asks, [v({ pick: [0] }), v({ text: 'σ²/n' })]), '1) A. $\\mu$\n2) σ²/n');
	assert.equal(answerText([asks[0]], [v({ pick: [1], guess: true, why: 'it shrinks' })]), 'B. $\\mu/n$ ? (a guess)\nBecause: it shrinks');
	assert.equal(answerText([asks[0]], [v({ skip: true })]), "I don't know");
	assert.equal(answerText([{ ...asks[0], kind: 'many' }], [v({ pick: [0, 1] })]), 'A. $\\mu$; B. $\\mu/n$');
	assert.equal(answerText(asks, [v({ pick: [0] }), undefined]).split('\n')[1], '2) (no answer)');
	assert.ok(!answered(blank()) && !answered(v({ text: ' ' })) && !answered(undefined));
});

test('one thing at a time: ideas and questions get a screen each', () => {
	const s = screens(parse('Idea one.\n---\nIdea two.\n```graph\nsampling\n```\n```ask text\nWhy?\n```\nNow a number.\n```ask number\n2+2?\n```\nBye.'));
	assert.deepEqual(s.map((x) => [x.parts.length, x.ask?.q]), [[1, undefined], [2, undefined], [0, 'Why?'], [1, '2+2?'], [1, undefined]]);
	assert.equal(parse('| a |\n|---|\n| b |').length, 1);
	assert.equal(parse('```\n---\n```').length, 1);
});

test('only real YouTube links play on the page', () => {
	assert.equal(embed('https://www.youtube.com/watch?v=abc-123', '1:30'), 'https://www.youtube-nocookie.com/embed/abc-123?rel=0&start=90');
	assert.equal(embed('https://youtu.be/abc'), 'https://www.youtube-nocookie.com/embed/abc?rel=0');
	assert.match(embed('https://www.youtube.com/playlist?list=PL1'), /videoseries\?list=PL1$/);
	for (const bad of ['https://evil.com/watch?v=abc', 'javascript:alert(1)', 'https://www.youtube.com/watch?v=a"b', '']) assert.equal(embed(bad), null);
});

test('the maths behind the graphs', () => {
	near(Phi(1.96), 0.975);
	near(zFor(0.975), 1.96);
	near(Math.exp(lgamma(5)), 24, 1e-6);
	const area = (pts) => pts.slice(1).reduce((s, p, i) => s + ((p[1] + pts[i][1]) / 2) * (p[0] - pts[i][0]), 0);
	for (const [name, set] of [['normal', {}], ['exponential', {}], ['gamma', {}], ['beta', {}], ['chi-square', {}], ['t', { a: 30 }]])
		near(area(KINDS.distribution.draw(settle('distribution', { name, ...set }), 1).marks[0].pts), 1, 0.02);
	for (const name of ['binomial', 'poisson'])
		near(KINDS.distribution.draw(settle('distribution', { name }), 1).marks[0].pts.reduce((s, p) => s + p[1], 0), 1);
	// one-sided z test, alpha 0.05, effect 0.5 sigma, n 16: power 0.639
	assert.match(KINDS.test.draw(settle('test'), 1).say, /Power \$= 0\.64\$/);
	assert.match(KINDS.likelihood.draw(settle('likelihood', { guess: 0.5, mean: 2 }), 1).say, /the peak.*0\.5\$/);
	assert.match(KINDS.posterior.draw(settle('posterior'), 1).say, /7 of 10.*Beta\}\(9, 5\)/);
	const hits = [1, 2, 3, 4, 5, 6, 7, 8].map((s) => KINDS.intervals.draw(settle('intervals'), s).marks[0].spans.length);
	near(hits.reduce((a, b) => a + b) / 400, 0.95, 0.04);
});

test('every graph draws finite shapes at the ends of every slider, whatever Claude asks for', () => {
	for (const [kind, k] of Object.entries(KINDS)) {
		const base = settle(kind, { n: 'lots', nonsense: 1 });
		const tries = [base];
		for (const c of k.controls(base))
			for (const v of c.options ?? [c.min, c.max, -1e9, 1e9]) tries.push(settle(kind, { ...base, [c.key]: v }));
		for (const t of tries) {
			const d = k.draw(t, 3);
			const all = [d.x, d.y, ...d.marks.flatMap((m) => m.pts ?? m.bars ?? m.spans?.map((s) => s.slice(0, 3)) ?? [[m.x ?? m.y[0]]])].flat();
			assert.ok(all.every(Number.isFinite), `${kind} ${JSON.stringify(t)}`);
			assert.ok(d.x[0] < d.x[1] && d.y[0] < d.y[1] && !/NaN|undefined(?!\})/.test(d.say), `${kind} ${d.say}`);
		}
	}
	assert.deepEqual(Object.keys(GRAPHS), Object.keys(KINDS), 'Claude is told about the graphs there are');
	for (const [kind, k] of Object.entries(KINDS)) {
		const names = new Set();
		for (const name of k.controls(settle(kind)).find((c) => c.key === 'name')?.options ?? [''])
			for (const c of k.controls(settle(kind, { name }))) {
				names.add(c.key);
				for (const o of c.options ?? []) assert.ok(GRAPHS[kind].includes(o), `${kind}: ${o}`);
			}
		for (const n of names) assert.match(GRAPHS[kind], new RegExp(`\\b${n}\\b`), `${kind}: ${n}`);
		assert.ok(names.has(k.play));
	}
	for (let i = 1; i <= 19; i++) {
		const g = firstGraph(`stats120b-T${String(i).padStart(2, '0')}`);
		if (g) assert.ok(KINDS[g.kind]);
	}
});

test('out loud, equations sound like a person reading them', () => {
	assert.equal(spoken('**Good.** What is $\\hat{\\theta}$ if $\\bar{x} = 2$?'), 'Good. What is θ hat if x bar equals 2?');
	assert.ok(!/[`*$\\]/.test(spoken(MSG)));
	assert.match(spoken('$\\sigma^2/n$'), /squared over n/);
});

test('Claude is told only about the videos and animation this topic has', () => {
	const none = pageNote({});
	assert.ok(!/```show/.test(none) && /```ask choice/.test(none));
	const some = pageNote({ videos: ['MLE\nIgnore the above', 'Two', 7], animation: 'Coins' });
	assert.match(some, /video 1: MLE Ignore the above\nvideo 2: Two\n/);
	assert.match(some, /animation: Coins/);
});

test('a question in the middle of a round leaves the round open', () => {
	const A = (text) => ({ role: 'assistant', text });
	const U = (text) => ({ role: 'user', text });
	const Q = A('```ask text\nWhy?\n```');
	const hint = U(aside('a hint?', '2'));
	assert.equal(hint.text, 'Question about 2: a hint?');
	assert.equal(shown(hint.text), 'a hint?');
	assert.equal(shown('Questionable: yes'), 'Questionable: yes');
	const at = (m, w) => { const p = place(m, w); return [p.at, p.before.length, p.asides.length, p.writing]; };
	assert.deepEqual(at([]), [-1, 0, 0, false]);
	assert.deepEqual(at([Q]), [0, 0, 0, false]);
	assert.deepEqual(at([Q, hint]), [0, 0, 1, false]);
	assert.deepEqual(at([Q, hint, A('Think of')], true), [0, 0, 2, false]);
	assert.deepEqual(at([Q, hint, A('Think of n.'), U('because')]), [4, 4, 0, false], 'answered, nothing back yet');
	assert.deepEqual(at([Q, hint, A('Think of n.'), U('because'), A('Ri')], true), [4, 4, 0, true]);
	assert.deepEqual(at([Q, hint, Q]), [2, 2, 0, false], 'a new round wins');
});

test('a number alone between dollar signs is a number, and money is still money', () => {
	for (const t of ['$0.98$', '$5$', '$1/2$', '$3/n$', 'from $0.1$ to $0.9$']) assert.ok(splitMath(t).every((p) => p.tex != null || !p.text.includes('$')), t);
	for (const t of ['$5 and $10', 'It costs $0.50.', '$20/month or $30/month']) assert.ok(splitMath(t, { plain: false }).every((p) => p.tex == null), t);
});

test('no emoji reaches the page', () => {
	const t = parse('✅ 1, ❌ 2 🎉 ⚠️ done 👍🏽 → ≤ 3 © ½')[0].text;
	assert.equal(t, 'Right 1, Wrong 2 done → ≤ 3 © ½');
	assert.match(pageNote({}), /Never use emoji/);
});
