<script>
	// A box to answer in: type it, tap symbols in, or say it. Maths can be written any way;
	// anything that can be typeset shows underneath as it will be read.
	import { createEventDispatcher, onDestroy } from 'svelte';
	import RichText from '$lib/math/RichText.svelte';
	import { hasMath } from '$lib/math/split.js';
	import { canListen, listen } from '$lib/academic/voice.js';
	import { Mic, Square } from 'lucide-svelte';

	export let value = '';
	export let label = 'Your answer';
	export let placeholder = '';
	/** one line, for a number or a formula */
	export let short = false;
	export let rows = 4;
	/** the symbols and the microphone */
	export let tools = true;
	export let disabled = false;
	/** the microphone without the symbols */
	export let mic = false;

	const dispatch = createEventDispatcher();
	const SYMBOLS = ['x̄', 'θ̂', 'μ', 'σ', 'σ²', 'λ', 'θ', 'α', 'β', '√', 'Σ', '∫', '∞', '≤', '≥', '²', '₀', '₁'];
	let box;
	let stop = null;
	let problem = '';
	const listens = canListen();

	function insert(s) {
		const a = box.selectionStart ?? value.length;
		const b = box.selectionEnd ?? a;
		value = value.slice(0, a) + s + value.slice(b);
		requestAnimationFrame(() => {
			box?.focus();
			box?.setSelectionRange(a + s.length, a + s.length);
		});
	}
	export function hear() {
		if (!listens || stop) return;
		problem = '';
		const before = value.trim();
		try {
			stop = listen(
				(said) => (value = [before, said].filter(Boolean).join(' ')),
				(p) => {
					stop = null;
					problem = p;
				}
			);
		} catch {
			stop = null;
		}
	}
	export const quiet = () => stop?.();
	onDestroy(() => stop?.());

	function key(e) {
		// a phone's return key makes a new line; the button sends
		if (e.key !== 'Enter' || e.shiftKey || e.isComposing || matchMedia('(pointer: coarse)').matches) return;
		e.preventDefault();
		e.stopPropagation();
		dispatch('enter');
	}
</script>

<div class="wrap">
	{#if short}
		<input type="text" bind:this={box} bind:value on:keydown={key} {placeholder} {disabled} aria-label={label} maxlength="400" autocomplete="off" />
	{:else}
		<textarea bind:this={box} bind:value on:keydown={key} {rows} {placeholder} {disabled} aria-label={label} maxlength="4000"></textarea>
	{/if}
	{#if hasMath(value)}<p class="preview"><RichText text={value} /></p>{/if}
	{#if tools || mic}
		<div class="tools">
			{#if listens}
				<button type="button" class="mic" class:on={stop} {disabled} on:click={() => (stop ? stop() : hear())}>
					{#if stop}<Square size={14} /> Stop{:else}<Mic size={15} /> Say it{/if}
				</button>
			{/if}
			{#if tools}
				<div class="symbols" role="group" aria-label="Symbols">
					{#each SYMBOLS as s}<button type="button" {disabled} on:click={() => insert(s)}>{s}</button>{/each}
				</div>
			{/if}
		</div>
		{#if stop}<p class="hint" role="status">Listening. Your browser turns speech into text, and some browsers send the sound to their maker to do it.</p>{/if}
		{#if problem}<p class="hint" role="alert">{problem}</p>{/if}
	{/if}
</div>

<style>
	.wrap {
		display: flex;
		flex-direction: column;
		gap: 8px;
		min-width: 0;
		width: 100%;
	}
	input,
	textarea {
		width: 100%;
		box-sizing: border-box;
		resize: vertical;
		padding: 11px 13px;
		border-radius: 12px;
		border: 1px solid var(--border-strong);
		background: var(--input-bg);
		color: var(--text-primary);
		font: inherit;
		font-size: 1rem;
		line-height: 1.5;
	}
	input {
		max-width: 380px;
	}
	.preview {
		margin: 0;
		padding: 0 4px;
		color: var(--text-secondary);
		overflow-x: auto;
		white-space: pre-wrap;
	}
	.tools {
		display: flex;
		align-items: center;
		gap: 10px;
		min-width: 0;
	}
	.symbols {
		display: flex;
		gap: 4px;
		min-width: 0;
		overflow-x: auto;
		scrollbar-width: none;
	}
	.tools button {
		flex-shrink: 0;
		min-width: 34px;
		height: 34px;
		padding: 0 8px;
		border: 1px solid var(--border);
		border-radius: 10px;
		background: var(--input-bg);
		color: var(--text-secondary);
		font: inherit;
		font-size: 0.95rem;
		cursor: pointer;
	}
	.tools button:hover:not(:disabled) {
		color: var(--text-primary);
		border-color: var(--border-strong);
	}
	.tools .mic {
		display: inline-flex;
		align-items: center;
		gap: 6px;
		padding: 0 12px;
		border-radius: 999px;
		color: var(--text-primary);
		font-size: 0.88rem;
	}
	.tools .mic.on {
		border-color: var(--danger);
		color: var(--danger);
	}
	.hint {
		margin: 0;
		font-size: 0.82rem;
		color: var(--text-muted);
	}
</style>
