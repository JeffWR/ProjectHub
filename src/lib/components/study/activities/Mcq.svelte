<script>
	// mcq: pick one choice. Choices are in-page buttons, not a native radio list.
	import RichText from '$lib/math/RichText.svelte';
	import { createEventDispatcher } from 'svelte';
	export let activity;
	export let locked = false;
	export let feedback = null;
	const dispatch = createEventDispatcher();
	let chosen = null;
	function choose(i) {
		if (locked) return;
		chosen = i;
		dispatch('answer', { response: { choice: i } });
	}
	function key(e) {
		const n = Number(e.key);
		if (!locked && n >= 1 && n <= activity.choices.length) choose(n - 1);
	}
</script>

<svelte:window on:keydown={key} />

<p class="prompt"><RichText text={activity.prompt} /></p>
<div class="choices" role="radiogroup">
	{#each activity.choices as c, i}
		<button
			role="radio"
			aria-checked={chosen === i}
			class="choice"
			class:chosen={chosen === i}
			class:right={locked && feedback && i === activity.answer}
			class:wrong={locked && feedback?.correct === false && chosen === i}
			disabled={locked}
			on:click={() => choose(i)}
		>
			<span class="n">{i + 1}</span>
			<span><RichText text={c} /></span>
		</button>
	{/each}
</div>

<style>
	.prompt {
		font-size: 1.05rem;
		line-height: 1.55;
		margin: 0 0 14px;
		white-space: pre-wrap;
	}
	.choices {
		display: flex;
		flex-direction: column;
		gap: 8px;
	}
	.choice {
		display: flex;
		align-items: center;
		gap: 12px;
		text-align: left;
		padding: 12px 14px;
		border-radius: 12px;
		border: 1px solid var(--border);
		background: var(--input-bg);
		color: var(--text-primary);
		font-size: 0.95rem;
		cursor: pointer;
	}
	.choice:hover:not(:disabled) {
		border-color: var(--border-strong);
	}
	.choice:disabled {
		cursor: default;
	}
	.n {
		flex: none;
		width: 22px;
		height: 22px;
		border-radius: 50%;
		display: grid;
		place-items: center;
		font-size: 0.75rem;
		color: var(--text-muted);
		border: 1px solid var(--border);
	}
	.chosen {
		border-color: var(--color-primary);
	}
	.right {
		border-color: var(--success);
		background: color-mix(in srgb, var(--success) 14%, transparent);
	}
	.wrong {
		border-color: var(--danger);
		background: color-mix(in srgb, var(--danger) 14%, transparent);
	}
</style>
