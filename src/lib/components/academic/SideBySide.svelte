<script>
	// The whole conversation, with the video, animation, graph and notes next to it.
	import { createEventDispatcher, tick, onMount } from 'svelte';
	import { answered } from '$lib/academic/blocks.js';
	import Segmented from '$lib/components/ui/Segmented.svelte';
	import Parts from './Parts.svelte';
	import Ask from './Ask.svelte';
	import Log from './Log.svelte';
	import Media from './Media.svelte';
	import MathBox from './MathBox.svelte';
	import { Send } from 'lucide-svelte';

	export let parts = [];
	export let earlier = [];
	export let round = 0;
	/** questions asked about it, and their answers */
	export let asides = [];
	export let media;
	export let writing = false;
	export let busy = false;
	export let values = {};
	export let free = '';
	export let question = '';
	export let notesOpen = true;

	const dispatch = createEventDispatcher();
	let pane = 'chat'; // phones show one side at a time
	let show = notesOpen && media.notes.length ? 'notes' : '';
	let n = 1;
	let log;
	let latest;
	let asking = false;
	function send() {
		if (asks.length && !asking) dispatch('answer');
		else if (asks.length) question.trim() && dispatch('ask', { text: question.trim() });
		else free.trim() && dispatch('say');
	}

	$: asks = parts.filter((p) => p.type === 'ask');
	$: open = asks.filter((a) => !answered(values[a.q])).length;
	$: has = media.videos.length || media.animation || media.graph || media.notes.length;
	$: toLatest(round);
	$: if (asides.length) toEnd(asides);

	onMount(() => toLatest());
	async function toLatest() {
		await tick();
		// the top of the newest message, not its end, which is where reading starts
		if (log && latest) log.scrollTop = latest.offsetTop - log.offsetTop - 60;
	}
	async function toEnd() {
		await tick();
		if (log) log.scrollTop = log.scrollHeight;
	}
	function look(e) {
		show = e.detail.what;
		if (e.detail.what === 'video') n = e.detail.n;
		pane = 'media';
	}
</script>

{#if has}
	<div class="switch">
		<Segmented full label="Side" bind:value={pane} options={[{ value: 'chat', label: 'Session' }, { value: 'media', label: 'Watch and read' }]} />
	</div>
{/if}
<div class="sides" class:alone={!has}>
	{#if has}
		<aside class:away={pane !== 'media'} aria-label="Watch and read"><Media {media} bind:show bind:n bind:notesOpen /></aside>
	{/if}
	<section class:away={has && pane !== 'chat'} aria-label="Session">
		<div class="log" bind:this={log} aria-live="polite" aria-busy={busy}>
			<Log messages={earlier} {media} on:open={look} />
			<div class="latest" bind:this={latest}>
				{#each parts as p, i (i)}
					{#if p.type === 'ask'}
						<div class="one"><Ask ask={p} n={asks.length > 1 ? asks.indexOf(p) + 1 : 0} bind:value={values[p.q]} disabled={busy} /></div>
					{:else if p.type !== 'break'}
						<Parts parts={[p]} {media} buttons on:open={look} />
					{/if}
				{/each}
			</div>
			<Log messages={asides} {media} on:open={look} />
			{#if busy && !writing && asides.at(-1)?.role !== 'assistant'}<p class="wait" role="status">Claude is thinking…</p>{/if}
		</div>
		{#if parts.length || earlier.length}
			<form on:submit|preventDefault={send}>
				{#if asks.length && !asking}
					<button type="button" class="sbtn" disabled={busy} on:click={() => (asking = true)}>Ask Claude something</button>
					<span class="left">{open && open < asks.length ? `${open} not answered` : ''}</span>
					<button class="sbtn primary" disabled={busy || open === asks.length}><Send size={15} /> {asks.length > 1 ? 'Send my answers' : 'Send'}</button>
				{:else}
					{#if asks.length}
						<MathBox rows={2} bind:value={question} disabled={busy} on:enter={send} label="Your question" placeholder="What's unclear? Your answers stay as they are." />
					{:else}
						<MathBox rows={2} bind:value={free} disabled={busy} on:enter={send} placeholder="Type maths any way you like, or say it" />
					{/if}
					<div class="col">
						<button class="sbtn primary" disabled={busy || !(asks.length ? question : free).trim()} aria-label="Send"><Send size={16} /></button>
						{#if asking}<button type="button" class="sbtn" on:click={() => (asking = false)}>Back</button>{/if}
					</div>
				{/if}
			</form>
		{/if}
	</section>
</div>

<style>
	.switch {
		display: none;
	}
	.sides {
		flex: 1;
		min-height: 0;
		display: grid;
		grid-template-columns: minmax(0, 1fr) minmax(0, 1fr);
		gap: 16px;
	}
	.sides.alone {
		grid-template-columns: minmax(0, 860px);
		justify-content: center;
	}
	aside,
	section {
		min-height: 0;
		border: 1px solid var(--border);
		border-radius: 20px;
		background: var(--surface);
		color: var(--text-primary);
	}
	aside {
		overflow-y: auto;
		padding: 18px;
	}
	section {
		display: flex;
		flex-direction: column;
		overflow: hidden;
	}
	.log {
		flex: 1;
		min-height: 0;
		overflow-y: auto;
		display: flex;
		flex-direction: column;
		gap: 18px;
		padding: 22px;
	}
	.latest {
		display: flex;
		flex-direction: column;
		gap: 18px;
		min-width: 0;
	}
	.one {
		padding: 16px;
		border: 1px solid var(--border);
		border-radius: 16px;
	}
	.wait {
		margin: 0;
		color: var(--text-muted);
	}
	form {
		display: flex;
		align-items: center;
		gap: 10px;
		padding: 12px;
		border-top: 1px solid var(--border);
	}
	.left {
		flex: 1;
		text-align: right;
		font-size: 0.86rem;
		color: var(--text-muted);
	}
	.col {
		display: flex;
		flex-direction: column;
		gap: 8px;
		align-self: flex-start;
	}
	@media (max-width: 900px) {
		.switch {
			display: block;
		}
		.sides {
			grid-template-columns: minmax(0, 1fr);
		}
		.away {
			display: none;
		}
		.log,
		aside {
			padding: 16px;
		}
	}
</style>
