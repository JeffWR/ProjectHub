// Equations on a canvas. enableMath(context) teaches one 2D context to typeset: after it,
// fillText, strokeText and measureText draw the equations in a string (found by split.js) in
// real math type and the rest of the string as before. The drawing code doesn't change, so
// this also covers course-animations.js, which is a built copy we don't edit.
//
// KaTeX lays an equation out once in a hidden element; its glyphs, fraction bars and root
// signs are read back as positions and cached. Until KaTeX and its fonts have arrived, or
// where there is no page (tests), the text is drawn as it was written.
import { get } from 'svelte/store';
import { splitMath } from './split.js';
import { typeset, loadTypeset } from './render.js';
import { texToText } from './text.js';

const EM = 100; // equations are measured at this size, then scaled
const SCALE = 1.1; // math type runs small next to the site's font
const STACK = 24; // px: in smaller labels a stacked fraction is too small to read, so σ/√n stays on one line
const MOST = 1500; // labels with live numbers make new strings all the time

const remember = (cache, key, make) => {
	if (cache.has(key)) return cache.get(key);
	const v = make();
	if (v === undefined) return null; // not ready: ask again next frame
	if (cache.size >= MOST) cache.clear();
	cache.set(key, v);
	return v;
};

const strings = new Map();
/** the pieces of a string, or null when it has no equation */
const piecesOf = (s, slash) =>
	remember(strings, (slash ? '/' : ' ') + s, () => {
		const parts = splitMath(s, { slash });
		return parts.some((p) => p.tex != null) ? parts : null;
	});

let host = null;
let pen = null;
const waiting = new Set();
/** is this font here? If not, fetch it */
function fontReady(font) {
	if (document.fonts.check(font)) return true;
	if (!waiting.has(font)) {
		waiting.add(font);
		document.fonts.load(font).then(
			() => waiting.delete(font),
			() => {} // it failed: stays in the set, so the text stays plain instead of retrying every frame
		);
	}
	return false;
}

const layouts = new Map();
/**
 * Where everything in an equation goes, in ems from the start of its baseline.
 * null: can't be typeset. undefined: not ready yet.
 */
function measure(tex) {
	const html = get(typeset);
	if (!html) {
		loadTypeset();
		return undefined;
	}
	if (!host) {
		host = document.createElement('div');
		host.setAttribute('aria-hidden', 'true');
		host.style.cssText = `position:fixed;left:0;top:0;visibility:hidden;pointer-events:none;white-space:nowrap;line-height:1.2;font-size:${EM}px`;
		document.body.append(host);
		pen = document.createElement('canvas').getContext('2d');
	}
	host.innerHTML = `<i style="display:inline-block;width:0;height:0"></i>${html(tex)}`;
	const root = host.querySelector('.katex-html');
	if (!root) return null; // not valid LaTeX
	root.closest('.katex').style.fontSize = `${EM}px`;
	const zero = host.firstChild.getBoundingClientRect();
	const at = (x, y) => [(x - zero.left) / EM, (y - zero.bottom) / EM];
	const out = { width: 0, glyphs: [], bars: [], paths: [] };
	let ready = true;

	const walk = document.createTreeWalker(root, NodeFilter.SHOW_TEXT);
	const range = document.createRange();
	for (let n = walk.nextNode(); n; n = walk.nextNode()) {
		const s = n.data.replace(/\u200b/g, '');
		if (!s.trim()) continue;
		// copied out now: a computed style goes blank once its element is removed
		const { fontStyle, fontWeight, fontFamily, fontSize } = getComputedStyle(n.parentElement);
		const face = (px) => `${fontStyle} ${fontWeight} ${px}px ${fontFamily}`;
		if (!fontReady(face(EM))) {
			ready = false;
			continue;
		}
		const size = parseFloat(fontSize);
		pen.font = face(size);
		range.selectNodeContents(n);
		const r = range.getBoundingClientRect();
		const [x, y] = at(r.left, r.top + pen.measureText(s).fontBoundingBoxAscent);
		out.glyphs.push({ s, x, y, size: size / EM, face });
	}
	for (const el of root.querySelectorAll('.frac-line, .overline-line, .underline-line')) {
		const r = el.getBoundingClientRect();
		const h = parseFloat(getComputedStyle(el).borderBottomWidth);
		const [x, y] = at(r.left, r.bottom - h);
		out.bars.push({ x, y, w: r.width / EM, h: h / EM });
	}
	for (const svg of root.querySelectorAll('svg')) {
		const box = svg.viewBox.baseVal;
		const r = svg.getBoundingClientRect();
		// the drawing is far wider than needed and is cut to its box
		const cut = (svg.closest('.hide-tail') ?? svg).getBoundingClientRect();
		const [x, y] = at(r.left, r.top);
		for (const path of svg.querySelectorAll('path'))
			out.paths.push({
				shape: new Path2D(path.getAttribute('d')),
				x,
				y,
				k: Math.max(r.width / box.width, r.height / box.height) / EM,
				w: cut.width / EM,
				h: cut.height / EM
			});
	}
	out.width = root.getBoundingClientRect().width / EM;
	host.textContent = '';
	return ready ? out : undefined;
}
const layoutOf = (tex) => remember(layouts, tex, () => measure(tex));

const sizeOf = (font) => parseFloat(/([\d.]+)px/.exec(font)?.[1] ?? 10);

/** @param {CanvasRenderingContext2D} g */
export function enableMath(g) {
	if (typeof document === 'undefined' || !document.fonts || g.fillText.math) return g;
	const plain = {
		fillText: g.fillText.bind(g),
		strokeText: g.strokeText.bind(g),
		measureText: g.measureText.bind(g)
	};

	/** the string as pieces with widths, or null to draw it the ordinary way */
	const plan = (s) => {
		const em = sizeOf(g.font) * SCALE;
		const parts = piecesOf(s, em < STACK);
		if (!parts) return null;
		let width = 0;
		const run = parts.map((p) => {
			const eq = p.tex == null ? null : layoutOf(p.tex);
			// not ready, or not valid: never show LaTeX source
			const text = eq ? '' : (p.text ?? (/[\\{]/.test(p.src) ? texToText(p.tex) : p.src));
			const piece = { eq, text, x: width };
			width += eq ? eq.width * em : plain.measureText(text).width;
			return piece;
		});
		return { run, width, em };
	};

	const equation = (eq, x, y, em, how) => {
		const outline = how === 'strokeText';
		for (const c of eq.glyphs) {
			g.font = c.face(c.size * em);
			plain[how](c.s, x + c.x * em, y + c.y * em);
		}
		for (const b of eq.bars) {
			const h = Math.max(b.h * em, 0.7);
			g[outline ? 'strokeRect' : 'fillRect'](x + b.x * em, y + b.y * em, b.w * em, h);
		}
		for (const p of eq.paths) {
			g.save();
			g.translate(x + p.x * em, y + p.y * em);
			const spill = outline ? g.lineWidth / 2 : 0;
			g.beginPath();
			g.rect(-spill, -spill, p.w * em + spill * 2, p.h * em + spill * 2);
			g.clip();
			g.scale(p.k * em, p.k * em);
			if (outline) {
				g.lineWidth /= p.k * em;
				g.stroke(p.shape);
			} else g.fill(p.shape);
			g.restore();
		}
	};

	const draw = (how) => {
		const drawn = (s, x, y, ...rest) => {
			const todo = plan(String(s));
			if (!todo) return plain[how](s, x, y, ...rest);
			const { font, textAlign } = g;
			if (textAlign === 'center') x -= todo.width / 2;
			else if (textAlign === 'right' || textAlign === 'end') x -= todo.width;
			g.textAlign = 'left';
			for (const p of todo.run) {
				if (p.eq) equation(p.eq, x + p.x, y, todo.em, how);
				else {
					g.font = font;
					plain[how](p.text, x + p.x, y);
				}
			}
			g.font = font;
			g.textAlign = textAlign;
		};
		drawn.math = true;
		return drawn;
	};
	g.fillText = draw('fillText');
	g.strokeText = draw('strokeText');
	g.measureText = (s) => {
		const todo = plan(String(s));
		return todo ? { width: todo.width } : plain.measureText(s);
	};
	return g;
}
