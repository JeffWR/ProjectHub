<script>
	// /study: the Study map. Every course as one tree (course > topic > subtopic). Hover a
	// node to see its path, click it for its notes: video, visual, reading, explanation,
	// practice. Notes come from the vault through scripts/vault-to-tree.mjs; the agents'
	// control room is at /study/system.
	import { user } from '$lib/stores/auth';
	import { buildTree, pathTo, ROOT } from '$lib/study/tree/layout.js';
	import { loadTree, loadContent } from '$lib/study/tree/load.js';
	import StudyMap from '$lib/components/study/StudyMap.svelte';
	import SwarmView from '$lib/components/study/viz/SwarmView.svelte';
	import GraphView from '$lib/components/study/viz/GraphView.svelte';
	import WarTableView from '$lib/components/study/viz/WarTableView.svelte';
	import TopicPanel from '$lib/components/study/TopicPanel.svelte';
	import Segmented from '$lib/components/ui/Segmented.svelte';
	import '$lib/components/study/study.css';
	import { Network, Shield, Settings2 } from 'lucide-svelte';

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
	function keydown(e) {
		if (e.key === 'Escape' && selected) selected = null;
	}
</script>

<svelte:head><title>Study · ProjectHub</title></svelte:head>
<svelte:window on:keydown={keydown} />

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
	<div class="page">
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

		<div class="stage" class:open={node}>
			<section class="map-card" class:dark={view !== 'map'}>
				{#if view === 'swarm'}
					<SwarmView
						root={tree.root}
						{selected}
						focusKey={focus === 'all' ? null : center?.node_key}
						{colorOf}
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
						root={tree.root}
						{selected}
						focusKey={focus === 'all' ? null : center?.node_key}
						{colorOf}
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
			</section>
			{#if node}
				<TopicPanel
					{node}
					{crumbs}
					{content}
					{loading}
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
		background: var(--surface);
		border: 1px solid var(--border);
		border-radius: 20px;
		overflow: hidden;
		min-height: 0;
	}
	.map-card.dark {
		background: #05080b;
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
