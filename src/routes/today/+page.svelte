<script>
	// Today: Jeff's daily command center — brief, learning, schedule, training, focus, agents, capture.
	import RichText from '$lib/math/RichText.svelte';
	import { onMount } from 'svelte';
	import { user } from '$lib/stores/auth';
	import { tasks, addTask } from '$lib/stores/tasks';
	import { addToast } from '$lib/stores/toast';
	import * as hq from '$lib/hq';
	import * as td from '$lib/today';
	import LearningCard from '$lib/components/study/LearningCard.svelte';
	import Delivery from '$lib/components/shield/Delivery.svelte';
	import {
		Sun,
		Dumbbell,
		Target,
		Bot,
		Zap,
		Shield,
		Plus,
		Clock,
		ScrollText
	} from 'lucide-svelte';

	let data = null;
	let hqData = null;
	let loading = false;
	let loadError = '';

	// event form

	// quick capture
	let capture = { type: 'order', text: '' };
	let capturing = false;

	async function refresh() {
		if (!$user) return;
		loading = true;
		try {
			[data, hqData] = await Promise.all([td.loadToday(), hq.loadAll()]);
			loadError = '';
		} catch (e) {
			loadError = e.message;
		} finally {
			loading = false;
		}
	}

	onMount(() => {
		const t = setInterval(() => document.visibilityState === 'visible' && refresh(), 60000);
		return () => clearInterval(t);
	});
	$: if ($user && !data && !loading && !loadError) refresh();

	// derived
	$: focusTasks = $tasks.filter((t) => t.status === 'inprogress').slice(0, 3);
	$: trainingEvents = data?.events.filter((e) => e.kind === 'training') ?? [];
	$: workingOrders = (data?.activeOrders ?? []).filter((o) =>
		['claimed', 'running'].includes(o.status)
	);
	$: tonightOrders = (data?.activeOrders ?? []).filter(
		(o) => o.status === 'queued' && new Date(o.run_after) > new Date()
	);
	$: agentsById = Object.fromEntries((hqData?.agents ?? []).map((a) => [a.id, a]));

	let now = new Date();
	$: evs = data?.events ?? [];
	onMount(() => {
		const t = setInterval(() => (now = new Date()), 60000);
		return () => clearInterval(t);
	});

	// ── at a glance (header tiles) ──
	$: current = evs.find((e) => new Date(e.start) <= now && new Date(e.end) > now);
	$: nextEv = evs.find((e) => new Date(e.start) > now);
	const until = (t) => {
		const m = Math.round((new Date(t) - now) / 60000);
		return m < 60 ? `in ${m} min` : `in ${Math.floor(m / 60)}h ${m % 60 ? `${m % 60}m` : ''}`.trim();
	};
	$: planMins =
		(data?.plan ?? []).reduce((a, p) => a + (p.target_minutes || 0), 0) +
		trainingEvents.reduce((a, e) => a + (new Date(e.end) - new Date(e.start)) / 60000, 0);
	$: planDone = (data?.plan ?? []).filter((p) => p.done).length;
	$: planTotal = (data?.plan ?? []).length;
	$: unread = (hqData?.reports ?? []).filter((r) => !r.read);
	$: recentReports = (hqData?.reports ?? []).slice(0, 4);

	const fmtTime = (ts) =>
		new Date(ts).toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' });

	async function submitCapture() {
		if (!capture.text.trim()) return;
		capturing = true;
		try {
			if (capture.type === 'order') {
				await hq.addOrder({
					title: capture.text.trim(),
					instructions: '',
					skill: 'research',
					priority: 2,
					run_after: new Date().toISOString()
				});
				addToast('Order sent to HQ', 'success');
			} else {
				await addTask({ title: capture.text.trim(), priority: 'Medium', estTime: 25 });
				addToast('Task created', 'success');
			}
			capture = { ...capture, text: '' };
			await refresh();
		} catch (e) {
			addToast(e.message, 'error');
		} finally {
			capturing = false;
		}
	}

	function handleCaptureKey(e) {
		if (e.key === 'Enter' && !e.shiftKey) {
			e.preventDefault();
			submitCapture();
		}
	}

	const dateLabel = new Date().toLocaleDateString([], {
		weekday: 'long',
		month: 'long',
		day: 'numeric'
	});
</script>

<svelte:window on:shieldchange={refresh} />
<svelte:head><title>Today · ProjectHub</title></svelte:head>

{#if !$user}
	<div class="center-msg">
		<Shield size={40} />
		<h2>Sign in to see your day</h2>
		<p>Use the profile button in the top right.</p>
	</div>
{:else if !data}
	<div class="center-msg">
		{#if loadError}
			<h2>Setup needed</h2>
			<p>{loadError}</p>
			<p class="muted">Run <code>supabase-today.sql</code> in the Supabase SQL editor, then reload.</p>
		{:else}
			<p>Loading…</p>
		{/if}
	</div>
{:else}
	<div class="today">
		<header class="daybar">
			<div class="day">
				<Sun size={18} />
				<span class="daylabel">{dateLabel}</span>
			</div>
			<div class="glance">
				<div class="tile">
					<span class="t-label"><Clock size={13} /> {current ? 'Now' : 'Next up'}</span>
					{#if current}
						<strong><RichText text={current.title} /></strong>
						<span class="muted small">until {fmtTime(current.end)}</span>
					{:else if nextEv}
						<strong><RichText text={nextEv.title} /></strong>
						<span class="muted small">{until(nextEv.start)} · {fmtTime(nextEv.start)}</span>
					{:else}
						<strong>Nothing else today</strong>
						<span class="muted small">calendar is clear</span>
					{/if}
				</div>
				<div class="tile">
					<span class="t-label"><Dumbbell size={13} /> Training</span>
					<strong>{planMins ? `${Math.round(planMins)} min planned` : 'Rest day'}</strong>
					<span class="muted small">{planTotal ? `${planDone} of ${planTotal} plan sessions done` : 'from your plan and calendar'}</span>
				</div>
				<div class="tile">
					<span class="t-label"><Bot size={13} /> Agents</span>
					<strong>{workingOrders.length} working</strong>
					<span class="muted small">{tonightOrders.length} queued for tonight</span>
				</div>
				<div class="tile">
					<span class="t-label"><ScrollText size={13} /> Reports</span>
					<strong>{unread.length} new</strong>
					<span class="muted small">{recentReports[0] ? `latest ${hq.ago(recentReports[0].created_at)}` : 'none yet'}</span>
				</div>
			</div>
		</header>

		<!-- The day Shield decided, with today's lessons (Shield node: src/lib/shield) -->
		{#key $user.id}<Delivery userId={$user.id} />{/key}

		<div class="grid">
			<!-- ── COLUMN 1: learning blocks + focus ── -->
			<div class="col">
				<!-- Learning blocks (Academics department: src/lib/study) -->
				<LearningCard />

				<!-- Focus tasks -->
				<section class="card grow">
					<h3><Target size={16} /> In Focus</h3>
					{#if data.focusRules.length}
						<div class="rules-list">
							{#each data.focusRules as r}
								<span class="rule-chip"><RichText text={r.text} /></span>
							{/each}
						</div>
					{/if}
					{#if focusTasks.length}
						{#each focusTasks as t}
							<div class="task-row">
								<div class="task-dot"></div>
								<div class="task-body">
									<span class="task-title"><RichText text={t.title} /></span>
									{#if t.estTime}
										<span class="muted small">{t.estTime} min</span>
									{/if}
								</div>
							</div>
						{/each}
					{:else}
						<p class="muted small">Nothing in focus — drag a task to the In Focus column.</p>
					{/if}
				</section>
			</div>

			<!-- ── COLUMN 2: capture + agents + reports ── -->
			<div class="col">
				<!-- Quick capture -->
				<section class="card capture-card">
					<h3><Zap size={16} /> Quick Capture</h3>
					<div class="capture-tabs">
						<button
							class="cap-tab {capture.type === 'order' ? 'active' : ''}"
							on:click={() => (capture = { ...capture, type: 'order' })}
						>
							HQ Order
						</button>
						<button
							class="cap-tab {capture.type === 'task' ? 'active' : ''}"
							on:click={() => (capture = { ...capture, type: 'task' })}
						>
							Task
						</button>
					</div>
					<div class="capture-row">
						<input
							placeholder={capture.type === 'order'
								? 'Give an agent an order…'
								: 'Add a task to focus on…'}
							bind:value={capture.text}
							on:keydown={handleCaptureKey}
						/>
						<button
							class="primary"
							on:click={submitCapture}
							disabled={!capture.text.trim() || capturing}
						>
							<Plus size={14} />
						</button>
					</div>
				</section>
				<!-- Agents working now -->
				<section class="card">
					<h3><Bot size={16} /> Agents</h3>
					{#if workingOrders.length}
						<h4>Working now</h4>
						{#each workingOrders as o}
							<div class="item">
								<div class="item-main">
									<span class="badge running">{o.status}</span>
									<strong><RichText text={o.title} /></strong>
									<span class="muted small"
										>{agentsById[o.agent_id]?.name ?? o.skill}
										· {hq.ago(o.claimed_at)}</span
									>
								</div>
							</div>
						{/each}
					{:else}
						<p class="muted small">No agents working right now.</p>
					{/if}

					{#if tonightOrders.length}
						<h4>Due tonight</h4>
						{#each tonightOrders as o}
							<div class="item">
								<div class="item-main">
									<strong><RichText text={o.title} /></strong>
									<span class="muted small"
										>{agentsById[o.agent_id]?.name ?? o.skill}
										· starts {hq.ago(o.run_after)}</span
									>
								</div>
							</div>
						{/each}
					{/if}
				</section>

				{#if data.brief}
					<!-- Morning brief -->
					<section class="card">
						<h3><Sun size={16} /> Morning Brief</h3>
							<p class="brief-time muted small">{fmtTime(data.brief.created_at)}</p>
							<pre class="brief-body"><RichText text={data.brief.body} /></pre>
					</section>
				{/if}

				<!-- Latest reports -->
				<section class="card grow">
					<h3><ScrollText size={16} /> Latest reports</h3>
					{#each recentReports as r (r.id)}
						<div class="item report">
							<div class="item-main">
								<strong>{#if !r.read}<span class="unread"></span>{/if}<RichText text={r.title} /></strong>
								<span class="muted small">{hq.ago(r.created_at)}{r.spent != null ? ` · used ${r.spent}%` : ''}</span>
							</div>
						</div>
					{:else}
						<p class="muted small">Agents post reports here when they finish work.</p>
					{/each}
				</section>
			</div>
		</div>
	</div>

{/if}

<style>
	.today {
		width: 100%;
		max-width: var(--page-max, 1360px);
		margin: 0 auto;
		display: flex;
		flex-direction: column;
		padding: 0 32px 24px;
		box-sizing: border-box;
		gap: 14px;
	}

	.daybar {
		display: flex;
		flex-direction: column;
		gap: 10px;
		padding-top: 4px;
		color: var(--text-secondary);
		font-size: 0.9rem;
		flex-shrink: 0;
	}
	.day {
		display: flex;
		align-items: center;
		gap: 8px;
	}
	.glance {
		display: grid;
		grid-template-columns: repeat(4, minmax(0, 1fr));
		gap: 14px;
	}
	.tile {
		display: flex;
		flex-direction: column;
		gap: 2px;
		padding: 12px 16px;
		background: var(--surface);
		border: 1px solid var(--border);
		border-radius: var(--radius-lg, 18px);
		color: var(--text-primary);
		text-decoration: none;
		min-width: 0;
	}
	.tile strong {
		font-size: 1rem;
		white-space: nowrap;
		overflow: hidden;
		text-overflow: ellipsis;
	}
	.tile.link:hover {
		border-color: var(--border-strong);
	}
	.t-label {
		display: flex;
		align-items: center;
		gap: 6px;
		font-size: 0.72rem;
		text-transform: uppercase;
		letter-spacing: 0.05em;
		color: var(--text-muted);
		font-weight: 600;
	}
	/* the last card in a side column takes the leftover height, so columns end flush */
	.col > .card.grow {
		flex: 1 0 auto;
	}
	a.item.report {
		text-decoration: none;
		color: inherit;
	}
	.unread {
		display: inline-block;
		width: 7px;
		height: 7px;
		border-radius: 50%;
		background: var(--color-primary);
		margin-right: 7px;
		vertical-align: middle;
	}
	.daylabel {
		font-weight: 600;
		color: var(--text-primary);
	}

	.grid {
		flex: 1;
		min-height: 0;
		display: grid;
		grid-template-columns: 1fr 1fr;
		gap: 14px;
	}

	.col {
		display: flex;
		flex-direction: column;
		gap: 14px;
		min-height: 0;
	}


	.card {
		background: var(--surface);
		border: 1px solid var(--border);
		border-radius: 20px;
		padding: 18px;
		backdrop-filter: blur(10px);
		flex-shrink: 0;
	}


	h3 {
		display: flex;
		align-items: center;
		gap: 7px;
		margin: 0 0 10px;
		font-size: 0.95rem;
	}
	h4 {
		margin: 14px 0 6px;
		font-size: 0.75rem;
		text-transform: uppercase;
		letter-spacing: 0.06em;
		color: var(--text-muted);
	}

	/* ── brief ── */
	.brief-time {
		margin: 0 0 6px;
	}
	.brief-body {
		white-space: pre-wrap;
		font-family: inherit;
		font-size: 0.82rem;
		line-height: 1.55;
		margin: 0;
		color: var(--text-secondary);
		max-height: 160px;
		overflow-y: auto;
	}


	/* ── focus tasks ── */
	.rules-list {
		display: flex;
		flex-wrap: wrap;
		gap: 5px;
		margin-bottom: 10px;
	}
	.rule-chip {
		font-size: 0.72rem;
		padding: 3px 10px;
		border-radius: 20px;
		background: rgba(120, 170, 255, 0.25);
		color: var(--text-secondary);
	}
	.task-row {
		display: flex;
		align-items: flex-start;
		gap: 8px;
		padding: 7px 0;
		border-bottom: 1px solid var(--border);
	}
	.task-row:last-child {
		border-bottom: none;
	}
	.task-dot {
		width: 8px;
		height: 8px;
		border-radius: 50%;
		background: #6ee7a0;
		margin-top: 5px;
		flex-shrink: 0;
	}
	.task-body {
		display: flex;
		flex-direction: column;
		gap: 2px;
	}
	.task-title {
		font-size: 0.88rem;
	}






	/* ── agents ── */
	.item {
		display: flex;
		align-items: flex-start;
		gap: 6px;
		padding: 8px 10px;
		border-radius: 10px;
		background: var(--surface);
		border: 1px solid var(--border);
		margin-bottom: 5px;
	}
	.item-main {
		flex: 1;
		display: flex;
		flex-direction: column;
		gap: 2px;
		font-size: 0.85rem;
	}
	.badge {
		align-self: flex-start;
		font-size: 0.65rem;
		padding: 2px 7px;
		border-radius: 20px;
		background: var(--surface-hover);
		text-transform: uppercase;
		letter-spacing: 0.04em;
	}
	.badge.running {
		background: rgba(110, 231, 160, 0.3);
	}

	/* ── capture ── */
	.capture-card {
	}
	.capture-tabs {
		display: flex;
		gap: 6px;
		margin-bottom: 10px;
	}
	.cap-tab {
		flex: 1;
		background: var(--input-bg);
		border: 1px solid var(--border);
		color: var(--text-secondary);
		border-radius: 8px;
		padding: 6px 10px;
		font: inherit;
		font-size: 0.8rem;
		cursor: pointer;
		transition: 0.15s;
	}
	.cap-tab.active {
		background: var(--surface-hover);
		color: var(--text-primary);
		border-color: var(--border-strong);
	}
	.capture-row {
		display: flex;
		gap: 7px;
	}
	.capture-row input {
		flex: 1;
	}

	/* ── shared form elements ── */
	input,
	select {
		background: var(--input-bg);
		border: 1px solid var(--border);
		color: var(--text-primary);
		border-radius: 10px;
		padding: 8px 11px;
		font: inherit;
		font-size: 0.85rem;
		box-sizing: border-box;
		width: 100%;
	}
	select option {
		color: #222;
	}
	input::placeholder {
		color: var(--text-faint);
	}
	button {
		font: inherit;
		cursor: pointer;
	}
	.primary {
		background: white;
		color: var(--color-primary);
		border: none;
		border-radius: 10px;
		padding: 8px 14px;
		font-weight: 600;
		font-size: 0.85rem;
		display: inline-flex;
		align-items: center;
		gap: 5px;
		justify-content: center;
	}
	.primary:disabled {
		opacity: 0.5;
		cursor: default;
	}
	.ghost-sm {
		background: none;
		border: 1px dashed var(--border-strong);
		color: var(--text-secondary);
		border-radius: 8px;
		padding: 5px 10px;
		font-size: 0.8rem;
		display: flex;
		align-items: center;
		gap: 4px;
	}
	.ghost-sm:hover {
		color: var(--text-primary);
	}
	.icon {
		background: none;
		border: none;
		color: var(--text-muted);
		padding: 4px;
		border-radius: 6px;
		display: flex;
	}
	.icon:hover {
		color: var(--text-primary);
		background: var(--surface-hover);
	}
	.icon-sm {
		background: rgba(0, 0, 0, 0.25);
		border: none;
		color: var(--text-secondary);
		padding: 3px;
		border-radius: 4px;
		display: flex;
		cursor: pointer;
	}
	.icon-sm:hover {
		color: var(--text-primary);
	}

	.small {
		font-size: 0.78rem;
	}
	.muted {
		color: var(--text-muted);
	}

	/* ── center msg ── */
	.center-msg {
		height: 100%;
		display: flex;
		flex-direction: column;
		align-items: center;
		justify-content: center;
		text-align: center;
		gap: 4px;
		padding: 24px;
	}

	/* ── mobile ── */
	@media (max-width: 1000px) {
		.grid {
			grid-template-columns: 1fr 1fr;
		}
	}
	@media (max-width: 1000px) and (min-width: 769px) {
		.today {
			height: auto;
			min-height: 0;
		}
	}
	@media (max-width: 1000px) {
		.glance {
			grid-template-columns: repeat(2, minmax(0, 1fr));
		}
	}
	@media (max-width: 768px) {
		.glance {
			gap: 10px;
		}
		.tile {
			padding: 10px 12px;
		}
		.today {
			min-height: 0;
			padding: 0 14px 90px;
			overflow-y: auto;
			height: auto;
		}
		.grid {
			grid-template-columns: 1fr;
		}
		.col {
			overflow-y: visible;
		}
	}
</style>
