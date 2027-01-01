<script>
	// The side panel of the Study map: for a course or topic, its overview and the list of
	// what is inside; for a subtopic, its resources (video, visual, reading, study session)
	// and its notes (explanation, check questions, exam-style problems, traps).
	import RichText from '$lib/math/RichText.svelte';
	import { createEventDispatcher } from 'svelte';
	import { renderMarkdown } from '$lib/study/tree/markdown.js';
	import { typeset, loadTypeset } from '$lib/math/render.js';
	import {
		X,
		CirclePlay,
		Sparkles,
		BookOpen,
		ChevronRight,
		ExternalLink,
		NotebookPen,
		Play
	} from 'lucide-svelte';

	export let node;
	/** nodes from the course down to this one */
	export let crumbs = [];
	export let content = null;
	export let loading = false;
	export let error = '';
	/** true when only the outline (titles) is loaded */
	export let outlineOnly = false;
	/** animations for this node: [{ id, title }] */
	export let animations = [];
	/** id of the one playing now */
	export let playing = null;
	export let color = 'var(--color-primary)';

	const dispatch = createEventDispatcher();
	loadTypeset();
	$: md = (s) => renderMarkdown(s ?? '', $typeset);
	const host = (u) => {
		try {
			return new URL(u).hostname.replace(/^www\./, '');
		} catch {
			return '';
		}
	};
	// the visual's own write-up minus its first line (the bold name + link we already show)
	const rest = (s = '') => s.split('\n').slice(1).join('\n').trim();
	const count = (n) =>
		n.children.length ? n.children.reduce((s, c) => s + Math.max(1, count(c)), 0) : 0;

	$: c = content ?? {};
	$: leaf = !node.children.length;
	$: notes = [
		...(c.sections ?? []).map((s) => ({ title: s.heading, md: s.md })),
		c.check && { title: 'Check questions', md: c.check },
		c.problems && { title: 'Exam-style problems', md: c.problems },
		c.traps && { title: 'Common traps', md: c.traps, open: true }
	].filter(Boolean);
	$: hasAny = c.solves || c.video || c.visual || c.reading || c.intro || c.summary || notes.length;
</script>

<aside class="panel" style="--c: {color}" aria-label={node.title}>
	<header>
		<nav class="crumbs" aria-label="Path">
			{#each crumbs.slice(0, -1) as k (k.node_key)}
				<button type="button" on:click={() => dispatch('select', k.node_key)}
					><RichText text={k.title} /></button
				>
				<ChevronRight size={12} />
			{/each}
		</nav>
		<button type="button" class="close" title="Close" on:click={() => dispatch('close')}
			><X size={16} /></button
		>
		<h2><RichText text={node.title} /></h2>
	</header>

	<div class="body">
		{#if animations.length}
			<div class="anims">
				{#each animations as a (a.id)}
					<button
						type="button"
						class:on={playing === a.id}
						aria-pressed={playing === a.id}
						on:click={() => dispatch('play', a.id)}
					>
						<span class="pl"><Play size={14} /></span>
						<span class="t"><RichText text={a.title} /></span>
					</button>
				{/each}
			</div>
		{/if}
		{#if loading}
			<p class="muted">Loading notes…</p>
		{:else if error}
			<p class="muted">Couldn't load the notes: {error}</p>
		{:else}
			{#if c.solves}
				<div class="solves md">{@html md(c.solves)}</div>
			{/if}
			{#if c.summary}
				<div class="md">{@html md(c.summary)}</div>
			{/if}
			{#if c.weight}
				<div class="weight"><span>Exam weight</span>{@html md(c.weight)}</div>
			{/if}

			{#if c.video || c.visual || c.reading || c.intro || c.sessions?.length}
				<h3>Resources</h3>
				<div class="res">
					{#if c.video?.url}
						<a class="card" href={c.video.url} target="_blank" rel="noopener noreferrer">
							<span class="ic"><CirclePlay size={18} /></span>
							<span class="txt">
								<strong><RichText text={c.video.title ?? 'Intro video'} /></strong>
								<span class="muted small"
									>{[c.video.channel, c.video.timestamp && `watch ${c.video.timestamp}`]
										.filter(Boolean)
										.join(' · ') || host(c.video.url)}</span
								>
								{#if c.video.note}<span class="muted small"><RichText text={c.video.note} /></span
									>{/if}
							</span>
							<ExternalLink size={14} />
						</a>
					{:else if c.intro}
						<div class="card static">
							<span class="ic"><CirclePlay size={18} /></span>
							<div class="txt md">{@html md(c.intro)}</div>
						</div>
					{/if}
					{#if c.visual?.url}
						<a class="card" href={c.visual.url} target="_blank" rel="noopener noreferrer">
							<span class="ic"><Sparkles size={18} /></span>
							<span class="txt">
								<strong><RichText text={c.visual.name} /></strong>
								<span class="muted small"
									><RichText text={rest(c.visual.md) || host(c.visual.url)} /></span
								>
							</span>
							<ExternalLink size={14} />
						</a>
					{/if}
					{#if c.reading}
						<div class="card static">
							<span class="ic"><BookOpen size={18} /></span>
							<div class="txt md">{@html md(c.reading)}</div>
						</div>
					{/if}
					{#if c.lecture}
						<p class="muted small"><RichText text={c.lecture} /></p>
					{/if}
					{#each c.sessions ?? [] as s (s.name)}
						<details class="card session">
							<summary
								><span class="ic"><NotebookPen size={18} /></span><strong
									><RichText text={s.name} /></strong
								></summary
							>
							<div class="md">{@html md(s.md)}</div>
						</details>
					{/each}
				</div>
			{/if}

			{#if notes.length}
				<h3>Notes</h3>
				{#each notes as s (s.title)}
					<details class="note" open={s.open}>
						<summary><RichText text={s.title} /></summary>
						<div class="md">{@html md(s.md)}</div>
					</details>
				{/each}
			{/if}

			{#if !leaf}
				<h3>{node.kind === 'course' ? 'Topics' : 'Subtopics'}</h3>
				<ul class="kids">
					{#each node.children as k (k.node_key)}
						<li>
							<button type="button" on:click={() => dispatch('select', k.node_key)}>
								<span class="dot"></span>
								<span class="t"><RichText text={k.title} /></span>
								{#if k.children.length}<span class="muted small">{count(k)}</span>{/if}
								<ChevronRight size={14} />
							</button>
						</li>
					{/each}
				</ul>
			{/if}

			{#if leaf && !hasAny}
				<p class="muted">
					{outlineOnly
						? 'Your notes for this topic show here once they are imported into the site.'
						: 'No notes for this topic yet.'}
				</p>
			{/if}
		{/if}
	</div>
</aside>

<style>
	.panel {
		display: flex;
		flex-direction: column;
		height: 100%;
		min-height: 0;
		background: var(--surface);
		border: 1px solid var(--border);
		border-radius: 20px;
		overflow: hidden;
	}
	header {
		position: relative;
		padding: 16px 48px 12px 18px;
		border-bottom: 1px solid var(--border);
	}
	h2 {
		margin: 4px 0 0;
		font-size: 1.2rem;
		line-height: 1.3;
	}
	h2::before {
		content: '';
		display: inline-block;
		width: 10px;
		height: 10px;
		border-radius: 50%;
		background: var(--c);
		margin-right: 8px;
		vertical-align: 2px;
	}
	.crumbs {
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		gap: 2px;
		color: var(--text-muted);
		min-height: 18px;
	}
	.crumbs button {
		border: 0;
		background: none;
		padding: 0;
		color: var(--text-secondary);
		font-size: 0.8rem;
		cursor: pointer;
	}
	.crumbs button:hover {
		color: var(--c);
	}
	.close {
		position: absolute;
		top: 12px;
		right: 12px;
		width: 30px;
		height: 30px;
		display: grid;
		place-items: center;
		border-radius: 50%;
		border: 1px solid var(--border);
		background: var(--input-bg);
		color: var(--text-secondary);
		cursor: pointer;
	}
	.anims {
		display: flex;
		flex-direction: column;
		gap: 6px;
		margin-bottom: 14px;
	}
	.anims button {
		display: flex;
		align-items: center;
		gap: 10px;
		padding: 9px 12px;
		border-radius: 12px;
		border: 1px solid var(--border);
		background: var(--input-bg);
		color: var(--text-primary);
		font-size: 0.9rem;
		font-weight: 600;
		text-align: left;
		cursor: pointer;
	}
	.anims button:hover,
	.anims button.on {
		border-color: var(--c);
	}
	.pl {
		display: grid;
		place-items: center;
		width: 26px;
		height: 26px;
		flex-shrink: 0;
		border-radius: 50%;
		background: var(--c);
		color: #0a0c10;
	}
	.body {
		padding: 14px 18px 22px;
		overflow-y: auto;
		flex: 1;
		min-height: 0;
	}
	h3 {
		margin: 18px 0 8px;
		font-size: 0.78rem;
		text-transform: uppercase;
		letter-spacing: 0.06em;
		color: var(--text-muted);
	}
	.solves.md {
		font-size: 0.98rem;
		color: var(--text-primary);
	}
	.weight {
		margin-top: 10px;
		padding: 10px 12px;
		border-radius: 12px;
		background: var(--input-bg);
		font-size: 0.88rem;
	}
	.weight span {
		display: block;
		font-size: 0.72rem;
		text-transform: uppercase;
		letter-spacing: 0.06em;
		color: var(--text-muted);
		margin-bottom: 2px;
	}
	.res {
		display: flex;
		flex-direction: column;
		gap: 8px;
	}
	.card {
		display: flex;
		align-items: flex-start;
		gap: 10px;
		padding: 11px 12px;
		border-radius: 14px;
		border: 1px solid var(--border);
		background: var(--input-bg);
		color: var(--text-primary);
		text-decoration: none;
		font-size: 0.9rem;
	}
	a.card:hover {
		border-color: var(--c);
	}
	a.card > :global(svg:last-child) {
		flex-shrink: 0;
		margin-top: 3px;
		color: var(--text-muted);
	}
	.ic {
		color: var(--c);
		flex-shrink: 0;
		display: grid;
		place-items: center;
		margin-top: 1px;
	}
	.txt {
		display: flex;
		flex-direction: column;
		gap: 2px;
		min-width: 0;
		flex: 1;
	}
	.session {
		display: block;
	}
	.session summary {
		display: flex;
		align-items: center;
		gap: 10px;
		cursor: pointer;
		list-style: none;
	}
	.note {
		border-top: 1px solid var(--border);
		padding: 2px 0;
	}
	.note summary {
		cursor: pointer;
		padding: 10px 0;
		font-weight: 600;
		font-size: 0.92rem;
	}
	.note summary::marker {
		color: var(--c);
	}
	.kids {
		list-style: none;
		margin: 0;
		padding: 0;
		display: flex;
		flex-direction: column;
		gap: 4px;
	}
	.kids button {
		width: 100%;
		display: flex;
		align-items: center;
		gap: 10px;
		padding: 10px 12px;
		border-radius: 12px;
		border: 1px solid transparent;
		background: var(--input-bg);
		color: var(--text-primary);
		font-size: 0.9rem;
		text-align: left;
		cursor: pointer;
	}
	.kids button:hover {
		border-color: var(--c);
	}
	.kids .t {
		flex: 1;
	}
	.kids .dot {
		width: 8px;
		height: 8px;
		border-radius: 50%;
		border: 1.6px solid var(--c);
		flex-shrink: 0;
	}
	.muted {
		color: var(--text-muted);
	}
	.small {
		font-size: 0.8rem;
	}
	/* rendered note markdown */
	.md {
		font-size: 0.9rem;
		line-height: 1.55;
		color: var(--text-secondary);
		overflow-wrap: anywhere;
	}
	.md :global(p) {
		margin: 0 0 8px;
	}
	.md :global(strong) {
		color: var(--text-primary);
	}
	.md :global(ul),
	.md :global(ol) {
		margin: 0 0 8px;
		padding-left: 20px;
	}
	.md :global(li) {
		margin: 2px 0;
	}
	.md :global(h3),
	.md :global(h4),
	.md :global(h5) {
		margin: 12px 0 6px;
		font-size: 0.9rem;
		color: var(--text-primary);
		text-transform: none;
		letter-spacing: 0;
	}
	.md :global(code) {
		font-family: ui-monospace, SFMono-Regular, Menlo, monospace;
		font-size: 0.85em;
		background: var(--surface-hover);
		padding: 1px 5px;
		border-radius: 5px;
		color: var(--text-primary);
	}
	.md :global(pre) {
		margin: 6px 0 10px;
		padding: 10px 12px;
		border-radius: 10px;
		background: var(--surface-hover);
		border: 1px solid var(--border);
		overflow-x: auto;
		font-family: ui-monospace, SFMono-Regular, Menlo, monospace;
		font-size: 0.82rem;
		white-space: pre-wrap;
		color: var(--text-primary);
	}
	.md :global(.math-block) {
		margin: 6px 0 10px;
		color: var(--text-primary);
	}
	.md :global(pre code) {
		background: none;
		padding: 0;
	}
	.md :global(hr) {
		border: 0;
		border-top: 1px dashed var(--border);
		margin: 12px 0;
	}
	.md :global(a) {
		color: var(--c);
	}
	.md :global(.table) {
		overflow-x: auto;
		margin: 6px 0 10px;
	}
	.md :global(table) {
		overflow-wrap: normal; /* it scrolls sideways, so words stay whole */
		border-collapse: collapse;
		font-size: 0.82rem;
	}
	.md :global(th),
	.md :global(td) {
		border: 1px solid var(--border);
		padding: 5px 8px;
		text-align: left;
		vertical-align: top;
	}
	.md :global(.wikilink) {
		color: var(--text-primary);
		border-bottom: 1px dotted var(--text-muted);
	}
</style>
