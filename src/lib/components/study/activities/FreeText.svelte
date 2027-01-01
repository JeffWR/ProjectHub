<script>
	// text: a short written answer, checked by the Tutor against key ideas.
	import RichText from '$lib/math/RichText.svelte';
	import { createEventDispatcher } from 'svelte';
	export let activity;
	export let locked = false;
	const dispatch = createEventDispatcher();
	let text = '';
	const submit = () =>
		text.trim() && !locked && dispatch('answer', { response: { text: text.trim() } });
	const key = (e) => (e.key === 'Enter' && (e.metaKey || e.ctrlKey) ? submit() : null);
</script>

<p class="prompt"><RichText text={activity.prompt} /></p>
<textarea
	bind:value={text}
	rows="3"
	placeholder="A sentence or two"
	disabled={locked}
	on:keydown={key}
	aria-label="Your answer"
></textarea>
{#if !locked}
	<button class="sbtn primary" on:click={submit} disabled={!text.trim()}>Check</button>
{/if}

<style>
	.prompt {
		font-size: 1.05rem;
		line-height: 1.55;
		margin: 0 0 14px;
		white-space: pre-wrap;
	}
	textarea {
		width: 100%;
		box-sizing: border-box;
		padding: 11px 14px;
		border-radius: 12px;
		border: 1px solid var(--border);
		background: var(--input-bg);
		color: var(--text-primary);
		font-size: 0.95rem;
		resize: vertical;
		margin-bottom: 10px;
	}
</style>
