<script>
	// Today's learning blocks. It shows whatever the Planner handed over and wakes any
	// agent that is due (catching up on a missed morning run). A block clears once done.
	import RichText from '$lib/math/RichText.svelte';
	import { onMount } from 'svelte';
	import { GraduationCap, ChevronRight, Settings2, Check } from 'lucide-svelte';
	import * as study from '$lib/study/core';
	import StudySession from './StudySession.svelte';

	let data = null;
	let error = '';
	let busy = false;
	let open = null;

	async function load({ wake = true } = {}) {
		busy = true;
		try {
			if (wake) await study.wake();
			data = await study.loadToday();
			error = '';
		} catch (e) {
			error = e.message;
		} finally {
			busy = false;
		}
	}
	onMount(() => load());

	$: blocks = data?.blocks ?? [];
	$: left = blocks.filter((b) => b.done < b.total);
	$: finished = blocks.filter((b) => b.total && b.done >= b.total);
	$: minutesLeft = left.reduce(
		(t, b) => t + Math.max(1, Math.round((b.minutes * (b.total - b.done)) / Math.max(1, b.total))),
		0
	);

	async function closed() {
		open = null;
		await load(); // Analysis woke when the answers landed; run it, then refresh
	}
	const setupMissing = (m) => /study_|does not exist|schema cache/i.test(m);
</script>

<section class="card learn">
	<div class="head">
		<h3><GraduationCap size={16} /> Learning</h3>
		<a class="gear" href="/study/system" title="Study system: agents, specs, schedule"
			><Settings2 size={15} /></a
		>
	</div>

	{#if error}
		{#if setupMissing(error)}
			<p class="muted small">
				The study system isn't set up on the database yet. Run <code>supabase-study.sql</code> once, then
				reload.
			</p>
		{:else}
			<p class="muted small">{error}</p>
		{/if}
	{:else if !data}
		<p class="muted small">{busy ? 'Agents are getting today ready…' : ''}</p>
	{:else if !blocks.length}
		<p class="muted small">
			<RichText text={data.plan?.notes || 'No plan yet. The Planner runs every morning.'} />
		</p>
	{:else}
		<p class="muted small sub">
			{#if left.length}
				{left.length} block{left.length > 1 ? 's' : ''} · about {minutesLeft} min
			{:else}
				All done for today
			{/if}
		</p>
		<div class="blocks">
			{#each left as b (b.id)}
				<button class="block" on:click={() => (open = b)}>
					<div class="b-main">
						<span class="b-mod">{b.module_title}</span>
						<strong><RichText text={b.title} /></strong>
						<span class="muted small"
							>{b.minutes} min · {b.total} items<RichText
								text={b.reason ? ` · ${b.reason}` : ''}
							/></span
						>
					</div>
					<div class="b-side">
						{#if b.done}<span class="ring" style="--p: {b.done / b.total}"></span>{/if}
						<ChevronRight size={16} />
					</div>
				</button>
			{/each}
			{#each finished as b (b.id)}
				<div class="block done"><Check size={14} /> <span><RichText text={b.title} /></span></div>
			{/each}
		</div>
	{/if}
</section>

{#if open}
	<StudySession block={open} plan={data.plan} tutor={data.tutor} on:close={closed} />
{/if}

<style>
	.learn {
		background: var(--surface);
		border: 1px solid var(--border);
		border-radius: 20px;
		padding: 18px;
		flex-shrink: 0;
	}
	.head {
		display: flex;
		align-items: center;
		justify-content: space-between;
		margin-bottom: 4px;
	}
	h3 {
		display: flex;
		align-items: center;
		gap: 7px;
		margin: 0;
		font-size: 0.95rem;
	}
	.gear {
		color: var(--text-muted);
		display: flex;
		padding: 4px;
		border-radius: 8px;
	}
	.gear:hover {
		color: var(--text-primary);
	}
	.sub {
		margin: 4px 0 10px;
	}
	.blocks {
		display: flex;
		flex-direction: column;
		gap: 8px;
	}
	.block {
		display: flex;
		align-items: center;
		justify-content: space-between;
		gap: 10px;
		width: 100%;
		text-align: left;
		padding: 11px 12px 11px 14px;
		border-radius: 14px;
		border: 1px solid var(--border);
		border-left: 3px solid rgba(200, 140, 255, 0.7);
		background: var(--input-bg);
		color: var(--text-primary);
		cursor: pointer;
		font: inherit;
	}
	.block:hover {
		border-color: var(--border-strong);
		border-left-color: rgba(200, 140, 255, 1);
	}
	.b-main {
		display: flex;
		flex-direction: column;
		gap: 2px;
		min-width: 0;
	}
	.b-main strong {
		font-size: 0.92rem;
	}
	.b-mod {
		font-size: 0.68rem;
		text-transform: uppercase;
		letter-spacing: 0.06em;
		color: var(--text-muted);
		font-weight: 600;
	}
	.b-side {
		display: flex;
		align-items: center;
		gap: 8px;
		color: var(--text-muted);
	}
	.ring {
		width: 16px;
		height: 16px;
		border-radius: 50%;
		background: conic-gradient(var(--color-primary) calc(var(--p) * 360deg), var(--border) 0);
	}
	.block.done {
		cursor: default;
		display: flex;
		justify-content: flex-start;
		gap: 8px;
		color: var(--text-muted);
		font-size: 0.85rem;
		border-left-color: var(--success);
		padding: 8px 14px;
	}
	.muted {
		color: var(--text-muted);
	}
	.small {
		font-size: 0.8rem;
	}
	code {
		font-size: 0.78rem;
	}
</style>
