<script>
	// One learning block, learned and tested in place. The page doesn't know any study
	// rules: it renders whatever activity type each item has, asks the Tutor (via its
	// spec) for feedback, and saves every attempt. Analysis wakes on its own afterwards.
	import RichText from '$lib/math/RichText.svelte';
	import { createEventDispatcher, onMount } from 'svelte';
	import { fly, fade } from 'svelte/transition';
	import { X, Check, RotateCcw, ArrowRight } from 'lucide-svelte';
	import { RENDERERS } from './activities/index.js';
	import { grade, saveAttempt } from '$lib/study/core';
	import { ACTIVITY_TYPES } from '$lib/study/activities';
	import { addToast } from '$lib/stores/toast';
	import './study.css';

	export let block;
	export let plan;
	export let tutor;
	const dispatch = createEventDispatcher();

	const done = new Set(block.doneIds ?? []);
	const queue = block.items.filter((i) => !done.has(i.id));
	let idx = 0;
	let feedback = null;
	let tries = 0;
	let attemptKey = 0;
	let started = Date.now();
	let right = 0;
	let graded = 0;
	let saving = false;

	$: item = queue[idx];
	$: finished = idx >= queue.length;
	$: Renderer = item ? RENDERERS[item.activity?.type] : null;
	$: progress = block.items.length
		? (block.items.length - queue.length + idx) / block.items.length
		: 1;

	async function answer(e) {
		if (saving || !item) return;
		const response = { ...e.detail.response, ...(tries ? { retry: true } : {}) };
		const fb = grade(tutor, item, response);
		if (fb.correct === null && fb.retry) {
			// not an answer (e.g. letters in a number box): say so, save nothing
			feedback = { ...fb, invalid: true };
			return;
		}
		saving = true;
		try {
			await saveAttempt({
				item,
				plan,
				block,
				response,
				feedback: fb,
				seconds: Math.round((Date.now() - started) / 1000)
			});
		} catch (err) {
			addToast(`Couldn't save your answer: ${err.message}`, 'error');
			saving = false;
			return;
		}
		saving = false;
		if (item.activity.type === 'explain') return next();
		if (!tries && fb.correct !== null) {
			graded++;
			if (fb.correct) right++;
		}
		feedback = fb;
	}

	function retry() {
		if (!feedback?.invalid) tries++;
		feedback = null;
		attemptKey++;
	}

	function next() {
		idx++;
		feedback = null;
		tries = 0;
		attemptKey++;
		started = Date.now();
	}

	function skipUnknown() {
		next();
	}

	function close() {
		dispatch('close', { answered: idx > 0 || feedback != null });
	}

	function key(e) {
		if (e.key === 'Escape') close();
		else if (
			e.key === 'Enter' &&
			feedback &&
			!(feedback.correct === false && feedback.retry) &&
			!finished
		) {
			e.preventDefault();
			next();
		}
	}
	let panel;
	onMount(() => panel?.focus());
</script>

<svelte:window on:keydown={key} />

<div class="scrim" transition:fade={{ duration: 120 }} on:click|self={close} role="presentation">
	<div
		class="panel"
		bind:this={panel}
		tabindex="-1"
		role="dialog"
		aria-modal="true"
		aria-label={block.title}
		transition:fly={{ y: 16, duration: 160 }}
	>
		<header>
			<div class="titles">
				<span class="eyebrow">{block.module_title}</span>
				<strong><RichText text={block.title} /></strong>
			</div>
			<button class="icon" on:click={close} aria-label="Close"><X size={18} /></button>
		</header>
		<div class="bar"><div class="fill" style="width: {Math.round(progress * 100)}%"></div></div>

		<div class="stage">
			{#if finished}
				<div class="end" in:fade>
					<div class="badge"><Check size={26} /></div>
					<h3>Block done</h3>
					<p class="muted">
						{graded ? `${right} of ${graded} right on the first try.` : 'All read.'}
						Your answers are saved, and the next plan will use them.
					</p>
					<button class="sbtn primary" on:click={close}>Back to Today</button>
				</div>
			{:else}
				<div class="meta">
					<span>{idx + 1 + (block.items.length - queue.length)} of {block.items.length}</span>
					<span>·</span>
					<span>{ACTIVITY_TYPES[item.activity.type]?.label ?? item.activity.type}</span>
				</div>
				{#key `${item.id}:${attemptKey}`}
					{#if Renderer}
						<svelte:component
							this={Renderer}
							activity={item.activity}
							locked={!!feedback || saving}
							{feedback}
							on:answer={answer}
						/>
					{:else}
						<p class="muted">
							This is a "{item.activity.type}" activity, and the page has no way to show it yet.
						</p>
						<button class="sbtn" on:click={skipUnknown}>Skip</button>
					{/if}
				{/key}

				{#if feedback}
					<div
						class="feedback"
						class:ok={feedback.correct === true}
						class:bad={feedback.correct === false}
						in:fly={{ y: 6, duration: 120 }}
					>
						{#if feedback.message}<strong><RichText text={feedback.message} /></strong>{/if}
						{#if feedback.invalid}
							<!-- nothing else to show -->
						{:else if feedback.correct === false && feedback.answer != null}
							<p>Answer: <b><RichText text={feedback.answer} /></b></p>
						{:else if feedback.correct === true && item.activity.type === 'text' && feedback.answer}
							<p class="muted">Model answer: <RichText text={feedback.answer} /></p>
						{/if}
						{#if feedback.steps?.length && !feedback.invalid}
							<ol class="steps">
								{#each feedback.steps as s}<li><RichText text={s} /></li>{/each}
							</ol>
						{/if}
						{#if feedback.explanation && !feedback.invalid}<p class="muted">
								<RichText text={feedback.explanation} />
							</p>{/if}
						<div class="actions">
							{#if feedback.correct === false && feedback.retry}
								<button class="sbtn" on:click={retry}><RotateCcw size={14} /> Try again</button>
							{/if}
							{#if feedback.correct !== null || !feedback.retry}
								<button class="sbtn primary" on:click={next}
									>{idx + 1 < queue.length ? 'Next' : 'Finish'} <ArrowRight size={14} /></button
								>
							{:else}
								<button class="sbtn primary" on:click={retry}>Try again</button>
							{/if}
						</div>
					</div>
				{/if}
			{/if}
		</div>
	</div>
</div>

<style>
	.scrim {
		position: fixed;
		inset: 0;
		z-index: 200;
		background: rgba(0, 0, 0, 0.55);
		display: grid;
		place-items: center;
		padding: 24px;
	}
	.panel {
		width: min(720px, 100%);
		max-height: min(86vh, 900px);
		display: flex;
		flex-direction: column;
		background: var(--surface-modal, var(--surface));
		border: 1px solid var(--border);
		border-radius: 22px;
		box-shadow: var(--shadow);
		outline: none;
		overflow: hidden;
	}
	header {
		display: flex;
		align-items: center;
		justify-content: space-between;
		padding: 18px 22px 12px;
	}
	.titles {
		display: flex;
		flex-direction: column;
		gap: 2px;
	}
	.eyebrow {
		font-size: 0.72rem;
		text-transform: uppercase;
		letter-spacing: 0.06em;
		color: var(--text-muted);
		font-weight: 600;
	}
	.icon {
		border: none;
		background: none;
		color: var(--text-secondary);
		cursor: pointer;
		padding: 6px;
		border-radius: 8px;
	}
	.bar {
		height: 3px;
		background: var(--track, var(--border));
		margin: 0 22px;
		border-radius: 3px;
	}
	.fill {
		height: 100%;
		background: var(--color-primary);
		border-radius: 3px;
		transition: width 0.25s;
	}
	.stage {
		padding: 22px 28px 28px;
		overflow-y: auto;
	}
	.meta {
		display: flex;
		gap: 6px;
		font-size: 0.78rem;
		color: var(--text-muted);
		margin-bottom: 12px;
	}
	.feedback {
		margin-top: 18px;
		padding: 14px 16px;
		border-radius: 14px;
		border: 1px solid var(--border);
		background: var(--input-bg);
	}
	.feedback.ok {
		border-color: color-mix(in srgb, var(--success) 60%, transparent);
	}
	.feedback.bad {
		border-color: color-mix(in srgb, var(--danger) 60%, transparent);
	}
	.feedback p {
		margin: 8px 0 0;
		line-height: 1.5;
	}
	.steps {
		margin: 10px 0 0;
		padding-left: 20px;
		line-height: 1.6;
		font-size: 0.92rem;
	}
	.actions {
		display: flex;
		gap: 8px;
		margin-top: 14px;
		justify-content: flex-end;
	}
	.end {
		text-align: center;
		padding: 18px 0 6px;
	}
	.end h3 {
		margin: 12px 0 6px;
	}
	.badge {
		width: 56px;
		height: 56px;
		margin: 0 auto;
		border-radius: 50%;
		display: grid;
		place-items: center;
		background: color-mix(in srgb, var(--success) 18%, transparent);
		color: var(--success);
	}
	.muted {
		color: var(--text-muted);
	}
	@media (max-width: 768px) {
		.scrim {
			padding: 0;
			place-items: end stretch;
		}
		.panel {
			max-height: 92vh;
			border-radius: 22px 22px 0 0;
		}
		.stage {
			padding: 18px 18px 26px;
		}
	}
</style>
