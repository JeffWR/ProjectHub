<script>
	// The Study map: every course as a radial tree (course > topic > subtopic). Hovering or
	// focusing a node lights up its path back to the centre; clicking selects it. Drag to
	// pan, scroll or use the +/− buttons to zoom. Draws what it is handed; no data access.
	import { createEventDispatcher } from 'svelte';
	import { radialLayout, linkPath, labelTransform, pathTo } from '$lib/study/tree/layout.js';
	import { Plus, Minus, Maximize2 } from 'lucide-svelte';

	/** tree node to draw at the centre (from buildTree) */
	export let root;
	/** key -> node map from buildTree, for paths */
	export let byKey;
	export let selected = null;
	/** course name -> CSS colour */
	export let colorOf = () => 'var(--color-primary)';

	const dispatch = createEventDispatcher();

	$: one = root.kind === 'course';
	$: rings = one ? [0, 150, 330] : [0, 125, 255, 390];
	$: pos = radialLayout(root, { rings, gap: one ? 0 : 2 });
	$: nodes = flatten(root);
	$: links = nodes
		.filter((n) => n !== root)
		.map((n) => ({ from: n.parent_key, to: n.node_key, course: n.course }));
	$: outer = rings[rings.length - 1];
	$: extent = outer + 240;

	function flatten(n, out = []) {
		out.push(n);
		n.children.forEach((c) => flatten(c, out));
		return out;
	}

	let hover = null;
	$: active = hover ?? selected;
	$: shown = active && pos.has(active);
	$: lit = new Set(shown ? pathTo(byKey, active) : []);

	// ── pan and zoom ──
	let view = { k: 1, x: 0, y: 0 };
	let svg;
	let drag = null;
	let moved = false;
	$: (root, (view = { k: 1, x: 0, y: 0 })); // reset when the centre changes
	const clamp = (k) => Math.min(4, Math.max(0.5, k));
	function toSvg(e) {
		const r = svg.getBoundingClientRect();
		const s = (2 * extent) / Math.min(r.width, r.height);
		return { x: (e.clientX - r.left - r.width / 2) * s, y: (e.clientY - r.top - r.height / 2) * s };
	}
	function zoomAt(f, p = { x: 0, y: 0 }) {
		const k = clamp(view.k * f);
		const ratio = k / view.k;
		view = { k, x: p.x - (p.x - view.x) * ratio, y: p.y - (p.y - view.y) * ratio };
	}
	function wheel(e) {
		e.preventDefault();
		zoomAt(Math.exp(-e.deltaY * 0.0015), toSvg(e));
	}
	function down(e) {
		if (e.button !== 0) return;
		drag = { start: toSvg(e), x: view.x, y: view.y, id: e.pointerId };
		moved = false;
	}
	function move(e) {
		if (!drag) return;
		const p = toSvg(e);
		const dx = p.x - drag.start.x;
		const dy = p.y - drag.start.y;
		if (!moved && Math.hypot(dx, dy) < 6) return;
		if (!moved) svg.setPointerCapture(drag.id);
		moved = true;
		view = { ...view, x: drag.x + dx, y: drag.y + dy };
	}
	function up() {
		drag = null;
	}

	function pick(n) {
		if (moved) return; // the end of a drag is not a click
		dispatch('select', n.node_key);
	}
	function key(e, n) {
		if (e.key === 'Enter' || e.key === ' ') {
			e.preventDefault();
			dispatch('select', n.node_key);
		}
	}

	const R = { root: 9, course: 7.5, topic: 5, subtopic: 4 };
	const size = (n) => (n.children.length ? (R[n.kind] ?? 5) : n.kind === 'course' ? R.course : 4);
	// labels: leaves along the spoke; inner nodes beside the node, pushed outward and
	// nudged apart where two would overlap
	function inner(p) {
		if (p.r === 0) return { x: 0, y: 24, anchor: 'middle' };
		const sin = Math.sin(p.angle);
		const anchor = Math.abs(sin) < 0.2 ? 'middle' : sin > 0 ? 'start' : 'end';
		return {
			x: p.x + sin * 12 + (anchor === 'start' ? 4 : anchor === 'end' ? -4 : 0),
			y: p.y - Math.cos(p.angle) * 12 + 4,
			anchor
		};
	}
	function placeInner(nodes, pos) {
		const out = new Map();
		const boxes = [];
		const hits = (b) => boxes.some((o) => b.x1 < o.x2 && b.x2 > o.x1 && b.y1 < o.y2 && b.y2 > o.y1);
		const box = (l, w) => {
			const x1 = l.anchor === 'start' ? l.x : l.anchor === 'end' ? l.x - w : l.x - w / 2;
			return { x1, x2: x1 + w, y1: l.y - 12, y2: l.y + 3 };
		};
		for (const n of nodes) {
			if (!n.children.length && n.kind !== 'root') continue;
			const p = pos.get(n.node_key);
			const l = inner(p);
			const w = n.title.length * (n.kind === 'course' || n.kind === 'root' ? 8.6 : 6.9);
			const dir = p.y >= 0 ? 1 : -1; // move away from the centre line
			let b = box(l, w);
			for (let i = 0; i < 6 && hits(b); i++) {
				l.y += 13 * dir;
				b = box(l, w);
			}
			boxes.push(b);
			out.set(n.node_key, l);
		}
		return out;
	}
	$: innerLabels = placeInner(nodes, pos);
	const MAX = 30;
	const short = (t) => (t.length > MAX ? t.slice(0, MAX - 1).trimEnd() + '…' : t);
</script>

<div class="map">
	<!-- svelte-ignore a11y-no-static-element-interactions -->
	<svg
		bind:this={svg}
		viewBox="{-extent} {-extent} {2 * extent} {2 * extent}"
		class:dim={shown}
		class:dragging={moved && drag}
		on:wheel={wheel}
		on:pointerdown={down}
		on:pointermove={move}
		on:pointerup={up}
		on:pointercancel={up}
		role="group"
		aria-label="Study map"
	>
		<g transform="translate({view.x} {view.y}) scale({view.k})">
			{#each rings.slice(1) as r}
				<circle class="ring" {r} />
			{/each}
			{#each links as l (l.to)}
				<path
					class="link"
					class:on={lit.has(l.to)}
					style="--c: {colorOf(l.course)}"
					d={linkPath(pos.get(l.from), pos.get(l.to))}
				/>
			{/each}
			{#each nodes as n (n.node_key)}
				{@const p = pos.get(n.node_key)}
				{@const leaf = !n.children.length}
				<!-- svelte-ignore a11y-no-noninteractive-tabindex -->
				<g
					class="node {n.kind}"
					class:leaf
					class:on={lit.has(n.node_key)}
					class:sel={selected === n.node_key}
					style="--c: {n.course ? colorOf(n.course) : 'var(--text-primary)'}"
					tabindex="0"
					role="button"
					aria-pressed={selected === n.node_key}
					aria-label={n.title}
					on:mouseenter={() => (hover = n.node_key)}
					on:mouseleave={() => (hover = null)}
					on:focus={() => (hover = n.node_key)}
					on:blur={() => (hover = null)}
					on:click={() => pick(n)}
					on:keydown={(e) => key(e, n)}
				>
					<circle class="hit" cx={p.x} cy={p.y} r={14} />
					<circle class="dot" cx={p.x} cy={p.y} r={size(n)} />
					<title>{n.title}</title>
					{#if leaf && p.r > 0}
						{@const t = labelTransform(p, 9)}
						<text
							class="label leaf-label"
							transform={t.transform}
							text-anchor={t.anchor}
							dy="0.32em">{short(n.title)}</text
						>
					{:else}
						{@const t = innerLabels.get(n.node_key)}
						<text class="label" x={t.x} y={t.y} text-anchor={t.anchor}>{n.title}</text>
					{/if}
				</g>
			{/each}
		</g>
	</svg>
	<div class="zoom" aria-label="Zoom">
		<button type="button" title="Zoom in" on:click={() => zoomAt(1.25)}><Plus size={15} /></button>
		<button type="button" title="Zoom out" on:click={() => zoomAt(0.8)}><Minus size={15} /></button>
		<button type="button" title="Fit" on:click={() => (view = { k: 1, x: 0, y: 0 })}
			><Maximize2 size={14} /></button
		>
	</div>
</div>

<style>
	.map {
		position: relative;
		width: 100%;
		height: 100%;
		min-height: 420px;
	}
	svg {
		width: 100%;
		height: 100%;
		display: block;
		touch-action: none;
		user-select: none;
		cursor: grab;
	}
	svg.dragging {
		cursor: grabbing;
	}
	.ring {
		fill: none;
		stroke: var(--border);
		stroke-dasharray: 2 6;
	}
	.link {
		fill: none;
		stroke: var(--c);
		stroke-opacity: 0.38;
		stroke-width: 1.3;
		transition:
			stroke-opacity 0.15s,
			stroke-width 0.15s;
	}
	.node {
		cursor: pointer;
		outline: none;
	}
	.hit {
		fill: transparent;
	}
	.dot {
		fill: var(--c);
		stroke: var(--surface);
		stroke-width: 2;
		transition: r 0.15s;
	}
	.node.leaf .dot {
		fill: var(--surface);
		stroke: var(--c);
		stroke-width: 1.6;
	}
	.label {
		fill: var(--text-secondary);
		font-size: 11.5px;
		paint-order: stroke;
		stroke: var(--surface);
		stroke-width: 4px;
		stroke-linejoin: round;
		transition:
			fill 0.15s,
			opacity 0.15s;
		pointer-events: none;
	}
	.leaf-label {
		font-size: 11px;
		stroke-width: 3px;
	}
	.node.topic:not(.leaf) .label {
		fill: var(--text-primary);
		font-weight: 600;
		font-size: 12px;
	}
	.node.course .label,
	.node.root .label {
		fill: var(--text-primary);
		font-weight: 700;
		font-size: 15px;
	}
	/* something is hovered or selected: fade the rest, light the path */
	svg.dim .link {
		stroke-opacity: 0.12;
	}
	svg.dim .node .label {
		opacity: 0.35;
	}
	svg.dim .link.on {
		stroke-opacity: 1;
		stroke-width: 2.6;
	}
	svg.dim .node.on .label {
		opacity: 1;
		fill: var(--text-primary);
		font-weight: 650;
	}
	.node.on .dot {
		fill: var(--c);
	}
	.node.sel .dot {
		stroke: var(--text-primary);
		stroke-width: 2.4;
	}
	.node:focus-visible .hit {
		stroke: var(--c);
		stroke-width: 1.5;
	}
	.zoom {
		position: absolute;
		right: 12px;
		bottom: 12px;
		display: flex;
		flex-direction: column;
		gap: 4px;
	}
	.zoom button {
		width: 32px;
		height: 32px;
		display: grid;
		place-items: center;
		border-radius: 10px;
		border: 1px solid var(--border);
		background: var(--surface);
		color: var(--text-secondary);
		cursor: pointer;
	}
	.zoom button:hover {
		color: var(--text-primary);
		background: var(--surface-hover);
	}
</style>
