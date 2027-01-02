<script>
	// Claude's message on the page: text, with any graph, animation or video in its place.
	// Questions already answered show as they were asked.
	import { createEventDispatcher } from 'svelte';
	import RichText from '$lib/math/RichText.svelte';
	import { renderMarkdown } from '$lib/study/tree/markdown.js';
	import { typeset, loadTypeset } from '$lib/math/render.js';
	import { KINDS } from '$lib/academic/graphs.js';
	import { letter } from '$lib/academic/blocks.js';
	import Graph from './Graph.svelte';
	import Anim from './Anim.svelte';
	import Video from './Video.svelte';
	import { Play } from 'lucide-svelte';

	/** from parse() */
	export let parts;
	export let media;
	/** videos and animations as a button that opens them beside the chat */
	export let buttons = false;
	/** number the questions, for messages from before */
	export let asks = true;

	const dispatch = createEventDispatcher();
	loadTypeset();
	$: md = (s) => renderMarkdown(s ?? '', $typeset);
	$: numbers = new Map(parts.filter((p) => p.type === 'ask').map((p, i) => [p, i + 1]));
</script>

{#each parts as p, i (i)}
	{#if p.type === 'md'}
		<div class="md">{@html md(p.text)}</div>
	{:else if p.type === 'graph' && KINDS[p.kind]}
		<Graph kind={p.kind} set={p.set} />
	{:else if p.type === 'show'}
		{@const video = p.what === 'video' ? media.videos[p.n - 1] : null}
		{#if video || (p.what === 'animation' && media.animation)}
			{#if buttons}
				<button type="button" class="sbtn" on:click={() => dispatch('open', p)}
					><Play size={15} /> {#if video}Watch: <RichText text={video.title ?? 'the video'} />{:else}Play the animation{/if}</button
				>
			{:else if video}<Video {video} />{:else}<Anim id={media.animation} />{/if}
		{/if}
	{:else if p.type === 'ask' && asks}
		<div class="asked">
			<div class="md">{#if numbers.size > 1}<b>{numbers.get(p)}.</b>{/if} {@html md(p.q)}</div>
			{#if p.options.length}
				<ul>
					{#each p.options as o, j}<li>{#if p.kind !== 'order'}<b>{letter(j)}.</b> {/if}<RichText text={o} /></li>{/each}
				</ul>
			{/if}
		</div>
	{:else if p.type === 'wait'}
		<p class="wait">Writing…</p>
	{/if}
{/each}

<style>
	.md,
	.asked {
		min-width: 0;
		line-height: 1.6;
		overflow-wrap: anywhere;
	}
	.sbtn {
		align-self: flex-start;
	}
	.asked {
		padding-left: 14px;
		border-left: 2px solid var(--border-strong);
	}
	.asked ul {
		list-style: none;
		margin: 6px 0 0;
		padding: 0;
		color: var(--text-secondary);
	}
	.wait {
		margin: 0;
		color: var(--text-muted);
	}
	.md :global(p),
	.md :global(ul),
	.md :global(ol) {
		margin: 0 0 10px;
	}
	.asked .md :global(p:first-of-type) {
		display: inline;
	}
	.md :global(:last-child) {
		margin-bottom: 0;
	}
	.md :global(ul),
	.md :global(ol) {
		padding-left: 22px;
	}
	.md :global(pre),
	.md :global(.table),
	.md :global(.math-block) {
		overflow-x: auto;
		overflow-y: hidden;
		max-width: 100%;
	}
	.md :global(th),
	.md :global(td) {
		padding: 6px 10px;
		border-bottom: 1px solid var(--border);
		text-align: left;
	}
</style>
