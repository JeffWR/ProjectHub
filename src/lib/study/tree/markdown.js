// A small, safe markdown renderer for study notes: headings, bold/italic, inline code,
// fenced code, lists, tables, links (http and https only) and equations, which are found by
// $lib/math and typeset by the function passed in ($typeset; without it, their source shows). Everything is HTML-escaped first, so note text can never inject
// markup. Enough for the notes; not a general markdown engine.

import { splitMath } from '../../math/split.js';
import { wholeMath } from '../../math/plain.js';
import { escapeHtml as esc } from '../../math/render.js';

const source = (tex, display, src) => `<span class="math-src">${esc(src)}</span>`;

function inline(s, typeset) {
	const codes = [];
	const math = [];
	// code and equations step aside first, so their * _ | and < are left alone
	let t = s
		.replace(/[\u0000\u0001]/g, '')
		.replace(/`([^`]+)`/g, (_, c) => `\u0000${codes.push(c) - 1}\u0000`);
	t = splitMath(t.replace(/\\\*/g, '∗')) // \* is a star, not the start of *emphasis*
		.map(
			(p) =>
				p.text ??
				`\u0001${math.push(typeset(p.tex, p.display, p.src.replace(/∗/g, '\\*'))) - 1}\u0001`
		)
		.join('');
	t = esc(t)
		.replace(/\*\*([^*]+?)\*\*/g, '<strong>$1</strong>')
		.replace(/(^|[^*\w])\*([^*\n]+?)\*(?!\w)/g, '$1<em>$2</em>')
		.replace(
			/\[\[([^\]|]+)(?:\|([^\]]+))?\]\]/g,
			(_, a, b) => `<span class="wikilink">${b ?? a}</span>`
		)
		.replace(
			/\[([^\]]+)\]\((https?:\/\/[^\s)]+)\)/g,
			(_, label, url) => `<a href="${url}" target="_blank" rel="noopener noreferrer">${label}</a>`
		)
		.replace(
			/(^|[\s(])(https?:\/\/[^\s<)]+[^\s<).,;:])/g,
			(_, pre, url) =>
				`${pre}<a href="${url}" target="_blank" rel="noopener noreferrer">${url.replace(/^https?:\/\//, '')}</a>`
		);
	return t
		.replace(/∗/g, '*')
		.replace(/\u0001(\d+)\u0001/g, (_, i) => math[+i])
		.replace(/\u0000(\d+)\u0000/g, (_, i) => `<code>${esc(codes[+i])}</code>`);
}

// equations on their own lines: [opens with, closes with, keep both in the LaTeX]
const BLOCKS = [
	['$$', '$$'],
	['\\[', '\\]'],
	...['align', 'align*', 'aligned', 'equation', 'equation*', 'gather', 'gather*', 'cases'].map(
		(e) => [`\\begin{${e}}`, `\\end{${e}}`, true]
	)
];

const cells = (row) =>
	row
		.trim()
		.replace(/^\||\|$/g, '')
		.replace(/\$[^$]+\$/g, (m) => m.replace(/\|/g, '\\|')) // |x| inside an equation isn't a new cell
		.split(/(?<!\\)\|/)
		.map((c) => c.replace(/\\\|/g, '|').trim());

/** @param {string} md @param {((tex: string, display?: boolean, src?: string) => string) | null} [typeset] */
export function renderMarkdown(md = '', typeset = null) {
	const tex = typeset ?? source;
	const text = (s) => inline(s, tex);
	const cell = (s) => {
		const eq = wholeMath(s);
		return eq ? tex(eq, false, s) : text(s);
	};
	const lines = String(md).replace(/\r\n/g, '\n').split('\n');
	const out = [];
	let list = null; // 'ul' | 'ol'
	let para = [];
	const flushPara = () => {
		if (para.length) out.push(`<p>${para.map(text).join('<br>')}</p>`);
		para = [];
	};
	const closeList = () => {
		if (list) out.push(`</${list}>`);
		list = null;
	};
	const flush = () => {
		flushPara();
		closeList();
	};
	for (let i = 0; i < lines.length; i++) {
		const line = lines[i];
		const t = line.trim();
		if (/^```/.test(t)) {
			flush();
			const body = [];
			while (++i < lines.length && !/^```/.test(lines[i].trim())) body.push(lines[i]);
			if (/^```(math|latex|tex)$/i.test(t)) {
				const src = body.join('\n');
				out.push(
					`<div class="math-block">${tex(src.replace(/^\s*\$\$|\$\$\s*$/g, ''), true, src)}</div>`
				);
				continue;
			}
			out.push(`<pre><code>${esc(body.join('\n'))}</code></pre>`);
			continue;
		}
		const block = BLOCKS.find(([open]) => t.startsWith(open));
		if (block) {
			const [open, close, keep] = block;
			let j = i;
			let src = t;
			while (!src.includes(close, open.length) && j + 1 < lines.length) src += '\n' + lines[++j];
			src = src.trim();
			// anything after the equation means it sits in a sentence, which inline handles
			if (
				src.indexOf(close, open.length) === src.length - close.length &&
				src.length > open.length
			) {
				flush();
				i = j;
				const body = keep ? src : src.slice(open.length, -close.length).trim();
				out.push(`<div class="math-block">${tex(body, true, src)}</div>`);
				continue;
			}
		}
		if (!t) {
			flush();
			continue;
		}
		if (/^-{3,}$/.test(t)) {
			flush();
			out.push('<hr>');
			continue;
		}
		const h = t.match(/^(#{1,6})\s+(.*)$/);
		if (h) {
			flush();
			const lvl = Math.min(6, h[1].length + 2); // notes' ## and ### sit under the panel's own headings
			out.push(`<h${lvl}>${text(h[2])}</h${lvl}>`);
			continue;
		}
		if (/^\|.*\|$/.test(t) && /^\|?\s*:?-{2,}/.test((lines[i + 1] ?? '').trim())) {
			flush();
			const head = cells(t);
			i++;
			const rows = [];
			while (i + 1 < lines.length && /^\|.*\|$/.test(lines[i + 1].trim()))
				rows.push(cells(lines[++i]));
			out.push(
				`<div class="table"><table><thead><tr>${head.map((c) => `<th>${text(c)}</th>`).join('')}</tr></thead><tbody>${rows
					.map((r) => `<tr>${r.map((c) => `<td>${cell(c)}</td>`).join('')}</tr>`)
					.join('')}</tbody></table></div>`
			);
			continue;
		}
		const li = t.match(/^([-*+]|\d+[.)])\s+(.*)$/);
		if (li) {
			flushPara();
			const kind = /\d/.test(li[1]) ? 'ol' : 'ul';
			if (list !== kind) {
				closeList();
				out.push(`<${kind}>`);
				list = kind;
			}
			out.push(
				`<li>${text(li[2].replace(/^\[([ x])\]\s*/i, (_, x) => (x.trim() ? '✓ ' : '')))}</li>`
			);
			continue;
		}
		if (list && /^\s{2,}\S/.test(line)) {
			// continuation of a list item
			out[out.length - 1] = out[out.length - 1].replace(/<\/li>$/, () => ` ${text(t)}</li>`);
			continue;
		}
		closeList();
		para.push(t.startsWith('>') ? t.replace(/^>\s?/, '') : t);
	}
	flush();
	return out.join('\n');
}
