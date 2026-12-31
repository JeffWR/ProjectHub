<script>
	// Round done button used by every Shield view.
	import { Check } from 'lucide-svelte';
	import { createEventDispatcher } from 'svelte';
	export let on = false;
	export let label = '';
	/** a tool says it is done: nothing to tap */
	export let locked = false;
	const dispatch = createEventDispatcher();
</script>

<button
	type="button"
	class="tick"
	class:on
	aria-pressed={on}
	disabled={locked}
	aria-label="{on ? 'Mark not done' : 'Mark done'}: {label}"
	on:click|stopPropagation={() => dispatch('toggle', !on)}
>
	{#if on}<Check size={14} />{/if}
</button>

<style>
	.tick {
		width: 26px;
		height: 26px;
		flex: 0 0 26px;
		display: grid;
		place-items: center;
		padding: 0;
		border-radius: 50%;
		border: 2px solid var(--border-strong);
		background: none;
		color: #06120c;
		cursor: pointer;
		position: relative;
	}
	/* finger-sized without looking it */
	.tick::after {
		content: '';
		position: absolute;
		inset: -9px;
	}
	.tick:hover {
		border-color: var(--success);
	}
	.tick:disabled {
		cursor: default;
	}
	.on {
		background: var(--success);
		border-color: var(--success);
	}
</style>
