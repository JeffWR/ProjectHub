// Finds equations typed as plain symbols ("SE = σ/√n", "θ̂ = 1/x̄", "Σᵢ₌₁ⁿ xᵢ") inside ordinary
// text and turns them into LaTeX, so they can be typeset like equations written in LaTeX.
//
// It is a small parser, not a set of replacements: from each position it reads the longest
// valid expression and keeps it only when it clearly is math (see isMath). Anything it
// can't read stays as the text it was, so prose is never mangled.

const GREEK = {
	α: 'alpha', β: 'beta', γ: 'gamma', δ: 'delta', ε: 'varepsilon', ζ: 'zeta', η: 'eta',
	θ: 'theta', ι: 'iota', κ: 'kappa', λ: 'lambda', μ: 'mu', µ: 'mu', ν: 'nu', ξ: 'xi',
	π: 'pi', ρ: 'rho', σ: 'sigma', τ: 'tau', φ: 'varphi', ϕ: 'phi', χ: 'chi', ψ: 'psi',
	ω: 'omega', Γ: 'Gamma', Δ: 'Delta', Θ: 'Theta', Λ: 'Lambda', Ξ: 'Xi', Φ: 'Phi',
	Ψ: 'Psi', Ω: 'Omega', ℓ: 'ell', ϵ: 'epsilon'
}; // prettier-ignore
const BIG = { Σ: 'sum', '∑': 'sum', Π: 'prod', '∏': 'prod', '∫': 'int' };
const MARKS = {
	'\u0302': 'hat',
	'\u0304': 'bar',
	'\u0305': 'bar',
	'\u0303': 'tilde',
	'\u0307': 'dot'
};
const SUP = {
	'⁰': '0', '¹': '1', '²': '2', '³': '3', '⁴': '4', '⁵': '5', '⁶': '6', '⁷': '7', '⁸': '8',
	'⁹': '9', '⁺': '+', '⁻': '-', '⁼': '=', '⁽': '(', '⁾': ')', ⁿ: 'n', ⁱ: 'i', ᵏ: 'k',
	ᵗ: 't', ˣ: 'x', ᵃ: 'a', ᵇ: 'b', ᵐ: 'm', ᵖ: 'p', ʲ: 'j', ᵀ: 'T', ʰ: 'h', ᶿ: '\\theta '
}; // prettier-ignore
const SUB = {
	'₀': '0', '₁': '1', '₂': '2', '₃': '3', '₄': '4', '₅': '5', '₆': '6', '₇': '7', '₈': '8',
	'₉': '9', '₊': '+', '₋': '-', '₌': '=', '₍': '(', '₎': ')', ₐ: 'a', ₑ: 'e', ₕ: 'h',
	ᵢ: 'i', ⱼ: 'j', ₖ: 'k', ₗ: 'l', ₘ: 'm', ₙ: 'n', ₒ: 'o', ₚ: 'p', ᵣ: 'r', ₛ: 's', ₜ: 't',
	ᵤ: 'u', ᵥ: 'v', ₓ: 'x'
}; // prettier-ignore
const REL = {
	'=': '=', '≠': '\\neq', '<': '<', '>': '>', '≤': '\\leq', '≥': '\\geq', '≈': '\\approx',
	'~': '\\sim', '∼': '\\sim', '≡': '\\equiv', '∝': '\\propto', '→': '\\to', '⇒': '\\Rightarrow',
	'⇔': '\\iff', '∈': '\\in', '∉': '\\notin', '⊂': '\\subset', '⊆': '\\subseteq', '⊥': '\\perp',
	'≪': '\\ll', '≫': '\\gg'
}; // prettier-ignore
const ADD = {
	'+': '+', '-': '-', '−': '-', '±': '\\pm', '∓': '\\mp', '∪': '\\cup', '∩': '\\cap',
	'∧': '\\land', '∨': '\\lor'
}; // prettier-ignore
const MUL = { '·': '\\cdot', '×': '\\times', '*': '\\cdot', '÷': '\\div', '⋅': '\\cdot' };
const CONST = {
	'∞': '\\infty',
	'∂': '\\partial ',
	'∅': '\\emptyset',
	'∇': '\\nabla ',
	'…': '\\ldots'
};
// words that belong inside an equation; everything else ends it
const FUNCS = {
	log: '\\log', ln: '\\ln', exp: '\\exp', max: '\\max', min: '\\min', lim: '\\lim', sin: '\\sin',
	cos: '\\cos', tan: '\\tan', argmax: '\\arg\\max', argmin: '\\arg\\min', sup: '\\sup',
	inf: '\\inf', Pr: '\\Pr'
}; // prettier-ignore
const NAMES = new Set(
	(
		'Var Cov Corr SE SD MSE Bias Beta Gamma Normal Poisson Uniform Exponential Exp Bernoulli ' +
		'Binomial Geometric MGF sd se mod'
	).split(' ')
);
const PRODUCTS = new Set(['np', 'nk', 'dx', 'dt', 'dy', 'du', 'dv', 'dz', 'dp']);
// written with small digits but not equations: units and molecules
const NOT_MATH = /^((km|cm|mm|ft|in|mi)[²³]|(CO|VO|SpO|H|O|N)[₂₃])(?![\p{L}])/u;

const LETTER = /^[A-Za-z]$/;
const CLOSE = { '(': ')', '[': ']', '{': '}', '⌈': '⌉', '⌊': '⌋' };
const FENCE = {
	'{': '\\{',
	'}': '\\}',
	'⌈': '\\lceil ',
	'⌉': '\\rceil ',
	'⌊': '\\lfloor ',
	'⌋': '\\rfloor '
};
const UNIT = /^ ?(mm|cm|km|kg|ms|min|hrs?)(?![\p{L}\p{N}])/u;
const isMark = (c) => c in MARKS;
// ŷ, x̂ … as one character -> letter + mark
const split1 = (c) => {
	const d = c.normalize('NFD');
	return d.length === 2 && LETTER.test(d[0]) && isMark(d[1]) ? d : null;
};

/** Reads one expression starting at `start`. Returns { tex, end } or null. */
class Reader {
	constructor(s, start) {
		this.s = s;
		this.i = start;
		this.depth = 0; // brackets
		this.frac = 0; // a fraction inside a fraction is written with a slash
		this.bars = 0; // inside |…|
		this.set = 0; // inside {…}, where x/a is a substitution, not a fraction
		this.loose = false; // no prose around it, so a space is only a space: "n ln λ - λ Σ x"
	}
	peek(n = 0) {
		return this.s[this.i + n] ?? '';
	}
	skip() {
		const at = this.i;
		while (this.peek() === ' ' || this.peek() === '\u00a0') this.i++;
		return this.i > at;
	}
	/** runs f; puts the position back when it fails */
	attempt(f) {
		const { i, depth, frac, bars, set } = this;
		const r = f();
		if (r == null) Object.assign(this, { i, depth, frac, bars, set });
		return r;
	}

	/** something that may follow a space without an operator: n log n, f(x) dx */
	trails() {
		return /^((log|ln|exp|max|min|cos|sin)(?![A-Za-z])|d[a-z]\b)/.test(this.s.slice(this.i));
	}

	relOp() {
		const c = this.peek();
		const two = c + this.peek(1);
		if (two === '<=' || two === '>=' || two === '!=' || two === '->' || two === '=>') {
			this.i += 2;
			return { '<=': '\\leq', '>=': '\\geq', '!=': '\\neq', '->': '\\to', '=>': '\\Rightarrow' }[
				two
			];
		}
		if (!(c in REL) || (c === '=' && this.peek(1) === '=')) return null;
		this.i++;
		return REL[c];
	}

	expr() {
		// steps often start with the relation: "= 12 / 6 = 2"
		const lead = this.attempt(() => {
			const r = this.relOp();
			this.skip();
			return r;
		});
		let out = this.sum();
		if (out == null) return null;
		if (lead) out = `${lead} ${out}`;
		for (;;) {
			const more = this.attempt(() => {
				this.skip();
				const op = this.relOp();
				if (!op) return null;
				this.skip();
				const r = this.sum();
				return r == null ? null : ` ${op} ${r}`;
			});
			if (more == null) return out;
			out += more;
		}
	}

	sum() {
		let sign = '';
		if (this.peek() in ADD && this.peek() !== '∪') {
			sign = ADD[this.peek()] + ' ';
			this.i++;
			this.skip();
		}
		let out = this.term();
		if (out == null) return null;
		out = sign + out;
		for (;;) {
			const more = this.attempt(() => {
				const spaced = this.skip();
				const c = this.peek();
				if (!(c in ADD)) return null;
				this.i++;
				const after = this.skip();
				// "x -y" and "n- 1" are prose hyphens, not minus signs
				if (c === '-' && spaced !== after) return null;
				const r = this.term();
				return r == null ? null : ` ${ADD[c]} ${r}`;
			});
			if (more == null) return out;
			out += more;
		}
	}

	term() {
		let left = this.run();
		if (left == null) return null;
		let out = '';
		for (;;) {
			const next = this.attempt(() => {
				const spaced = this.skip();
				if (left.isFrac && (!spaced || this.loose || this.trails() || this.peek() in BIG)) {
					const r = this.run();
					if (r) return { op: '', r };
				}
				const c = this.peek();
				if (c === '/' && this.peek(1) !== '/') {
					this.i++;
					this.skip();
					this.frac++;
					const r = this.run(true);
					this.frac--;
					return r == null ? null : { op: '/', r };
				}
				if (!(c in MUL) || (c === '*' && this.peek(1) === '*')) return null;
				this.i++;
				this.skip();
				const r = this.run();
				return r == null ? null : { op: MUL[c], r };
			});
			if (!next) return out + left.tex;
			if (next.op !== '/') {
				out += `${left.tex} ${next.op} `;
				left = next.r;
			} else if (this.frac || this.set || left.isFrac) {
				left = { tex: `${left.tex}/${next.r.tex}`, isFrac: true };
			} else {
				// the numerator was read before we knew, so read it again as a nested one
				const f = `\\frac{${left.bare()}}{${next.r.inner ?? next.r.tex}}`;
				left = { tex: left.front ? `${left.front} ${f}` : f, isFrac: true };
			}
		}
	}

	/** factors written side by side: 2(n−1)σ², n log n, Σxᵢ */
	run(under = false) {
		const from = this.i;
		const first = this.factor();
		if (!first) return null;
		const parts = [first];
		const ends = [this.i];
		for (;;) {
			const prev = parts[parts.length - 1];
			const f = this.attempt(() => {
				const spaced = this.skip();
				const starred = prev.star && (this.peek() in GREEK || this.peek() === '√'); // z* σ
				if (spaced && !prev.open && !starred && (under || !(this.loose || this.trails()))) return null;
				// a/(b)c is a/b times c, and a sum or a log is never part of what is divided by
				if (under && !prev.open && (first.group || this.peek() in BIG || this.trails()))
					return null;
				if (/\d/.test(this.peek()) && !prev.open) return null; // "x 2" / "a2"
				const g = this.factor();
				if (!g || (spaced && g.open && !g.fn && !prev.open && !this.loose)) return null;
				return g;
			});
			if (!f) break;
			parts.push(f);
			ends.push(this.i);
		}
		// a sum or a log needs something to work on
		if (parts[parts.length - 1].needs) return null;
		const join = (ps) => ps.map((p) => p.tex).join(' ');
		const tex = join(parts);
		// in Σ a/b the sum stays in front of the fraction
		const front = parts.findLastIndex((p) => p.big) + 1;
		const inner = parts.length === 1 ? parts[0].inner : undefined;
		const at = front ? ends[front - 1] : from;
		const to = this.i;
		const state = { depth: this.depth, frac: this.frac + 1, bars: this.bars, set: this.set, loose: this.loose };
		return {
			tex,
			inner,
			front: join(parts.slice(0, front)),
			/** the part a fraction bar goes under, written small */
			bare: () => {
				const r = Object.assign(new Reader(this.s.slice(0, to), at), state);
				r.skip();
				const again = r.run();
				return again?.inner ?? again?.tex ?? join(parts.slice(front));
			}
		};
	}

	factor() {
		return this.attempt(() => {
			const p = this.prim();
			if (!p) return null;
			let sub = '';
			let sup = '';
			let touched = false;
			for (;;) {
				const c = this.peek();
				if (c in SUP) {
					sup += this.small(SUP);
				} else if (c in SUB) {
					sub += this.small(SUB);
				} else if ((c === '^' || c === '_') && (c === '^' || !p.num)) {
					const g = this.attempt(() => {
						this.i++;
						return this.script(c);
					});
					if (g == null) break;
					if (c === '^') sup += g;
					else sub += g;
				} else if (
					(c === "'" || c === '’' || c === '′') &&
					!p.num &&
					!/^(s\b|[a-z]{2})/.test(this.s.slice(this.i + 1))
				) {
					sup += '\\prime ';
					this.i++;
				} else if (c === '∗' || (c === '*' && this.isStar(p))) {
					sup += '*';
					this.i++;
				} else if (c === '!' && !/^[=!]/.test(this.peek(1)) && (p.num || p.letter) && !touched) {
					p.tex += '!';
					this.i++;
				} else break;
				touched = true;
			}
			if (!touched) return p;
			const tex = p.tex + (sub ? `_{${sub}}` : '') + (sup ? `^{${sup}}` : '');
			return { ...p, tex, inner: undefined, star: sup.endsWith('*') };
		});
	}

	/** a run of small raised or lowered characters, allowing ³/² and ᵢ<ⱼ */
	small(map) {
		let out = '';
		for (;;) {
			const c = this.peek();
			if (c in map) out += map[c];
			else if (out && /[/<,]/.test(c) && this.peek(1) in map) out += c;
			else return out;
			this.i++;
		}
	}

	/** what follows ^ or _ */
	script(kind) {
		const c = this.peek();
		if (c === '{') {
			let end = this.i;
			for (let n = 0; end < this.s.length; end++) {
				if (this.s[end] === '{') n++;
				else if (this.s[end] === '}' && !--n) break;
			}
			if (end >= this.s.length || end - this.i > 60) return null;
			const raw = this.s.slice(this.i + 1, end);
			this.i = end + 1;
			return inside(raw);
		}
		if (c === '(') {
			const g = this.group();
			if (!g) return null;
			return kind === '^' ? g.inner : g.tex; // X_(n), the nth order statistic, keeps its brackets
		}
		if (c === '*') {
			this.i++;
			return '*';
		}
		const m = /^(-?\d+(\.\d+)?|[A-Za-z]+|∞)/.exec(this.s.slice(this.i).replace('−', '-'));
		if (m) {
			this.i += m[0].length;
			return m[0] === '∞'
				? '\\infty'
				: m[0].length > 1 && /^[A-Za-z]/.test(m[0])
					? `\\text{${m[0]}}`
					: m[0];
		}
		const p = this.prim();
		return p ? p.tex : null;
	}

	/** z* and T* (not a*b, and not the end of *emphasis*) */
	isStar(p) {
		if (!p.letter && !p.name) return false;
		if (/[A-Za-zΑ-ω0-9*]/.test(this.peek(1))) return false;
		const before = this.s.slice(0, this.i).replace(/\*\*/g, '');
		return !/(^|[\s(])\*(?=\S)[^*]*$/.test(before);
	}

	prim() {
		const s = this.s;
		const c = this.peek();
		const rest = () => s.slice(this.i);
		if (!c) return null;

		if (/\d/.test(c) || (c === '.' && /\d/.test(this.peek(1)))) {
			const m = /^(\d{1,3}(,\d{3})+(?!\d)|\d+)?(\.\d+)?/.exec(rest())[0];
			this.i += m.length;
			if (/^[A-Za-z]{3}/.test(rest()) && !/^(log|exp|max|min)/.test(rest())) return null; // 5min, 10th
			let tex = m.replace(/,/g, '{,}');
			const unit = UNIT.exec(rest());
			if (unit) {
				this.i += unit[0].length;
				return { tex: `${tex}\\text{ ${unit[1]}}`, num: true };
			}
			if (this.peek() === '%') {
				tex += '\\%';
				this.i++;
			}
			return { tex, num: true };
		}
		if (c === '\\') return this.command();
		if (c in BIG) {
			this.i++;
			return { tex: '\\' + BIG[c], open: true, needs: true, big: true };
		}
		if (c === '√') {
			this.i++;
			this.frac++;
			const g = this.peek() === '(' ? this.group() : this.attempt(() => this.factor());
			this.frac--;
			return g ? { tex: `\\sqrt{${g.inner ?? g.tex}}` } : null;
		}
		if (c === '∀' || c === '∃' || c === '¬') {
			this.i++;
			return {
				tex: { '∀': '\\forall ', '∃': '\\exists ', '¬': '\\lnot ' }[c],
				open: true,
				needs: true
			};
		}
		if (c in CONST) {
			this.i++;
			return { tex: CONST[c] };
		}
		if (c in CLOSE) return this.group();
		if (c === '|') return this.abs();

		const one = split1(c);
		const run = one ? c : /^[A-Za-z]*/.exec(rest())[0];
		if (run) {
			const after = s[this.i + run.length] ?? '';
			if (NOT_MATH.test(rest())) return null;
			if (run.length > 1) {
				if (/\d/.test(after)) return null; // CS161
				if (run in FUNCS) {
					this.i += run.length;
					const bracket = after === '(';
					return { tex: FUNCS[run], open: !bracket, needs: true, fn: true };
				}
				if (NAMES.has(run)) {
					this.i += run.length;
					return { tex: `\\text{${run}}`, name: true };
				}
				const scripted = after === '^' || isMark(after) || after in SUP || after in SUB;
				// aT(n/b), cx dy
				const applied =
					/^[a-z][A-Za-z]\(/.test(rest()) && !/^(if|in|is|to|of|or|by|on|at|an|as)\(/.test(rest());
				const integrand = /^[a-z]{2} d[a-z]\b/.test(rest());
				if (!PRODUCTS.has(run) && !(run.length === 2 && (this.loose || scripted || applied || integrand)))
					return null;
				// nX̄², np: letters multiplied together, one at a time
			} else if (/\d/.test(after)) return null; // T04, x2
			return this.letter(one ? one[0] : c, one ? one[1] : '');
		}
		if (c in GREEK) return this.letter('\\' + GREEK[c]);
		return null;
	}

	letter(tex, mark = '') {
		this.i++;
		if (!mark && isMark(this.peek())) {
			mark = this.peek();
			this.i++;
		}
		return {
			tex: mark ? `\\${MARKS[mark]}{${tex}}` : tex.length > 1 ? tex + ' ' : tex,
			letter: true
		};
	}

	/** (…), […], {…}: a list of expressions */
	group() {
		return this.attempt(() => {
			const open = this.peek();
			if (!(open in CLOSE)) return null;
			this.i++;
			this.depth++;
			const bars = this.bars;
			this.bars = 0;
			if (open === '{') this.set++;
			let inner = '';
			for (;;) {
				this.skip();
				const e = this.expr();
				if (e == null) return null;
				inner += e;
				this.skip();
				const c = this.peek();
				if (/[)\]}⌉⌋]/.test(c)) {
					if (c !== CLOSE[open] && !/[([][)\]]/.test(open + c)) return null; // (0, 1] is fine
					this.i++;
					this.depth--;
					this.bars = bars;
					if (open === '{') this.set--;
					const l = FENCE[open] ?? open;
					const r = FENCE[c] ?? c;
					const tall = /\\frac|\\sum|\\prod/.test(inner);
					const tex = tall ? `\\left${l}${inner}\\right${r}` : `${l}${inner}${r}`;
					return { tex, inner: CLOSE[open] === c && open === '(' ? inner : undefined, group: true };
				}
				if (c === ',' || c === ';') inner += c + '\\, ';
				else if (c === '|') inner += ' \\mid ';
				else return null;
				this.i++;
			}
		});
	}

	abs() {
		return this.attempt(() => {
			if (this.bars) return null;
			this.i++;
			this.bars++;
			const e = this.expr();
			if (e == null || this.peek() !== '|') return null;
			this.i++;
			this.bars--;
			return { tex: `\\lvert ${e}\\rvert ` };
		});
	}

	/** LaTeX typed without dollar signs: \frac{a}{b}, \hat{\theta}, \sigma */
	command() {
		const m = /^\\([A-Za-z]+)/.exec(this.s.slice(this.i));
		if (!m || !COMMANDS.test(m[1])) return null;
		this.i += m[0].length;
		let tex = m[0];
		while (this.peek() === '{') {
			let n = 0;
			let j = this.i;
			do {
				if (this.s[j] === '{') n++;
				else if (this.s[j] === '}') n--;
				j++;
			} while (n && j < this.s.length);
			if (n) return null;
			tex += this.s.slice(this.i, j);
			this.i = j;
		}
		return {
			tex: tex + (tex === m[0] ? ' ' : ''),
			open: /^(sum|prod|int|log|ln|lim|max|min|exp|sim|leq?|geq?|neq?|approx|cdot|times|pm|to|mid|in)$/.test(
				m[1]
			)
		};
	}
}

const COMMANDS =
	/^([dt]?frac|sqrt|hat|bar|tilde|vec|overline|sum|prod|int|lim|log|ln|exp|max|min|alpha|beta|gamma|delta|(var)?epsilon|theta|lambda|mu|nu|xi|pi|rho|sigma|tau|(var)?phi|chi|psi|omega|eta|Gamma|Delta|Theta|Lambda|Sigma|Phi|Psi|Omega|infty|partial|leq?|geq?|neq?|approx|sim|cdot|times|pm|to|mid|in|text|mathbb|mathbf|mathcal|mathrm|binom)$/;

// {0.975}, {n-1}, {-λΣxᵢ}, {MLE}: math when it reads as math, a word otherwise
function inside(src) {
	const raw = src.replace(/\\\*|∗/g, '*');
	const r = new Reader(raw, 0);
	r.frac = 1;
	r.skip();
	const e = r.expr();
	r.skip();
	if (e != null && r.i === raw.length) return e;
	const list = raw.split(',');
	if (list.length > 1 && !/[({[]/.test(raw)) return list.map((x) => inside(x.trim())).join(','); // χ²_{α/2,n-1}
	if (/^([a-z]{2}|[A-Za-z](,[A-Za-z])+)$/.test(raw)) return raw; // e^{tb}, f_{X,Y}
	if (/^[\w ,-]+$/.test(raw)) return `\\text{${raw.replace(/_/g, '\\_')}}`;
	return raw;
}

const STRONG =
	/[\u0302\u0303\u0304\u0305\u0307Α-ωϕϵµℓ√∑∏∫∞∂∀∃⁰¹²³⁴-⁾ⁿⁱᵏᵗˣᵃᵇᵐᵖʲʰᶿᵀ₀-₎ₐₑₕᵢⱼₖ-ₜᵤᵥₓ]|\\[A-Za-z]{2}|[A-Za-z)\]\d]\^|(^|[^A-Za-z])[A-Za-z]_[({\w]|[A-Z]\*\(|[A-Za-z]∗/;
const RELATION = /[=≠<>≤≥≈~∼∝∈∉⊆⊂]/;
const VARIABLE = /(^|[^A-Za-z])[A-Za-z]([^A-Za-z]|$)/;
const APPLIED = /(^|[^A-Za-z])[A-Z]([([])/; // P(A | B), E[X], O(n log n)
const ARITHMETIC = /=.*\d ?[×·÷/+−*] ?\d|\d ?[×·÷/+−*] ?\d.*=/;

// log n, Var(S), P(A), n!, n − 1
const NAMED =
	/(^|[^A-Za-z])((log|ln)(_\w|_\{[^}]*\})? ?([b-zA-Z]|\()(?![A-Za-z])|(Var|Cov|Corr|SE|SD|MSE|Bias|Pr|Beta|Gamma|Normal|Poisson|Uniform|Exponential|Exp|Bernoulli|Binomial|Geometric)\([^)]+\)|[PEOTVQ][([][^)\]]+[)\]]|[nk]!|[nkN] ?[-−+] ?\d)/;

/** Is this piece of text, which parses as an expression, clearly meant as math? */
const isMath = (src) =>
	STRONG.test(src.normalize('NFD')) ||
	(RELATION.test(src) && (VARIABLE.test(src) || ARITHMETIC.test(src))) ||
	(APPLIED.test(src) && !/^\w[([]\w*[)\]]$/.test(src)) ||
	NAMED.test(src) ||
	// p(1-p), (a+b)/2, 1/p; but not "(a-c)" on its own
	(/\([^()]*[-+−·][^()]*\)/.test(src) && VARIABLE.test(src) && !/^\([^()]*\)$/.test(src)) ||
	/^[12]\/[a-z]$/.test(src);

// a name or number that is still going when we reach it ("word" in "password")
const midWord = (s, i) =>
	/[\p{L}\p{N}_\\]/u.test(s[i - 1] ?? '') && /[\p{L}\p{N}_]/u.test(s[i] ?? '');

/** The whole text as one equation, for places that hold nothing else (a table cell: "np", "r/p"). */
export function wholeMath(s) {
	if (!/[a-z]/.test(s) || !(VARIABLE.test(s) || PRODUCTS.has(s))) return null;
	const r = new Reader(s, 0);
	const tex = r.expr();
	return tex != null && r.i === s.length ? tex.trim() : null;
}

/** What someone typed in an equation box, where everything is meant as math: "1/λ^2", "2". */
export function asEquation(s) {
	const t = s.trim().replace(/(\w+) choose (\w+)/g, '\\binom{$1}{$2}');
	// "H_0: μ = 5"
	const named = /^([A-Z]_\w+) ?: ?(.+)$/.exec(t);
	if (named) {
		const [a, b] = [asEquation(named[1]), asEquation(named[2])];
		return a && b && `${a}: ${b}`;
	}
	if (!t) return null;
	const r = new Reader(t, 0);
	r.loose = true;
	const tex = r.expr();
	return tex != null && r.i === t.length ? tex.trim() : null;
}

/** @returns {{ start: number, end: number, tex: string }[]} the equations found in plain text */
export function findPlainMath(s) {
	const out = [];
	let i = 0;
	while (i < s.length) {
		if (/\s/.test(s[i]) || midWord(s, i)) {
			i++;
			continue;
		}
		const r = new Reader(s, i);
		let tex = r.expr();
		let end = r.i;
		// X₁, …, Xₙ is one list
		if (tex != null) {
			for (;;) {
				const more = r.attempt(() => {
					const m = /^,? ?(…|\.\.\.),? ?/.exec(s.slice(r.i));
					if (!m) return null;
					r.i += m[0].length;
					const e = r.expr();
					const comma = m[0].includes(',') ? ', ' : ' ';
					return e == null ? null : `${comma}\\ldots${comma}${e}`;
				});
				if (more == null) break;
				tex += more;
				end = r.i;
			}
		}
		const src = s.slice(i, end);
		const cut = /[\p{L}\p{N}_]/u.test(s[end - 1] ?? '') && /[\p{L}\p{N}_]/u.test(s[end] ?? '');
		if (tex != null && !cut && isMath(src)) {
			out.push({ start: i, end, tex: tex.trim() });
			i = end;
		} else {
			// step over the whole word or number, or one sign
			const w = /^([\p{L}\p{M}\p{N}_]+)/u.exec(s.slice(i));
			i += w ? w[0].length : 1;
		}
	}
	return out;
}
