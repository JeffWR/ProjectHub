<script>
	// One interactive graph. Claude (or the page) picks the kind and how it starts; the student
	// moves the sliders, presses play, or draws new samples. The maths is in academic/graphs.js.
	import { onDestroy } from 'svelte';
	import RichText from '$lib/math/RichText.svelte';
	import { mathToText } from '$lib/math/text.js';
	import { KINDS, settle } from '$lib/academic/graphs.js';
	import Segmented from '$lib/components/ui/Segmented.svelte';
	import Picker from '$lib/components/ui/Picker.svelte';
	import { Play, Pause, Dices } from 'lucide-svelte';

	export let kind;
	export let set = {};

	const H = 250;
	const M = { l: 38, r: 12, t: 20, b: 26 };
	let w = 560;
	let seed = 1;
	let v = {};
	let was = '';
	$: if (KINDS[kind] && was !== (was = kind + JSON.stringify(set))) {
		pause();
		v = settle(kind, set);
	}
	$: k = KINDS[kind];
	$: controls = k ? k.controls(v) : [];
	$: d = k ? k.draw(v, seed) : null;
	$: px = (x) => M.l + ((x - d.x[0]) / (d.x[1] - d.x[0])) * (w - M.l - M.r);
	$: py = (y) => H - M.b - ((y - d.y[0]) / (d.y[1] - d.y[0])) * (H - M.t - M.b);
	const show = (n) => String(+n.toFixed(Math.abs(n) < 0.1 ? 3 : 2));

	function ticks([a, b], n) {
		const raw = (b - a) / n;
		const p = 10 ** Math.floor(Math.log10(raw));
		const s = [1, 2, 5, 10].map((m) => m * p).find((x) => x >= raw);
		const out = [];
		for (let t = Math.ceil(a / s - 1e-9) * s; t <= b + s * 1e-6; t += s) out.push(+t.toFixed(6));
		return out;
	}
	$: path = (pts) => pts.map((p, i) => `${i ? 'L' : 'M'}${px(p[0]).toFixed(1)} ${py(p[1]).toFixed(1)}`).join('');
	$: fill = (pts) => (pts.length ? `${path(pts)}L${px(pts.at(-1)[0])} ${py(0)}L${px(pts[0][0])} ${py(0)}Z` : '');
	$: legend = d ? [...new Map(d.marks.filter((m) => m.s && m.name).map((m) => [m.name, m])).values()] : [];

	function change(key, value) {
		v = settle(kind, { ...v, [key]: value });
	}
	function choose(key, value) {
		// another distribution or model has sliders of its own, which start at their usual place
		pause();
		v = settle(kind, { [key]: value });
	}

	// play moves the main slider from one end to the other
	const reduced = typeof matchMedia !== 'undefined' && matchMedia('(prefers-reduced-motion: reduce)').matches;
	let frame = 0;
	function pause() {
		if (frame) cancelAnimationFrame(frame);
		frame = 0;
	}
	function play() {
		const c = controls.find((x) => x.key === k.play);
		const from = v[c.key] >= c.max ? c.min : v[c.key];
		const ms = 6000 * ((c.max - from) / (c.max - c.min));
		let t0;
		const go = (t) => {
			t0 ??= t;
			const at = Math.min(1, (t - t0) / ms);
			change(c.key, from + (c.max - from) * at);
			frame = at < 1 ? requestAnimationFrame(go) : 0;
		};
		frame = requestAnimationFrame(go);
	}
	onDestroy(pause);

	// the values under the pointer
	let hover = null;
	function over(e) {
		const r = e.currentTarget.getBoundingClientRect();
		const x = d.x[0] + ((e.clientX - r.left - M.l) / (w - M.l - M.r)) * (d.x[1] - d.x[0]);
		if (d.plain || x < d.x[0] || x > d.x[1]) return (hover = null);
		const rows = [];
		for (const m of d.marks) {
			if (m.quiet || m.thin || m.type === 'dots' || !m.name) continue;
			if (m.bars) {
				const b = m.bars.find((q) => x >= q[0] && x < q[1]);
				if (b) rows.push([m, b[2]]);
			} else if (m.pts?.length) {
				const p = m.pts.reduce((a, q) => (Math.abs(q[0] - x) < Math.abs(a[0] - x) ? q : a));
				rows.push([m, p[1]]);
			}
		}
		hover = rows.length ? { x, rows } : null;
	}
</script>

{#if d}
	<figure class="graph">
		<figcaption>
			<strong><RichText text={k.title} /></strong>
			<span class="keys">
				{#each legend as m (m.name)}<span class="key s{m.s} {m.type}"><i></i><RichText text={m.name} /></span>{/each}
			</span>
		</figcaption>
		<div class="plot" bind:clientWidth={w}>
			<svg
				width={w}
				height={H}
				role="img"
				aria-label="{k.title}. {mathToText(d.say)}"
				on:pointermove={over}
				on:pointerleave={() => (hover = null)}
			>
				{#if !d.plain}
					{#each ticks(d.y, 4) as t}
						<line class="grid" x1={M.l} x2={w - M.r} y1={py(t)} y2={py(t)} />
						<text x={M.l - 6} y={py(t) + 4} text-anchor="end">{t}</text>
					{/each}
				{/if}
				{#each ticks(d.x, w < 420 ? 4 : 7) as t}
					<text x={px(t)} y={H - 8} text-anchor="middle">{t}</text>
				{/each}
				<line class="axis" x1={M.l} x2={w - M.r} y1={H - M.b} y2={H - M.b} />
				{#each d.marks as m}
					{#if m.type === 'area'}
						<path class="wash s{m.s}" class:deep={m.quiet} d={fill(m.pts)} />
						{#if !m.quiet}<path class="line s{m.s}" d={path(m.pts)} />{/if}
					{:else if m.type === 'line'}
						<path class="line s{m.s}" class:thin={m.thin} d={path(m.pts)} />
					{:else if m.type === 'bars'}
						{#each m.bars as b}
							<rect
								class="bar s{m.s}"
								x={px(b[0]) + 0.75}
								width={Math.max(1, px(b[1]) - px(b[0]) - 1.5)}
								style="y: {py(Math.min(b[2], d.y[1]))}px; height: {Math.max(0, py(0) - py(Math.min(b[2], d.y[1])))}px"
							/>
						{/each}
					{:else if m.type === 'sticks'}
						{#each m.pts as p}
							<rect class="bar s{m.s}" x={px(p[0]) - 4} width="8" rx="2" style="y: {py(p[1])}px; height: {Math.max(0, py(0) - py(p[1]))}px" />
						{/each}
					{:else if m.type === 'dots'}
						{#each m.pts as p}<circle class="dot s{m.s}" class:big={m.big} cx={px(p[0])} cy={py(p[1])} r={m.big ? 7 : 3.5} />{/each}
					{:else if m.type === 'spans'}
						{#each m.spans as s}<line class="line s{m.s}" x1={px(Math.max(d.x[0], s[0]))} x2={px(Math.min(d.x[1], s[1]))} y1={py(s[2])} y2={py(s[2])} />{/each}
					{:else if m.type === 'band'}
						{#each m.y as y}<line class="line s{m.s}" x1={M.l} x2={w - M.r} y1={py(y)} y2={py(y)} />{/each}
					{:else if m.type === 'ref' && m.x >= d.x[0] && m.x <= d.x[1]}
						<line class="ref" x1={px(m.x)} x2={px(m.x)} y1={M.t - 4} y2={H - M.b} />
						<text
							class="name"
							x={px(m.x) + (px(m.x) > w - 90 ? -5 : 5)}
							y={M.t + 4}
							text-anchor={px(m.x) > w - 90 ? 'end' : 'start'}>{mathToText(m.name)}</text
						>
					{/if}
				{/each}
				{#if hover}<line class="cross" x1={px(hover.x)} x2={px(hover.x)} y1={M.t} y2={H - M.b} />{/if}
			</svg>
			{#if hover}
				<div class="tip" class:left={px(hover.x) > w / 2} style="--x: {px(hover.x)}px">
					<b>{show(hover.x)}</b>
					{#each hover.rows as [m, y]}<span class="key s{m.s} {m.type}"><i></i><RichText text={m.name} /> {show(y)}</span>{/each}
				</div>
			{/if}
		</div>
		<p class="say" aria-live={frame ? 'off' : 'polite'}><RichText text={d.say} /></p>
		<div class="controls">
			{#each controls as c (c.key)}
				{#if c.options}
					<div class="choice">
						<span><RichText text={c.label} /></span>
						{#if c.options.length > 3}
							<Picker size="sm" label={mathToText(c.label)} value={v[c.key]} options={c.options.map((o) => ({ value: o, label: o }))} on:change={(e) => choose(c.key, e.detail)} />
						{:else}
							<Segmented size="sm" label={mathToText(c.label)} value={v[c.key]} options={c.options.map((o) => ({ value: o, label: o }))} on:change={(e) => choose(c.key, e.detail)} />
						{/if}
					</div>
				{:else}
					<label>
						<span><RichText text={c.label} /> <b>{v[c.key]}</b></span>
						<input
							type="range"
							min={c.min}
							max={c.max}
							step={c.step}
							value={v[c.key]}
							style="--at: {((v[c.key] - c.min) / (c.max - c.min)) * 100}%"
							aria-label={mathToText(c.label)}
							on:input={(e) => {
								pause();
								change(c.key, +e.currentTarget.value);
							}}
						/>
					</label>
				{/if}
			{/each}
		</div>
		<div class="buttons">
			{#if !reduced}
				<button type="button" class="sbtn" on:click={() => (frame ? pause() : play())}
					>{#if frame}<Pause size={15} /> Pause{:else}<Play size={15} /> Play{/if}</button
				>
			{/if}
			{#if k.random}<button type="button" class="sbtn" on:click={() => (seed += 1)}><Dices size={15} /> {k.random}</button>{/if}
		</div>
	</figure>
{/if}

<style>
	.graph {
		--one: #3987e5; /* checked for colour blindness on the light and dark themes */
		--two: #d95926;
		margin: 0;
		min-width: 0;
		padding: 16px;
		border: 1px solid var(--border);
		border-radius: 16px;
		background: var(--surface);
		color: var(--text-primary);
	}
	.s1 {
		--c: var(--one);
	}
	.s2 {
		--c: var(--two);
	}
	figcaption {
		display: flex;
		flex-wrap: wrap;
		gap: 4px 16px;
		align-items: baseline;
		margin-bottom: 8px;
	}
	.keys {
		display: flex;
		flex-wrap: wrap;
		gap: 2px 14px;
	}
	.key {
		display: inline-flex;
		align-items: center;
		gap: 6px;
		font-size: 0.82rem;
		color: var(--text-secondary);
	}
	.key i {
		width: 14px;
		height: 3px;
		border-radius: 2px;
		background: var(--c);
	}
	.key.bars i,
	.key.sticks i,
	.key.dots i {
		width: 9px;
		height: 9px;
	}
	.key.dots i {
		border-radius: 50%;
	}
	.plot {
		position: relative;
		min-width: 0;
	}
	svg {
		display: block;
		max-width: 100%;
		touch-action: pan-y;
	}
	text {
		font-size: 11px;
		fill: var(--text-muted);
	}
	text.name {
		fill: var(--text-secondary);
		paint-order: stroke;
		stroke: var(--surface);
		stroke-width: 3px;
	}
	.grid {
		stroke: var(--border);
	}
	.axis {
		stroke: var(--border-strong, var(--border));
	}
	.line {
		fill: none;
		stroke: var(--c);
		stroke-width: 2;
		stroke-linejoin: round;
		stroke-linecap: round;
	}
	.line.thin {
		stroke-width: 1.5;
		opacity: 0.75;
	}
	.wash {
		fill: var(--c);
		opacity: 0.12;
	}
	.wash.deep {
		opacity: 0.35;
	}
	.bar {
		fill: var(--c);
		opacity: 0.85;
		transition:
			y 0.25s ease-out,
			height 0.25s ease-out;
	}
	.dot {
		fill: var(--c);
		opacity: 0.6;
	}
	.dot.big {
		opacity: 1;
		stroke: var(--surface);
		stroke-width: 2;
	}
	.ref {
		stroke: var(--text-muted);
		stroke-width: 1.5;
		stroke-dasharray: 4 4;
	}
	.cross {
		stroke: var(--text-muted);
	}
	.tip {
		position: absolute;
		top: 22px;
		left: calc(var(--x) + 10px);
		display: flex;
		flex-direction: column;
		gap: 2px;
		padding: 7px 10px;
		border: 1px solid var(--border);
		border-radius: 10px;
		background: var(--surface);
		font-size: 0.82rem;
		pointer-events: none;
		white-space: nowrap;
	}
	.tip.left {
		transform: translateX(calc(-100% - 20px));
	}
	.say {
		margin: 8px 0 12px;
		min-height: 1.6em;
		font-size: 0.95rem;
	}
	.controls {
		display: grid;
		grid-template-columns: repeat(auto-fit, minmax(190px, 1fr));
		gap: 12px 20px;
	}
	.choice {
		grid-column: 1 / -1;
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		gap: 8px 12px;
	}
	.controls span {
		font-size: 0.86rem;
		color: var(--text-secondary);
	}
	.controls b {
		float: right;
		color: var(--text-primary);
		font-variant-numeric: tabular-nums;
	}
	input {
		width: 100%;
		height: 28px;
		margin: 0;
		appearance: none;
		background: linear-gradient(to right, var(--one) var(--at), var(--border-strong) var(--at)) center / 100% 4px no-repeat;
		cursor: pointer;
	}
	input::-webkit-slider-thumb {
		appearance: none;
		width: 18px;
		height: 18px;
		border-radius: 50%;
		background: var(--one);
	}
	input::-moz-range-thumb {
		width: 18px;
		height: 18px;
		border: 0;
		border-radius: 50%;
		background: var(--one);
	}
	.buttons {
		display: flex;
		flex-wrap: wrap;
		gap: 8px;
		margin-top: 12px;
	}
	@media (prefers-reduced-motion: reduce) {
		.bar {
			transition: none;
		}
	}
</style>
