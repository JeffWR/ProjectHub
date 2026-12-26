<script>
	// The Study war table view of the Study map: the sci-fi war table on your full course graph,
	// lying flat. Clicking a topic traces what it rests on and unlocks, and opens its notes.
	import { onMount, onDestroy, createEventDispatcher } from 'svelte';
	import { runCanvas } from '$lib/study/viz/common.js';
	import { createWarRoom } from '$lib/study/viz/warroom.js';
	import { COURSE_GRAPH } from '$lib/study/viz/course-graph-data.js';
	import { EXAMS } from '$lib/study/viz/commandData.js';
	import { LINKS } from '$lib/study/viz/links.js';
	import { notesKeyOf, graphIdOf } from '$lib/study/viz/graphNotes.js';
	import { weekNow } from '$lib/study/viz/wartable.js';

	export let selected = null;
	export let focusKey = null; // a course node_key, or null for every course
	export let quarterStart = new Date(2027, 0, 4); // Winter 2027, week 1 Monday

	const dispatch = createEventDispatcher();
	let canvas;
	let stop = () => {};
	const style =
		(typeof localStorage !== 'undefined' && localStorage.getItem('study-swarm-style')) || 'ender';
	// readiness is modelled week by week; before week 4 it uses week 4, as the prototype did
	const view = createWarRoom({
		graph: COURSE_GRAPH,
		exams: EXAMS,
		related: LINKS,
		week: Math.max(4, weekNow(quarterStart)),
		style,
		onSelect: (gid) => {
			const key = gid && notesKeyOf(gid);
			if (key) dispatch('select', key);
		}
	});
	const COURSE_INDEX = { 'stats-120b': 0, 'cs-161': 1, 'cs-171': 2 };

	onMount(() => (stop = runCanvas(canvas, view)));
	onDestroy(() => stop());

	$: if (canvas && selected) view.selectGraphId(graphIdOf(selected));
	$: if (canvas) view.showCourseIndex(focusKey in COURSE_INDEX ? COURSE_INDEX[focusKey] : -1);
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
