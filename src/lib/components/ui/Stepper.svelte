<script>
	// Inline − value + stepper, used instead of <input type="number"> (no browser spinner arrows).
	// <Stepper bind:value min={0} max={100} step={5} suffix="%" on:change={(e) => e.detail} />
	import { createEventDispatcher } from 'svelte';
	import { Minus, Plus } from 'lucide-svelte';
	export let value = null;
	export let min = 0;
	export let max = 100;
	export let step = 1;
	export let suffix = '';
	export let placeholder = '';
	export let label = '';
	export let size = 'md'; // 'sm' | 'md'
	export let disabled = false;
	export let nullable = false; // empty means "not set"
	const dispatch = createEventDispatcher();
	let text = value == null ? '' : String(value);
	$: if (!editing) text = value == null ? '' : String(value);
	let editing = false;

	const clamp = (n) => Math.min(max, Math.max(min, n));
	const round = (n) => Math.round(n / step) * step;
	function set(n) {
		const next = n == null ? null : +clamp(round(n)).toFixed(4);
		if (next === value) return;
		value = next;
		dispatch('change', next);
	}
	function bump(d) {
		if (disabled) return;
		set((value ?? (d > 0 ? min - step : max + step)) + d * step);
	}
	function commit() {
		editing = false;
		const t = text.trim();
		if (t === '') return nullable ? set(null) : (text = String(value ?? ''));
		const n = Number(t);
		if (Number.isFinite(n)) set(n);
		text = value == null ? '' : String(value);
	}
	function key(e) {
		if (e.key === 'ArrowUp' || e.key === 'ArrowDown') {
			e.preventDefault();
			editing = false;
			bump(e.key === 'ArrowUp' ? 1 : -1);
		} else if (e.key === 'Enter') {
			e.preventDefault();
			commit();
		}
	}
</script>

<div class="stepper {size}" class:disabled role="group" aria-label={label || undefined}>
	<button type="button" aria-label="Less" disabled={disabled || (value != null && value <= min)} on:click={() => bump(-1)}
		><Minus size={14} /></button
	>
	<span class="field">
		<input
			type="text"
			inputmode="decimal"
			bind:value={text}
			{placeholder}
			{disabled}
			aria-label={label || undefined}
			on:focus={() => (editing = true)}
			on:blur={commit}
			on:keydown={key}
			style="width: {Math.max(2, (text || placeholder).length) + 0.5}ch"
		/>{#if suffix}<span class="suffix">{suffix}</span>{/if}
	</span>
	<button type="button" aria-label="More" disabled={disabled || (value != null && value >= max)} on:click={() => bump(1)}
		><Plus size={14} /></button
	>
</div>

<style>
	.stepper {
		display: inline-flex;
		align-items: center;
		gap: 2px;
		padding: 3px;
		border-radius: 999px;
		background: var(--input-bg);
		border: 1px solid var(--border);
		box-sizing: border-box;
	}
	.stepper.disabled {
		opacity: 0.5;
	}
	button {
		width: 28px;
		height: 28px;
		border-radius: 50%;
		border: none;
		background: var(--surface-hover);
		color: var(--text-secondary);
		display: grid;
		place-items: center;
		cursor: pointer;
		flex-shrink: 0;
		padding: 0;
	}
	.sm button {
		width: 24px;
		height: 24px;
	}
	button:hover:not(:disabled) {
		color: var(--text-primary);
		background: var(--nav-active-bg);
	}
	button:disabled {
		opacity: 0.4;
		cursor: default;
	}
	.field {
		display: inline-flex;
		align-items: baseline;
		justify-content: center;
		gap: 2px;
		min-width: 44px;
		padding: 0 4px;
	}
	input {
		border: none;
		outline: none;
		background: transparent;
		color: var(--text-primary);
		font: inherit;
		font-weight: 600;
		font-size: 0.92rem;
		text-align: center;
		padding: 0;
		min-width: 2ch;
		font-variant-numeric: tabular-nums;
	}
	.sm input {
		font-size: 0.82rem;
	}
	.suffix {
		font-size: 0.75rem;
		color: var(--text-muted);
	}
</style>
