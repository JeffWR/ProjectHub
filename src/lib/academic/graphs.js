// The interactive graphs a lecture can show. Each kind has its sliders and a function from
// their values to shapes; Graph.svelte draws the shapes. Anything random says "simulated".
// Claude picks a kind and sets its values (supabase/functions/academic-tutor/page.js lists them).
// Pure, so the numbers are tested.

// ── the maths ────────────────────────────────────────────────────────────────
const LG = [76.18009172947146, -86.50532032941677, 24.01409824083091, -1.231739572450155, 0.1208650973866179e-2, -0.5395239384953e-5];
export function lgamma(x) {
	let y = x;
	const t = x + 5.5 - (x + 0.5) * Math.log(x + 5.5);
	const s = LG.reduce((a, c) => a + c / ++y, 1.000000000190015);
	return -t + Math.log((2.5066282746310005 * s) / x);
}
const phi = (x, m = 0, s = 1) => Math.exp(-0.5 * ((x - m) / s) ** 2) / (s * Math.sqrt(2 * Math.PI));
/** P(Z < z), good to seven places. */
export function Phi(z) {
	const t = 1 / (1 + 0.2316419 * Math.abs(z));
	const p = phi(z) * t * (0.31938153 + t * (-0.356563782 + t * (1.781477937 + t * (-1.821255978 + t * 1.330274429))));
	return z > 0 ? 1 - p : p;
}
export function zFor(p) {
	let [a, b] = [-9, 9];
	for (let i = 0; i < 60; i++) {
		const m = (a + b) / 2;
		if (Phi(m) < p) a = m;
		else b = m;
	}
	return (a + b) / 2;
}
const gammaPdf = (x, a, r) =>
	x < 0 ? 0 : x === 0 ? (a < 1 ? Infinity : a === 1 ? r : 0) : Math.exp(a * Math.log(r) + (a - 1) * Math.log(x) - r * x - lgamma(a));
const betaPdf = (x, a, b) =>
	x <= 0 || x >= 1 ? 0 : Math.exp(lgamma(a + b) - lgamma(a) - lgamma(b) + (a - 1) * Math.log(x) + (b - 1) * Math.log(1 - x));
const tPdf = (x, v) =>
	Math.exp(lgamma((v + 1) / 2) - lgamma(v / 2)) / Math.sqrt(v * Math.PI) / (1 + (x * x) / v) ** ((v + 1) / 2);
const logC = (n, k) => lgamma(n + 1) - lgamma(k + 1) - lgamma(n - k + 1);

/** Same seed, same draws, so a picture doesn't change while a slider that isn't its own moves. */
export function random(seed) {
	let a = (seed * 2654435761) >>> 0;
	return () => {
		a = (a + 0x6d2b79f5) | 0;
		let t = Math.imul(a ^ (a >>> 15), 1 | a);
		t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
		return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
	};
}
const normal = (r) => Math.sqrt(-2 * Math.log(1 - r())) * Math.cos(2 * Math.PI * r());
const mean = (a) => a.reduce((s, x) => s + x, 0) / a.length;
const times = (n, f) => Array.from({ length: n }, (_, i) => f(i));

// ── shapes ───────────────────────────────────────────────────────────────────
const curve = (f, [a, b], n = 160) => times(n + 1, (i) => a + ((b - a) * i) / n).map((x) => [x, f(x)]);
function histogram(values, [a, b], n = 30) {
	const w = (b - a) / n;
	const c = Array(n).fill(0);
	for (const v of values) {
		const i = Math.floor((v - a) / w);
		if (i >= 0 && i < n) c[i]++;
	}
	return c.map((k, i) => [a + i * w, a + (i + 1) * w, k / (values.length * w)]);
}
const top = (...sets) => Math.max(...sets.flat().map((p) => p.at(-1)).filter(Number.isFinite)) * 1.12 || 1;
const f2 = (x) => String(+x.toFixed(2));
const f3 = (x) => String(+x.toFixed(3));
const S = (key, label, min, max, step, value) => ({ key, label, min, max, step, value });

const DIST = {
	normal: { p: ['$\\mu$', '$\\sigma$'], x: (a, b) => [-8, 8], f: phi, m: (a, b) => a, v: (a, b) => b * b, from: [0, 1], lo: [-4, 0.4], hi: [4, 3] },
	exponential: { p: ['rate $\\lambda$'], x: (r) => [0, 8], f: (x, r) => gammaPdf(x, 1, r), m: (r) => 1 / r, v: (r) => 1 / r ** 2, from: [1], lo: [0.2], hi: [3] },
	gamma: { p: ['shape $\\alpha$', 'rate $\\lambda$'], x: () => [0, 16], f: gammaPdf, m: (a, r) => a / r, v: (a, r) => a / r ** 2, from: [3, 1], lo: [0.5, 0.3], hi: [10, 3] },
	beta: { p: ['$\\alpha$', '$\\beta$'], x: () => [0, 1], f: betaPdf, m: (a, b) => a / (a + b), v: (a, b) => (a * b) / ((a + b) ** 2 * (a + b + 1)), from: [2, 5], lo: [1, 1], hi: [20, 20] },
	'chi-square': { p: ['degrees of freedom'], x: () => [0, 30], f: (x, k) => gammaPdf(x, k / 2, 0.5), m: (k) => k, v: (k) => 2 * k, from: [5], lo: [1], hi: [20], whole: true },
	t: { p: ['degrees of freedom'], x: () => [-5, 5], f: tPdf, m: (k) => (k > 1 ? 0 : NaN), v: (k) => (k > 2 ? k / (k - 2) : Infinity), from: [3], lo: [1], hi: [40], whole: true },
	binomial: { p: ['$n$', '$p$'], x: () => [0, 30], f: (k, n, p) => (k > n ? 0 : Math.exp(logC(n, k) + k * Math.log(p) + (n - k) * Math.log(1 - p))), m: (n, p) => n * p, v: (n, p) => n * p * (1 - p), from: [10, 0.4], lo: [1, 0.05], hi: [30, 0.95], discrete: true },
	poisson: { p: ['rate $\\lambda$'], x: () => [0, 25], f: (k, l) => Math.exp(k * Math.log(l) - l - lgamma(k + 1)), m: (l) => l, v: (l) => l, from: [4], lo: [0.5], hi: [15], discrete: true }
};
const WHOLE = { binomial: [true, false] };

const POP = {
	skewed: { draw: (r) => -Math.log(1 - r()), m: 1, s: 1, x: [0, 4] },
	flat: { draw: (r) => 4 * r(), m: 2, s: 4 / Math.sqrt(12), x: [0, 4] },
	'two peaks': { draw: (r) => (r() < 0.5 ? 0.8 : 3.2) + 0.3 * normal(r), m: 2, s: Math.sqrt(1.44 + 0.09), x: [0, 4] }
};
const MODELS = {
	exponential: { ll: (t, n, x) => n * Math.log(t) - t * n * x, mle: (x) => 1 / x, x: [0.05, 3], stat: [0.4, 4, 0.1, 1], name: '\\lambda', see: '1/\\bar{x}' },
	poisson: { ll: (t, n, x) => n * x * Math.log(t) - n * t, mle: (x) => x, x: [0.2, 9], stat: [0.5, 8, 0.1, 3], name: '\\lambda', see: '\\bar{x}' },
	bernoulli: { ll: (t, n, x) => n * (x * Math.log(t) + (1 - x) * Math.log(1 - t)), mle: (x) => x, x: [0.01, 0.99], stat: [0.1, 0.9, 0.05, 0.3], name: 'p', see: '\\bar{x}' }
};
const TRANSFORM = {
	'-ln U': { g: (u) => -Math.log(u), f: (y) => (y < 0 ? 0 : Math.exp(-y)), x: [0, 5], tex: 'Y = -\\ln U', d: 'f_Y(y) = e^{-y}' },
	'U squared': { g: (u) => u * u, f: (y) => (y <= 0 || y > 1 ? 0 : 1 / (2 * Math.sqrt(y))), x: [0, 1], tex: 'Y = U^2', d: 'f_Y(y) = \\frac{1}{2\\sqrt{y}}' },
	'square root of U': { g: Math.sqrt, f: (y) => (y < 0 || y > 1 ? 0 : 2 * y), x: [0, 1], tex: 'Y = \\sqrt{U}', d: 'f_Y(y) = 2y' }
};

// ── the kinds ────────────────────────────────────────────────────────────────
// controls(values) -> sliders and choices. draw(values, seed) -> { x, y, marks, say }
// marks: line | area | bars | sticks | dots | spans, each with a series (1 or 2) and a name;
// ref: a dashed vertical line. `play` is the slider the play button moves. `say` is one sentence, with its maths in LaTeX.
export const KINDS = {
	distribution: {
		title: 'Shape of a distribution',
		play: 'a',
		controls: ({ name = 'normal' }) => {
			const d = DIST[name] ?? DIST.normal;
			return [
				{ key: 'name', label: 'Distribution', options: Object.keys(DIST) },
				...d.p.map((label, i) => {
					const whole = d.whole || WHOLE[name]?.[i];
					return S('ab'[i], label, d.lo[i], d.hi[i], whole ? 1 : 0.05, d.from[i]);
				})
			];
		},
		draw: ({ name, a, b }) => {
			const d = DIST[name];
			const x = d.x(a, b);
			const m = d.m(a, b);
			const v = d.v(a, b);
			const pts = d.discrete
				? times(x[1] + 1, (k) => [k, d.f(k, a, b)])
				: curve((t) => d.f(t, a, b), x).filter((p) => Number.isFinite(p[1]));
			const marks = [{ type: d.discrete ? 'sticks' : 'area', s: 1, name, pts }];
			if (name === 't') marks.push({ type: 'line', s: 2, name: 'standard normal', pts: curve((t) => phi(t), x) });
			if (Number.isFinite(m)) marks.push({ type: 'ref', x: m, name: 'mean' });
			return {
				x, y: [0, Math.min(top(pts), name === 'chi-square' || name === 'gamma' ? 1 : 12)], marks,
				say: `Mean $${Number.isFinite(m) ? f2(m) : '\\text{undefined}'}$, variance $${Number.isFinite(v) ? f2(v) : '\\infty'}$.`
			};
		}
	},
	joint: {
		title: 'Two variables together',
		play: 'rho',
		controls: () => [S('rho', 'correlation $\\rho$', -0.95, 0.95, 0.05, 0.6)],
		random: 'New points',
		draw: ({ rho }, seed) => {
			const r = random(seed);
			const pts = times(220, () => {
				const x = normal(r);
				return [x, rho * x + Math.sqrt(1 - rho * rho) * normal(r)];
			});
			return {
				x: [-3.5, 3.5], y: [-3.5, 3.5],
				marks: [
					{ type: 'dots', s: 1, name: 'simulated $(X, Y)$', pts },
					{ type: 'line', s: 2, name: '$E[Y \\mid X = x]$', pts: [[-3.5, -3.5 * rho], [3.5, 3.5 * rho]] }
				],
				say: `$E[Y \\mid X=x] = ${f2(rho)}x$ and $\\operatorname{Var}(Y \\mid X) = 1 - \\rho^2 = ${f2(1 - rho * rho)}$.`
			};
		}
	},
	transform: {
		title: 'A function of a random variable',
		play: 'draws',
		controls: () => [{ key: 'rule', label: 'Rule, with $U$ uniform on $(0,1)$', options: Object.keys(TRANSFORM) }, S('draws', 'draws', 50, 3000, 50, 400)],
		random: 'Draw again',
		draw: ({ rule, draws }, seed) => {
			const t = TRANSFORM[rule];
			const r = random(seed);
			const bars = histogram(times(draws, () => t.g(1 - r())), t.x, 25);
			return {
				x: t.x, y: [0, Math.min(3.5, Math.max(1.15, top(bars)))],
				marks: [{ type: 'bars', s: 1, name: 'simulated $Y$', bars }, { type: 'line', s: 2, name: 'its density', pts: curve(t.f, t.x).filter((p) => p[1] > 0) }],
				say: `$${t.tex}$ has density $${t.d}$.`
			};
		}
	},
	sampling: {
		title: 'Where the sample mean lands',
		play: 'n',
		controls: () => [{ key: 'population', label: 'Population', options: Object.keys(POP) }, S('n', 'sample size $n$', 1, 60, 1, 5)],
		random: 'Draw 1,000 samples',
		draw: ({ population, n }, seed) => {
			const p = POP[population];
			const r = random(seed);
			const bars = histogram(times(1000, () => mean(times(n, () => p.draw(r)))), p.x, 40);
			const se = p.s / Math.sqrt(n);
			const pts = curve((x) => phi(x, p.m, se), p.x);
			return {
				x: p.x, y: [0, top(bars, pts)],
				marks: [{ type: 'bars', s: 1, name: 'simulated $\\bar{X}$', bars }, { type: 'line', s: 2, name: 'normal curve', pts }, { type: 'ref', x: p.m, name: '$\\mu$' }],
				say: `The spread of $\\bar{X}$ is $\\sigma/\\sqrt{n} = ${f3(se)}$.`
			};
		}
	},
	likelihood: {
		title: 'Find the peak of the likelihood',
		play: 'guess',
		controls: ({ model = 'exponential' }) => {
			const m = MODELS[model] ?? MODELS.exponential;
			return [
				{ key: 'model', label: 'Model', options: Object.keys(MODELS) },
				S('guess', `your guess for $${m.name}$`, ...[m.x[0], m.x[1]].map((v) => +v.toFixed(2)), 0.01, +((m.x[0] + m.x[1]) * 0.7).toFixed(2)),
				S('mean', 'sample mean $\\bar{x}$', ...m.stat),
				S('n', 'sample size $n$', 1, 50, 1, 10)
			];
		},
		draw: ({ model, guess, mean: xbar, n }) => {
			const m = MODELS[model];
			const best = Math.min(m.x[1], Math.max(m.x[0], m.mle(xbar)));
			const peak = m.ll(best, n, xbar);
			const rel = (t) => Math.exp(m.ll(t, n, xbar) - peak);
			const at = rel(guess);
			return {
				x: m.x, y: [0, 1.12],
				marks: [
					{ type: 'area', s: 1, name: 'likelihood, compared with its highest', pts: curve(rel, m.x, 300) },
					{ type: 'dots', s: 2, big: true, name: 'your guess', pts: [[guess, at]] }
				],
				say:
					at > 0.9995
						? `That's the peak: $\\hat{${m.name}} = ${m.see} = ${f2(best)}$.`
						: `At $${m.name} = ${f2(guess)}$ the data are ${f2(at * 100)}% as likely as at the peak.`
			};
		}
	},
	estimators: {
		title: 'Bias and spread of an estimator',
		play: 'bias',
		controls: () => [S('bias', 'bias', -2, 2, 0.1, 0.8), S('sd', 'standard deviation', 0.3, 2, 0.1, 0.6)],
		draw: ({ bias, sd }) => {
			const x = [-6, 6];
			const a = curve((t) => phi(t, bias, sd), x);
			const b = curve((t) => phi(t, 0, 1), x);
			const mse = bias * bias + sd * sd;
			return {
				x, y: [0, top(a, b)],
				marks: [{ type: 'area', s: 1, name: 'your estimator', pts: a }, { type: 'line', s: 2, name: 'unbiased, sd 1', pts: b }, { type: 'ref', x: 0, name: 'true $\\theta$' }],
				say: `MSE $= \\text{bias}^2 + \\text{variance} = ${f2(bias * bias)} + ${f2(sd * sd)} = ${f2(mse)}$, against $1$ for the unbiased one.`
			};
		}
	},
	running: {
		title: 'Averages settling down',
		play: 'n',
		controls: () => [S('n', 'draws so far $n$', 10, 2000, 10, 200), S('eps', 'distance $\\varepsilon$', 0.02, 0.3, 0.02, 0.1)],
		random: 'Run again',
		draw: ({ n, eps }, seed) => {
			const r = random(seed);
			const run = () => {
				let s = 0;
				return times(n, (i) => [i + 1, (s += r()) / (i + 1)]).filter((_, i) => i % Math.ceil(n / 300) === 0 || i === n - 1);
			};
			const paths = times(5, run);
			const close = paths.filter((p) => Math.abs(p.at(-1)[1] - 0.5) < eps).length;
			return {
				x: [1, n], y: [0, 1],
				marks: [
					...paths.map((pts) => ({ type: 'line', s: 1, thin: true, name: 'five simulated averages', pts })),
					{ type: 'band', s: 2, name: '$\\mu \\pm \\varepsilon$', y: [0.5 - eps, 0.5 + eps] }
				],
				say: `After ${n} draws, ${close} of the 5 averages are within $${f2(eps)}$ of $\\mu = 0.5$.`
			};
		}
	},
	intervals: {
		title: 'Fifty confidence intervals',
		play: 'level',
		controls: () => [S('level', 'confidence level (%)', 50, 99, 1, 95), S('n', 'sample size $n$', 4, 100, 1, 16)],
		random: 'Draw 50 new samples',
		draw: ({ level, n }, seed) => {
			const r = random(seed);
			const half = zFor(0.5 + level / 200) / Math.sqrt(n);
			const spans = times(50, (i) => {
				const m = normal(r) / Math.sqrt(n);
				return [m - half, m + half, 50 - i, Math.abs(m) <= half];
			});
			const hit = spans.filter((s) => s[3]).length;
			return {
				x: [-1.6, 1.6], y: [0, 51], plain: true,
				marks: [
					{ type: 'spans', s: 1, name: 'catches $\\mu$ (simulated)', spans: spans.filter((s) => s[3]) },
					{ type: 'spans', s: 2, name: 'misses', spans: spans.filter((s) => !s[3]) },
					{ type: 'ref', x: 0, name: '$\\mu$' }
				],
				say: `${hit} of 50 catch $\\mu$. Each interval is $${f2(2 * half)}$ wide.`
			};
		}
	},
	test: {
		title: 'Errors and power of a test',
		play: 'n',
		controls: () => [S('alpha', 'level $\\alpha$', 0.01, 0.2, 0.01, 0.05), S('effect', 'true effect $\\mu_1$, in $\\sigma$', 0, 1.5, 0.05, 0.5), S('n', 'sample size $n$', 1, 60, 1, 16)],
		draw: ({ alpha, effect, n }) => {
			const shift = effect * Math.sqrt(n);
			const cut = zFor(1 - alpha);
			const power = 1 - Phi(cut - shift);
			const x = [-4, 9];
			const h1 = (t) => phi(t, shift);
			return {
				x, y: [0, 0.46],
				marks: [
					{ type: 'line', s: 1, name: 'if $H_0$ is true', pts: curve(phi, x) },
					{ type: 'area', s: 1, quiet: true, pts: curve(phi, [cut, x[1]]) },
					{ type: 'line', s: 2, name: 'if $H_1$ is true', pts: curve(h1, x) },
					{ type: 'area', s: 2, quiet: true, pts: curve(h1, [cut, x[1]]) },
					{ type: 'ref', x: cut, name: 'reject beyond' }
				],
				say: `Reject when $z > ${f2(cut)}$. Power $= ${f2(power)}$, and a type II error has chance $\\beta = ${f2(1 - power)}$.`
			};
		}
	},
	posterior: {
		title: 'From prior to posterior',
		play: 'n',
		controls: () => [S('a', 'prior $\\alpha$', 1, 20, 1, 2), S('b', 'prior $\\beta$', 1, 20, 1, 2), S('n', 'trials $n$', 0, 50, 1, 10), S('share', 'share of successes', 0, 1, 0.05, 0.7)],
		draw: ({ a, b, n, share }) => {
			const k = Math.round(n * share);
			const x = [0, 1];
			const prior = curve((t) => (a === 1 && b === 1 ? 1 : betaPdf(t, a, b)), x);
			const post = curve((t) => (a + k === 1 && b + n - k === 1 ? 1 : betaPdf(t, a + k, b + n - k)), x);
			return {
				x, y: [0, top(prior, post)],
				marks: [{ type: 'area', s: 1, name: 'posterior', pts: post }, { type: 'line', s: 2, name: 'prior', pts: prior }],
				say: `${k} of ${n} successes: $\\text{Beta}(${a}, ${b})$ becomes $\\text{Beta}(${a + k}, ${b + n - k})$, with mean $${f3((a + k) / (a + b + n))}$.`
			};
		}
	},
	bootstrap: {
		title: 'Resampling your one sample',
		play: 'resamples',
		controls: () => [S('n', 'sample size $n$', 5, 60, 1, 20), S('resamples', 'resamples $B$', 50, 3000, 50, 1000)],
		random: 'New sample',
		draw: ({ n, resamples }, seed) => {
			const r = random(seed);
			const data = times(n, () => -Math.log(1 - r()));
			const means = times(resamples, () => mean(times(n, () => data[Math.floor(r() * n)]))).sort((a, b) => a - b);
			const at = (q) => means[Math.min(resamples - 1, Math.floor(q * resamples))];
			const x = [0, 2.5];
			const bars = histogram(means, x, 50);
			return {
				x, y: [0, top(bars)],
				marks: [{ type: 'bars', s: 1, name: 'simulated $\\bar{x}^*$', bars }, { type: 'ref', x: at(0.025), name: '2.5%' }, { type: 'ref', x: at(0.975), name: '97.5%' }],
				say: `Sample mean $${f2(mean(data))}$, and a 95% percentile interval of $(${f2(at(0.025))}, ${f2(at(0.975))})$.`
			};
		}
	}
};

/** Every control of a kind with a usable value: what was asked for if it fits, else the default. */
export function settle(kind, want = {}) {
	const out = {};
	// choices first, since they decide which sliders there are
	for (const pass of [0, 1])
		for (const c of KINDS[kind].controls(out)) {
			if (c.options) {
				const w = String(want[c.key] ?? out[c.key] ?? '').toLowerCase();
				out[c.key] = c.options.find((o) => o.toLowerCase() === w) ?? c.options[0];
			} else if (pass) {
				const v = Number(want[c.key]);
				out[c.key] =
					want[c.key] !== '' && Number.isFinite(v)
						? +(c.min + Math.round((Math.min(c.max, Math.max(c.min, v)) - c.min) / c.step) * c.step).toFixed(4)
						: c.value;
			}
		}
	return out;
}

/** The graph to open a topic with. Topics left out have none that fits. */
const FIRST = {
	'stats120b-T01': { kind: 'distribution', name: 'gamma' },
	'stats120b-T02': { kind: 'joint' },
	'stats120b-T03': { kind: 'transform' },
	'stats120b-T04': { kind: 'distribution', name: 't' },
	'stats120b-T05': { kind: 'sampling' },
	'stats120b-T06': { kind: 'estimators' },
	'stats120b-T07': { kind: 'running' },
	'stats120b-T08': { kind: 'distribution', name: 'gamma' },
	'stats120b-T09': { kind: 'likelihood' },
	'stats120b-T10': { kind: 'likelihood', n: 30 },
	'stats120b-T12': { kind: 'intervals' },
	'stats120b-T13': { kind: 'intervals' },
	'stats120b-T14': { kind: 'test' },
	'stats120b-T15': { kind: 'test', effect: 0 },
	'stats120b-T16': { kind: 'test' },
	'stats120b-T17': { kind: 'posterior' },
	'stats120b-T18': { kind: 'running' },
	'stats120b-T19': { kind: 'bootstrap' }
};
export const firstGraph = (topicId) => FIRST[topicId] ?? null;
