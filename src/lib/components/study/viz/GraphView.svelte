<script>
	// The Knowledge graph view of the Study map. Same tree, same selection: clicking a point
	// zooms to it and opens its notes in the panel, and picking a node in the panel zooms here.
	import { onMount, onDestroy, createEventDispatcher } from 'svelte';
	import { runCanvas, resolveColor } from '$lib/study/viz/common.js';
	import { createGraph } from '$lib/study/viz/graph.js';

	export let root; // tree root from buildTree
	export let selected = null;
	export let focusKey = null; // a course node_key, or null for every course
	export let colorOf = () => 'var(--color-primary)';

	const dispatch = createEventDispatcher();
	let canvas;
	let stop = () => {};
	const colors = new Map();
	const view = createGraph({
		colorOf: (course) => {
			if (!colors.has(course)) colors.set(course, resolveColor(canvas, colorOf(course)));
			return colors.get(course);
		},
		onSelect: (key) => dispatch('select', key)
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

<canvas bind:this={canvas} class="viz" aria-label="Knowledge graph of your courses"></canvas>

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
