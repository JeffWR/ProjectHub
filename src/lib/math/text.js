// LaTeX as readable plain text ("\frac{\sigma}{\sqrt{n}}" -> "σ/√n"), for the few places that
// can't hold a typeset equation: labels painted on a canvas and tooltips.
import { splitMath } from './split.js';

const SYMBOLS = {
	alpha: 'α', beta: 'β', gamma: 'γ', delta: 'δ', epsilon: 'ε', varepsilon: 'ε', theta: 'θ',
	lambda: 'λ', mu: 'μ', nu: 'ν', pi: 'π', rho: 'ρ', sigma: 'σ', tau: 'τ', phi: 'φ', varphi: 'φ',
	chi: 'χ', psi: 'ψ', omega: 'ω', eta: 'η', ell: 'ℓ', Gamma: 'Γ', Delta: 'Δ', Theta: 'Θ',
	Lambda: 'Λ', Sigma: 'Σ', Phi: 'Φ', Psi: 'Ψ', Omega: 'Ω', sum: 'Σ', prod: 'Π', int: '∫',
	infty: '∞', partial: '∂', leq: '≤', le: '≤', geq: '≥', ge: '≥', neq: '≠', ne: '≠',
	approx: '≈', sim: '~', propto: '∝', cdot: '·', times: '×', div: '÷', pm: '±', to: '→',
	rightarrow: '→', Rightarrow: '⇒', in: '∈', notin: '∉', cup: '∪', cap: '∩', perp: '⊥',
	mid: '|', ldots: '…', cdots: '…', dots: '…', forall: '∀', exists: '∃', quad: ' ', qquad: ' '
}; // prettier-ignore
const MARK = { hat: '\u0302', bar: '\u0304', overline: '\u0304', tilde: '\u0303', dot: '\u0307' };
const UP = {
	0: '⁰',
	1: '¹',
	2: '²',
	3: '³',
	4: '⁴',
	5: '⁵',
	6: '⁶',
	7: '⁷',
	8: '⁸',
	9: '⁹',
	n: 'ⁿ',
	'+': '⁺',
	'-': '⁻'
};
const DOWN = {
	0: '₀',
	1: '₁',
	2: '₂',
	3: '₃',
	4: '₄',
	5: '₅',
	6: '₆',
	7: '₇',
	8: '₈',
	9: '₉',
	i: 'ᵢ',
	j: 'ⱼ',
	n: 'ₙ',
	k: 'ₖ'
};

const small = (map, sign) => (_, a, b) => {
	const s = a ?? b;
	return [...s].every((c) => c in map)
		? [...s].map((c) => map[c]).join('')
		: `${sign}${s.length > 1 ? `(${s})` : s}`;
};
const wrap = (s) => (/^[^\s+\-−=/]*$/.test(s) ? s : `(${s})`);

export function texToText(tex) {
	let s = tex
		.replace(/\\(left|right|displaystyle|,|;|!|:)(?![a-zA-Z])/g, '')
		.replace(/\\\\/g, '; ');
	s = s.replace(/\\(begin|end)\{[^}]*\}/g, '').replace(/&/g, ' ');
	s = s.replace(/\\([a-zA-Z]+)(?![a-zA-Z{])\s?/g, (m, n) => {
		if (n in MARK) return m;
		const c = SYMBOLS[n] ?? n + ' ';
		return /[≤≥≠≈~∝→⇒∈]/.test(c) && m.endsWith(' ') ? c + ' ' : c;
	});
	// innermost braces first
	for (let i = 0; i < 12; i++) {
		const was = s;
		s = s
			.replace(
				/\\(hat|bar|overline|tilde|dot)(?:\{([^{}]*)\}|\s*([^\s{}\\]))/g,
				(_, m, a, b) => (a ?? b) + MARK[m]
			)
			.replace(/\^(?:\{([^{}]*)\}|([^\s{}\\]))/g, small(UP, '^'))
			.replace(/_(?:\{([^{}]*)\}|([^\s{}\\]))/g, small(DOWN, '_'))
			.replace(
				/\\[dt]?frac\{([^{}]*)\}\{([^{}]*)\}(?=(\w?))/g,
				(_, a, b, next) => `${wrap(a)}/${wrap(b)}${next ? ' ' : ''}`
			)
			.replace(/\s*\\xrightarrow\{([^{}]*)\}\s*/g, (_, a) => ` →${{ P: 'ᴾ', p: 'ᵖ', d: 'ᵈ', D: 'ᴰ' }[a.trim()] ?? `(${a})`} `)
			.replace(/\\sqrt\{([^{}]*)\}/g, (_, a) => `√${wrap(a)}`)
			.replace(/\\(text|mathrm|mathbf|mathbb|mathcal|operatorname)\{([^{}]*)\}/g, '$2');
		if (s === was) break;
	}
	return s
		.replace(/\\([{}%$#_&])/g, '$1')
		.replace(/\s+/g, ' ')
		.trim();
}

/** text with every LaTeX equation written out in symbols */
export const mathToText = (text) =>
	splitMath(text, { plain: false })
		.map((p) => p.text ?? texToText(p.tex))
		.join('');
