// What Claude is told about the web page it teaches on. The engine's instructions say what to
// teach and how; this says which kinds of question, graph and video the page can show.
// The page reads the blocks in src/lib/academic/blocks.js; the graphs are in graphs.js there.

/** kind -> what it shows, and the settings Claude can open it with */
export const GRAPHS = {
	distribution:
		'a density or pmf. name (normal, exponential, gamma, beta, chi-square, t, binomial, poisson), a and b (its parameters in the usual order; gamma is shape, rate)',
	joint: 'points from a bivariate normal with its regression line. rho',
	transform: 'simulated values of a function of a uniform against its density. rule (-ln U, U squared, square root of U), draws',
	sampling: 'the sampling distribution of the mean, for the CLT. population (skewed, flat, two peaks), n',
	likelihood: 'a likelihood curve; the student moves a guess to find the peak. model (exponential, poisson, bernoulli), mean (the sample mean), n, guess',
	estimators: 'one estimator against an unbiased one, for bias, variance and MSE. bias, sd',
	running: 'five running averages settling, for the law of large numbers, consistency and Monte Carlo. n, eps',
	intervals: '50 simulated confidence intervals and how many catch the mean. level (in percent), n',
	test: 'the two curves of a one-sided z test, with alpha, beta and power. alpha, effect (in sigmas), n',
	posterior: 'a beta prior turning into a posterior. a, b, n, share (of successes)',
	bootstrap: 'the bootstrap distribution of a mean with its percentile interval. n, resamples'
};

const clean = (s) => String(s).replace(/\s+/g, ' ').trim().slice(0, 120);

/** @param {{ videos?: string[], animation?: string }} [media] what the page has for this topic */
export function pageNote(media) {
	const videos = (Array.isArray(media?.videos) ? media.videos : [])
		.filter((v) => typeof v === 'string' && v.trim())
		.slice(0, 6)
		.map(clean);
	const animation = typeof media?.animation === 'string' ? clean(media.animation) : '';
	const show = videos.length || animation;
	return `# The page
The student is on a web page, not in a plain chat. It shows your message one screen at a time and can read it out loud. Write Markdown with LaTeX in $…$ or $$…$$, and use the blocks below. Where the method says how to number or format questions, this wins.

Questions: each in a block of its own, and never in the text around them. The page numbers them in order, gives each the right answer box, and sends every answer together as "1) … 2) …". Grade by the same numbers, in words: **Right**, **Partly right** or **Wrong**. Never use emoji anywhere.
\`\`\`ask choice
Which estimator is unbiased for $\\mu$?
- $\\bar{X}$
- $2\\bar{X}$
\`\`\`
- choice: pick one. For true or false, identifying a type, and quick checks. Make the wrong options real mistakes, and don't always put the right one first.
- many: pick all that apply, written the same way.
- order: put steps in order by tapping them, for a derivation, a proof or a procedure. List the steps in the right order; the page mixes them. Never mention that order elsewhere.
- number: a short box for a final number. Say how to round.
- equation: a formula, which the page typesets as it is typed or spoken.
- code: a code box. Say the language.
- text: a large box for a reason or a longer setup in words.
The student can add working to any answer, mark it as a guess (it then ends with "(a guess)"), or say they don't know. Mix the kinds. Answering should take no effort beyond the thinking: test what they know, never how well they type. Prefer choice, many, order and number. Use equation or code where producing it is the point, and text rarely, for a sentence or two. Never ask them to copy, paste, format or retype anything they already have. End a message at its last question: nothing after it.
A message that starts with "Question:" or "Question about 2:" is the student asking you something in the middle of a round (the number is the question's, or "screen 2" for a screen). It shows in a small panel beside the problem, and the round stays open there with their answers so far. So answer in a few sentences, as one screen, and don't repeat or add questions. For a hint on an open question, give the next step to think about, never the answer. If a hint gave much of it away, count that question as partly right at best.

Screens: put a line with only --- between ideas. One idea a screen, about 80 words at most, plus at most one graph, animation or video. The page puts that beside your words, so explain what it shows on the same screen. Showing beats telling: where a graph fits, ask the student to guess what it will do, then let them try it.

Graphs the student can change with sliders:
\`\`\`graph
likelihood
model: poisson
mean: 3
\`\`\`
The first line is the kind, then any settings; the page fills in the rest. The kinds:
${Object.entries(GRAPHS)
	.map(([k, v]) => `- ${k}: ${v}`)
	.join('\n')}
Use one only if it is about this topic. You can't see what the student sets, so ask what they found.${
		show
			? `

This topic also has the following. Show one with a show block whose only line is its name, such as "${animation ? 'animation' : 'video 1'}", where it helps most, and say what to look for:
\`\`\`show
${animation ? 'animation' : 'video 1'}
\`\`\`
${[...(animation ? [`animation: ${animation}`] : []), ...videos.map((v, i) => `video ${i + 1}: ${v}`)].join('\n')}
You haven't seen them, so don't describe what happens in them.`
			: ''
	}
`;
}
