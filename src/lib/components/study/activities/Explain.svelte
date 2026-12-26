<script>
	// explain: a short lesson. "Got it" counts as done (ungraded).
	import RichText from '$lib/math/RichText.svelte';
	import { createEventDispatcher } from 'svelte';
	export let activity;
	export let locked = false;
	const dispatch = createEventDispatcher();
</script>

<div class="explain">
	{#if activity.title}<h4><RichText text={activity.title} /></h4>{/if}
	<p class="body"><RichText text={activity.body} /></p>
	{#if activity.example}<p class="example"><RichText text={activity.example} /></p>{/if}
	{#if !locked}
		<button class="sbtn primary" on:click={() => dispatch('answer', { response: { read: true } })}
			>Got it</button
		>
	{/if}
</div>

<style>
	h4 {
		margin: 0 0 10px;
		font-size: 1.15rem;
	}
	.body {
		white-space: pre-wrap;
		line-height: 1.65;
		margin: 0 0 14px;
		color: var(--text-primary);
	}
	.example {
		white-space: pre-wrap;
		margin: 0 0 18px;
		padding: 12px 14px;
		border-radius: 12px;
		background: var(--input-bg);
		color: var(--text-secondary);
		font-size: 0.92rem;
		line-height: 1.55;
	}
</style>
