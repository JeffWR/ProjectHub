<script>
	// In-page segmented toggle: replaces a native <select> when there are only a few choices.
	// <Segmented bind:value options={[{ value, label }]} on:change={(e) => e.detail} />
	import { createEventDispatcher } from 'svelte';
	export let value;
	/** @type {{ value: any, label: string, title?: string }[]} */
	export let options = [];
	export let disabled = false;
	export let size = 'md'; // 'sm' | 'md'
	export let label = '';
	export let full = false; // stretch to the container's width
	const dispatch = createEventDispatcher();
	function pick(v) {
		if (disabled || v === value) return;
		value = v;
		dispatch('change', v);
	}
	function key(e, i) {
		const d = e.key === 'ArrowRight' ? 1 : e.key === 'ArrowLeft' ? -1 : 0;
		if (!d) return;
		e.preventDefault();
		const n = options[(i + d + options.length) % options.length];
		pick(n.value);
		e.currentTarget.parentElement.children[options.indexOf(n)]?.focus();
	}
</script>

<div class="seg {size}" class:full class:disabled role="radiogroup" aria-label={label || undefined}>
	{#each options as o, i (o.value)}
		<button
			type="button"
			role="radio"
			aria-checked={o.value === value}
			tabindex={o.value === value || (i === 0 && !options.some((x) => x.value === value)) ? 0 : -1}
			class:on={o.value === value}
			title={o.title}
			{disabled}
			on:click={() => pick(o.value)}
			on:keydown={(e) => key(e, i)}>{o.label}</button
		>
	{/each}
</div>

<style>
	.seg {
		display: inline-flex;
		gap: 2px;
		padding: 3px;
		border-radius: 999px;
		background: var(--input-bg);
		border: 1px solid var(--border);
		max-width: 100%;
		overflow-x: auto;
		scrollbar-width: none;
		box-sizing: border-box;
	}
	.seg.full {
		display: flex;
		width: 100%;
	}
	.seg.full button {
		flex: 1;
	}
	.seg.disabled {
		opacity: 0.5;
	}
	button {
		border: none;
		background: transparent;
		color: var(--text-secondary);
		font: inherit;
		font-size: 0.84rem;
		font-weight: 500;
		padding: 7px 14px;
		border-radius: 999px;
		cursor: pointer;
		white-space: nowrap;
		transition: background 0.15s, color 0.15s;
	}
	.sm button {
		font-size: 0.78rem;
		padding: 5px 11px;
	}
	button:hover:not(:disabled) {
		color: var(--text-primary);
	}
	button.on {
		background: var(--nav-active-bg);
		color: var(--nav-active-text);
		font-weight: 600;
	}
	button:disabled {
		cursor: default;
	}
</style>
