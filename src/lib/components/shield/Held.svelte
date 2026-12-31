<script>
	// What Shield is holding back today and why. Only Jeff drops one, and he can undo it.
	import RichText from '$lib/math/RichText.svelte';
	import { createEventDispatcher } from 'svelte';
	export let held = [];
	/** Set of dropped refs */
	export let dropped = new Set();
	const dispatch = createEventDispatcher();
</script>

<ul class="held">
	{#each held as h (h.ref)}
		<li class:gone={dropped.has(h.ref)}>
			<div>
				<strong><RichText text={h.title} /></strong>
				<span><RichText text={dropped.has(h.ref) ? 'Dropped by you' : h.reason} /></span>
			</div>
			<button
				type="button"
				on:click={() => dispatch('drop', { ref: h.ref, on: !dropped.has(h.ref) })}
			>
				{dropped.has(h.ref) ? 'Undo' : 'Drop'}
			</button>
		</li>
	{/each}
</ul>

<style>
	.held {
		list-style: none;
		margin: 0;
		padding: 0;
	}
	li {
		display: flex;
		align-items: center;
		gap: 12px;
		padding: 10px 0;
		border-top: 1px solid var(--border);
	}
	li:first-child {
		border-top: 0;
	}
	div {
		flex: 1;
		min-width: 0;
	}
	strong {
		display: block;
		font-size: 0.88rem;
		font-weight: 600;
	}
	.gone strong {
		text-decoration: line-through;
		color: var(--text-muted);
	}
	span {
		font-size: 0.8rem;
		color: var(--text-muted);
	}
	button {
		border: 0;
		background: none;
		padding: 8px;
		color: var(--text-muted);
		font: inherit;
		font-size: 0.8rem;
		cursor: pointer;
	}
	button:hover {
		color: var(--text-primary);
	}
</style>
