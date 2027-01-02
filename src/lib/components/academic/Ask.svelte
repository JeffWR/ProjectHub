<script>
	// One question with the answer box it needs: tap a choice, a short number, or room to write.
	import RichText from '$lib/math/RichText.svelte';
	import { renderMarkdown } from '$lib/study/tree/markdown.js';
	import { typeset, loadTypeset } from '$lib/math/render.js';
	import { blank, letter } from '$lib/academic/blocks.js';
	import { heardOption } from '$lib/academic/voice.js';
	import MathBox from './MathBox.svelte';
	import { Check } from 'lucide-svelte';

	/** from parse() */
	export let ask;
	export let value = blank();
	export let n = 0;
	export let disabled = false;

	loadTypeset();
	$: md = (s) => renderMarkdown(s ?? '', $typeset);
	$: many = ask.kind === 'many';
	$: order = ask.kind === 'order';
	$: choice = ask.options.length > 0;
	$: reasons = (choice && !order) || ask.kind === 'number' || ask.kind === 'equation';
	/** start with room for the reason or the working */
	export let roomy = false;
	let working = roomy || !!value.why;
	let box;
	let whyBox;
	let heard = '';

	const set = (x) => (value = { ...value, skip: false, ...x });
	function pick(i) {
		if (!many && !order) set({ pick: [i] });
		// steps keep the order they were tapped in
		else if (order) set({ pick: value.pick.includes(i) ? value.pick.filter((x) => x !== i) : [...value.pick, i] });
		else set({ pick: value.pick.includes(i) ? value.pick.filter((x) => x !== i) : [...value.pick, i].sort() });
	}
	/** Start listening for this question's answer. */
	export function hear() {
		if (order || ask.kind === 'code') return; // tapped or typed, not spoken
		if (choice) {
			working = true;
			heard = value.why;
			setTimeout(() => whyBox?.hear());
		} else box?.hear();
	}
	export function quiet() {
		box?.quiet();
		whyBox?.quiet();
	}
	// said out loud, "B" is a choice; anything longer is the reason
	$: said(value.why);
	function said(t) {
		if (!choice || many || !t || t === heard) return;
		const i = heardOption(t, ask.options.length);
		if (i === null) return;
		value = { ...value, skip: false, pick: [i], why: '' };
	}
	function key(e) {
		if (e.target.closest?.('input, textarea') || e.metaKey || e.ctrlKey || e.altKey || disabled || !choice || order) return;
		const i = e.key.length === 1 ? e.key.toUpperCase().charCodeAt(0) - 65 : -1;
		const at = /^[1-9]$/.test(e.key) ? +e.key - 1 : i;
		if (at >= 0 && at < ask.options.length) pick(at);
	}
	/** only where one question shows at a time */
	export let keys = false;
</script>

<svelte:window on:keydown={(e) => keys && key(e)} />

<div class="ask" class:disabled>
	<div class="q">{#if n}<b>{n}.</b>{/if} <div>{@html md(ask.q)}</div></div>
	{#if order}
		<div class="options" role="group" aria-label="Steps">
			{#each ask.options as o, i}
				{@const at = value.pick.indexOf(i)}
				<button type="button" aria-pressed={at >= 0} class:on={at >= 0} {disabled} on:click={() => pick(i)}>
					<span class="letter" aria-hidden={at < 0}>{at >= 0 ? at + 1 : ''}</span>
					<span class="text"><RichText text={o} /></span>
				</button>
			{/each}
		</div>
		<p class="hint">Tap the steps in order. Tap one again to take it out.</p>
	{:else if choice}
		<div class="options" role={many ? 'group' : 'radiogroup'} aria-label="Choices">
			{#each ask.options as o, i}
				{@const on = value.pick.includes(i)}
				<button type="button" role={many ? 'checkbox' : 'radio'} aria-checked={on} class:on {disabled} on:click={() => pick(i)}>
					<span class="letter">{#if many && on}<Check size={15} />{:else}{letter(i)}{/if}</span>
					<span class="text"><RichText text={o} /></span>
				</button>
			{/each}
		</div>
		{#if many}<p class="hint">Pick all that apply.</p>{/if}
	{:else if ask.kind === 'number'}
		<MathBox short bind:this={box} bind:value={value.text} on:enter label="Answer{n ? ` ${n}` : ''}" placeholder="A number" {disabled} />
	{:else if ask.kind === 'equation'}
		<MathBox equation rows={2} bind:this={box} bind:value={value.text} on:enter label="Answer{n ? ` ${n}` : ''}" placeholder="Type it as you would say it: n/sum x, lambda hat, sqrt(n)" {disabled} />
	{:else if ask.kind === 'code'}
		<MathBox code rows={10} bind:this={box} bind:value={value.text} label="Answer{n ? ` ${n}` : ''}" placeholder="Write your code here" {disabled} />
	{:else}
		<MathBox bind:this={box} bind:value={value.text} on:enter label="Answer{n ? ` ${n}` : ''}" placeholder="Type maths any way you like, or say it" {disabled} />
	{/if}
	{#if reasons && working}
		<MathBox bind:this={whyBox} rows={2} bind:value={value.why} on:enter tools={choice} label={choice ? 'Your reason' : 'Your working'} placeholder={choice ? 'Your reason (optional)' : 'Your working (optional)'} {disabled} />
	{/if}
	<div class="more">
		{#if reasons && !working}
			<button type="button" {disabled} on:click={() => (working = true)}>{choice ? 'Add a reason' : 'Add working'}</button>
		{/if}
		<button type="button" aria-pressed={value.guess} class:on={value.guess} {disabled} on:click={() => set({ guess: !value.guess })}>I'm guessing</button>
		<button type="button" aria-pressed={value.skip} class:on={value.skip} {disabled} on:click={() => (value = { ...blank(), skip: !value.skip })}>I don't know</button>
	</div>
</div>

<style>
	.ask {
		display: flex;
		flex-direction: column;
		gap: 14px;
		min-width: 0;
	}
	.q {
		display: flex;
		gap: 8px;
		font-size: 1.08rem;
		line-height: 1.55;
		color: var(--text-primary);
		overflow-wrap: anywhere;
	}
	.q div {
		min-width: 0;
		flex: 1;
	}
	.q :global(p) {
		margin: 0 0 8px;
	}
	.q :global(:last-child) {
		margin-bottom: 0;
	}
	.q :global(.math-block),
	.q :global(pre),
	.q :global(.table) {
		overflow-x: auto;
		overflow-y: hidden;
	}
	.options {
		display: flex;
		flex-direction: column;
		gap: 8px;
	}
	.options button {
		display: flex;
		align-items: center;
		gap: 12px;
		min-height: 48px;
		padding: 9px 14px 9px 10px;
		border: 1px solid var(--border-strong);
		border-radius: 14px;
		background: var(--input-bg);
		color: var(--text-primary);
		font: inherit;
		text-align: left;
		cursor: pointer;
	}
	.options button:hover:not(:disabled) {
		border-color: var(--text-muted);
	}
	.options button.on {
		border-color: var(--color-primary);
		background: color-mix(in srgb, var(--color-primary) 12%, var(--input-bg));
	}
	.letter {
		display: grid;
		place-items: center;
		flex-shrink: 0;
		width: 28px;
		height: 28px;
		border-radius: 50%;
		border: 1px solid var(--border-strong);
		font-size: 0.85rem;
		font-weight: 600;
		color: var(--text-secondary);
	}
	[role='checkbox'] .letter {
		border-radius: 8px;
	}
	.on .letter {
		background: var(--color-primary);
		border-color: var(--color-primary);
		color: var(--on-primary, #fff);
	}
	.text {
		min-width: 0;
		overflow-x: auto;
		overflow-y: hidden;
	}
	.hint {
		margin: 0;
		font-size: 0.84rem;
		color: var(--text-muted);
	}
	.more {
		display: flex;
		flex-wrap: wrap;
		gap: 8px;
	}
	.more button {
		min-height: 34px;
		padding: 0 12px;
		border: 1px solid var(--border);
		border-radius: 999px;
		background: none;
		color: var(--text-secondary);
		font: inherit;
		font-size: 0.86rem;
		cursor: pointer;
	}
	.more button:hover:not(:disabled) {
		color: var(--text-primary);
		border-color: var(--border-strong);
	}
	.more button.on {
		border-color: var(--warning);
		color: var(--text-primary);
	}
</style>
