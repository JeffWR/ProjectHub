<script>
	// Plays one course animation over whichever Study view is open. Drag turns it, click or
	// Space pauses, arrows move a step. With reduced motion it shows the finished picture.
	import RichText from '$lib/math/RichText.svelte';
	import { onDestroy, createEventDispatcher } from 'svelte';
	import { fade } from 'svelte/transition';
	import { runCanvas, clamp } from '$lib/study/viz/common.js';
	import { Play, Pause, X, ChevronLeft, ChevronRight, Maximize2, Minimize2 } from 'lucide-svelte';

	/** the animation library, from loadAnimations() */
	export let lib;
	export let id;
	/** ids to move through with the "next animation" buttons */
	export let list = [];
	/** is the page showing this full screen? */
	export let full = false;
	/** part of a page rather than over one: no close or full screen, and keys work only inside it */
	export let bare = false;

	let root;
	const dispatch = createEventDispatcher();
	const reduced = matchMedia('(prefers-reduced-motion: reduce)').matches;
	let canvas;
	let bar;
	let player = null;
	let step = 0;
	let playing = true;
	let turn = { yaw: 0, pitch: 0 };

	function open(next) {
		player = lib.player(next);
		turn = { yaw: 0, pitch: 0 };
		if (reduced) player.finish();
		sync();
	}
	function sync() {
		step = player.step;
		playing = player.playing;
	}
	$: open(id);
	$: at = list.indexOf(id);

	const view = {
		hover: null,
		draw(g, w, h, t, dt) {
			player.tick(dt);
			player.draw(g, w, h, {
				yaw: turn.yaw + (reduced ? 0 : Math.sin(player.clock * 0.25) * 0.16),
				pitch: 0.42 + turn.pitch
			});
			if (step !== player.step || playing !== player.playing) sync();
			bar?.style.setProperty('--at', `${(player.time / player.seconds) * 100}%`);
		},
		drag(dx, dy) {
			turn.yaw += dx * 0.008;
			turn.pitch = clamp(turn.pitch + dy * 0.006, -0.4, 0.9);
		},
		click: toggle
	};
	let stop = () => {};
	$: if (canvas) {
		stop();
		stop = runCanvas(canvas, view);
	}
	onDestroy(() => stop());

	function toggle() {
		if (reduced) return;
		player.toggle();
		sync();
	}
	function go(i) {
		player.goTo(i);
		sync();
	}
	function seek(e) {
		const r = bar.getBoundingClientRect();
		player.seek(((e.clientX - r.left) / r.width) * player.seconds);
		sync();
	}
	function key(e) {
		if (e.target.closest?.('input, textarea')) return;
		if (bare && !root.contains(e.target)) return;
		if (e.key === ' ' && !e.target.closest?.('button, a, summary')) toggle();
		else if (e.key === 'ArrowRight' || e.key === 'ArrowDown') go(step + 1);
		else if (e.key === 'ArrowLeft' || e.key === 'ArrowUp') go(step - 1);
		else return;
		e.preventDefault();
	}
</script>

<svelte:window on:keydown={key} />

<div
	class="anim"
	bind:this={root}
	transition:fade={{ duration: reduced ? 0 : 180 }}
	role="group"
	aria-label={player.title}
>
	<header>
		<strong><RichText text={player.title} /></strong>
		{#if list.length > 1}
			<span class="which">
				<button
					type="button"
					aria-label="Previous animation"
					disabled={at <= 0}
					on:click={() => dispatch('pick', list[at - 1])}><ChevronLeft size={16} /></button
				>
				{at + 1} of {list.length}
				<button
					type="button"
					aria-label="Next animation"
					disabled={at === list.length - 1}
					on:click={() => dispatch('pick', list[at + 1])}><ChevronRight size={16} /></button
				>
			</span>
		{/if}
		{#if !bare}
			<button
				type="button"
				title={full ? 'Leave full screen' : 'Full screen'}
				on:click={() => dispatch('full')}
				>{#if full}<Minimize2 size={15} />{:else}<Maximize2 size={15} />{/if}</button
			>
			<button type="button" title="Close (Esc)" on:click={() => dispatch('close')}
				><X size={18} /></button
			>
		{/if}
	</header>
	<div class="screen"><canvas bind:this={canvas}></canvas></div>
	<footer>
		<p aria-live="polite"><RichText text={player.steps[step].text} /></p>
		<div class="controls">
			<button
				type="button"
				class="play"
				title={playing ? 'Pause (Space)' : 'Play (Space)'}
				disabled={reduced}
				on:click={toggle}
				>{#if playing}<Pause size={16} />{:else}<Play size={16} />{/if}</button
			>
			<button
				type="button"
				title="Step back (left arrow)"
				disabled={step === 0}
				on:click={() => go(step - 1)}><ChevronLeft size={16} /></button
			>
			<!-- the steps are reachable with the buttons and arrow keys; the bar is for the pointer -->
			<!-- svelte-ignore a11y-click-events-have-key-events a11y-no-static-element-interactions -->
			<div class="bar" bind:this={bar} on:click={seek}>
				<i class="fill"></i>
				{#each player.steps.slice(1) as s}
					<i class="tick" style="left: {(s.at / player.seconds) * 100}%"></i>
				{/each}
			</div>
			<button
				type="button"
				title="Next step (right arrow)"
				disabled={step === player.steps.length - 1}
				on:click={() => go(step + 1)}><ChevronRight size={16} /></button
			>
			<span class="count">Step {step + 1} of {player.steps.length}</span>
		</div>
	</footer>
</div>

<style>
	.anim {
		position: absolute;
		inset: 0;
		z-index: 5;
		display: flex;
		flex-direction: column;
		background: #06080b;
		color: #eef4f8;
	}
	header {
		display: flex;
		align-items: center;
		gap: 14px;
		padding: 12px 14px 0 18px;
	}
	header strong {
		flex: 1;
		min-width: 0;
		font-size: 1.05rem;
	}
	.which,
	.count {
		display: inline-flex;
		align-items: center;
		gap: 6px;
		font-size: 0.82rem;
		color: #a9b6c2;
		white-space: nowrap;
	}
	.screen {
		flex: 1;
		min-height: 0;
		position: relative;
	}
	canvas {
		position: absolute;
		inset: 0;
		width: 100%;
		height: 100%;
		touch-action: pan-y;
	}
	footer {
		padding: 0 18px 14px;
	}
	footer p {
		margin: 0 0 10px;
		min-height: 3em;
		max-width: 90ch;
		font-size: 0.98rem;
		line-height: 1.5;
	}
	.controls {
		display: flex;
		align-items: center;
		gap: 8px;
	}
	button {
		display: grid;
		place-items: center;
		width: 34px;
		height: 34px;
		flex-shrink: 0;
		padding: 0;
		border-radius: 50%;
		border: 1px solid rgba(207, 227, 238, 0.22);
		background: rgba(207, 227, 238, 0.06);
		color: inherit;
		cursor: pointer;
	}
	button:hover:not(:disabled) {
		border-color: #ff8a3a;
	}
	button:disabled {
		opacity: 0.35;
		cursor: default;
	}
	.play {
		background: #ff8a3a;
		border-color: #ff8a3a;
		color: #0a0a0a;
	}
	.bar {
		position: relative;
		flex: 1;
		height: 28px;
		cursor: pointer;
	}
	.bar::before,
	.fill {
		content: '';
		position: absolute;
		left: 0;
		top: 50%;
		height: 3px;
		margin-top: -1.5px;
		border-radius: 3px;
	}
	.bar::before {
		width: 100%;
		background: rgba(138, 152, 166, 0.35);
	}
	.fill {
		width: var(--at, 0%);
		background: #ff8a3a;
	}
	.tick {
		position: absolute;
		top: 50%;
		width: 2px;
		height: 10px;
		margin-top: -5px;
		background: #8a98a6;
	}
	@media (max-width: 700px) {
		.count {
			display: none;
		}
	}
</style>
