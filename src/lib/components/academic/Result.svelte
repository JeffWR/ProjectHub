<script>
	// How a session ended.
	import RichText from '$lib/math/RichText.svelte';
	import { noEmoji } from '$lib/academic/blocks.js';
	import Parts from './Parts.svelte';
	import { Check, Minus, X } from 'lucide-svelte';
	export let session;
	const ICON = { right: Check, partly: Minus, wrong: X };
	const MARK = { right: 'Right', partly: 'Partly right', wrong: 'Wrong' };
	$: questions = session.result?.questions ?? [];
	$: right = (when) => questions.filter((q) => q[when] === 'right').length;
</script>

<div class="result">
	{#if session.status === 'finished'}
		<h2>Session finished</h2>
		<p class="score">
			{right('first_try')} of {questions.length} right the first time, {right('final')} by the end
		</p>
		<div class="two">
		<ul>
			{#each questions as q, i (i)}
				<li class={q.final}>
					<svelte:component this={ICON[q.final]} size={16} aria-label={MARK[q.final]} />
					<span
						><RichText text={noEmoji(q.question)} />{#if q.first_try !== q.final}<small>{MARK[q.first_try]} at first</small>{/if}</span
					>
				</li>
			{/each}
		</ul>
		<Parts parts={[{ type: 'md', text: noEmoji(session.result.feedback) }]} media={{ videos: [] }} />
		</div>
	{:else}
		<h2>Session left</h2>
		<p>No score was saved. This topic stays in your plan.</p>
	{/if}
	<a class="sbtn primary" href="/study/session">Back to lectures</a>
</div>

<style>
	.result {
		padding: 18px;
		border: 1px solid var(--border);
		border-radius: 16px;
		background: var(--input-bg);
	}
	h2 {
		margin: 0 0 12px;
		font-size: 1.05rem;
	}
	.score {
		margin: 0 0 12px;
		font-weight: 600;
	}
	.two {
		display: grid;
		grid-template-columns: repeat(auto-fit, minmax(300px, 1fr));
		gap: 8px 32px;
	}
	ul {
		list-style: none;
		margin: 0 0 14px;
		padding: 0;
	}
	li {
		display: flex;
		gap: 9px;
		padding: 4px 0;
	}
	li :global(svg) {
		flex-shrink: 0;
		margin-top: 4px;
	}
	.right :global(svg) {
		color: var(--success);
	}
	.partly :global(svg) {
		color: var(--warning);
	}
	.wrong :global(svg) {
		color: var(--danger);
	}
	small {
		margin-left: 8px;
		color: var(--text-muted);
	}
	a {
		margin-top: 14px;
		text-decoration: none;
	}
</style>
