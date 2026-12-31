// Typesets LaTeX with KaTeX. KaTeX is only downloaded the first time a page has an equation
// to show, so pages without math cost nothing extra; until it arrives (a moment, once) the
// equation shows as its source text.
import { writable } from 'svelte/store';

/** (tex, display, src) => html, or null until KaTeX is loaded */
export const typeset = writable(null);

export const escapeHtml = (s) =>
	String(s)
		.replace(/&/g, '&amp;')
		.replace(/</g, '&lt;')
		.replace(/>/g, '&gt;')
		.replace(/"/g, '&quot;');

/** @param {{ renderToString: Function }} katex */
export const makeTypeset = (katex) => {
	const cache = new Map();
	return (tex, display = false, src = tex) => {
		const key = (display ? 'd' : 'i') + tex;
		if (!cache.has(key)) {
			let html = null;
			try {
				// trust stays off: notes can't add links, images or styles through an equation
				html = katex.renderToString(tex, {
					displayMode: display,
					throwOnError: true,
					strict: false
				});
			} catch {
				// not valid LaTeX: show what was written rather than an error
			}
			if (cache.size > 2000) cache.clear();
			cache.set(key, html);
		}
		return cache.get(key) ?? `<span class="math-src">${escapeHtml(src)}</span>`;
	};
};

let loading = null;
export function loadTypeset() {
	loading ??= Promise.all([import('katex'), import('katex/dist/katex.min.css')])
		.then(([k]) => typeset.set(makeTypeset(k.default ?? k)))
		.catch(() => (loading = null)); // offline: the source text stays, and the next page tries again
	return loading;
}
