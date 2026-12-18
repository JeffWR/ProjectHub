<script>
	// Today: Jeff's daily command center — brief, schedule, training, focus, agents, capture.
	import { onMount } from 'svelte';
	import { user } from '$lib/stores/auth';
	import { tasks, addTask } from '$lib/stores/tasks';
	import { addToast } from '$lib/stores/toast';
	import * as hq from '$lib/hq';
	import * as td from '$lib/today';
	import {
		Sun,
		Dumbbell,
		Target,
		Bot,
		Zap,
		Shield,
		Plus,
		X,
		Pencil,
		Trash2,
		Clock
	} from 'lucide-svelte';

	let data = null;
	let hqData = null;
	let loading = false;
	let loadError = '';

	// event form
	let editingEvent = null; // null = closed, {} = new, {id,...} = editing
	let eventForm = { title: '', start: '', end: '', kind: 'work', source: '' };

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

	// ── timeline ──────────────────────────────────────────────────────────────
	const TL_START = 6; // 6 am
	const TL_END = 23; // 11 pm
	const TL_MINS = (TL_END - TL_START) * 60; // 1020
	const TL_PX_PER_MIN = 1; // 60px per hour: a full morning fits on a laptop screen
	const TL_HEIGHT = TL_MINS * TL_PX_PER_MIN; // 1020px total

	function evTop(ev) {
		const d = new Date(ev.start);
		const mins = (d.getHours() - TL_START) * 60 + d.getMinutes();
		return Math.max(0, mins * TL_PX_PER_MIN);
	}
	function evH(ev) {
		const dur = (new Date(ev.end) - new Date(ev.start)) / 60000;
		return Math.max(20, dur * TL_PX_PER_MIN);
	}
	function nowTop() {
		const d = new Date();
		const mins = (d.getHours() - TL_START) * 60 + d.getMinutes();
		if (mins < 0 || mins > TL_MINS) return -1;
		return mins * TL_PX_PER_MIN;
	}

	let nowY = nowTop();
	let tlScroll;
	let scrolledToNow = false;
	// Open the schedule at "an hour ago" instead of 6 AM.
	$: if (tlScroll && data && !scrolledToNow) {
		scrolledToNow = true;
		tlScroll.scrollTop = Math.max(0, (nowY >= 0 ? nowY : 0) - 60 * TL_PX_PER_MIN);
	}
	onMount(() => {
		const t = setInterval(() => (nowY = nowTop()), 60000);
		return () => clearInterval(t);
	});

	const KIND_COLOR = {
		training: 'rgba(110,231,160,0.35)',
		class: 'rgba(120,170,255,0.35)',
		work: 'rgba(255,210,80,0.35)',
		study: 'rgba(200,140,255,0.35)',
		personal: 'rgba(255,140,80,0.35)'
	};
	const KIND_BORDER = {
		training: 'rgba(110,231,160,0.7)',
		class: 'rgba(120,170,255,0.7)',
		work: 'rgba(255,210,80,0.7)',
		study: 'rgba(200,140,255,0.7)',
		personal: 'rgba(255,140,80,0.7)'
	};

	const fmtTime = (ts) =>
		new Date(ts).toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' });

	function toHHMM(ts) {
		const d = new Date(ts);
		return `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`;
	}

	function openNew() {
		const now = new Date();
		const rMin = Math.round(now.getMinutes() / 15) * 15;
		const hh = String(rMin === 60 ? now.getHours() + 1 : now.getHours()).padStart(2, '0');
		const mm = String(rMin % 60).padStart(2, '0');
		const hh2 = String(Number(hh) + 1).padStart(2, '0');
		editingEvent = {};
		eventForm = { title: '', start: `${hh}:${mm}`, end: `${hh2}:${mm}`, kind: 'work', source: '' };
	}

	function openEdit(ev) {
		editingEvent = ev;
		eventForm = {
			title: ev.title,
			start: toHHMM(ev.start),
			end: toHHMM(ev.end),
			kind: ev.kind,
			source: ev.source ?? ''
		};
	}

	async function saveEvent() {
		if (!eventForm.title.trim()) return;
		const n = new Date();
		const todayStr = `${n.getFullYear()}-${String(n.getMonth() + 1).padStart(2, "0")}-${String(n.getDate()).padStart(2, "0")}`; // local day, not UTC
		const startISO = new Date(`${todayStr}T${eventForm.start}`).toISOString();
		const endISO = new Date(`${todayStr}T${eventForm.end}`).toISOString();
		try {
			if (editingEvent?.id) {
				await td.updateEvent(editingEvent.id, {
					title: eventForm.title.trim(),
					start: startISO,
					end: endISO,
					kind: eventForm.kind,
					source: eventForm.source.trim() || null
				});
				addToast('Event updated', 'success');
			} else {
				await td.addEvent({
					title: eventForm.title.trim(),
					start: startISO,
					end: endISO,
					kind: eventForm.kind,
					source: eventForm.source.trim() || null
				});
				addToast('Event added', 'success');
			}
			editingEvent = null;
			await refresh();
		} catch (e) {
			addToast(e.message, 'error');
		}
	}

	async function delEvent(id) {
		try {
			await td.deleteEvent(id);
			addToast('Removed', 'success');
			await refresh();
		} catch (e) {
			addToast(e.message, 'error');
		}
	}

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
			<Sun size={18} />
			<span class="daylabel">{dateLabel}</span>
		</header>

		<div class="grid">
			<!-- ── COLUMN 1: brief + training + focus ── -->
			<div class="col">
				<!-- Morning brief -->
				<section class="card">
					<h3><Sun size={16} /> Morning Brief</h3>
					{#if data.brief}
						<p class="brief-time muted small">{fmtTime(data.brief.created_at)}</p>
						<pre class="brief-body">{data.brief.body}</pre>
					{:else}
						<p class="muted small">No daily brief yet — agents post one after overnight runs.</p>
					{/if}
				</section>

				<!-- Training -->
				<section class="card">
					<h3><Dumbbell size={16} /> Training Today</h3>
					{#each data.plan ?? [] as p (p.id)}
						<div class="plan-row" class:done={p.done}>
							<button
								class="plan-check"
								title={p.done ? 'Mark not done' : 'Mark done'}
								on:click={async () => {
									try {
										await td.setPlanDone(p.id, !p.done);
										p.done = !p.done;
										data = data;
									} catch (e) {
										addToast(e.message, 'error');
									}
								}}>{p.done ? '✓' : ''}</button
							>
							<div class="plan-body">
								<strong>{p.title || p.sport}</strong>
								<span class="muted small">{p.sport} · {p.target_minutes} min · from your plan</span>
							</div>
						</div>
					{/each}
					{#if trainingEvents.length}
						{#each trainingEvents as ev}
							<div class="training-ev" style="border-left-color: {KIND_BORDER.training}">
								<strong>{ev.title}</strong>
								<span class="muted small">{fmtTime(ev.start)} – {fmtTime(ev.end)}</span>
								{#if ev.source}<span class="muted small">{ev.source}</span>{/if}
							</div>
						{/each}
					{:else}
						{#if !(data.plan ?? []).length}
							<p class="muted small">
								Nothing planned today. Add sessions on <a href="/training">Training</a> or a block in the timeline.
							</p>
						{/if}
					{/if}
				</section>

				<!-- Focus tasks -->
				<section class="card">
					<h3><Target size={16} /> In Focus</h3>
					{#if data.focusRules.length}
						<div class="rules-list">
							{#each data.focusRules as r}
								<span class="rule-chip">{r.text}</span>
							{/each}
						</div>
					{/if}
					{#if focusTasks.length}
						{#each focusTasks as t}
							<div class="task-row">
								<div class="task-dot"></div>
								<div class="task-body">
									<span class="task-title">{t.title}</span>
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

			<!-- ── COLUMN 2: schedule timeline ── -->
			<div class="col timeline-col">
				<section class="card timeline-card">
					<div class="timeline-header">
						<h3><Clock size={16} /> Schedule</h3>
						<button class="ghost-sm" on:click={openNew}><Plus size={14} /> Add block</button>
					</div>

					<div class="tl-scroll" bind:this={tlScroll}>
						<div class="tl-body" style="height: {TL_HEIGHT}px">
							<!-- Hour labels + grid lines -->
							{#each Array(TL_END - TL_START) as _, i}
								{@const y = i * 60 * TL_PX_PER_MIN}
								<div class="tl-hour" style="top: {y}px">
									<span class="tl-hour-label"
										>{String(TL_START + i).padStart(2, '0')}:00</span
									>
									<div class="tl-grid-line"></div>
								</div>
							{/each}

							<!-- Now line -->
							{#if nowY >= 0}
								<div class="now-line" style="top: {nowY}px">
									<div class="now-dot"></div>
								</div>
							{/if}

							<!-- Events -->
							{#each data.events as ev (ev.id)}
								<div
									class="tl-event"
									style="top: {evTop(ev)}px; height: {evH(ev)}px;
                       background: {KIND_COLOR[ev.kind]};
                       border-left-color: {KIND_BORDER[ev.kind]}"
								>
									<span class="ev-title">{ev.title}</span>
									<span class="ev-time muted">{fmtTime(ev.start)} – {fmtTime(ev.end)}</span>
									<div class="ev-actions">
										<button class="icon-sm" title="Edit" on:click={() => openEdit(ev)}>
											<Pencil size={12} />
										</button>
										<button class="icon-sm" title="Delete" on:click={() => delEvent(ev.id)}>
											<Trash2 size={12} />
										</button>
									</div>
								</div>
							{/each}
						</div>
					</div>
				</section>
			</div>

			<!-- ── COLUMN 3: agents + capture ── -->
			<div class="col">
				<!-- Agents working now -->
				<section class="card">
					<h3><Bot size={16} /> Agents</h3>
					{#if workingOrders.length}
						<h4>Working now</h4>
						{#each workingOrders as o}
							<div class="item">
								<div class="item-main">
									<span class="badge running">{o.status}</span>
									<strong>{o.title}</strong>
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
									<strong>{o.title}</strong>
									<span class="muted small"
										>{agentsById[o.agent_id]?.name ?? o.skill}
										· starts {hq.ago(o.run_after)}</span
									>
								</div>
							</div>
						{/each}
					{/if}
				</section>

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
			</div>
		</div>
	</div>

	<!-- Event edit / add modal -->
	{#if editingEvent !== null}
		<div class="overlay" on:click|self={() => (editingEvent = null)} role="presentation">
			<div class="modal">
				<div class="modal-head">
					<h3>{editingEvent?.id ? 'Edit block' : 'Add block'}</h3>
					<button class="icon" on:click={() => (editingEvent = null)}><X size={18} /></button>
				</div>
				<form class="form" on:submit|preventDefault={saveEvent}>
					<input placeholder="What are you doing?" bind:value={eventForm.title} maxlength="120" />
					<div class="row">
						<label class="field"
							><span class="field-label">Start</span
							><input type="time" bind:value={eventForm.start} /></label
						>
						<label class="field"
							><span class="field-label">End</span
							><input type="time" bind:value={eventForm.end} /></label
						>
					</div>
					<div class="row">
						<select bind:value={eventForm.kind}>
							<option value="training">Training</option>
							<option value="class">Class</option>
							<option value="work">Work</option>
							<option value="study">Study</option>
							<option value="personal">Personal</option>
						</select>
						<input placeholder="Source (optional)" bind:value={eventForm.source} />
					</div>
					<button class="primary" type="submit" disabled={!eventForm.title.trim()}>Save</button>
				</form>
			</div>
		</div>
	{/if}
{/if}

<style>
	.today {
		height: 100%;
		display: flex;
		flex-direction: column;
		padding: 0 32px 24px;
		box-sizing: border-box;
		gap: 12px;
		overflow: hidden;
	}

	.daybar {
		display: flex;
		align-items: center;
		gap: 8px;
		padding-top: 4px;
		color: var(--text-secondary);
		font-size: 0.9rem;
		flex-shrink: 0;
	}
	.daylabel {
		font-weight: 600;
		color: var(--text-primary);
	}

	.grid {
		flex: 1;
		min-height: 0;
		display: grid;
		grid-template-columns: 1fr 1.3fr 1fr;
		gap: 14px;
	}

	.col {
		display: flex;
		flex-direction: column;
		gap: 14px;
		min-height: 0;
		overflow-y: auto;
	}

	/* timeline column needs overflow visible on the col itself so card handles it */
	.timeline-col {
		overflow: visible;
	}

	.card {
		background: var(--surface);
		border: 1px solid var(--border);
		border-radius: 20px;
		padding: 18px;
		backdrop-filter: blur(10px);
		flex-shrink: 0;
	}

	.timeline-card {
		flex: 1;
		min-height: 0;
		display: flex;
		flex-direction: column;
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

	/* ── training ── */
	.training-ev {
		border-left: 3px solid;
		padding: 6px 10px;
		border-radius: 0 10px 10px 0;
		background: rgba(110, 231, 160, 0.1);
		margin-bottom: 6px;
		display: flex;
		flex-direction: column;
		gap: 2px;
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

	/* ── timeline ── */
	.timeline-header {
		display: flex;
		align-items: center;
		justify-content: space-between;
		margin-bottom: 10px;
		flex-shrink: 0;
	}
	.timeline-header h3 {
		margin: 0;
	}

	.tl-scroll {
		flex: 1;
		overflow-y: auto;
		position: relative;
	}
	.tl-body {
		position: relative;
		width: 100%;
	}

	.tl-hour {
		position: absolute;
		left: 0;
		right: 0;
		display: flex;
		align-items: center;
		gap: 6px;
	}
	.tl-hour-label {
		font-size: 0.65rem;
		color: var(--text-faint);
		width: 36px;
		flex-shrink: 0;
		text-align: right;
	}
	.tl-grid-line {
		flex: 1;
		height: 1px;
		background: var(--border);
	}

	.now-line {
		position: absolute;
		left: 42px;
		right: 0;
		height: 2px;
		background: rgba(255, 80, 80, 0.7);
		display: flex;
		align-items: center;
		z-index: 5;
		pointer-events: none;
	}
	.now-dot {
		width: 8px;
		height: 8px;
		border-radius: 50%;
		background: rgba(255, 80, 80, 0.9);
		margin-left: -4px;
	}

	.tl-event {
		position: absolute;
		left: 44px;
		right: 4px;
		border-radius: 8px;
		border-left: 3px solid;
		padding: 4px 8px;
		display: flex;
		flex-direction: column;
		gap: 1px;
		overflow: hidden;
		z-index: 2;
	}
	.tl-event:hover .ev-actions {
		opacity: 1;
	}
	.ev-title {
		font-size: 0.78rem;
		font-weight: 600;
		white-space: nowrap;
		overflow: hidden;
		text-overflow: ellipsis;
	}
	.ev-time {
		font-size: 0.68rem;
	}
	.ev-actions {
		position: absolute;
		top: 3px;
		right: 4px;
		display: flex;
		gap: 2px;
		opacity: 0;
		transition: opacity 0.15s;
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
		margin-top: auto;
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

	/* ── modal ── */
	.overlay {
		position: fixed;
		inset: 0;
		background: rgba(0, 0, 0, 0.45);
		display: flex;
		align-items: center;
		justify-content: center;
		z-index: 50;
	}
	.modal {
		background: var(--surface-modal);
		border: 1px solid var(--border);
		border-radius: 20px;
		padding: 24px;
		width: min(420px, 92vw);
		color: #fff;
	}
	.modal-head {
		display: flex;
		justify-content: space-between;
		align-items: center;
		margin-bottom: 16px;
	}
	.modal-head h3 {
		margin: 0;
	}
	.form {
		display: flex;
		flex-direction: column;
		gap: 9px;
	}
	.row {
		display: flex;
		gap: 8px;
	}
	.row > * {
		flex: 1;
		min-width: 0;
	}
	.field {
		display: flex;
		flex-direction: column;
		gap: 4px;
		flex: 1;
	}
	.field-label {
		font-size: 0.75rem;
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
		.timeline-col {
			grid-row: 1 / 3;
		}
	}
	@media (max-width: 768px) {
		.today {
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
		.timeline-col {
			grid-row: auto;
		}
		.timeline-card {
			height: 500px;
		}
	}
	.plan-row {
		display: flex;
		align-items: center;
		gap: 10px;
		padding: 8px 10px;
		margin-bottom: 8px;
		border-radius: 10px;
		background: var(--input-bg);
		border: 1px solid var(--border);
	}
	.plan-row.done .plan-body {
		opacity: 0.55;
	}
	.plan-check {
		width: 22px;
		height: 22px;
		flex: 0 0 22px;
		border-radius: 50%;
		border: 2px solid var(--border-strong);
		background: none;
		color: var(--text-primary);
		font-size: 12px;
		line-height: 1;
		cursor: pointer;
		padding: 0;
	}
	.plan-body {
		display: flex;
		flex-direction: column;
	}
</style>
