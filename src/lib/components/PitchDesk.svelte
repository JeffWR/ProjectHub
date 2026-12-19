<script>
	// Pitch desk: agents pitch what they built; you Keep, Park or Drop each one.
	// Keep queues a "get it ready to merge" order for tonight. Agents read verdicts
	// with hq_agent_decisions (see supabase-hq-pitches.sql).
	import { onMount, createEventDispatcher } from 'svelte';
	import { addToast } from '$lib/stores/toast';
	import * as hq from '$lib/hq';
	import { Presentation, Check, Clock, X, ExternalLink, GitPullRequest, Undo2, Image } from 'lucide-svelte';

	export let nightAt = '23:30';
	const dispatch = createEventDispatcher();

	let pitches = undefined; // undefined = loading, null = table missing
	let notes = {};
	let busy = {};
	let showDecided = false;

	onMount(load);

	async function load() {
		try {
			pitches = await hq.loadPitches();
		} catch (e) {
			addToast(e.message, 'error');
			pitches = [];
		}
	}

	$: pending = (pitches ?? []).filter((p) => p.decision === 'pending');
	$: decided = (pitches ?? []).filter((p) => p.decision !== 'pending');

	const VERDICT = {
		keep: { label: 'Kept', cls: 'keep' },
		park: { label: 'Parked', cls: 'park' },
		drop: { label: 'Dropped', cls: 'drop' }
	};

	async function decide(p, decision) {
		busy = { ...busy, [p.id]: true };
		try {
			const row = await hq.decidePitch(p, decision, (notes[p.id] ?? p.note ?? '').trim(), nightAt);
			pitches = pitches.map((x) => (x.id === p.id ? row : x));
			if (decision === 'keep') {
				addToast('Kept. An order to get it merge-ready is queued for tonight.', 'success');
				dispatch('ordered');
			} else if (decision !== 'pending') {
				addToast(decision === 'park' ? 'Parked for later' : 'Dropped', 'success');
			}
		} catch (e) {
			addToast(e.message, 'error');
		} finally {
			busy = { ...busy, [p.id]: false };
		}
	}

	function repoShort(r) {
		return r?.split('/').pop();
	}
</script>

{#if pitches === null}
	<!-- Table not created yet: say so quietly instead of breaking HQ. -->
	<div class="desk empty">
		<Presentation size={16} /> Pitch desk is off. Run <code>supabase-hq-pitches.sql</code> to let agents pitch their
		work here.
	</div>
{:else if pitches}
	<section class="desk">
		<header>
			<h3>
				<Presentation size={18} /> Pitches
				{#if pending.length}<span class="count">{pending.length} waiting</span>{:else}<span class="muted small"
						>all decided</span
					>{/if}
			</h3>
			{#if decided.length}
				<button class="link" on:click={() => (showDecided = !showDecided)}>
					{showDecided ? 'Hide' : 'Show'} decided ({decided.length})
				</button>
			{/if}
		</header>

		{#if pending.length}
			<div class="strip">
				{#each pending as p (p.id)}
					<article class="pitch">
						<div class="meta small muted">
							<GitPullRequest size={13} />
							{repoShort(p.repo)}{#if p.pr_number} · #{p.pr_number}{/if} · {p.agent} · {hq.ago(p.created_at)}
						</div>
						<h4>{p.title}</h4>
						<p class="body">{p.pitch}</p>
						<div class="links small">
							{#if p.pr_url}<a href={p.pr_url} target="_blank" rel="noopener"
									><ExternalLink size={13} /> PR</a
								>{/if}
							{#if p.evidence_url}<a href={p.evidence_url} target="_blank" rel="noopener"
									><Image size={13} /> Evidence</a
								>{/if}
						</div>
						<input
							class="note"
							placeholder="Note for the agent (optional)"
							bind:value={notes[p.id]}
							maxlength="500"
						/>
						<div class="actions">
							<button class="keep" disabled={busy[p.id]} on:click={() => decide(p, 'keep')} title="Keep: queue tonight's merge-prep order">
								<Check size={15} /> Keep
							</button>
							<button class="park" disabled={busy[p.id]} on:click={() => decide(p, 'park')} title="Park: decide later">
								<Clock size={15} /> Park
							</button>
							<button class="drop" disabled={busy[p.id]} on:click={() => decide(p, 'drop')} title="Drop: the agent closes it">
								<X size={15} /> Drop
							</button>
						</div>
					</article>
				{/each}
			</div>
		{:else if !decided.length}
			<p class="muted small">No pitches yet. Agents post one for each branch they build overnight.</p>
		{/if}

		{#if showDecided && decided.length}
			<ul class="decided">
				{#each decided as p (p.id)}
					<li>
						<span class="verdict {VERDICT[p.decision].cls}">{VERDICT[p.decision].label}</span>
						<span class="title">{p.title}</span>
						<span class="muted small"
							>{repoShort(p.repo)}{#if p.pr_number} #{p.pr_number}{/if} · {hq.ago(p.decided_at)}{#if p.acted_at}
								· agent acted{/if}</span
						>
						{#if p.note}<span class="muted small">“{p.note}”</span>{/if}
						<button class="link" disabled={busy[p.id]} on:click={() => decide(p, 'pending')} title="Undo">
							<Undo2 size={14} />
						</button>
					</li>
				{/each}
			</ul>
		{/if}
	</section>
{/if}

<style>
	.desk {
		background: var(--surface);
		border: 1px solid var(--border);
		border-radius: 20px;
		padding: 16px 20px;
		backdrop-filter: blur(10px);
		flex-shrink: 0;
	}
	.desk.empty {
		display: flex;
		align-items: center;
		gap: 8px;
		padding: 10px 16px;
		font-size: 0.8rem;
		color: var(--text-muted);
	}
	header {
		display: flex;
		align-items: center;
		justify-content: space-between;
	}
	h3 {
		display: flex;
		align-items: center;
		gap: 8px;
		margin: 0 0 12px;
		font-size: 1rem;
	}
	.count {
		background: var(--color-primary, #7b8cde);
		color: #fff;
		border-radius: 999px;
		padding: 1px 9px;
		font-size: 0.75rem;
		font-weight: 600;
	}
	.strip {
		display: flex;
		gap: 12px;
		overflow-x: auto;
		padding-bottom: 4px;
		scroll-snap-type: x proximity;
	}
	.pitch {
		flex: 0 0 300px;
		scroll-snap-align: start;
		display: flex;
		flex-direction: column;
		gap: 6px;
		background: var(--input-bg);
		border: 1px solid var(--border);
		border-radius: 14px;
		padding: 12px 14px;
	}
	.meta {
		display: flex;
		align-items: center;
		gap: 5px;
	}
	h4 {
		margin: 0;
		font-size: 0.95rem;
		line-height: 1.3;
	}
	.body {
		margin: 0;
		font-size: 0.82rem;
		line-height: 1.45;
		color: var(--text-secondary, var(--text-primary));
		display: -webkit-box;
		-webkit-line-clamp: 5;
		line-clamp: 5;
		-webkit-box-orient: vertical;
		overflow: hidden;
		white-space: pre-line;
	}
	.links {
		display: flex;
		gap: 12px;
	}
	.links a {
		display: inline-flex;
		align-items: center;
		gap: 4px;
		color: var(--text-primary);
	}
	.note {
		background: var(--surface);
		border: 1px solid var(--border);
		color: var(--text-primary);
		border-radius: 8px;
		padding: 6px 10px;
		font: inherit;
		font-size: 0.8rem;
	}
	.actions {
		display: flex;
		gap: 6px;
	}
	.actions button {
		flex: 1;
		display: inline-flex;
		align-items: center;
		justify-content: center;
		gap: 4px;
		border-radius: 8px;
		padding: 6px 0;
		font: inherit;
		font-size: 0.8rem;
		font-weight: 600;
		cursor: pointer;
		border: 1px solid var(--border-strong, var(--border));
		background: var(--surface);
		color: var(--text-primary);
	}
	.actions button:disabled {
		opacity: 0.5;
		cursor: default;
	}
	.actions .keep:hover:not(:disabled) {
		background: rgba(52, 211, 153, 0.25);
	}
	.actions .park:hover:not(:disabled) {
		background: rgba(250, 204, 21, 0.22);
	}
	.actions .drop:hover:not(:disabled) {
		background: rgba(248, 113, 113, 0.25);
	}
	.decided {
		list-style: none;
		margin: 12px 0 0;
		padding: 0;
		display: flex;
		flex-direction: column;
		gap: 6px;
	}
	.decided li {
		display: flex;
		align-items: center;
		gap: 10px;
		flex-wrap: wrap;
		font-size: 0.85rem;
	}
	.decided .title {
		font-weight: 600;
	}
	.verdict {
		border-radius: 6px;
		padding: 1px 8px;
		font-size: 0.72rem;
		font-weight: 700;
		text-transform: uppercase;
		letter-spacing: 0.04em;
	}
	.verdict.keep {
		background: rgba(52, 211, 153, 0.25);
	}
	.verdict.park {
		background: rgba(250, 204, 21, 0.25);
	}
	.verdict.drop {
		background: rgba(248, 113, 113, 0.25);
	}
	.link {
		background: none;
		border: none;
		color: var(--text-muted);
		cursor: pointer;
		font: inherit;
		font-size: 0.8rem;
		display: inline-flex;
		align-items: center;
		padding: 2px 4px;
	}
	.link:hover {
		color: var(--text-primary);
	}
	.muted {
		color: var(--text-muted);
	}
	.small {
		font-size: 0.75rem;
	}
	code {
		font-size: 0.75rem;
	}
</style>
