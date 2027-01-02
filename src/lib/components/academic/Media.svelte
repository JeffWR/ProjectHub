<script>
	// Everything there is to look at for a topic, one at a time: video, animation, graph, notes.
	import RichText from '$lib/math/RichText.svelte';
	import Lesson from '$lib/components/shield/Lesson.svelte';
	import Segmented from '$lib/components/ui/Segmented.svelte';
	import Anim from './Anim.svelte';
	import Video from './Video.svelte';
	import Graph from './Graph.svelte';

	/** { videos, animation, graph, notes } */
	export let media;
	export let show = '';
	/** which video */
	export let n = 1;
	/** in a review the notes wait behind a button, so recall comes first */
	export let notesOpen = true;
	/** false where the notes are already beside it */
	export let notes = true;

	$: tabs = [
		media.videos.length && { value: 'video', label: media.videos.length > 1 ? 'Videos' : 'Video' },
		media.animation && { value: 'animation', label: 'Animation' },
		media.graph && { value: 'graph', label: 'Graph' },
		notes && media.notes.length && { value: 'notes', label: 'Notes' }
	].filter(Boolean);
	$: if (tabs.length && !tabs.some((t) => t.value === show)) show = tabs[0].value;
</script>

{#if tabs.length}
	<div class="media">
		<Segmented full label="Show" bind:value={show} options={tabs} />
		{#if show === 'video'}
			{#if media.videos.length > 1}
				<Segmented size="sm" label="Which video" bind:value={n} options={media.videos.map((v, i) => ({ value: i + 1, label: `${i + 1}`, title: v.title }))} />
			{/if}
			{#key n}<Video video={media.videos[n - 1] ?? media.videos[0]} />{/key}
		{:else if show === 'animation'}
			<Anim id={media.animation} />
		{:else if show === 'graph'}
			<Graph kind={media.graph.kind} set={media.graph} />
		{:else if notesOpen}
			{#each media.notes as note (note.key)}
				<h2><RichText text={note.title} /></h2>
				<Lesson lesson={note} />
			{/each}
		{:else}
			<div class="held">
				<p>Try it from memory first.</p>
				<button type="button" class="sbtn" on:click={() => (notesOpen = true)}>Show my notes</button>
			</div>
		{/if}
	</div>
{/if}

<style>
	.media {
		display: flex;
		flex-direction: column;
		gap: 16px;
		min-width: 0;
	}
	h2 {
		margin: 0;
		font-size: 1.05rem;
		color: var(--text-primary);
	}
	.held {
		display: flex;
		flex-direction: column;
		align-items: center;
		gap: 12px;
		padding: 60px 0;
		color: var(--text-secondary);
	}
	.held p {
		margin: 0;
	}
</style>
