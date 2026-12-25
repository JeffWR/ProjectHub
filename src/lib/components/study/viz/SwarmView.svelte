<script>
	// The Knowledge swarm view of the Study map. Same tree, same selection: clicking a body
	// flies to it and opens its notes in the panel, and picking a node in the panel flies here.
	import { onMount, onDestroy, createEventDispatcher } from 'svelte';
	import { runCanvas, resolveColor } from '$lib/study/viz/common.js';
	import { createSwarm } from '$lib/study/viz/swarm.js';

	export let root; // tree root from buildTree
	export let selected = null;
	export let focusKey = null; // a course node_key, or null for every course
	export let colorOf = () => 'var(--color-primary)';

	const dispatch = createEventDispatcher();
	let canvas;
	let stop = () => {};
	const colors = new Map();
	const view = createSwarm({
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

<canvas bind:this={canvas} class="viz" aria-label="Knowledge swarm of your courses"></canvas>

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
