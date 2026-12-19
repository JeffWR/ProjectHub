<script>
	// In-page dropdown that matches the site, used instead of a native <select> when there
	// are too many choices for a segmented toggle (agents, voices, workouts...).
	// <Picker bind:value options={[{ value, label, hint? }]} on:change={(e) => e.detail} />
	import { float } from './float.js';
	import { createEventDispatcher, tick } from 'svelte';
	import { ChevronDown, Check } from 'lucide-svelte';
	export let value;
	/** @type {{ value: any, label: string, hint?: string }[]} */
	export let options = [];
	export let placeholder = 'Choose…';
	export let disabled = false;
	export let label = '';
	export let size = 'md'; // 'sm' | 'md'
	const dispatch = createEventDispatcher();
	let open = false;
	let active = 0;
	let root;
	let trig;
	let list;
	$: current = options.find((o) => o.value === value);

	async function toggle() {
		if (disabled) return;
		open = !open;
		if (open) {
			active = Math.max(0, options.findIndex((o) => o.value === value));
			await tick();
			list?.children[active]?.scrollIntoView({ block: 'nearest' });
		}
	}
	function pick(o) {
		open = false;
		if (o.value !== value) {
			value = o.value;
			dispatch('change', o.value);
		}
		root?.querySelector('button')?.focus();
	}
	async function key(e) {
		if (e.key === 'Escape') return (open = false);
		if (!open && ['ArrowDown', 'ArrowUp', 'Enter', ' '].includes(e.key)) {
			e.preventDefault();
			return toggle();
		}
		if (!open) return;
		if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
			e.preventDefault();
			active = (active + (e.key === 'ArrowDown' ? 1 : -1) + options.length) % options.length;
			await tick();
			list?.children[active]?.scrollIntoView({ block: 'nearest' });
		} else if (e.key === 'Enter' || e.key === ' ') {
			e.preventDefault();
			if (options[active]) pick(options[active]);
		} else if (e.key === 'Tab') open = false;
	}
	function outside(e) {
		if (open && root && !root.contains(e.target) && !list?.contains(e.target)) open = false;
	}
</script>

<svelte:window on:pointerdown={outside} />

<div class="picker {size}" class:open bind:this={root}>
	<button
		bind:this={trig}
		type="button"
		class="trigger"
		aria-haspopup="listbox"
		aria-expanded={open}
		aria-label={label || undefined}
		{disabled}
		on:click={toggle}
		on:keydown={key}
	>
		<span class="val" class:ph={!current}>{current ? current.label : placeholder}</span>
		<ChevronDown size={15} />
	</button>
	{#if open}
		<ul class="menu" data-match="1" role="listbox" bind:this={list} use:float={trig}>
			{#each options as o, i (o.value)}
				<li
					role="option"
					aria-selected={o.value === value}
					class:active={i === active}
					on:pointerenter={() => (active = i)}
					on:click={() => pick(o)}
					on:keydown={key}
				>
					<span class="lbl">{o.label}{#if o.hint}<span class="hint">{o.hint}</span>{/if}</span>
					{#if o.value === value}<Check size={14} />{/if}
				</li>
			{/each}
		</ul>
	{/if}
</div>

<style>
	.picker {
		position: relative;
		min-width: 0;
	}
	.trigger {
		width: 100%;
		display: flex;
		align-items: center;
		justify-content: space-between;
		gap: 8px;
		background: var(--input-bg);
		border: 1px solid var(--border);
		color: var(--text-primary);
		border-radius: var(--radius-md, 12px);
		padding: 10px 12px;
		font: inherit;
		font-size: 0.88rem;
		cursor: pointer;
		text-align: left;
		box-sizing: border-box;
		transition: border-color 0.15s;
	}
	.sm .trigger {
		padding: 6px 10px;
		font-size: 0.8rem;
		border-radius: var(--radius-sm, 8px);
	}
	.trigger:hover:not(:disabled),
	.open .trigger {
		border-color: var(--border-strong);
	}
	.trigger:disabled {
		opacity: 0.5;
		cursor: default;
	}
	.trigger :global(svg) {
		flex-shrink: 0;
		color: var(--text-muted);
		transition: transform 0.15s;
	}
	.open .trigger :global(svg) {
		transform: rotate(180deg);
	}
	.val {
		overflow: hidden;
		text-overflow: ellipsis;
		white-space: nowrap;
	}
	.ph {
		color: var(--text-muted);
	}
	.menu {
		max-height: 280px;
		overflow-y: auto;
		margin: 0;
		padding: 5px;
		list-style: none;
		background: var(--surface-modal);
		border: 1px solid var(--border-strong);
		border-radius: var(--radius-md, 12px);
		box-shadow: 0 12px 32px rgba(0, 0, 0, 0.35);
		box-sizing: border-box;
	}
	li {
		display: flex;
		align-items: center;
		justify-content: space-between;
		gap: 10px;
		padding: 8px 10px;
		border-radius: var(--radius-sm, 8px);
		font-size: 0.86rem;
		color: var(--text-secondary);
		cursor: pointer;
		white-space: nowrap;
	}
	li.active {
		background: var(--surface-hover);
		color: var(--text-primary);
	}
	li[aria-selected='true'] {
		color: var(--text-primary);
		font-weight: 600;
	}
	.lbl {
		display: flex;
		flex-direction: column;
	}
	.hint {
		font-size: 0.74rem;
		font-weight: 400;
		color: var(--text-muted);
	}
</style>
