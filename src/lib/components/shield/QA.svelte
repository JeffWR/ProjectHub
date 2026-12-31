<script>
	// One question with its answer folded away until asked for.
	import { renderMarkdown } from '$lib/study/tree/markdown.js';
	import { typeset, loadTypeset } from '$lib/math/render.js';
	export let q = '';
	export let a = null;
	export let n = null;
	let open = false;
	loadTypeset();
</script>

<div class="qa">
	{#if n}<span class="n">{n}</span>{/if}
	<div class="b">
		<div class="md">{@html renderMarkdown(q, $typeset)}</div>
		{#if a}
			<button type="button" class="show" aria-expanded={open} on:click={() => (open = !open)}>
				{open ? 'Hide solution' : 'Show solution'}
			</button>
			{#if open}<div class="md ans">{@html renderMarkdown(a, $typeset)}</div>{/if}
		{:else}
			<p class="none">
				No written answer in your notes. Say it out loud, then check the explanation.
			</p>
		{/if}
	</div>
</div>

<style>
	.qa {
		display: flex;
		gap: 12px;
		padding: 14px 0;
		border-top: 1px solid var(--border);
	}
	.qa:first-of-type {
		border-top: 0;
	}
	.n {
		flex: 0 0 24px;
		height: 24px;
		display: grid;
		place-items: center;
		border-radius: 50%;
		background: var(--input-bg);
		border: 1px solid var(--border);
		font-size: 0.78rem;
		font-weight: 600;
		color: var(--text-secondary);
	}
	.b {
		min-width: 0;
		flex: 1;
	}
	.show {
		margin-top: 8px;
		padding: 6px 12px;
		border-radius: 999px;
		border: 1px solid var(--border-strong);
		background: none;
		color: var(--text-secondary);
		font: inherit;
		font-size: 0.8rem;
		font-weight: 600;
		cursor: pointer;
	}
	.show:hover {
		color: var(--text-primary);
	}
	.ans {
		margin-top: 10px;
		padding: 12px 14px;
		border-radius: 12px;
		background: var(--input-bg);
	}
	.none {
		margin: 6px 0 0;
		font-size: 0.8rem;
		color: var(--text-muted);
	}
</style>
