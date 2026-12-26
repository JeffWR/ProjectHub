// Shared helpers for the Study map's canvas views (swarm, graph, war table).
import { enableMath } from '../../math/canvas.js';

export const TAU = Math.PI * 2;
export const clamp = (x, a, b) => (x < a ? a : x > b ? b : x);
export const lerp = (a, b, u) => a + (b - a) * u;
export const ease = (x) => (x < 0 ? 0 : x > 1 ? 1 : x * x * (3 - 2 * x));
export const now = () => performance.now() / 1000;
export function rnd(s) {
	return () => (s = (s * 16807) % 2147483647) / 2147483647;
}
export function hashSeed(str) {
	let s = 7;
	for (const ch of str) s = ((s * 31 + ch.charCodeAt(0)) % 2147483646) + 1;
	return s;
}
/** '#rrggbb' + alpha -> '#rrggbbaa' */
export const hexA = (c, a) =>
	c +
	Math.round(clamp(a, 0, 1) * 255)
		.toString(16)
		.padStart(2, '0');
/** Blend two '#rrggbb' colours: u = 0 gives a, 1 gives b. */
export function mix(a, b, u) {
	const p = (c, i) => parseInt(c.slice(1 + i * 2, 3 + i * 2), 16);
	return (
		'#' +
		[0, 1, 2]
			.map((i) =>
				Math.round(lerp(p(a, i), p(b, i), u))
					.toString(16)
					.padStart(2, '0')
			)
			.join('')
	);
}
export function txt(g, s, x, y, col, size, bold, align) {
	g.font = (bold ? '600 ' : '') + size + 'px system-ui, sans-serif';
	g.fillStyle = col;
	g.textAlign = align || 'start';
	g.fillText(s, x, y);
	g.textAlign = 'start';
}

/** Any CSS colour, including 'var(--x)', -> '#rrggbb' so alpha can be added to it. */
export function resolveColor(el, css, fallback = '#ff8a3a') {
	let c = css || fallback;
	const m = /^var\((--[^),]+)/.exec(c);
	if (m) c = getComputedStyle(el).getPropertyValue(m[1]).trim() || fallback;
	const g = document.createElement('canvas').getContext('2d');
	g.fillStyle = fallback;
	g.fillStyle = c;
	const out = g.fillStyle;
	return /^#[0-9a-f]{6}$/i.test(out) ? out : fallback;
}

/**
 * Runs a view on a canvas: sizes it for the screen, calls view.draw every frame, and
 * passes the pointer through (move, click, drag, wheel). On a big monitor the view draws in
 * larger units, so its text and lines grow with the rest of the site. Returns a stop function.
 */
export function runCanvas(canvas, view) {
	const g = enableMath(canvas.getContext('2d')); // labels typeset their equations
	const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;
	let w = 0,
		h = 0,
		ui = 1,
		last = now(),
		raf = 0,
		down = null,
		dragged = false;
	const fit = () => {
		const r = canvas.getBoundingClientRect(),
			d = devicePixelRatio || 1;
		ui = parseFloat(getComputedStyle(document.documentElement).fontSize) / 16 || 1;
		w = r.width / ui;
		h = r.height / ui;
		canvas.width = Math.round(r.width * d);
		canvas.height = Math.round(r.height * d);
		g.setTransform(d * ui, 0, 0, d * ui, 0, 0);
	};
	const ro = new ResizeObserver(fit);
	ro.observe(canvas);
	fit();
	const frame = () => {
		const t = now(),
			dt = Math.min(0.05, t - last);
		last = t;
		g.clearRect(0, 0, w, h);
		if (w > 0 && h > 0) view.draw(g, w, h, t, dt, reduce);
		raf = requestAnimationFrame(frame);
	};
	raf = requestAnimationFrame(frame);
	const pos = (e) => {
		const r = canvas.getBoundingClientRect();
		return [(e.clientX - r.left) / ui, (e.clientY - r.top) / ui];
	};
	const onMove = (e) => {
		const [x, y] = pos(e);
		if (down) {
			const dx = x - down[0];
			if (Math.abs(dx) > 3) dragged = true;
			if (dragged) view.drag?.(dx, y - down[1]);
			down = [x, y];
		}
		view.move?.(x, y);
		canvas.style.cursor = view.hover ? 'pointer' : down && dragged ? 'grabbing' : 'default';
	};
	const onDown = (e) => {
		down = pos(e);
		dragged = false;
		view.dragging = true;
	};
	const onUp = (e) => {
		if (down && !dragged) view.click?.(...pos(e));
		down = null;
		view.dragging = false;
	};
	const onLeave = () => {
		view.hover = null;
		down = null;
		view.dragging = false;
	};
	const onWheel = (e) => {
		if (!view.wheel) return;
		e.preventDefault();
		view.wheel(e.deltaY, ...pos(e));
	};
	canvas.addEventListener('pointermove', onMove);
	canvas.addEventListener('pointerdown', onDown);
	canvas.addEventListener('pointerup', onUp);
	canvas.addEventListener('pointerleave', onLeave);
	canvas.addEventListener('wheel', onWheel, { passive: false });
	return () => {
		cancelAnimationFrame(raf);
		ro.disconnect();
		canvas.removeEventListener('pointermove', onMove);
		canvas.removeEventListener('pointerdown', onDown);
		canvas.removeEventListener('pointerup', onUp);
		canvas.removeEventListener('pointerleave', onLeave);
		canvas.removeEventListener('wheel', onWheel);
	};
}
