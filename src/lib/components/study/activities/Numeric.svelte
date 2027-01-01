<script>
	// numeric: type a number (a text box with a numeric keyboard, no spinner arrows).
	import RichText from '$lib/math/RichText.svelte';
	import { createEventDispatcher, onMount } from 'svelte';
	export let activity;
	export let locked = false;
	const dispatch = createEventDispatcher();
	let value = '';
	let el;
	onMount(() => el?.focus());
	const submit = () =>
		value.trim() && !locked && dispatch('answer', { response: { value: value.trim() } });
</script>

<p class="prompt"><RichText text={activity.prompt} /></p>
<form class="row" on:submit|preventDefault={submit}>
	<input
		bind:this={el}
		bind:value
		type="text"
		inputmode="decimal"
		autocomplete="off"
		placeholder="Your answer"
		disabled={locked}
		aria-label="Your answer"
	/>
	{#if activity.unit}<span class="unit"><RichText text={activity.unit} /></span>{/if}
	{#if !locked}<button class="sbtn primary" type="submit" disabled={!value.trim()}>Check</button
		>{/if}
</form>

<style>
	.prompt {
		font-size: 1.05rem;
		line-height: 1.55;
		margin: 0 0 14px;
		white-space: pre-wrap;
	}
	.row {
		display: flex;
		gap: 10px;
		align-items: center;
	}
	input {
		flex: 1;
		max-width: 260px;
		padding: 11px 14px;
		border-radius: 12px;
		border: 1px solid var(--border);
		background: var(--input-bg);
		color: var(--text-primary);
		font-size: 1rem;
		font-variant-numeric: tabular-nums;
	}
	.unit {
		color: var(--text-muted);
	}
</style>
