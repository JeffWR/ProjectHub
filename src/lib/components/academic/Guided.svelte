<script>
	// The lecture one screen at a time: an idea, a graph to try, a question. A wide screen uses
	// both halves: the words beside what they explain, and a problem beside a conversation about
	// it. With `talk` each screen is read out loud and the microphone opens for the answer.
	import { createEventDispatcher, onDestroy, tick } from 'svelte';
	import { screens, answered, letter } from '$lib/academic/blocks.js';
	import { spoken } from '$lib/academic/spoken.js';
	import { readAloud, hush, canTalk, canListen } from '$lib/academic/voice.js';
	import { KINDS } from '$lib/academic/graphs.js';
	import Parts from './Parts.svelte';
	import Ask from './Ask.svelte';
	import Log from './Log.svelte';
	import Chat from './Chat.svelte';
	import MathBox from './MathBox.svelte';
	import { ArrowLeft, ArrowRight, Send, Volume2, VolumeX, MessageCircle } from 'lucide-svelte';

	/** the message being worked on, from parse() */
	export let parts = [];
	/** what was said before it */
	export let earlier = [];
	/** which message that is */
	export let round = 0;
	/** questions asked about it, and their answers */
	export let asides = [];
	export let media;
	/** still being written */
	export let writing = false;
	export let busy = false;
	/** answers so far, by question */
	export let values = {};
	export let free = '';
	/** the question being typed to Claude */
	export let question = '';
	export let talk = false;

	const dispatch = createEventDispatcher();
	let at = 0;
	let asking = false;
	let reading = false;
	let card;
	let ask;
	let box;
	let past = false;

	$: list = screens(parts);
	// each round remembers its screen, so a failed message doesn't lose the place
	const places = {};
	let shown = null;
	$: restart(round);
	function restart(key) {
		if (key === shown) return;
		places[shown] = at;
		shown = key;
		at = places[key] ?? 0;
		asking = past = false;
	}
	let width = 1400;
	$: wide = width >= 1100;
	const sees = (p) => (p.type === 'graph' && KINDS[p.kind]) || (p.type === 'show' && (p.what === 'video' ? media.videos[p.n - 1] : media.animation));
	$: visual = (here?.parts ?? []).filter(sees);
	$: words = (here?.parts ?? []).filter((p) => !sees(p));
	// a short idea on its own is set large, so it holds the screen
	$: big = wide && here && !here.ask && !visual.length && here.parts.map((p) => p.text ?? '').join('').length < 420;
	$: split = wide && visual.length > 0;
	$: thinking = busy && asides.at(-1)?.role === 'user';
	$: here = list[Math.min(at, list.length - 1)];
	$: asks = list.filter((s) => s.ask);
	$: nth = here?.ask ? asks.indexOf(here) + 1 : 0;
	$: about = nth ? `${nth}` : `screen ${at + 1}`;
	$: last = at >= list.length - 1;
	$: open = asks.filter((s) => !answered(values[s.ask.q])).length;
	$: firstAsk = list.findIndex((s) => s.ask);

	async function go(i) {
		ask?.quiet();
		box?.quiet();
		at = Math.max(0, Math.min(list.length - 1, i));
		await tick();
		card?.scrollTo({ top: 0 });
	}
	function next() {
		if (!last) return go(at + 1);
		if (writing || busy) return;
		if (asks.length) {
			if (open < asks.length) dispatch('answer');
		} else if (free.trim()) dispatch('say');
	}
	function key(e) {
		if (e.target.closest?.('input, textarea, button, a, [role="group"]')) return;
		if (e.key === 'ArrowRight' || (e.key === 'Enter' && !last)) next();
		else if (e.key === 'ArrowLeft') go(at - 1);
	}

	// out loud: once per screen, when all of it has arrived
	const voice = canTalk();
	let read = '';
	$: if (talk && here && !busyWithout && (!writing || !last)) aloud(`${shown}/${at}`);
	$: busyWithout = busy && !parts.length;
	$: if (!talk || busyWithout) quiet();
	function quiet() {
		if (reading) hush();
		reading = false;
	}
	async function aloud(id) {
		if (id === read) return;
		read = id;
		repeat();
	}
	async function repeat() {
		if (!voice) return;
		const s = here;
		const say = [
			...s.parts.map((p) =>
				p.type === 'md' ? spoken(p.text) : p.type === 'graph' ? 'Here is a graph to try.' : p.type === 'show' ? `Here is ${p.what === 'video' ? 'a video' : 'an animation'}.` : ''
			),
			s.ask && spoken(s.ask.q),
			...(s.ask?.options ?? []).map((o, i) => `${s.ask.kind === 'order' ? '' : `${letter(i)}: `}${spoken(o)}.`)
		]
			.filter(Boolean)
			.join(' ');
		reading = true;
		const done = await readAloud(say);
		if (!done) return;
		reading = false;
		if (talk && here === s && canListen()) s.ask ? ask?.hear() : last && !asks.length && box?.hear();
	}
	// an answer in the conversation is read out too, once it is complete
	let answeredAloud = asides.length;
	$: if (talk && voice && !busy && asides.length > answeredAloud && asides.at(-1).role === 'assistant') {
		answeredAloud = asides.length;
		reading = true;
		readAloud(spoken(asides.at(-1).text)).then((done) => done && (reading = false));
	}
	$: if (asides.length < answeredAloud) answeredAloud = asides.length;
	onDestroy(() => hush());
</script>

<svelte:window on:keydown={key} bind:innerWidth={width} />

<section class="guided" aria-label="Lecture" aria-busy={busy}>
	<div class="body" class:wide={wide && here && !busyWithout} class:split>
		<div class="card" bind:this={card}>
			{#if earlier.length}
				<button type="button" class="past" aria-expanded={past} on:click={() => (past = !past)}>{past ? 'Hide earlier' : 'Earlier in this lecture'}</button>
				{#if past}<div class="log"><Log messages={earlier} {media} plain /></div>{/if}
			{/if}
			{#if busyWithout}
				<p class="wait" role="status">{earlier.length ? 'Claude is reading your answer…' : 'Claude is getting the lecture ready…'}</p>
			{:else if here}
				{#key `${shown}/${at}`}
					<div class="screen" class:big aria-live="polite">
						<Parts parts={split ? words : here.parts} {media} />
						{#if here.ask}
							{#if writing || asks.length > 1}<small class="count">Question {nth}{writing ? '' : ` of ${asks.length}`}</small>{/if}
							<Ask bind:this={ask} ask={here.ask} keys roomy={wide} bind:value={values[here.ask.q]} on:enter={next} />
						{:else if last && !writing && !asks.length}
							<MathBox bind:this={box} bind:value={free} on:enter={next} placeholder="Type maths any way you like, or say it" />
						{/if}
					</div>
				{/key}
				{#if split || (!wide && (asking || asides.length))}
					<div class="under"><Chat messages={asides} {media} {busy} waiting={thinking} problem={!!here.ask} bind:value={question} on:ask={(e) => dispatch('ask', { text: e.detail, about })} /></div>
				{/if}
			{/if}
		</div>
		{#if wide && here && !busyWithout}
			<div class="side">
				{#if split}
					{#key `${shown}/${at}`}<div class="visual"><Parts parts={visual} {media} /></div>{/key}
				{:else}
					<Chat messages={asides} {media} {busy} waiting={thinking} problem={!!here.ask} bind:value={question} on:ask={(e) => dispatch('ask', { text: e.detail, about })} />
				{/if}
			</div>
		{/if}
	</div>

	{#if here && !busyWithout}
		<footer>
			<div class="bar" role="progressbar" aria-label="Screens" aria-valuemin="1" aria-valuemax={list.length} aria-valuenow={at + 1}>
				{#each list as s, i}
					<button
						type="button"
						tabindex="-1"
						aria-label="Screen {i + 1}"
						class:at={i === at}
						class:done={s.ask ? answered(values[s.ask.q]) : i < at}
						on:click={() => go(i)}
					></button>
				{/each}
			</div>
			<div class="nav">
				<button type="button" class="sbtn" disabled={at === 0} on:click={() => go(at - 1)} aria-label="Back"><ArrowLeft size={16} /></button>
				{#if talk && voice}
					<button type="button" class="sbtn" on:click={() => (reading ? quiet() : repeat())}
						>{#if reading}<VolumeX size={16} /> Stop{:else}<Volume2 size={16} /> Repeat{/if}</button
					>
				{/if}
				{#if !wide && !asides.length}
					<button type="button" class="sbtn" aria-label="Ask Claude" aria-expanded={asking} on:click={() => (asking = !asking)}><MessageCircle size={16} /></button>
				{/if}
				<span class="space"></span>
				{#if firstAsk > at + 1}<button type="button" class="link" on:click={() => go(firstAsk)}>Skip to questions</button>{/if}
				{#if !last}
					<button type="button" class="sbtn primary" on:click={next}>Next <ArrowRight size={16} /></button>
				{:else if writing}
					<span class="wait">Writing…</span>
				{:else}
					{#if asks.length && open && open < asks.length}<span class="left">{open} not answered</span>{/if}
					<button type="button" class="sbtn primary" disabled={asks.length ? open === asks.length : !free.trim()} on:click={next}
						><Send size={15} /> {asks.length > 1 ? 'Send my answers' : 'Send'}</button
					>
				{/if}
			</div>
		</footer>
	{/if}
</section>

<style>
	.guided {
		flex: 1;
		min-height: 0;
		width: 100%;
		max-width: 1560px;
		margin: 0 auto;
		display: flex;
		flex-direction: column;
		border: 1px solid var(--border);
		border-radius: 20px;
		background: var(--surface);
		color: var(--text-primary);
		overflow: hidden;
	}
	.body {
		flex: 1;
		min-height: 0;
		display: grid;
		grid-template-columns: minmax(0, 1fr);
		grid-template-rows: minmax(0, 1fr);
	}
	.body.wide {
		grid-template-columns: minmax(0, 3fr) minmax(0, 2fr);
	}
	.body.wide.split {
		grid-template-columns: minmax(0, 2fr) minmax(0, 3fr);
	}
	.card {
		min-height: 0;
		min-width: 0;
		overflow-y: auto;
		display: flex;
		flex-direction: column;
		gap: 18px;
		padding: 26px 30px;
	}
	.screen {
		display: flex;
		flex-direction: column;
		gap: 18px;
		margin: auto 0;
		min-width: 0;
		font-size: 1.12rem;
		animation: in 0.25s ease-out;
	}
	.screen.big {
		font-size: 1.45rem;
		gap: 24px;
		padding-right: 4%;
	}
	@keyframes in {
		from {
			opacity: 0;
			transform: translateX(14px);
		}
	}
	.count {
		margin-bottom: -10px;
		color: var(--text-muted);
		font-weight: 600;
	}
	.past,
	.link {
		align-self: flex-start;
		padding: 4px 0;
		border: 0;
		background: none;
		color: var(--text-muted);
		font: inherit;
		font-size: 0.86rem;
		cursor: pointer;
	}
	.link {
		align-self: center;
		white-space: nowrap;
	}
	.past:hover,
	.link:hover {
		color: var(--text-primary);
	}
	.log {
		display: flex;
		flex-direction: column;
		gap: 18px;
		padding-bottom: 18px;
		border-bottom: 1px solid var(--border);
	}
	.wait {
		margin: auto;
		color: var(--text-muted);
	}
	.under {
		display: flex;
		min-height: 220px;
		padding-top: 18px;
		border-top: 1px solid var(--border);
	}
	.split .under {
		flex: 1;
	}
	.split .screen {
		margin: 0;
	}
	.side {
		display: flex;
		min-height: 0;
		min-width: 0;
		padding: 24px 26px;
		border-left: 1px solid var(--border);
		background: color-mix(in srgb, var(--input-bg) 50%, var(--surface));
	}
	.visual {
		display: flex;
		flex-direction: column;
		gap: 16px;
		width: 100%;
		margin: auto 0;
		max-height: 100%;
		overflow-y: auto;
		animation: in 0.25s ease-out;
	}
	footer {
		padding: 12px 18px 14px;
		border-top: 1px solid var(--border);
	}
	.bar {
		display: flex;
		gap: 4px;
		margin-bottom: 10px;
	}
	.bar button {
		flex: 1;
		height: 14px;
		padding: 5px 0;
		border: 0;
		background: var(--track);
		background-clip: content-box;
		cursor: pointer;
	}
	.bar button.done {
		background-color: var(--text-muted);
	}
	.bar button.at {
		background-color: var(--color-primary);
	}
	.nav {
		display: flex;
		align-items: center;
		gap: 8px;
	}
	.space {
		flex: 1;
	}
	.nav .wait,
	.left {
		margin: 0;
		font-size: 0.86rem;
		color: var(--text-muted);
	}
	@media (prefers-reduced-motion: reduce) {
		.screen,
		.visual {
			animation: none;
		}
	}
	@media (max-width: 768px) {
		.card {
			padding: 18px 16px;
		}
		footer {
			padding: 10px 12px 12px;
		}
		.left {
			display: none;
		}
	}
</style>
