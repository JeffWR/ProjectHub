<script>
	// /study: the Study map. Every course as one tree (course > topic > subtopic). Hover a
	// node to see its path, click it for its notes: video, visual, reading, explanation,
	// practice. Notes come from the vault through scripts/vault-to-tree.mjs; the agents'
	// control room is at /study/system.
	import { user } from '$lib/stores/auth';
	import { page } from '$app/stores';
	import { buildTree, pathTo, ROOT } from '$lib/study/tree/layout.js';
	import { loadTree, loadContent, loadAllNotes } from '$lib/study/tree/load.js';
	import StudyMap from '$lib/components/study/StudyMap.svelte';
	import SwarmView from '$lib/components/study/viz/SwarmView.svelte';
	import GraphView from '$lib/components/study/viz/GraphView.svelte';
	import WarTableView from '$lib/components/study/viz/WarTableView.svelte';
	import TopicPanel from '$lib/components/study/TopicPanel.svelte';
	import AnimationPlayer from '$lib/components/study/AnimationPlayer.svelte';
	import { animationsFor, loadAnimations } from '$lib/study/viz/animations.js';
	import Segmented from '$lib/components/ui/Segmented.svelte';
	import '$lib/components/study/study.css';
	import { Network, Shield, Settings2, Maximize2, Minimize2, Play } from 'lucide-svelte';

	let data = null;
	let error = '';
	$: if ($user && !data && !error)
		loadTree()
			.then((d) => (data = d))
			.catch((e) => (error = e.message));

	$: tree = data ? buildTree(data.rows, 'Winter 2027') : null;
	$: courses = tree ? tree.root.children.map((c) => c.course) : [];
	const PALETTE = ['var(--color-primary)', 'var(--info)', 'var(--success)', 'var(--warning)'];
	$: colorOf = (course) => PALETTE[Math.max(0, courses.indexOf(course)) % PALETTE.length];

	// how the tree is drawn: the flat map, the 3D swarm, the galaxy graph, or the war table
	const VIEWS = [
		{ value: 'map', label: 'Map' },
		{ value: 'swarm', label: 'Swarm' },
		{ value: 'graph', label: 'Graph' },
		{ value: 'table', label: 'War table' }
	];
	let view = (typeof localStorage !== 'undefined' && localStorage.getItem('study-view')) || 'map';
	if (!VIEWS.some((v) => v.value === view)) view = 'map';
	$: if (typeof localStorage !== 'undefined') localStorage.setItem('study-view', view);

	// the swarm shows every subtopic's notes as small dots, so it loads them all once
	let allNotes = null;
	$: if (view === 'swarm' && data?.source === 'notes' && !allNotes)
		loadAllNotes()
			.then((n) => (allNotes = n))
			.catch(() => (allNotes = {}));

	let focus = 'all';
	$: options = [{ value: 'all', label: 'All' }, ...courses.map((c) => ({ value: c, label: c }))];
	$: center = !tree
		? null
		: focus === 'all'
			? tree.root
			: (tree.root.children.find((c) => c.course === focus) ?? tree.root);

	// ── selection ──
	let selected = null;
	let content = null;
	let loading = false;
	let loadError = '';
	$: node = selected && tree ? tree.byKey.get(selected) : null;
	$: crumbs = node
		? pathTo(tree.byKey, node.node_key)
				.filter((k) => k !== ROOT)
				.reverse()
				.map((k) => tree.byKey.get(k))
		: [];

	async function select(key) {
		if (!tree?.byKey.has(key) || key === ROOT) {
			selected = null;
			return;
		}
		selected = key;
		// keep the selected node on the map when it sits outside the focused course
		const n = tree.byKey.get(key);
		if (focus !== 'all' && n.course !== focus) focus = 'all';
		content = null;
		loadError = '';
		if (data.source !== 'notes') return;
		loading = true;
		try {
			const c = await loadContent(key);
			if (selected === key) content = c;
		} catch (e) {
			if (selected === key) loadError = e.message;
		}
		loading = false;
	}
	// Today links a lesson here as /study?node=<key>: open that topic once the tree is in
	let linked = false;
	$: if (tree && !linked) {
		linked = true;
		const key = $page.url.searchParams.get('node');
		if (key) select(key);
	}
	// ── animations: one plays over whichever view is open ──
	let lib = null;
	let playing = null; // animation id
	let cardEl;
	$: if (tree && !lib)
		loadAnimations()
			.then((l) => (lib = l))
			.catch(() => {}); // no animations, everything else works
	$: anims =
		lib && node ? animationsFor(node).map((id) => ({ id, title: lib.info(id).title })) : [];
	$: (selected, view, (playing = null)); // moving on closes it
	function play(id) {
		playing = id;
		if (innerWidth <= 900) cardEl?.scrollIntoView({ behavior: 'smooth', block: 'start' });
	}

	// full screen: the whole stage (view and notes panel) fills the display
	let stageEl;
	let full = false;
	function toggleFull() {
		if (document.fullscreenElement) document.exitFullscreen?.();
		else stageEl?.requestFullscreen?.().catch(() => {});
	}
	function onFullChange() {
		full = !!document.fullscreenElement && document.fullscreenElement === stageEl;
	}
	function keydown(e) {
		if (e.key !== 'Escape') return;
		if (playing) playing = null;
		else if (selected) selected = null;
	}
</script>

<svelte:head><title>Study · ProjectHub</title></svelte:head>
<svelte:window on:keydown={keydown} />
<svelte:document on:fullscreenchange={onFullChange} />

{#if !$user}
	<div class="center-msg">
		<Shield size={40} />
		<h2>Sign in to see your study map</h2>
	</div>
{:else if error}
	<div class="center-msg"><p>{error}</p></div>
{:else if !tree}
	<div class="center-msg"><p>Loading…</p></div>
{:else}
	<div class="page" class:wide={view !== 'map'}>
		<header class="top">
			<div>
				<h1><Network size={22} /> Study map</h1>
				<p class="muted">
					Hover a topic to see where it sits. Click it for its videos, visuals and notes.
				</p>
			</div>
			<div class="actions">
				<Segmented bind:value={view} options={VIEWS} size="sm" label="View" />
				{#if courses.length > 1}
					<Segmented bind:value={focus} {options} size="sm" label="Course" />
				{/if}
				{#if view !== 'map'}
					<button
						class="sbtn"
						type="button"
						on:click={toggleFull}
						title={full ? 'Leave full screen (Esc)' : 'Fill the whole screen with this view'}
					>
						{#if full}<Minimize2 size={14} /> Exit full screen{:else}<Maximize2 size={14} /> Full screen{/if}
					</button>
				{/if}
				<a class="sbtn" href="/study/system" title="Study agents, specs and schedule"
					><Settings2 size={14} /> Agents</a
				>
			</div>
		</header>

		{#if data.source === 'outline'}
			<p class="banner">
				Showing topic titles only. Your notes appear here once they are imported into the site.
			</p>
		{/if}

		<div class="stage" class:open={node} class:fill={view !== 'map'} class:full bind:this={stageEl}>
			<section class="map-card" class:dark={view !== 'map'} bind:this={cardEl}>
				{#if view === 'swarm'}
					<SwarmView
						root={tree.root}
						{selected}
						notes={allNotes}
						focusKey={focus === 'all' ? null : center?.node_key}
						on:select={(e) => select(e.detail)}
					/>
				{:else if view === 'graph'}
					<GraphView
						root={tree.root}
						{selected}
						focusKey={focus === 'all' ? null : center?.node_key}
						{colorOf}
						on:select={(e) => select(e.detail)}
					/>
				{:else if view === 'table'}
					<WarTableView
						{selected}
						focusKey={focus === 'all' ? null : center?.node_key}
						on:select={(e) => select(e.detail)}
					/>
				{:else}
					<StudyMap
						root={center}
						byKey={tree.byKey}
						{selected}
						{colorOf}
						on:select={(e) => select(e.detail)}
					/>
				{/if}
				{#if playing}
					<AnimationPlayer
						{lib}
						id={playing}
						list={anims.map((a) => a.id)}
						on:pick={(e) => (playing = e.detail)}
						on:close={() => (playing = null)}
						on:full={toggleFull}
						{full}
					/>
				{:else if anims.length && view !== 'swarm'}
					<button type="button" class="play-pill" on:click={() => play(anims[0].id)}>
						<Play size={15} /> Play animation
					</button>
				{/if}
			</section>
			{#if node}
				<TopicPanel
					{node}
					{crumbs}
					{content}
					{loading}
					animations={anims}
					{playing}
					on:play={(e) => play(e.detail)}
					error={loadError}
					outlineOnly={data.source !== 'notes'}
					color={node.course ? colorOf(node.course) : 'var(--color-primary)'}
					on:select={(e) => select(e.detail)}
					on:close={() => (selected = null)}
				/>
			{/if}
		</div>
	</div>
{/if}

<style>
	.page {
		width: 100%;
		max-width: var(--page-max, 1480px);
		margin: 0 auto;
		padding: 0 32px 24px;
		box-sizing: border-box;
		height: 100%;
		display: flex;
		flex-direction: column;
		min-height: 0;
	}
	.top {
		display: flex;
		justify-content: space-between;
		align-items: flex-start;
		gap: 16px;
		flex-wrap: wrap;
		margin-bottom: 12px;
	}
	h1 {
		display: flex;
		align-items: center;
		gap: 10px;
		font-size: 1.4rem;
		margin: 4px 0 6px;
	}
	.top p {
		margin: 0;
	}
	.actions {
		display: flex;
		align-items: center;
		gap: 10px;
		flex-wrap: wrap;
	}
	.actions a {
		text-decoration: none;
	}
	.muted {
		color: var(--text-muted);
	}
	.banner {
		margin: 0 0 12px;
		padding: 10px 14px;
		border-radius: 12px;
		background: var(--surface);
		border: 1px dashed var(--border-strong);
		color: var(--text-secondary);
		font-size: 0.88rem;
	}
	.stage {
		flex: 1;
		min-height: 560px;
		display: grid;
		grid-template-columns: minmax(0, 1fr);
		gap: 14px;
	}
	.stage.open {
		grid-template-columns: minmax(0, 1fr) minmax(360px, 440px);
	}
	.map-card {
		position: relative;
		background: var(--surface);
		border: 1px solid var(--border);
		border-radius: 20px;
		overflow: hidden;
		min-height: 0;
	}
	.play-pill {
		position: absolute;
		left: 50%;
		bottom: 18px;
		transform: translateX(-50%);
		z-index: 4;
		display: inline-flex;
		align-items: center;
		gap: 8px;
		padding: 11px 20px;
		border: 0;
		border-radius: 999px;
		background: #ff8a3a;
		color: #0a0a0a;
		font-size: 0.92rem;
		font-weight: 700;
		cursor: pointer;
		box-shadow: 0 6px 24px rgba(0, 0, 0, 0.45);
	}
	.play-pill:hover {
		filter: brightness(1.08);
	}
	.map-card.dark {
		background: #05080b;
	}
	/* the 3D views use the whole window: full width, and tall enough to fill the screen */
	.page.wide {
		max-width: none;
	}
	.stage.fill {
		min-height: max(560px, calc(100dvh - 190px));
	}
	.stage.fill .map-card {
		display: flex;
	}
	.stage.fill .map-card > :global(*) {
		flex: 1;
		min-height: 0;
	}
	.stage.full {
		min-height: 0;
		height: 100dvh;
		padding: 10px;
		box-sizing: border-box;
		background: #05080b;
	}
	.stage.full .map-card {
		border-radius: 12px;
		border-color: #12202b;
	}
	.center-msg {
		display: flex;
		flex-direction: column;
		align-items: center;
		justify-content: center;
		gap: 10px;
		height: 60vh;
		color: var(--text-secondary);
	}
	@media (max-width: 900px) {
		.page {
			padding: 0 14px 16px;
			height: auto;
		}
		.stage,
		.stage.open {
			grid-template-columns: minmax(0, 1fr);
			min-height: 0;
		}
		.map-card {
			height: 72vh;
		}
		.stage.open :global(.panel) {
			max-height: none;
		}
	}
</style>
