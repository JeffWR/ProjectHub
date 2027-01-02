// Splits any text into plain pieces and equations. Every place on the site that shows text
// goes through here (RichText.svelte, renderMarkdown), so the rules live in one file:
//   $$…$$  \[…\]  \begin{…}…\end{…}   an equation on its own line
//   $…$  \(…\)                        an equation inside a sentence
//   SE = σ/√n, θ̂ = 1/x̄, P(A | B)      equations typed as plain symbols (plain.js)
//   \$                                a real dollar sign
// "$5 and $10" is money: a closing $ can't have a space before it or a digit after it.
import { findPlainMath } from './plain.js';

const EXPLICIT = new RegExp(
	[
		'\\$\\$([\\s\\S]+?)\\$\\$',
		'\\\\\\[([\\s\\S]+?)\\\\\\]',
		'(\\\\begin\\{([a-z]+\\*?)\\}[\\s\\S]+?\\\\end\\{\\4\\})',
		'\\\\\\(([\\s\\S]+?)\\\\\\)',
		'(?<![\\\\$])\\$(?![\\s$])((?:\\\\[\\s\\S]|[^$\\\\\\n])+?)(?<!\\s)\\$(?![\\d$])'
	].join('|'),
	'g'
);
// links, [[wikilinks]] and renderMarkdown's code placeholders are never equations
const KEEP = /(https?:\/\/\S+|\[\[[^\]]*\]\]|\u0000\d+\u0000)/;
// $20/month … $: money, even though a second $ follows
// $0.98$, $1/2$ or $3/n$ on its own is a number, not money
const NUMBER = /^\d[\d,.]*(\/(\d[\d,.]*|[a-zA-Z]))?$/;
const MONEY = /^\d[\d,.]*\s*([kKmMbB]\b|\/|[a-z]{2,}\b|[-–]\s*$|$)[^\\^_=]*$/;

/**
 * @returns {({ text: string } | { tex: string, display: boolean, src: string })[]}
 */
export function splitMath(text, { plain = true, slash = false } = {}) {
	const s = String(text ?? '');
	const out = [];
	const words = (t) => {
		if (!t) return;
		if (!plain) return out.push({ text: t });
		t.split(KEEP).forEach((bit, k) => {
			let at = 0;
			if (k % 2 === 0)
				for (const m of findPlainMath(bit, { slash })) {
					if (m.start > at) out.push({ text: bit.slice(at, m.start) });
					out.push({ tex: m.tex, display: false, src: bit.slice(m.start, m.end) });
					at = m.end;
				}
			if (at < bit.length) out.push({ text: bit.slice(at) });
		});
	};
	let at = 0;
	EXPLICIT.lastIndex = 0;
	for (let m; (m = EXPLICIT.exec(s)); ) {
		const [src, block, bracket, env, , paren, inline] = m;
		if (inline != null && MONEY.test(inline) && !NUMBER.test(inline)) {
			EXPLICIT.lastIndex = m.index + 1;
			continue;
		}
		words(s.slice(at, m.index));
		const tex = (block ?? bracket ?? env ?? paren ?? inline).trim();
		out.push({ tex, display: inline == null && paren == null, src });
		at = m.index + src.length;
	}
	words(s.slice(at));
	for (const p of out) if (p.text) p.text = p.text.replace(/\\\$/g, '$');
	return out;
}

/** Is there an equation in this text? */
export const hasMath = (text) => splitMath(text).some((p) => p.tex != null);
