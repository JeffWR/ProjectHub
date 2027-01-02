<script>
	// A box to answer in: type it, tap symbols in, or say it. Maths can be written any way;
	// anything that can be typeset shows underneath as it will be read.
	import { createEventDispatcher, onDestroy } from 'svelte';
	import RichText from '$lib/math/RichText.svelte';
	import { hasMath } from '$lib/math/split.js';
	import { canListen, listen } from '$lib/academic/voice.js';
	import { asEquation } from '$lib/math/plain.js';
	import { symbols, heardMath, newLine } from '$lib/academic/typing.js';
	import { Mic, Square } from 'lucide-svelte';

	export let value = '';
	export let label = 'Your answer';
	export let placeholder = '';
	/** one line, for a number or a formula */
	export let short = false;
	/** everything typed here is one equation: templates to tap, and it shows typeset all the time */
	export let equation = false;
	/** fixed-width, Tab and Enter indent, and Enter doesn't send */
	export let code = false;
	export let rows = 4;
	/** the symbols and the microphone */
	export let tools = true;
	export let disabled = false;
	/** the microphone without the symbols */
	export let mic = false;

	const dispatch = createEventDispatcher();
	const SYMBOLS = ['x̄', 'θ̂', 'μ', 'σ', 'σ²', 'λ', 'θ', 'α', 'β', '√', 'Σ', '∫', '∞', '≤', '≥', '²', '₀', '₁'];
	// | is where typing goes on, or what was selected goes
	const TEMPLATES = [
		['a/b', '(|)/()', 'Fraction'], ['x²', '^2', 'Squared'], ['xⁿ', '^(|)', 'Power'], ['√', '√(|)', 'Square root'],
		['Σ', 'Σ_{i=1}^{n} |', 'Sum'], ['∏', '∏_{i=1}^{n} |', 'Product'], ['∫', '∫_{|}^{} ', 'Integral'], ['e^', 'e^(|)', 'Exponential'],
		...['x̄', 'θ̂', 'λ̂', 'μ', 'σ', 'λ', 'θ', 'α', 'β', '∞', '±', '≤', '≥'].map((s) => [s, s, s])
	]; // prettier-ignore
	$: lines = equation ? value.split('\n').filter((l) => l.trim()).map((l) => ({ l, tex: asEquation(symbols(l, true)) })) : [];
	let box;
	let stop = null;
	let problem = '';
	const listens = canListen();

	function insert(s) {
		const a = box.selectionStart ?? value.length;
		const b = box.selectionEnd ?? a;
		const put = s.replace('|', value.slice(a, b));
		const at = a + (s.includes('|') ? s.indexOf('|') + (b - a) : s.length);
		write(value.slice(0, a) + put + value.slice(b), at);
		box.focus();
	}
	// into the box at once: waiting would put the next key typed in the wrong place
	function write(text, at) {
		box.value = text;
		box.setSelectionRange(at, at);
		value = text;
	}
	// "lambda " becomes λ as it is typed
	function typed() {
		if (code || !(equation || short)) return;
		const at = box.selectionStart;
		const now = box.value;
		const before = symbols(now.slice(0, at));
		if (before !== now.slice(0, at)) write(before + now.slice(at), before.length);
	}
	export function hear() {
		if (!listens || stop) return;
		problem = '';
		const before = value.trim();
		try {
			stop = listen(
				(said) => (value = [before, equation || short ? heardMath(said) : said].filter(Boolean).join(' ')),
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
		if (code) {
			if ((e.key !== 'Tab' && e.key !== 'Enter') || e.shiftKey || e.isComposing) return;
			e.preventDefault();
			return insert(e.key === 'Tab' ? '    ' : newLine(value.slice(0, box.selectionStart)));
		}
		// a phone's return key makes a new line; the button sends
		if (e.key !== 'Enter' || e.shiftKey || e.isComposing || matchMedia('(pointer: coarse)').matches) return;
		e.preventDefault();
		e.stopPropagation();
		dispatch('enter');
	}
</script>

<div class="wrap">
	{#if short}
		<input type="text" bind:this={box} bind:value on:input={typed} on:keydown={key} {placeholder} {disabled} aria-label={label} maxlength="400" autocomplete="off" />
	{:else}
		<textarea class:code spellcheck={code || equation ? 'false' : undefined} autocapitalize={code || equation ? 'off' : undefined} bind:this={box} bind:value on:input={typed} on:keydown={key} {rows} {placeholder} {disabled} aria-label={label} maxlength="4000"></textarea>
	{/if}
	{#if equation}
		<div class="typeset" aria-live="polite">
			{#each lines as { l, tex }}<div><RichText text={tex ? `$${tex}$` : l} /></div>{:else}<span>Your equation shows here as you type</span>{/each}
		</div>
	{:else if !code && hasMath(value)}<p class="preview"><RichText text={value} /></p>{/if}
	{#if (tools || mic) && !code}
		<div class="tools">
			{#if listens}
				<button type="button" class="mic" class:on={stop} {disabled} on:click={() => (stop ? stop() : hear())}>
					{#if stop}<Square size={14} /> Stop{:else}<Mic size={15} /> Say it{/if}
				</button>
			{/if}
			{#if tools}
				<div class="symbols" role="group" aria-label="Symbols">
					{#each equation ? TEMPLATES : SYMBOLS.map((s) => [s, s, s]) as [face, put, name]}<button type="button" {disabled} aria-label={name} title={name} on:click={() => insert(put)}>{face}</button>{/each}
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
	textarea.code {
		font-family: ui-monospace, SFMono-Regular, Menlo, monospace;
		font-size: 0.94rem;
		tab-size: 4;
		white-space: pre;
	}
	.typeset {
		display: flex;
		flex-direction: column;
		justify-content: center;
		gap: 10px;
		min-height: 64px;
		padding: 10px 16px;
		border: 1px dashed var(--border-strong);
		border-radius: 12px;
		font-size: 1.25rem;
		overflow-x: auto;
	}
	.typeset span {
		font-size: 0.9rem;
		color: var(--text-muted);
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
