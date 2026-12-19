<script>
	// The company at a glance: you at the core, branches around you, the managers you
	// talk to on the first ring. Click a branch (or a manager) to open that branch's own
	// page: /hq/company/<branch>. Nothing here needs data typed in.
	import { goto } from '$app/navigation';
	import { user } from '$lib/stores/auth';
	import { addToast } from '$lib/stores/toast';
	import * as hq from '$lib/hq';
	import CircuitTree from '$lib/components/CircuitTree.svelte';
	import { ArrowLeft, Shield, RefreshCw, Presentation } from 'lucide-svelte';

	let company = undefined;
	let loadError = '';
	let budget = 50;
	let busy = false;

	$: if ($user && company === undefined && !loadError) load();

	async function load() {
		try {
			const all = await hq.loadAll();
			if (all.private) return (company = { private: true });
			budget = all.settings?.share ?? 50;
			company = await hq.loadCompany();
		} catch (e) {
			loadError = e.message;
		}
	}

	async function setup() {
		busy = true;
		try {
			await hq.seedTree();
			company = undefined;
			await load();
		} catch (e) {
			addToast(e.message, 'error');
		} finally {
			busy = false;
		}
	}

	async function recompute() {
		try {
			await hq.applyPayroll(tree, company.pitches);
			company = undefined;
			await load();
			addToast('Pay updated from priorities and votes.', 'success');
		} catch (e) {
			addToast(e.message, 'error');
		}
	}

	async function setShift(on) {
		try {
			await hq.saveSettings($user.id, { shift_auto: on });
			company.settings = { ...company.settings, shift_auto: on };
			addToast(on ? 'Managers will start a shift every night.' : 'Nightly shifts off: managers only work on your orders.', 'success');
		} catch (e) {
			addToast(e.message, 'error');
		}
	}

	const open = (e) => goto(`/hq/company/${e.detail.branch}${e.detail.manager ? '#' + e.detail.manager : ''}`);

	$: tree = company?.tree ?? [];
	$: managers = tree.reduce((s, b) => s + b.managers.length, 0);
	$: workers = tree.reduce((s, b) => s + b.managers.reduce((t, m) => t + (m.workers?.length ?? 0), 0), 0);
	$: totalPending = (company?.pitches ?? []).filter((p) => p.decision === 'pending').length;
	$: working = (company?.orders ?? []).filter((o) => ['claimed', 'running'].includes(o.status)).length;
	const fmt = (ts) => new Date(ts).toLocaleDateString([], { month: 'short', day: 'numeric' });
</script>

<svelte:head><title>Company · HQ</title></svelte:head>

{#if !$user}
	<div class="center-msg"><Shield size={40} /><h2>Sign in to see your company</h2></div>
{:else if company?.private}
	<div class="center-msg"><Shield size={40} /><h2>HQ is private</h2></div>
{:else if loadError}
	<div class="center-msg"><p>{loadError}</p></div>
{:else if company === undefined}
	<div class="center-msg"><p class="muted">Loading the company…</p></div>
{:else if company === null}
	<div class="center-msg">
		<h2>The company isn't set up yet</h2>
		<p class="muted">Run <code>supabase-hq-company.sql</code> in the Supabase SQL editor, then reload.</p>
	</div>
{:else if !tree.length}
	<div class="center-msg">
		<h2>Build your company</h2>
		<p class="muted">Six branches around you: Ironman, Academics, Career, Content, Finances and Workshop, with ten managers you can talk to and their workers. Rename, re-voice or send any of them on leave later.</p>
		<button class="primary" disabled={busy} on:click={setup}>Hire the team</button>
	</div>
{:else}
	<div class="page">
		<header class="top">
			<a href="/hq" class="back"><ArrowLeft size={16} /> HQ</a>
			<h1>Company</h1>
			<a href="/hq/meeting" class="primary"><Presentation size={16} /> Morning meeting{#if totalPending}<span class="count">{totalPending}</span>{/if}</a>
		</header>

		<div class="stats">
			<span><strong>{tree.length}</strong> branches</span>
			<span><strong>{managers}</strong> managers</span>
			<span><strong>{workers}</strong> workers</span>
			<span><strong>{working}</strong> at work now</span>
			<span><strong>{budget}%</strong> nightly budget</span>
		</div>

		<div class="boardwrap">
			<CircuitTree {tree} orders={company.orders} pitches={company.pitches} on:open={open} />
		</div>

		<nav class="branches" aria-label="Branches">
			{#each tree as b (b.id)}
				<a href="/hq/company/{b.slug}" style="--c:{b.color}" class:paused={b.status === 'paused'}>
					<span class="dot"></span>{b.name}<span class="muted">{Math.round(b.pay_share ?? 0)}%</span>
				</a>
			{/each}
		</nav>

		<footer class="ceo">
			<label class="switch">
				<input type="checkbox" checked={company.settings?.shift_auto} on:change={(e) => setShift(e.target.checked)} />
				<span class="knob"></span>
				Nightly shifts at {company.settings?.night_at?.slice(0, 5) ?? '23:30'}
			</label>
			<button class="ghost" on:click={recompute}><RefreshCw size={13} /> Recompute pay</button>
			<span class="muted">Last meeting: {company.meetings[0] ? fmt(company.meetings[0].held_at) : 'none yet'}</span>
		</footer>
	</div>
{/if}

<style>
	.page {
		width: 100%;
		max-width: 1200px;
		height: 100%;
		margin: 0 auto;
		box-sizing: border-box;
		padding: 0 32px 16px;
		display: flex;
		flex-direction: column;
		gap: 8px;
	}
	.top {
		display: flex;
		align-items: center;
		gap: 16px;
	}
	h1 {
		flex: 1;
		margin: 0;
		font-size: 1.1rem;
		font-weight: 600;
		letter-spacing: 0.01em;
	}
	.back {
		display: inline-flex;
		align-items: center;
		gap: 6px;
		color: var(--text-secondary);
		text-decoration: none;
		font-size: 0.9rem;
	}
	.stats {
		display: flex;
		gap: 22px;
		color: var(--text-muted, var(--text-secondary));
		font-size: 0.82rem;
	}
	.stats strong {
		color: var(--text-primary);
		font-weight: 600;
	}
	.boardwrap {
		flex: 1;
		min-height: 420px;
	}
	.branches {
		display: flex;
		flex-wrap: wrap;
		justify-content: center;
		gap: 8px;
	}
	.branches a {
		display: inline-flex;
		align-items: center;
		gap: 8px;
		padding: 6px 14px;
		border: 1px solid var(--border);
		border-radius: 30px;
		color: var(--text-primary);
		text-decoration: none;
		font-size: 0.85rem;
		transition: border-color 0.2s;
	}
	.branches a:hover {
		border-color: var(--c);
	}
	.branches a.paused {
		opacity: 0.45;
	}
	.branches .dot {
		width: 8px;
		height: 8px;
		border-radius: 50%;
		background: var(--c);
	}
	.primary {
		display: inline-flex;
		align-items: center;
		gap: 8px;
		background: var(--color-primary);
		color: var(--on-primary, #fff);
		border: none;
		border-radius: 30px;
		padding: 9px 18px;
		text-decoration: none;
		font: inherit;
		font-size: 0.9rem;
		cursor: pointer;
	}
	.count {
		background: rgba(255, 255, 255, 0.22);
		border-radius: 20px;
		padding: 0 7px;
		font-size: 0.78rem;
	}
	.ghost {
		display: inline-flex;
		align-items: center;
		gap: 6px;
		background: none;
		border: 1px solid var(--border);
		color: var(--text-secondary);
		border-radius: 30px;
		padding: 6px 12px;
		font: inherit;
		font-size: 0.8rem;
		cursor: pointer;
	}
	.ceo {
		display: flex;
		align-items: center;
		justify-content: center;
		gap: 18px;
		font-size: 0.82rem;
		padding-top: 6px;
		border-top: 1px solid var(--border);
	}
	.switch {
		display: inline-flex;
		align-items: center;
		gap: 8px;
		cursor: pointer;
		color: var(--text-secondary);
	}
	.switch input {
		position: absolute;
		opacity: 0;
		pointer-events: none;
	}
	.knob {
		width: 30px;
		height: 17px;
		border-radius: 20px;
		background: var(--track, var(--border));
		position: relative;
		transition: background 0.2s;
	}
	.knob::after {
		content: '';
		position: absolute;
		top: 2px;
		left: 2px;
		width: 13px;
		height: 13px;
		border-radius: 50%;
		background: #fff;
		transition: transform 0.2s;
	}
	.switch input:checked + .knob {
		background: var(--color-primary);
	}
	.switch input:checked + .knob::after {
		transform: translateX(13px);
	}
	.switch input:focus-visible + .knob {
		outline: 2px solid var(--color-primary);
		outline-offset: 2px;
	}
	.center-msg {
		max-width: 520px;
		margin: 80px auto;
		text-align: center;
		display: flex;
		flex-direction: column;
		align-items: center;
		gap: 12px;
	}
	.muted {
		color: var(--text-muted, var(--text-secondary));
	}
	@media (max-width: 700px) {
		.page {
			padding: 0 14px 12px;
		}
		.stats {
			flex-wrap: wrap;
			gap: 10px 16px;
		}
		.boardwrap {
			min-height: 320px;
		}
	}
</style>
