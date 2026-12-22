// A small, safe markdown renderer for study notes: headings, bold/italic, inline code,
// fenced code, lists, tables, block math ($$...$$, shown as a formula block), links
// (http and https only). Everything is HTML-escaped first, so note text can never inject
// markup. Enough for the notes; not a general markdown engine.

const esc = (s) =>
	s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');

function inline(s) {
	const codes = [];
	let t = esc(s).replace(/`([^`]+)`/g, (_, c) => `\u0000${codes.push(c) - 1}\u0000`);
	t = t
		.replace(/\$([^$\n]{1,200})\$/g, '<span class="math">$1</span>')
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
	return t.replace(/\u0000(\d+)\u0000/g, (_, i) => `<code>${esc(codes[+i])}</code>`);
}

const cells = (row) =>
	row
		.trim()
		.replace(/^\||\|$/g, '')
		.split('|')
		.map((c) => c.trim());

export function renderMarkdown(md = '') {
	const lines = String(md).replace(/\r\n/g, '\n').split('\n');
	const out = [];
	let list = null; // 'ul' | 'ol'
	let para = [];
	const flushPara = () => {
		if (para.length) out.push(`<p>${para.map(inline).join('<br>')}</p>`);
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
			out.push(`<pre><code>${esc(body.join('\n'))}</code></pre>`);
			continue;
		}
		if (/^\$\$/.test(t)) {
			flush();
			const body = [t.replace(/^\$\$/, '')];
			if (!/\$\$$/.test(t.slice(2)) || t === '$$') {
				while (++i < lines.length && !/\$\$\s*$/.test(lines[i])) body.push(lines[i]);
				if (i < lines.length) body.push(lines[i].replace(/\$\$\s*$/, ''));
			} else body[0] = body[0].replace(/\$\$$/, '');
			out.push(`<div class="math-block">${esc(body.join('\n').trim())}</div>`);
			continue;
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
			out.push(`<h${lvl}>${inline(h[2])}</h${lvl}>`);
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
				`<div class="table"><table><thead><tr>${head.map((c) => `<th>${inline(c)}</th>`).join('')}</tr></thead><tbody>${rows
					.map((r) => `<tr>${r.map((c) => `<td>${inline(c)}</td>`).join('')}</tr>`)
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
				`<li>${inline(li[2].replace(/^\[([ x])\]\s*/i, (_, x) => (x.trim() ? '✓ ' : '')))}</li>`
			);
			continue;
		}
		if (list && /^\s{2,}\S/.test(line)) {
			// continuation of a list item
			out[out.length - 1] = out[out.length - 1].replace(/<\/li>$/, ` ${inline(t)}</li>`);
			continue;
		}
		closeList();
		para.push(t.startsWith('>') ? t.replace(/^>\s?/, '') : t);
	}
	flush();
	return out.join('\n');
}
