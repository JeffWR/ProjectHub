<script>
	// What was said before, in order.
	import RichText from '$lib/math/RichText.svelte';
	import { parse, shown } from '$lib/academic/blocks.js';
	import Parts from './Parts.svelte';
	export let messages;
	export let media;
	/** show videos and animations here rather than as buttons */
	export let plain = false;
</script>

{#each messages as m, i (i)}
	{#if m.role === 'user'}
		<div class="mine"><RichText text={shown(m.text)} /></div>
	{:else}
		<div class="said"><Parts parts={parse(m.text)} {media} buttons={!plain} on:open /></div>
	{/if}
{/each}

<style>
	.mine {
		align-self: flex-end;
		max-width: 85%;
		padding: 10px 14px;
		border-radius: 16px;
		background: var(--input-bg);
		border: 1px solid var(--border);
		white-space: pre-wrap;
		overflow-wrap: anywhere;
	}
	.said {
		display: flex;
		flex-direction: column;
		gap: 14px;
		min-width: 0;
	}
</style>
