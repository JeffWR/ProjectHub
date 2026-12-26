<script>
	// The Knowledge swarm view of the Study map: the full sci-fi swarm with its battle layer,
	// your command ship and fleet, and styles. Same tree, same selection: clicking a body flies
	// to it and opens its notes in the panel, and picking a node in the panel flies here.
	import { onMount, onDestroy, createEventDispatcher } from 'svelte';
	import { runCanvas } from '$lib/study/viz/common.js';
	import { createCommandSwarm, STYLES } from '$lib/study/viz/command.js';
	import { toCommandTree, toMats, EXAMS } from '$lib/study/viz/commandData.js';
	import { loadAnimations } from '$lib/study/viz/animations.js';
	import { LINKS } from '$lib/study/viz/links.js';
	import { weekNow } from '$lib/study/viz/wartable.js';

	export let root; // tree root from buildTree
	export let selected = null;
	export let focusKey = null; // a course node_key, or null for every course
	export let notes = null; // { [subtopic node_key]: content }, for the study-material dots
	export let quarterStart = new Date(2027, 0, 4); // Winter 2027, week 1 Monday

	const dispatch = createEventDispatcher();
	let canvas;
	let view = null;
	let stop = () => {};
	let lib = null; // the animations, once loaded
	let ready = false;
	let ui = { anim: false, boarded: false, battle: true, fast: false, hours: 4, session: false, panel: false };
	let style =
		(typeof localStorage !== 'undefined' && localStorage.getItem('study-swarm-style')) || 'ender';
	// readiness is modelled week by week; before week 4 the battle uses week 4, as the prototype did
	const week = Math.max(4, weekNow(quarterStart));

	const sync = () => {
		if (!view) return;
		ui = {
			anim: !!view.animOpen,
			boarded: view.focus === view.ship,
			battle: view.battle,
			fast: !!view.fast,
			hours: view.hours ?? 4,
			session: !!view.session || !!view.returning,
			panel: view.showPanel
		};
	};
	function build() {
		if (!canvas || !root || !ready) return;
		stop();
		const keep = view && { hours: view.hours, battle: view.battle, spent: view.spentToday };
		const tree = toCommandTree(root, lib);
		view = createCommandSwarm({
			tree,
			mats: toMats(tree, notes || {}),
			related: LINKS,
			exams: EXAMS,
			anim: lib?.swarm({
				reduced: matchMedia('(prefers-reduced-motion: reduce)').matches
			}),
			week,
			onSelect: (key) => dispatch('select', key),
			onChange: sync
		});
		if (keep)
			Object.assign(view, { hours: keep.hours, battle: keep.battle, spentToday: keep.spent });
		view.setStyle(style);
		if (selected) view.setSelected(selected);
		else if (focusKey) view.showCourse(focusKey);
		stop = runCanvas(canvas, view);
		sync();
	}
	onMount(async () => {
		// without the animations the swarm still works, so a failed download is not an error
		lib = await loadAnimations().catch(() => null);
		ready = true;
		build();
	});
	// while an animation plays in the swarm: Space pauses, up and down move a step
	function keydown(e) {
		if (!view?.animOpen || ![' ', 'ArrowUp', 'ArrowDown'].includes(e.key)) return;
		if (e.target.closest?.('input, textarea, button, a, summary')) return;
		if (view.key(e)) e.preventDefault();
	}
	onDestroy(() => stop());
	const timer = setInterval(sync, 400);
	onDestroy(() => clearInterval(timer));

	let lastRoot = null,
		lastNotes = null;
	$: if (canvas && (root !== lastRoot || notes !== lastNotes)) {
		lastRoot = root;
		lastNotes = notes;
		build();
	}
	$: if (view) view.setSelected(selected);
	$: if (view && !selected) view.showCourse(focusKey);

	function pickStyle(id) {
		style = id;
		view?.setStyle(id);
		try {
			localStorage.setItem('study-swarm-style', id);
		} catch {
			/* private mode */
		}
	}
	const act = (f) => () => {
		if (view) f(view);
		sync();
	};
</script>

<svelte:window on:keydown={keydown} />

<div class="wrap" data-style={style}>
	<canvas bind:this={canvas} class="viz" aria-label="Knowledge swarm of your courses"></canvas>
	{#if !ui.boarded && !ui.anim}
		<div class="bar">
			<div class="row">
				<button class="b" on:click={act((v) => v.setFocus(v.ship, true))}>Board your ship</button>
				<button class="b" class:on={ui.battle} on:click={act((v) => (v.battle = !v.battle))}
					>{ui.battle ? 'Battle on' : 'Battle off'}</button
				>
				<button class="b hot" disabled={!ui.battle || ui.session} on:click={act((v) => v.attack())}
					>Attack · 25 min</button
				>
				<button class="b" class:on={ui.fast} on:click={act((v) => (v.fast = !v.fast))}
					>{ui.fast ? 'Preview 60× on' : 'Preview 60×'}</button
				>
				<span class="hours">
					<button
						class="b mini"
						aria-label="Half an hour less today"
						on:click={act((v) => (v.hours = Math.max(0, (v.hours ?? 4) - 0.5)))}>−</button
					>
					<span class="hv">{ui.hours} h today</span>
					<button
						class="b mini"
						aria-label="Half an hour more today"
						on:click={act((v) => (v.hours = Math.min(10, (v.hours ?? 4) + 0.5)))}>+</button
					>
				</span>
				<button class="b" class:on={ui.panel} on:click={act((v) => (v.showPanel = !v.showPanel))}
					>{ui.panel ? 'Hide details' : 'Details'}</button
				>
			</div>
			<div class="row styles" role="radiogroup" aria-label="Style">
				{#each STYLES as s}
					<button
						class="chip"
						role="radio"
						aria-checked={style === s.id}
						class:on={style === s.id}
						on:click={() => pickStyle(s.id)}>{s.label}</button
					>
				{/each}
			</div>
		</div>
	{/if}
</div>

<style>
	.wrap {
		position: relative;
		width: 100%;
		height: 100%;
		min-height: 520px;
		--lab: #ff8a3a;
	}
	.wrap[data-style='ultron'] {
		--lab: #ff4a3a;
	}
	.wrap[data-style='prometheus'] {
		--lab: #59e3a6;
	}
	.wrap[data-style='matrix'] {
		--lab: #3dff6e;
	}
	.wrap[data-style='dune'] {
		--lab: #ffb36b;
	}
	.viz {
		display: block;
		width: 100%;
		height: 100%;
		background: #05080b;
		touch-action: none;
	}
	.bar {
		position: absolute;
		top: 10px;
		right: 12px;
		display: flex;
		flex-direction: column;
		align-items: flex-end;
		gap: 6px;
		pointer-events: none;
		max-width: calc(100% - 360px);
	}
	.row {
		display: flex;
		flex-wrap: wrap;
		justify-content: flex-end;
		gap: 6px;
		pointer-events: auto;
	}
	.b,
	.chip {
		font:
			600 11px/1 ui-monospace,
			'IBM Plex Mono',
			monospace;
		letter-spacing: 0.04em;
		text-transform: uppercase;
		color: #cfe3ee;
		background: rgba(5, 8, 11, 0.7);
		border: 1px solid rgba(207, 227, 238, 0.22);
		border-radius: 4px;
		padding: 7px 10px;
		cursor: pointer;
	}
	.b:hover,
	.chip:hover {
		border-color: var(--lab);
	}
	.b.on,
	.chip.on {
		color: #05080b;
		background: var(--lab);
		border-color: var(--lab);
	}
	.b.hot {
		color: var(--lab);
		border-color: var(--lab);
	}
	.b:disabled {
		opacity: 0.4;
		cursor: default;
	}
	.chip {
		padding: 5px 8px;
		font-size: 10px;
	}
	.hours {
		display: inline-flex;
		align-items: center;
		gap: 4px;
	}
	.hv {
		font:
			600 11px/1 ui-monospace,
			monospace;
		color: #cfe3ee;
		min-width: 74px;
		text-align: center;
	}
	.mini {
		padding: 6px 8px;
	}
	@media (max-width: 700px) {
		.bar {
			max-width: calc(100% - 24px);
			top: auto;
			bottom: 40px;
		}
	}
</style>
