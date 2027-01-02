// Makes answers easy to type or say: words become symbols, spoken maths becomes an equation,
// and code keeps its indentation. Pure, so it is tested.

const GREEK = {
	alpha: 'α', beta: 'β', gamma: 'γ', delta: 'δ', epsilon: 'ε', theta: 'θ', lambda: 'λ', mu: 'μ', pi: 'π',
	rho: 'ρ', sigma: 'σ', tau: 'τ', phi: 'φ', chi: 'χ', psi: 'ψ', omega: 'ω', infinity: '∞', infty: '∞'
}; // prettier-ignore
const NAMES = Object.keys(GREEK).join('|');
const MARKS = { bar: '\u0304', hat: '\u0302', tilde: '\u0303' };

/**
 * "lambda hat" -> λ̂, "xbar" -> x̄, "sqrt" -> √, "<=" -> ≤. While typing, a word changes once
 * something follows it, so "pi" can still become "pivot"; with `done` the last word changes too.
 */
export function symbols(s, done = false) {
	const end = done ? '(?![A-Za-z])' : '(?=[^A-Za-z])';
	return s
		.replace(new RegExp(`(?<![A-Za-z\\\\])(${NAMES})(?= ?(?:bar|hat|tilde)${end}|${end})`, 'gi'), (w) => {
			const g = GREEK[w.toLowerCase()];
			return /^[A-Z][a-z]/.test(w) && /^(gamma|delta|theta|lambda|sigma|phi|psi|omega)$/i.test(w) ? g.toUpperCase() : g;
		})
		.replace(new RegExp(`(?<![A-Za-z])([A-Za-zα-ωΑ-Ω]) ?(bar|hat|tilde)${end}`, 'g'), (_, x, m) => (x + MARKS[m]).normalize('NFC'))
		.replace(new RegExp(`(?<![A-Za-z\\\\])sqrt${end}`, 'g'), '√')
		.replace(new RegExp(`(?<![A-Za-z\\\\])sum${end}`, 'g'), 'Σ')
		.replace(new RegExp(`(?<![A-Za-z\\\\])prod${end}`, 'g'), '∏')
		.replace(/<=/g, '≤')
		.replace(/>=/g, '≥')
		.replace(/!=/g, '≠')
		.replace(/\+-/g, '±');
}

const SPOKEN = [
	[/\b(the )?square root of\b/g, '√'], [/\b(the )?sum of\b/g, 'Σ'], [/\b(the )?product of\b/g, '∏'],
	[/\bis equal to\b|\bequals\b/g, '='], [/\bdivided by\b|\bover\b/g, '/'], [/\btimes\b/g, '·'],
	[/\bplus or minus\b/g, '±'], [/\bplus\b/g, '+'], [/\bminus\b|\bnegative\b/g, '-'],
	[/ squared\b/g, '^2'], [/ cubed\b/g, '^3'], [/\bto the (?:power of )?/g, '^'], [/\bpoint\b(?= ?\d)/g, '.'],
	[/\bnatural log of\b|\blog of\b/g, 'ln'],
	[/\bopen (?:paren|parenthesis|bracket)\b/g, '('], [/\bclose (?:paren|parenthesis|bracket)\b/g, ')']
];
const DIGITS = ['zero', 'one', 'two', 'three', 'four', 'five', 'six', 'seven', 'eight', 'nine', 'ten'];

/** "one over x bar" -> 1/x̄ */
export function heardMath(said) {
	let s = ` ${said.toLowerCase().replace(/[.?!]$/, '')} `;
	// digits first: "zero point five" needs them to know the point is a decimal one
	s = s.replace(new RegExp(`\\b(${DIGITS.join('|')})\\b`, 'g'), (w) => DIGITS.indexOf(w));
	for (const [a, b] of SPOKEN) s = s.replace(a, b);
	return symbols(s, true)
		.replace(/\s*([/^])\s*/g, '$1')
		.replace(/(\d)\s*\.\s*(\d(?: \d)*)/g, (_, a, b) => `${a}.${b.replace(/ /g, '')}`)
		.replace(/√\s+/g, '√')
		.replace(/\^-\s*([^+\-=·/]+?)(?=\s*(?:[+\-=·/]|$))/g, '^(-$1)')
		.replace(/(^|[=(/])\s*-\s+/g, '$1-')
		.replace(/\s+/g, ' ')
		.trim();
}

/** Enter in a code box: the same indentation, one step more after a line that opens a block. */
export function newLine(before) {
	const line = before.split('\n').at(-1);
	return '\n' + /^\s*/.exec(line)[0] + (/[:{([]\s*$/.test(line) ? '    ' : '');
}

/** The steps in another order than they were written, the same one every time. */
export function shuffled(list, seed) {
	let h = 7;
	for (const c of seed) h = (h * 31 + c.charCodeAt(0)) >>> 0;
	const out = [...list];
	for (let i = out.length - 1; i > 0; i--) {
		h = (Math.imul(h, 1664525) + 1013904223) >>> 0;
		const j = Math.floor((h / 2 ** 32) * (i + 1));
		[out[i], out[j]] = [out[j], out[i]];
	}
	return out.length > 1 && out.every((x, i) => x === list[i]) ? [...out.slice(1), out[0]] : out;
}
