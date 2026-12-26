<script>
	// The Study war table view of the Study map: decks per course, weeks left to right.
	// Clicking a topic traces its chain and opens its notes in the panel.
	import { onMount, onDestroy, createEventDispatcher } from 'svelte';
	import { runCanvas, resolveColor } from '$lib/study/viz/common.js';
	import { createTable, weekNow } from '$lib/study/viz/wartable.js';

	export let root; // tree root from buildTree
	export let selected = null;
	export let focusKey = null; // a course node_key, or null for every course
	export let colorOf = () => 'var(--color-primary)';
	export let quarterStart = new Date(2027, 0, 4); // Winter 2027, week 1 Monday

	const dispatch = createEventDispatcher();
	let canvas;
	let stop = () => {};
	const colors = new Map();
	const view = createTable({
		colorOf: (course) => {
			if (!colors.has(course)) colors.set(course, resolveColor(canvas, colorOf(course)));
			return colors.get(course);
		},
		onSelect: (key) => dispatch('select', key),
		week: weekNow(quarterStart)
	});

	onMount(() => {
		view.setTree(root);
		stop = runCanvas(canvas, view);
	});
	onDestroy(() => stop());

	let lastRoot = null;
	$: if (canvas && root && root !== lastRoot) {
		lastRoot = root;
		view.setTree(root);
	}
	$: if (canvas) view.setSelected(selected);
	$: if (canvas && !selected) view.showCourse(focusKey);
</script>

<canvas bind:this={canvas} class="viz" aria-label="Study war table of your courses"></canvas>

<style>
	.viz {
		display: block;
		width: 100%;
		height: 100%;
		min-height: 520px;
		background: #05080b;
		touch-action: none;
	}
</style>
