<script>
	// The Knowledge graph view of the Study map: every topic, idea and relationship of the three
	// courses. It has its own details panel (what a topic builds on, leads to and contrasts with),
	// so a click explores the graph, and "Open my notes" opens the page's notes panel.
	import { onMount, onDestroy, createEventDispatcher } from 'svelte';
	import { NotebookPen } from 'lucide-svelte';
	import { runCanvas, resolveColor } from '$lib/study/viz/common.js';
	import { graphIdOf, notesKeyOf } from '$lib/study/viz/graphKeys.js';
	import { loadAnimations } from '$lib/study/viz/animations.js';

	export let root; // tree root from buildTree
	export let byKey; // node_key -> tree node
	export let selected = null;
	export let focusKey = null; // a course node_key, or null for every course
	export let busy = false; // an animation is playing on top, so the keys are its
	export let colorOf = () => 'var(--color-primary)';

	const dispatch = createEventDispatcher();
	let canvas;
	let graph = null;
	let failed = false;
	let gone = false;
	let open = null; // graph id of what is open in the graph
	let stop = () => {};

	onMount(async () => {
		try {
			const [{ KnowledgeGraph }, { COURSE_GRAPH }, lib] = await Promise.all([
				import('$lib/study/viz/knowledge-graph.js'),
				import('$lib/study/viz/course-graph-data.js'),
				loadAnimations().catch(() => null)
			]);
			if (gone) return;
			const title = (id) => root.children.find((c) => graphIdOf(c) === id)?.course;
			const colors = {
				main: '#ff8a3a',
				second: '#5fd0ff',
				courses: COURSE_GRAPH.courses.map((c) => resolveColor(canvas, colorOf(title(c.id))))
			};
			graph = KnowledgeGraph.create({
				data: COURSE_GRAPH,
				colors: () => colors,
				animationOf: (id) => (lib?.info(id) ? id : undefined),
				playAnimation: (id) => dispatch('play', id),
				before: [
					{ name: 'Stats 120A', topic: 'STATS120B-T01' },
					{ name: 'CS 178', topic: 'CS171-T17' }
				]
			});
			const draw = graph.draw.bind(graph);
			graph.draw = (...a) => {
				draw(...a);
				const id = graph.sel?.id ?? null;
				if (id === open) return;
				open = id;
				// while the notes are open they follow the graph
				const key = id && notesKeyOf(id);
				if (selected && key && key !== selected) dispatch('select', key);
			};
			stop = runCanvas(canvas, graph, { scale: false });
		} catch {
			failed = true;
		}
	});
	onDestroy(() => {
		gone = true;
		stop();
	});

	$: notes = open && byKey.get(notesKeyOf(open));

	// the page's selection moves the graph, unless the graph is already on something it covers
	function follow(key) {
		if (!key || notesKeyOf(graph.sel?.id) === key) return;
		graph.setSelected(graphIdOf(byKey.get(key)));
		open = graph.sel?.id ?? null;
	}
	$: if (graph) follow(selected);
	let shownCourse = null;
	$: if (graph && focusKey !== shownCourse) {
		shownCourse = focusKey;
		if (!selected) graph.showCourse(graphIdOf(byKey.get(focusKey)));
	}

	function keydown(e) {
		if (busy || !graph?.key(e)) return;
		e.preventDefault();
		e.stopPropagation();
	}
</script>

<div class="wrap">
	<!-- svelte-ignore a11y-no-noninteractive-tabindex a11y-no-noninteractive-element-interactions -->
	<canvas
		bind:this={canvas}
		class="viz"
		tabindex="0"
		aria-label="Knowledge graph of your courses. Left and right arrows walk the topics, Escape goes back"
		on:keydown={keydown}
	></canvas>
	{#if failed}
		<p class="msg">The knowledge graph didn't load. Reload the page to try again.</p>
	{:else if notes && notes.node_key !== selected}
		<button type="button" class="notes" on:click={() => dispatch('select', notes.node_key)}>
			<NotebookPen size={15} /> Open my notes: {notes.title}
		</button>
	{/if}
</div>

<style>
	.wrap {
		position: relative;
		width: 100%;
		height: 100%;
		min-height: 520px;
	}
	.viz {
		position: absolute;
		inset: 0;
		display: block;
		width: 100%;
		height: 100%;
		background: #06080b;
		touch-action: none;
	}
	.viz:focus-visible {
		outline-offset: -3px;
	}
	.msg {
		position: absolute;
		inset: 0;
		display: grid;
		place-items: center;
		margin: 0;
		color: #a9b6c2;
	}
	.notes {
		position: absolute;
		top: 12px;
		left: 12px;
		display: inline-flex;
		align-items: center;
		gap: 8px;
		max-width: calc(100% - 24px);
		padding: 9px 15px;
		border-radius: 999px;
		border: 1px solid rgba(207, 227, 238, 0.3);
		background: rgba(6, 10, 14, 0.85);
		color: #eef4f8;
		font-size: 0.88rem;
		font-weight: 600;
		cursor: pointer;
	}
	.notes:hover {
		border-color: #ff8a3a;
	}
</style>
