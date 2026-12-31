// Equations: finding them in text (LaTeX and plain symbols), leaving everything else alone,
// and the house rule that data text on a page goes through RichText.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readdirSync, readFileSync } from 'node:fs';
import katex from 'katex';
import { splitMath, hasMath } from '../../src/lib/math/split.js';
import { makeTypeset } from '../../src/lib/math/render.js';
import { enableMath } from '../../src/lib/math/canvas.js';
import { mathToText } from '../../src/lib/math/text.js';
import { renderMarkdown } from '../../src/lib/study/tree/markdown.js';
import stats from '../../src/lib/study/packs/stats120b.js';

const typeset = makeTypeset(katex);
const squash = (s) => s.replace(/\s+/g, '');
/** the LaTeX found in a text, spaces removed */
const tex = (s) =>
	splitMath(s)
		.filter((p) => p.tex != null)
		.map((p) => squash(p.tex));
const same = (s, ...want) => assert.deepEqual(tex(s), want.map(squash), s);

test('LaTeX between any of the usual delimiters', () => {
	same('the mean $\\bar{x}$ and \\(\\sigma^2\\)', '\\bar{x}', '\\sigma^2');
	same('$$\\frac{1}{n}$$', '\\frac{1}{n}');
	same('\\[a+b\\]', 'a+b');
	same('\\begin{cases}1\\\\0\\end{cases}', '\\begin{cases}1\\\\0\\end{cases}');
	same('no dollar signs: \\frac{a}{b}', '\\frac{a}{b}');
	assert.equal(splitMath('$$x$$')[0].display, true);
	assert.equal(splitMath('$x$')[0].display, false);
});

test('money, code names, units and prose are not equations', () => {
	for (const s of [
		'Lunch was $5 and dinner $10.',
		'$20/month and $30/month',
		'mean $120 and SD $30. Over $12,500?',
		'a price of \\$5',
		'5 × 800m @ 3:20/km, zone 2 under 145 bpm, about ~5%',
		'VO₂ max 52, 40 km², CO₂',
		'T04 Quicksort, run_after_x, PRACTICE_BANK, C:\\users\\me',
		'x-axis, t-test, and/or, 3/4, 10-12 reps, Q3 2026',
		'Plan A (backup), vitamin C, I am a bit late',
		'https://a.com/p?v=x=1&n=5 or a@b.com -> done'
	])
		assert.equal(hasMath(s), false, s);
	assert.deepEqual(splitMath('a price of \\$5'), [{ text: 'a price of $5' }]);
});

test('equations typed as plain symbols', () => {
	same('Use SE = σ/√n here.', '\\text{SE}=\\frac{\\sigma}{\\sqrt{n}}');
	same('Z = (X̄-μ)/(σ/√n).', 'Z=\\frac{\\bar{X}-\\mu}{\\sigma/\\sqrt{n}}');
	same('P(|θ̂-θ|>ε)', 'P(\\lvert\\hat{\\theta}-\\theta\\rvert>\\varepsilon)');
	same('P(A|B)', 'P(A\\midB)');
	same('Σᵢ₌₁ⁿ i = n(n+1)/2', '\\sum_{i=1}^{n}i=\\frac{n(n+1)}{2}');
	same('X₁, …, Xₙ are iid', 'X_{1},\\ldots,X_{n}');
	same('T(n) = 2T(n/2) + n log n', 'T(n)=2T\\left(\\frac{n}{2}\\right)+n\\logn');
	same('z* = 1.96 and T*₁', 'z^{*}=1.96', 'T_{1}^{*}');
	same('χ²_{α/2,n-1}', '\\chi_{\\alpha/2,n-1}^{2}');
	same('= 12 / √36 = 2', '=\\frac{12}{\\sqrt{36}}=2');
});

test('fractions keep their meaning', () => {
	// the sum stays outside, and what follows a finished denominator is not pulled into it
	same('σ² = Σ(xᵢ-x̄)²/n', '\\sigma^{2}=\\sum\\frac{(x_{i}-\\bar{x})^{2}}{n}');
	same('-n/2 log σ²', '-\\frac{n}{2}\\log\\sigma^{2}');
	same('1/(2σ²)Σxᵢ', '\\frac{1}{2\\sigma^{2}}\\sumx_{i}');
	same('∫_0^θ x/θⁿ dx', '\\int_{0}^{\\theta}\\frac{x}{\\theta^{n}}dx');
	same('(x-μ)²/2σ²', '\\frac{(x-\\mu)^{2}}{2\\sigma^{2}}');
});

test('every text in the starter pack typesets, with no symbols left behind', () => {
	const texts = [];
	const walk = (v) =>
		typeof v === 'string'
			? texts.push(v)
			: v && typeof v === 'object' && Object.values(v).forEach(walk);
	stats.items.forEach((i) => walk(i.activity));
	for (const gens of Object.values(stats.generators)) for (const g of gens) walk(g(() => 0.4));
	for (const s of texts)
		for (const p of splitMath(s)) {
			if (p.tex == null) assert.doesNotMatch(p.text, /[α-ωΣΠ√²₀₁ᵢₙ\u0302\u0304]/, s);
			else assert.doesNotMatch(typeset(p.tex, p.display, p.src), /math-src/, s);
		}
});

test('markdown: equations survive bold, tables, lists and fences', () => {
	const md = (s) => renderMarkdown(s, (t, d) => `<m${d ? ' d' : ''}>${squash(t)}</m>`);
	assert.match(md('**θ̂ = X̄**'), /<strong><m>.*<\/m><\/strong>/);
	assert.match(md('$a*b*c$ and *so*'), /<m>a\*b\*c<\/m> and <em>so<\/em>/);
	assert.match(md('$$\na < b\n$$'), /<div class="math-block"><m d>a<b<\/m><\/div>/);
	assert.match(md('$$a$$ for all n\n\nnext'), /<p><m d>a<\/m> for all n<\/p>\n<p>next/);
	assert.match(
		md('| a | b |\n|---|---|\n| $|x|$ | λ |'),
		/<td><m>\|x\|<\/m><\/td><td><m>\\lambda<\/m><\/td>/
	);
	assert.match(md('```math\nx^2\n```'), /<m d>x\^2<\/m>/);
	assert.match(md('`σ = 1` and ```'), /<code>σ = 1<\/code>/);
	assert.match(md('[video](https://x.com/w?v=a=1)'), /href="https:\/\/x\.com\/w\?v=a=1"/);
});

test('bad LaTeX and markup show as text, never as HTML', () => {
	assert.match(typeset('\\frac{', false, '$\\frac{$'), /<span class="math-src">\$\\frac\{\$/);
	const html = renderMarkdown('$\\nope{<img src=x onerror=1>}$ <b>', typeset);
	assert.doesNotMatch(html, /<img|<b>/);
	assert.doesNotMatch(typeset('\\href{javascript:alert(1)}{x}'), /href=/);
});

test('canvas labels get readable text instead of LaTeX source', () => {
	assert.equal(mathToText('SE is $\\frac{\\sigma}{\\sqrt{n}}$'), 'SE is σ/√n');
	assert.equal(mathToText('$\\hat{\\theta}_1 \\leq x^2$'), 'θ̂₁ ≤ x²');
});

// The rule itself. A new page that prints data text as a bare {…} fails here.
test('data text on a page goes through RichText', () => {
	const bare =
		/>[^<>{}]*\{(?!#|\/|:|@)[^{}]*(?<!\be)\.(title|detail|fit|role|cpt_note|body|text|prompt|explanation|description|summary|notes?|answer|message|example)\s*(\|\|[^{}]*|\?\?[^{}]*)?\}/;
	// not data: fixed labels written in this repo
	const fixed = /currentStatus\.text|now\.form\.text|s\.text/;
	const files = readdirSync('src', { recursive: true }).filter((f) => f.endsWith('.svelte'));
	const found = [];
	for (const f of files) {
		const page = readFileSync(`src/${f}`, 'utf8').replace(/<(script|style)[\s\S]*?<\/\1>/g, '');
		for (const line of page.split('\n'))
			if (bare.test(line) && !fixed.test(line) && !/<title>|<text/.test(line))
				found.push(`${f}: ${line.trim()}`);
	}
	assert.deepEqual(found, [], 'show these with <RichText text={…} />');
});

test('table cells and escaped stars', () => {
	const md = (s) => renderMarkdown(s, (t) => `<m>${squash(t)}</m>`);
	assert.match(
		md('| Mean | Var |\n|---|---|\n| np | r/p |'),
		/<td><m>np<\/m><\/td><td><m>\\frac\{r\}\{p\}<\/m><\/td>/
	);
	assert.match(md('| Node | Cost |\n|---|---|\n| A | none |'), /<td>A<\/td><td>none<\/td>/);
	assert.match(
		md('Let **exponent c\\* = log_b(a)**.'),
		/<strong>exponent <m>c\^\{\*\}=\\log_\{b\}\(a\)<\/m><\/strong>/
	);
	assert.equal(md('5 \\* 3 is \\*not\\* bold'), '<p>5 * 3 is *not* bold</p>');
	same('T(n) = aT(n/b) + f(n)', 'T(n)=aT\\left(\\frac{n}{b}\\right)+f(n)');
});

test('labels drawn on a canvas', () => {
	const label = (s, slash) =>
		splitMath(s, { slash })
			.filter((p) => p.tex != null)
			.map((p) => squash(p.tex));
	// small labels keep a fraction on one line
	assert.deepEqual(label('SE = σ/√n', true), ['\\text{SE}=\\sigma/\\sqrt{n}']);
	assert.match(label('SE = σ/√n', false)[0], /\\frac/);
	same('density e⁻ʸ', 'e^{-y}');
	same('1/(nI) shrinks', '\\frac{1}{nI}');
	same('1 + 2 + ... + n = n(n+1)/2', '1+2+\\ldots+n=\\frac{n(n+1)}{2}');
	same('± 2 standard errors');
	assert.equal(label('p ± z·SE', true).length, 1);
	// without a page to measure in, the context is left alone
	const g = { fillText() {} };
	assert.equal(enableMath(g).fillText, g.fillText);
	assert.equal(g.fillText.math, undefined);
});
