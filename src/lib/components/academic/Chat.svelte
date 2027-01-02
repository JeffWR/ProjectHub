<script>
	// Ask Claude about what is on the screen without leaving it. The questions and the answers
	// given so far stay where they are.
	import { createEventDispatcher, tick } from 'svelte';
	import Log from './Log.svelte';
	import MathBox from './MathBox.svelte';
	import { Send } from 'lucide-svelte';

	/** what was asked and answered about this part of the lecture */
	export let messages = [];
	export let media;
	export let value = '';
	export let busy = false;
	/** Claude is answering here, but nothing has arrived yet */
	export let waiting = false;
	/** is there a problem on the screen? */
	export let problem = false;

	const dispatch = createEventDispatcher();
	$: quick = problem
		? ['Give me a hint', 'What is this asking?', 'Which rule applies?']
		: ['Explain it another way', 'Give me an example', 'Why is that true?'];
	let log;
	$: toEnd(messages);
	async function toEnd() {
		await tick();
		if (log) log.scrollTop = log.scrollHeight;
	}
	const ask = (text) => text.trim() && !busy && dispatch('ask', text.trim());
</script>

<section class="chat" aria-label="Ask Claude">
	<h2>Ask Claude</h2>
	<div class="log" bind:this={log} aria-live="polite">
		{#if messages.length}<Log {messages} {media} plain />{:else}<p class="quiet">Stuck or curious? Your answers stay as they are.</p>{/if}
		{#if waiting}<p class="quiet" role="status">Claude is thinking…</p>{/if}
	</div>
	<div class="quick">
		{#each quick as q}<button type="button" disabled={busy} on:click={() => ask(q)}>{q}</button>{/each}
	</div>
	<form on:submit|preventDefault={() => ask(value)}>
		<MathBox rows={2} mic bind:value disabled={busy} tools={false} on:enter={() => ask(value)} label="Your question" placeholder="Ask anything about this" />
		<button class="sbtn primary" disabled={busy || !value.trim()} aria-label="Ask"><Send size={15} /></button>
	</form>
</section>

<style>
	.chat {
		display: flex;
		flex-direction: column;
		gap: 12px;
		min-height: 0;
		min-width: 0;
		flex: 1;
	}
	h2 {
		margin: 0;
		font-size: 0.95rem;
	}
	.log {
		flex: 1;
		min-height: 60px;
		overflow-y: auto;
		display: flex;
		flex-direction: column;
		gap: 14px;
		font-size: 0.96rem;
	}
	.quiet {
		margin: 0;
		color: var(--text-muted);
	}
	.quick {
		display: flex;
		flex-wrap: wrap;
		gap: 6px;
	}
	.quick button {
		min-height: 32px;
		padding: 0 12px;
		border: 1px solid var(--border);
		border-radius: 999px;
		background: none;
		color: var(--text-secondary);
		font: inherit;
		font-size: 0.84rem;
		cursor: pointer;
	}
	.quick button:hover:not(:disabled) {
		color: var(--text-primary);
		border-color: var(--border-strong);
	}
	.quick button:disabled {
		opacity: 0.5;
	}
	form {
		display: flex;
		align-items: flex-start;
		gap: 8px;
	}
</style>
