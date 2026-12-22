// Sample content pack: UCI STATS 120B (Introduction to Probability and Statistics II),
// Winter 2027. Topics follow the UCI catalogue description: limit theorems, point and
// interval estimation, hypothesis testing, Bayesian inference, simulation and the
// bootstrap. Written as a starting set, not from the course's own slides; the Content
// agent reads it, and a smarter Content agent can replace it with lecture material.
//
// Each numeric question carries "steps": the procedure for that question type, which
// the Tutor shows after a miss ("see this question, write this first, then...").
// "generators" make fresh numeric variants when Analysis asks for more practice.

import { phi, int, pick, round } from './mathutil.js';

const L = (key, unit, position, title, body, example) => ({
	key,
	unit,
	position,
	kind: 'lesson',
	est_seconds: 90,
	tags: ['lesson'],
	activity: { type: 'explain', title, body, ...(example ? { example } : {}) }
});
const MC = (key, unit, position, prompt, choices, answer, explanation, tags = []) => ({
	key,
	unit,
	position,
	kind: 'question',
	est_seconds: 45,
	tags: ['mcq', ...tags],
	activity: { type: 'mcq', prompt, choices, answer, explanation }
});
const NUM = (key, unit, position, prompt, answer, steps, extra = {}, tags = []) => ({
	key,
	unit,
	position,
	kind: 'question',
	est_seconds: 120,
	tags: ['numeric', ...tags],
	activity: { type: 'numeric', prompt, answer, steps, ...extra }
});
const TXT = (key, unit, position, prompt, model_answer, keywords) => ({
	key,
	unit,
	position,
	kind: 'question',
	est_seconds: 90,
	tags: ['text'],
	activity: { type: 'text', prompt, model_answer, keywords }
});

const units = [
	{ key: 'ch1', title: 'Limit theorems' },
	{ key: 'ch2', title: 'Point estimation' },
	{ key: 'ch3', title: 'Confidence intervals' },
	{ key: 'ch4', title: 'Hypothesis testing' },
	{ key: 'ch5', title: 'Bayesian inference' },
	{ key: 'ch6', title: 'Simulation and the bootstrap' }
];

const items = [
	// ── ch1 Limit theorems ──
	L(
		'ch1-l1',
		'ch1',
		1,
		'Law of large numbers',
		'If X₁, …, Xₙ are independent with mean μ, the sample mean X̄ gets close to μ as n grows.\n\nWhy: E[X̄] = μ and Var(X̄) = σ²/n, so the spread of X̄ shrinks like 1/n.',
		'Flip a fair coin 10,000 times: the share of heads lands very near 0.5.'
	),
	L(
		'ch1-l2',
		'ch1',
		2,
		'Central limit theorem',
		'For large n, X̄ is approximately Normal(μ, σ²/n), whatever the shape of the data.\n\nStandardize:  Z = (X̄ − μ) / (σ/√n).\nFor a sum S = X₁ + … + Xₙ:  S ≈ Normal(nμ, nσ²).',
		'Procedure: (1) find the mean and SD of X̄ or S, (2) turn the cutoff into a z-score, (3) read Φ(z).'
	),
	MC(
		'ch1-q1',
		'ch1',
		3,
		'Which result says the distribution of X̄ approaches a normal curve as n grows?',
		['Law of large numbers', 'Central limit theorem', 'Chebyshev’s inequality', 'Bayes’ rule'],
		1,
		'The LLN says X̄ gets close to μ; the CLT says what shape its distribution takes.'
	),
	NUM(
		'ch1-q2',
		'ch1',
		4,
		'X₁, …, X₃₆ are iid with σ = 12. What is the standard deviation of X̄?',
		2,
		['SD(X̄) = σ / √n', '= 12 / √36 = 12 / 6 = 2']
	),
	NUM(
		'ch1-q3',
		'ch1',
		5,
		'X₁, …, X₂₅ are iid with mean 50 and SD 10. Use the CLT to find P(X̄ > 52).',
		round(1 - phi(1)),
		['SD(X̄) = 10 / √25 = 2', 'z = (52 − 50) / 2 = 1', 'P(X̄ > 52) = 1 − Φ(1) = 1 − 0.8413 = 0.1587'],
		{ tolerance: 0.002 }
	),
	NUM(
		'ch1-q4',
		'ch1',
		6,
		'S is the sum of 100 iid variables with mean 2 and variance 4. Approximate P(S ≤ 210).',
		round(phi(0.5)),
		[
			'E[S] = nμ = 200',
			'SD(S) = √(nσ²) = √400 = 20',
			'z = (210 − 200) / 20 = 0.5',
			'P(S ≤ 210) ≈ Φ(0.5) = 0.6915'
		],
		{ tolerance: 0.002 }
	),
	MC(
		'ch1-q5',
		'ch1',
		7,
		'Chebyshev’s inequality says P(|X − μ| ≥ 2σ) is at most…',
		['1/2', '1/4', '0.05', '1/9'],
		1,
		'P(|X − μ| ≥ kσ) ≤ 1/k², so with k = 2 the bound is 1/4.'
	),
	TXT(
		'ch1-q6',
		'ch1',
		8,
		'In one or two sentences: why does the CLT matter for confidence intervals?',
		'Because the sample mean is approximately normal for large n, we can use normal (z) critical values to build intervals even when the data are not normal.',
		['normal', 'mean', 'large']
	),

	// ── ch2 Point estimation ──
	L(
		'ch2-l1',
		'ch2',
		1,
		'Estimators, bias and MSE',
		'An estimator θ̂ is a formula that turns data into a guess for θ.\n\nBias(θ̂) = E[θ̂] − θ.  Unbiased means bias = 0.\nMSE(θ̂) = E[(θ̂ − θ)²] = Var(θ̂) + Bias².',
		'S² = Σ(xᵢ − x̄)² / (n − 1) is unbiased for σ²; dividing by n is biased low.'
	),
	L(
		'ch2-l2',
		'ch2',
		2,
		'Method of moments and MLE',
		'Method of moments: set the population moment equal to the sample moment (E[X] = x̄) and solve for θ.\n\nMaximum likelihood, step by step:\n1. Write L(θ) = Π f(xᵢ; θ).\n2. Take the log: ℓ(θ) = Σ log f(xᵢ; θ).\n3. Differentiate and set ℓ′(θ) = 0.\n4. Solve for θ̂ and check it is a maximum.',
		'Exponential(rate λ): ℓ = n log λ − λΣxᵢ, so λ̂ = n / Σxᵢ = 1 / x̄.'
	),
	NUM(
		'ch2-q1',
		'ch2',
		3,
		'Data 2, 4, 6, 8 come from an Exponential distribution with rate λ. Find the MLE of λ.',
		0.2,
		['MLE for Exponential(rate λ) is λ̂ = 1 / x̄', 'x̄ = (2 + 4 + 6 + 8) / 4 = 5', 'λ̂ = 1 / 5 = 0.2']
	),
	MC(
		'ch2-q2',
		'ch2',
		4,
		'For Bernoulli(p) data x₁, …, xₙ, the MLE of p is…',
		['x̄, the share of successes', 'the median', '1 / x̄', 'n / Σxᵢ²'],
		0,
		'ℓ(p) = Σxᵢ log p + (n − Σxᵢ) log(1 − p); setting ℓ′ = 0 gives p̂ = x̄.'
	),
	NUM('ch2-q3', 'ch2', 5, 'An estimator has bias 0.5 and variance 2. What is its MSE?', 2.25, [
		'MSE = Var + Bias²',
		'= 2 + 0.5² = 2.25'
	]),
	MC(
		'ch2-q4',
		'ch2',
		6,
		'Which estimator of σ² is unbiased?',
		['(1/n) Σ(xᵢ − x̄)²', '(1/(n−1)) Σ(xᵢ − x̄)²', '(1/(n+1)) Σ(xᵢ − x̄)²', '(1/n) Σxᵢ²'],
		1,
		'Using x̄ in place of μ uses up one degree of freedom, so divide by n − 1.'
	),
	NUM(
		'ch2-q5',
		'ch2',
		7,
		'Data 3, 1, 4, 0, 2 come from a Poisson(λ) distribution. Find the MLE of λ.',
		2,
		['MLE for Poisson is λ̂ = x̄', 'x̄ = (3 + 1 + 4 + 0 + 2) / 5 = 2']
	),
	NUM(
		'ch2-q6',
		'ch2',
		8,
		'Data 1, 3, 5, 7 come from Uniform(0, θ). Find the method of moments estimate of θ.',
		8,
		['E[X] = θ / 2 for Uniform(0, θ)', 'Set θ / 2 = x̄ = 4', 'θ̂ = 2x̄ = 8']
	),

	// ── ch3 Confidence intervals ──
	L(
		'ch3-l1',
		'ch3',
		1,
		'Confidence interval for a mean',
		'σ known:  x̄ ± z* · σ/√n.\nσ unknown:  x̄ ± t*ₙ₋₁ · s/√n.\n\nCommon z*: 90% → 1.645, 95% → 1.96, 99% → 2.576.\n\nMeaning: if we repeated the study many times, 95% of the intervals built this way would contain μ. Any one interval either does or doesn’t.'
	),
	L(
		'ch3-l2',
		'ch3',
		2,
		'Proportions and sample size',
		'Proportion:  p̂ ± z* · √(p̂(1 − p̂)/n).\n\nMargin of error E = z* σ/√n, so for a target E:  n = (z* σ / E)², rounded up.\nHalving the width needs 4 times the data.'
	),
	NUM(
		'ch3-q1',
		'ch3',
		3,
		'x̄ = 70, σ = 8, n = 16. Find the lower end of the 95% confidence interval for μ.',
		66.08,
		[
			'σ known, so use z* = 1.96',
			'SE = σ / √n = 8 / 4 = 2',
			'Lower = x̄ − z*·SE = 70 − 1.96 × 2 = 66.08'
		],
		{ tolerance: 0.01 }
	),
	MC(
		'ch3-q2',
		'ch3',
		4,
		'A 95% CI for μ is (4.1, 5.3). Which statement is right?',
		[
			'There is a 95% chance μ is between 4.1 and 5.3',
			'95% of the data fall between 4.1 and 5.3',
			'The method gives intervals that contain μ 95% of the time',
			'x̄ is between 4.1 and 5.3 with probability 0.95'
		],
		2,
		'The 95% describes the method over repeated samples, not this one fixed interval.'
	),
	NUM(
		'ch3-q3',
		'ch3',
		5,
		'p̂ = 0.4 from n = 100. Find the margin of error for a 95% CI.',
		round(1.96 * Math.sqrt(0.24 / 100)),
		['SE = √(p̂(1 − p̂)/n) = √(0.4 × 0.6 / 100) = 0.0490', 'E = 1.96 × 0.0490 = 0.0960'],
		{ tolerance: 0.001 }
	),
	NUM(
		'ch3-q4',
		'ch3',
		6,
		'With σ = 10, how many observations give a 95% margin of error of 2? (Round up.)',
		97,
		['n = (z* σ / E)²', '= (1.96 × 10 / 2)² = 9.8² = 96.04', 'Round up to 97'],
		{ tolerance: 0 }
	),
	MC(
		'ch3-q5',
		'ch3',
		7,
		'To cut a confidence interval’s width in half, the sample size must be multiplied by…',
		['2', '√2', '4', '8'],
		2,
		'Width is proportional to 1/√n, so halving it needs 4n.'
	),
	NUM(
		'ch3-q6',
		'ch3',
		8,
		'x̄ = 12, s = 3, n = 9, and t* for 95% with 8 df is 2.306. Find the upper end of the CI.',
		14.306,
		[
			'σ unknown, so use t with n − 1 = 8 df',
			'SE = s / √n = 3 / 3 = 1',
			'Upper = 12 + 2.306 × 1 = 14.306'
		],
		{ tolerance: 0.01 }
	),

	// ── ch4 Hypothesis testing ──
	L(
		'ch4-l1',
		'ch4',
		1,
		'The testing setup',
		'H₀: the default claim (μ = μ₀).  H₁: what you want evidence for (μ ≠, >, < μ₀).\n\np-value = P(a statistic at least this extreme | H₀ true). Reject H₀ when p < α.\n\nType I error: reject a true H₀ (probability α).\nType II error: keep a false H₀ (probability β). Power = 1 − β.'
	),
	L(
		'ch4-l2',
		'ch4',
		2,
		'z-test, step by step',
		'1. State H₀ and H₁, and α.\n2. z = (x̄ − μ₀) / (σ/√n).\n3. p-value: two-sided 2(1 − Φ(|z|)); upper 1 − Φ(z); lower Φ(z).\n4. Compare with α and say what it means in context.\n\nA two-sided test at level α rejects exactly when μ₀ is outside the (1 − α) CI.'
	),
	MC(
		'ch4-q1',
		'ch4',
		3,
		'A Type I error is…',
		[
			'Keeping H₀ when it is false',
			'Rejecting H₀ when it is true',
			'Rejecting H₁ when it is true',
			'Using the wrong test statistic'
		],
		1
	),
	NUM('ch4-q2', 'ch4', 4, 'H₀: μ = 100, σ = 15, n = 36, x̄ = 104. What is the z statistic?', 1.6, [
		'SE = 15 / √36 = 2.5',
		'z = (104 − 100) / 2.5 = 1.6'
	]),
	NUM(
		'ch4-q3',
		'ch4',
		5,
		'Same data (z = 1.6). What is the two-sided p-value?',
		round(2 * (1 - phi(1.6))),
		['Two-sided p = 2(1 − Φ(|z|))', 'Φ(1.6) = 0.9452', 'p = 2 × 0.0548 = 0.1096'],
		{ tolerance: 0.002 }
	),
	MC(
		'ch4-q4',
		'ch4',
		6,
		'p = 0.03 and α = 0.05. What do you conclude?',
		['Reject H₀', 'Fail to reject H₀', 'Accept H₀ as true', 'Need a larger α'],
		0,
		'p < α, so the data are unusual enough under H₀ to reject it.'
	),
	NUM(
		'ch4-q5',
		'ch4',
		7,
		'Upper-tailed z-test, α = 0.05, H₀: μ = 50, σ = 10, n = 25. If the true μ is 54, what is the power?',
		round(1 - phi((50 + 1.645 * 2 - 54) / 2)),
		[
			'SE = 10 / 5 = 2',
			'Reject when x̄ > 50 + 1.645 × 2 = 53.29',
			'Power = P(x̄ > 53.29 | μ = 54) = 1 − Φ((53.29 − 54) / 2) = 1 − Φ(−0.355) ≈ 0.639'
		],
		{ tolerance: 0.003 }
	),
	TXT(
		'ch4-q6',
		'ch4',
		8,
		'In your own words, what does a p-value of 0.02 mean?',
		'If H₀ were true, there would be a 2% chance of getting a result at least as extreme as the one we saw.',
		['h0', 'extreme', 'chance']
	),

	// ── ch5 Bayesian inference ──
	L(
		'ch5-l1',
		'ch5',
		1,
		'Prior, likelihood, posterior',
		'Bayes: posterior ∝ likelihood × prior.\n\nConjugate pair: Beta(a, b) prior on p, then k successes in n trials gives a Beta(a + k, b + n − k) posterior.\nPosterior mean = (a + k) / (a + b + n).'
	),
	L(
		'ch5-l2',
		'ch5',
		2,
		'Credible intervals and the role of n',
		'A 95% credible interval holds 95% of the posterior probability: here it is fine to say “p is in this interval with probability 0.95”.\n\nAs n grows the data swamp the prior, and the posterior mean moves toward the MLE k/n.'
	),
	NUM(
		'ch5-q1',
		'ch5',
		3,
		'Prior Beta(2, 2). You see 7 successes in 10 trials. What is the posterior mean of p?',
		round(9 / 14),
		['Posterior is Beta(a + k, b + n − k) = Beta(9, 5)', 'Mean = 9 / (9 + 5) = 0.6429'],
		{ tolerance: 0.002 }
	),
	MC(
		'ch5-q2',
		'ch5',
		4,
		'Uniform prior Beta(1, 1), then 3 successes in 5 trials. The posterior is…',
		['Beta(3, 2)', 'Beta(4, 3)', 'Beta(4, 6)', 'Beta(1, 1)'],
		1,
		'Beta(1 + 3, 1 + 5 − 3) = Beta(4, 3).'
	),
	MC(
		'ch5-q3',
		'ch5',
		5,
		'As the number of trials grows, the posterior mean of p…',
		[
			'stays at the prior mean',
			'moves toward the sample proportion k/n',
			'moves toward 0.5',
			'becomes undefined'
		],
		1
	),
	NUM(
		'ch5-q4',
		'ch5',
		6,
		'Prior Beta(1, 1), then 0 successes in 4 trials. What is the posterior mean?',
		round(1 / 6),
		['Posterior = Beta(1 + 0, 1 + 4) = Beta(1, 5)', 'Mean = 1 / 6 = 0.1667'],
		{ tolerance: 0.002 }
	),

	// ── ch6 Simulation and the bootstrap ──
	L(
		'ch6-l1',
		'ch6',
		1,
		'Monte Carlo',
		'To estimate E[g(X)], simulate N draws and average g(xᵢ).\n\nIts standard error is about s / √N, so 4 times the draws halves the error.'
	),
	L(
		'ch6-l2',
		'ch6',
		2,
		'The bootstrap',
		'When the sampling distribution is hard to work out:\n1. Resample the data with replacement, same size n.\n2. Compute the statistic on each resample; repeat B times.\n3. Bootstrap SE = SD of those B values.\n4. Percentile 95% CI = the 2.5th and 97.5th percentiles.'
	),
	MC(
		'ch6-q1',
		'ch6',
		3,
		'A bootstrap resample is drawn…',
		[
			'without replacement, size n',
			'with replacement, size n',
			'with replacement, size n/2',
			'from a normal fitted to the data'
		],
		1
	),
	NUM(
		'ch6-q2',
		'ch6',
		4,
		'A Monte Carlo estimate uses N = 10,000 draws with sample SD 3. What is its standard error?',
		0.03,
		['SE ≈ s / √N', '= 3 / 100 = 0.03']
	),
	NUM(
		'ch6-q3',
		'ch6',
		5,
		'To cut a Monte Carlo standard error from 0.04 to 0.01, multiply the number of draws by…',
		16,
		['SE ∝ 1/√N', 'Error ÷ 4 needs N × 4² = 16']
	),
	MC(
		'ch6-q4',
		'ch6',
		6,
		'A 95% bootstrap percentile interval uses which percentiles of the bootstrap statistics?',
		['5th and 95th', '2.5th and 97.5th', '1st and 99th', '25th and 75th'],
		1
	),
	TXT(
		'ch6-q5',
		'ch6',
		7,
		'Why would you use the bootstrap instead of a formula?',
		'When the sampling distribution of the statistic is unknown or hard to derive, resampling the data estimates its standard error and an interval.',
		['sampling distribution', 'resampl', 'standard error']
	)
];

// Fresh numeric variants, used when Analysis asks for more practice on a unit.
// Each takes a seeded random source and returns an activity.
const generators = {
	ch1: [
		(r) => {
			const n = pick(r, [16, 25, 36, 49, 64, 100]);
			const mu = int(r, 20, 80);
			const sd = int(r, 4, 20);
			const se = sd / Math.sqrt(n);
			const z = pick(r, [0.5, 1, 1.5, 2]);
			const c = round(mu + z * se, 2);
			return {
				type: 'numeric',
				prompt: `X₁, …, X${sub(n)} are iid with mean ${mu} and SD ${sd}. Use the CLT to find P(X̄ > ${c}).`,
				answer: round(1 - phi((c - mu) / se)),
				tolerance: 0.003,
				steps: [
					`SD(X̄) = ${sd} / √${n} = ${round(se, 3)}`,
					`z = (${c} − ${mu}) / ${round(se, 3)} = ${round((c - mu) / se, 2)}`,
					`P = 1 − Φ(z) = ${round(1 - phi((c - mu) / se))}`
				]
			};
		}
	],
	ch2: [
		(r) => {
			const xs = Array.from({ length: int(r, 4, 6) }, () => int(r, 1, 9));
			const mean = xs.reduce((a, b) => a + b, 0) / xs.length;
			return {
				type: 'numeric',
				prompt: `Data ${xs.join(', ')} come from an Exponential distribution with rate λ. Find the MLE of λ.`,
				answer: round(1 / mean),
				tolerance: 0.002,
				steps: [
					'λ̂ = 1 / x̄ for Exponential(rate λ)',
					`x̄ = ${xs.reduce((a, b) => a + b, 0)} / ${xs.length} = ${round(mean, 3)}`,
					`λ̂ = ${round(1 / mean)}`
				]
			};
		},
		(r) => {
			const xs = Array.from({ length: 5 }, () => int(r, 0, 6));
			const mean = xs.reduce((a, b) => a + b, 0) / 5;
			return {
				type: 'numeric',
				prompt: `Data ${xs.join(', ')} come from a Poisson(λ) distribution. Find the MLE of λ.`,
				answer: round(mean),
				steps: ['λ̂ = x̄ for Poisson', `x̄ = ${xs.reduce((a, b) => a + b, 0)} / 5 = ${round(mean)}`]
			};
		}
	],
	ch3: [
		(r) => {
			const n = pick(r, [16, 25, 36, 64]);
			const sd = int(r, 4, 15);
			const xbar = int(r, 30, 90);
			const [lvl, z] = pick(r, [
				[90, 1.645],
				[95, 1.96],
				[99, 2.576]
			]);
			const se = sd / Math.sqrt(n);
			return {
				type: 'numeric',
				prompt: `x̄ = ${xbar}, σ = ${sd}, n = ${n}. Find the upper end of the ${lvl}% confidence interval for μ.`,
				answer: round(xbar + z * se, 3),
				tolerance: 0.01,
				steps: [
					`σ known, so z* = ${z}`,
					`SE = ${sd} / √${n} = ${round(se, 3)}`,
					`Upper = ${xbar} + ${z} × ${round(se, 3)} = ${round(xbar + z * se, 3)}`
				]
			};
		}
	],
	ch4: [
		(r) => {
			const n = pick(r, [25, 36, 49, 64, 100]);
			const sd = int(r, 5, 20);
			const mu0 = int(r, 40, 120);
			const se = sd / Math.sqrt(n);
			const z = pick(r, [1.2, 1.5, 1.8, 2.1, 2.5]) * (r() < 0.5 ? -1 : 1);
			const xbar = round(mu0 + z * se, 2);
			const zz = (xbar - mu0) / se;
			return {
				type: 'numeric',
				prompt: `H₀: μ = ${mu0} vs H₁: μ ≠ ${mu0}. σ = ${sd}, n = ${n}, x̄ = ${xbar}. Find the two-sided p-value.`,
				answer: round(2 * (1 - phi(Math.abs(zz)))),
				tolerance: 0.003,
				steps: [
					`SE = ${sd} / √${n} = ${round(se, 3)}`,
					`z = (${xbar} − ${mu0}) / ${round(se, 3)} = ${round(zz, 2)}`,
					`p = 2(1 − Φ(|z|)) = ${round(2 * (1 - phi(Math.abs(zz))))}`
				]
			};
		}
	],
	ch5: [
		(r) => {
			const a = int(r, 1, 4);
			const b = int(r, 1, 4);
			const n = int(r, 5, 20);
			const k = int(r, 0, n);
			return {
				type: 'numeric',
				prompt: `Prior Beta(${a}, ${b}). You see ${k} successes in ${n} trials. What is the posterior mean of p?`,
				answer: round((a + k) / (a + b + n)),
				tolerance: 0.002,
				steps: [
					`Posterior = Beta(${a} + ${k}, ${b} + ${n} − ${k}) = Beta(${a + k}, ${b + n - k})`,
					`Mean = ${a + k} / ${a + b + n} = ${round((a + k) / (a + b + n))}`
				]
			};
		}
	],
	ch6: [
		(r) => {
			const N = pick(r, [100, 400, 2500, 10000, 40000]);
			const s = int(r, 1, 12);
			return {
				type: 'numeric',
				prompt: `A Monte Carlo estimate uses N = ${N.toLocaleString('en-US')} draws with sample SD ${s}. What is its standard error?`,
				answer: round(s / Math.sqrt(N), 5),
				tolerance: 0.0005,
				steps: ['SE ≈ s / √N', `= ${s} / ${Math.sqrt(N)} = ${round(s / Math.sqrt(N), 5)}`]
			};
		}
	]
};

function sub(n) {
	return String(n).replace(/\d/g, (d) => '₀₁₂₃₄₅₆₇₈₉'[d]);
}

export default {
	slug: 'stats-120b',
	title: 'Stats 120B',
	priority: 4,
	meta: {
		course: 'UCI STATS 120B: Introduction to Probability and Statistics II',
		term: 'Winter 2027',
		units,
		exams: [], // the Content agent fills these in once it can read the syllabus
		source: 'Starter set written from the UCI catalogue topics, not from course slides'
	},
	items,
	generators
};
