<script>
	// Content pipeline: Ironman + build-in-public content tracker.
	// Kanban by status, week calendar by channel, HQ orders for script/shot-list drafts.
	import { onMount } from 'svelte';
	import { user } from '$lib/stores/auth';
	import { addToast } from '$lib/stores/toast';
	import * as content from '$lib/content';
	import * as hq from '$lib/hq';
	import Picker from '$lib/components/ui/Picker.svelte';
	import Segmented from '$lib/components/ui/Segmented.svelte';
	import DateField from '$lib/components/ui/DateField.svelte';
	import {
		Shield,
		Plus,
		X,
		Trash2,
		ChevronLeft,
		ChevronRight,
		Clapperboard,
		ScrollText,
		Camera,
		Pencil
	} from 'lucide-svelte';

	let data = null;
	let loading = false;
	let loadError = '';

	let tab = 'kanban'; // 'kanban' | 'week' (phones and narrow windows)
	// Computer screens show the board and the week together, so there is no tab to flip.
	let wide = false;
	onMount(() => {
		const mq = matchMedia('(min-width: 1101px)');
		const set = () => (wide = mq.matches);
		set();
		mq.addEventListener('change', set);
		return () => mq.removeEventListener('change', set);
	});

	// ── week navigation ───────────────────────────────────────────────────────
	let currentWeekStart = content.weekStart();

	$: days = content.weekDays(currentWeekStart);

	function prevWeek() {
		const d = new Date(currentWeekStart);
		d.setDate(d.getDate() - 7);
		currentWeekStart = d;
	}
	function nextWeek() {
		const d = new Date(currentWeekStart);
		d.setDate(d.getDate() + 7);
		currentWeekStart = d;
	}

	// ── derived views ─────────────────────────────────────────────────────────
	$: items = data?.items ?? [];
	$: kanban = content.byStatus(items);
	$: weekMap = buildWeekMap(items, days);

	function buildWeekMap(items, days) {
		// weekMap[channel][dayIndex] = item[]
		const map = {};
		for (const ch of content.CHANNELS) {
			map[ch] = Array.from({ length: 7 }, () => []);
		}
		for (const item of items) {
			if (!item.due) continue;
			const d = new Date(item.due);
			d.setHours(0, 0, 0, 0);
			for (let i = 0; i < 7; i++) {
				const day = new Date(days[i]);
				day.setHours(0, 0, 0, 0);
				if (d.getTime() === day.getTime()) {
					map[item.channel][i].push(item);
					break;
				}
			}
		}
		return map;
	}

	// ── load ──────────────────────────────────────────────────────────────────
	async function refresh() {
		if (!$user) return;
		loading = true;
		try {
			data = await content.loadAll();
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

	async function act(fn, ok) {
		try {
			await fn();
			if (ok) addToast(ok, 'success');
			await refresh();
		} catch (e) {
			addToast(e.message, 'error');
		}
	}

	// ── add form ──────────────────────────────────────────────────────────────
	let showAdd = false;
	let newItem = blank();
	function blank() {
		return {
			title: '',
			channel: 'instagram',
			status: 'idea',
			due: '',
			training_activity_id: '',
			project_ref: '',
			notes: ''
		};
	}

	function submitAdd() {
		if (!newItem.title.trim()) return;
		act(async () => {
			await content.addItem({
				title: newItem.title.trim(),
				channel: newItem.channel,
				status: newItem.status,
				due: newItem.due ? new Date(newItem.due).toISOString() : null,
				training_activity_id: newItem.training_activity_id.trim() || null,
				project_ref: newItem.project_ref.trim() || null,
				notes: newItem.notes.trim() || null
			});
			newItem = blank();
			showAdd = false;
		}, 'Item added');
	}

	// ── detail drawer ─────────────────────────────────────────────────────────
	let detail = null; // the item being viewed/edited
	let editScript = '';
	let editShotList = '';
	let editNotes = '';
	let editStatus = '';
	let editDue = '';

	function openDetail(item) {
		detail = item;
		editScript = item.script_md ?? '';
		editShotList = item.shot_list_md ?? '';
		editNotes = item.notes ?? '';
		editStatus = item.status;
		editDue = item.due ? item.due.slice(0, 10) : '';
	}

	function saveDetail() {
		act(async () => {
			await content.updateItem(detail.id, {
				script_md: editScript || null,
				shot_list_md: editShotList || null,
				notes: editNotes || null,
				status: editStatus,
				due: editDue ? new Date(editDue).toISOString() : null
			});
			detail = null;
		}, 'Saved');
	}

	// ── HQ orders ─────────────────────────────────────────────────────────────
	function draftScript(item) {
		const ctx = [
			`Channel: ${content.CHANNEL_LABEL[item.channel]}`,
			`Status: ${content.STATUS_LABEL[item.status]}`,
			item.training_activity_id ? `Training activity: ${item.training_activity_id}` : '',
			item.project_ref ? `Project: ${item.project_ref}` : '',
			item.notes ? `Notes: ${item.notes}` : ''
		]
			.filter(Boolean)
			.join('\n');

		act(
			() =>
				hq.addOrder({
					title: `Draft script for: ${item.title}`,
					instructions: `Write a punchy, authentic script for this content piece.\n\n${ctx}\n\nDeliver a finished script in Markdown that Jeff can read straight to camera or adapt for voice-over.`,
					skill: 'produce',
					priority: 2,
					run_after: new Date().toISOString()
				}),
			'Script order sent to HQ'
		);
	}

	function makeShotList(item) {
		const ctx = [
			`Channel: ${content.CHANNEL_LABEL[item.channel]}`,
			item.training_activity_id ? `Training activity: ${item.training_activity_id}` : '',
			item.project_ref ? `Project: ${item.project_ref}` : '',
			item.script_md ? `Script excerpt:\n${item.script_md.slice(0, 400)}` : '',
			item.notes ? `Notes: ${item.notes}` : ''
		]
			.filter(Boolean)
			.join('\n');

		act(
			() =>
				hq.addOrder({
					title: `Shot list for: ${item.title}`,
					instructions: `Create a practical shot list for this content piece.\n\n${ctx}\n\nDeliver a Markdown checklist: each line is one shot (angle, action, any caption text). Keep it short enough to shoot in one session.`,
					skill: 'produce',
					priority: 2,
					run_after: new Date().toISOString()
				}),
			'Shot list order sent to HQ'
		);
	}

	// ── helpers ───────────────────────────────────────────────────────────────
	const DAY_NAMES = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];

	function fmtDay(date) {
		const today = new Date();
		today.setHours(0, 0, 0, 0);
		const d = new Date(date);
		d.setHours(0, 0, 0, 0);
		const diff = Math.round((d - today) / 86400000);
		const name = DAY_NAMES[d.getDay() === 0 ? 6 : d.getDay() - 1];
		if (diff === 0) return `${name} · Today`;
		if (diff === 1) return `${name} · Tomorrow`;
		return `${name} ${d.getMonth() + 1}/${d.getDate()}`;
	}

	function fmtDue(ts) {
		if (!ts) return '';
		return new Date(ts).toLocaleDateString([], { month: 'short', day: 'numeric' });
	}

	function weekLabel(start) {
		const end = new Date(start);
		end.setDate(end.getDate() + 6);
		const fmt = (d) =>
			d.toLocaleDateString([], { month: 'short', day: 'numeric' });
		return `${fmt(start)} – ${fmt(end)}`;
	}

	function advanceStatus(item) {
		const idx = content.STATUSES.indexOf(item.status);
		if (idx < content.STATUSES.length - 1) {
			act(
				() => content.updateItem(item.id, { status: content.STATUSES[idx + 1] }),
				`Moved to ${content.STATUS_LABEL[content.STATUSES[idx + 1]]}`
			);
		}
	}
</script>

<svelte:head><title>Content · ProjectHub</title></svelte:head>

{#if !$user}
	<div class="center-msg">
		<Shield size={40} />
		<h2>Content is for you only</h2>
		<p>Sign in from the profile button to manage your content pipeline.</p>
	</div>
{:else if data?.private}
	<div class="center-msg">
		<Shield size={40} />
		<h2>Content is private</h2>
		<p>This page belongs to the site's owner.</p>
	</div>
{:else if !data}
	<div class="center-msg">
		{#if loadError}
			<h2>Content isn't set up yet</h2>
			<p>{loadError}</p>
			<p class="muted">Run <code>supabase-content.sql</code> in the Supabase SQL editor, then reload.</p>
		{:else}
			<p>Loading content…</p>
		{/if}
	</div>
{:else}
	<div class="page">
		<!-- HEADER -->
		<header class="page-header">
			<div class="header-left">
				<Clapperboard size={22} />
				<h2>Content</h2>
			</div>
			<div class="tab-bar" class:hidden={wide}>
				<button class="tab {tab === 'kanban' ? 'active' : ''}" on:click={() => (tab = 'kanban')}>
					Kanban
				</button>
				<button class="tab {tab === 'week' ? 'active' : ''}" on:click={() => (tab = 'week')}>
					Week
				</button>
			</div>
			<button class="primary-sm" on:click={() => (showAdd = !showAdd)}>
				<Plus size={16} /> New item
			</button>
		</header>

		<!-- ADD FORM -->
		{#if showAdd}
			<div class="add-panel">
				<form on:submit|preventDefault={submitAdd} class="add-form">
					<div class="add-row">
						<input
							class="title-input"
							placeholder="Content title…"
							bind:value={newItem.title}
							maxlength="200"
						/>
						<span class="pick"
							><Picker label="Channel" bind:value={newItem.channel} options={content.CHANNELS.map((ch) => ({ value: ch, label: content.CHANNEL_LABEL[ch] }))} /></span
						>
						<span class="pick"
							><Picker label="Stage" bind:value={newItem.status} options={content.STATUSES.map((s) => ({ value: s, label: content.STATUS_LABEL[s] }))} /></span
						>
						<span class="pick"><DateField label="Due" placeholder="Due date" bind:value={newItem.due} /></span>
					</div>
					<div class="add-row">
						<span class="pick wide" title="Link a workout from Strava (optional)"
							><Picker
								label="Linked workout"
								bind:value={newItem.training_activity_id}
								options={[
									{ value: '', label: 'No workout linked' },
									...(data?.activities ?? []).map((a) => {
										const label = `${a.name || a.sport} (${new Date(a.start).toLocaleDateString([], { month: 'short', day: 'numeric' })})`;
										return { value: label, label };
									})
								]}
							/></span
						>
						<input placeholder="Linked project (optional)" bind:value={newItem.project_ref} />
						<input placeholder="Notes (optional)" bind:value={newItem.notes} />
						<button class="primary-sm" type="submit" disabled={!newItem.title.trim()}>Add</button>
						<button class="ghost-sm" type="button" on:click={() => (showAdd = false)}>Cancel</button>
					</div>
				</form>
			</div>
		{/if}

		<!-- KANBAN VIEW -->
		{#if tab === 'kanban' || wide}
			<div class="kanban">
				{#each content.STATUSES as status}
					<div class="kanban-col">
						<div class="col-head">
							<span class="status-pill" style="background:{content.STATUS_COLOR[status]}">
								{content.STATUS_LABEL[status]}
							</span>
							<span class="col-count">{kanban[status].length}</span>
						</div>
						{#each kanban[status] as item (item.id)}
							<div
								class="item-card"
								on:click={() => openDetail(item)}
								on:keydown={(e) => e.key === 'Enter' && openDetail(item)}
								role="button"
								tabindex="0"
							>
								<div class="card-top">
									<span
										class="ch-badge"
										style="background:{content.CHANNEL_COLOR[item.channel]}"
									>{content.CHANNEL_LABEL[item.channel]}</span>
									{#if item.due}
										<span class="due-badge">{fmtDue(item.due)}</span>
									{/if}
								</div>
								<div class="card-title">{item.title}</div>
								{#if item.training_activity_id}
									<div class="card-meta">🏊 {item.training_activity_id}</div>
								{/if}
								{#if item.project_ref}
									<div class="card-meta">📁 {item.project_ref}</div>
								{/if}
								<div class="card-actions">
									<button
										class="action-btn"
										title="Draft script"
										on:click|stopPropagation={() => draftScript(item)}
									><ScrollText size={13} /> Script</button>
									<button
										class="action-btn"
										title="Make shot list"
										on:click|stopPropagation={() => makeShotList(item)}
									><Camera size={13} /> Shots</button>
									{#if item.status !== 'posted'}
										<button
											class="action-btn advance"
											title="Advance status"
											on:click|stopPropagation={() => advanceStatus(item)}
										>→ {content.STATUS_LABEL[content.STATUSES[content.STATUSES.indexOf(item.status) + 1]]}</button>
									{/if}
								</div>
							</div>
						{:else}
							<div class="empty-col">—</div>
						{/each}
					</div>
				{/each}
			</div>
		{/if}

		<!-- WEEK VIEW -->
		{#if tab === 'week' || wide}
			<div class="week-nav">
				{#if wide}<h3 class="week-title">Posting week</h3>{/if}
				<button class="icon-btn" on:click={prevWeek}><ChevronLeft size={18} /></button>
				<span class="week-label">{weekLabel(currentWeekStart)}</span>
				<button class="icon-btn" on:click={nextWeek}><ChevronRight size={18} /></button>
			</div>

			<div class="week-grid-wrap">
				<div class="week-grid">
					<!-- Header row -->
					<div class="week-cell header-cell corner"></div>
					{#each days as day, i}
						<div class="week-cell header-cell {fmtDay(day).includes('Today') ? 'today' : ''}">
							{fmtDay(day)}
						</div>
					{/each}

					<!-- Channel rows -->
					{#each content.CHANNELS as ch}
						<div class="week-cell ch-label" style="border-left:3px solid {content.CHANNEL_COLOR[ch]}">
							{content.CHANNEL_LABEL[ch]}
						</div>
						{#each days as day, i}
							<div class="week-cell day-cell">
								{#each weekMap[ch][i] as item (item.id)}
									<button
										class="week-item"
										style="background:{content.STATUS_COLOR[item.status]}"
										on:click={() => openDetail(item)}
									>
										{item.title}
									</button>
								{/each}
							</div>
						{/each}
					{/each}
				</div>
			</div>
		{/if}
	</div>
{/if}

<!-- DETAIL MODAL -->
{#if detail}
	<div class="overlay" on:click|self={() => (detail = null)} role="presentation">
		<div class="modal">
			<div class="modal-head">
				<div class="modal-title">
					<span class="ch-badge" style="background:{content.CHANNEL_COLOR[detail.channel]}">
						{content.CHANNEL_LABEL[detail.channel]}
					</span>
					<strong>{detail.title}</strong>
				</div>
				<button class="icon-btn" on:click={() => (detail = null)}><X size={18} /></button>
			</div>

			<div class="modal-fields">
				<div class="field-row">
					<Segmented label="Stage" size="sm" bind:value={editStatus} options={content.STATUSES.map((s) => ({ value: s, label: content.STATUS_LABEL[s] }))} />
					<span class="pick"><DateField label="Due" size="sm" placeholder="No due date" bind:value={editDue} /></span>
				</div>
				{#if detail.training_activity_id || detail.project_ref}
					<div class="field-row meta-row">
						{#if detail.training_activity_id}
							<span class="meta-chip">🏊 {detail.training_activity_id}</span>
						{/if}
						{#if detail.project_ref}
							<span class="meta-chip">📁 {detail.project_ref}</span>
						{/if}
					</div>
				{/if}
				{#if detail.posted_url}
					<div class="field-row">
						<a href={detail.posted_url} target="_blank" rel="noreferrer" class="posted-link">
							Posted → {detail.posted_url}
						</a>
					</div>
				{/if}
			</div>

			<div class="modal-tabs">
				<div class="md-section">
					<div class="md-head">
						<span><ScrollText size={15} /> Script</span>
						<button class="action-btn" on:click={() => draftScript(detail)}>
							Ask HQ to draft
						</button>
					</div>
					<textarea
						class="md-area"
						rows="8"
						placeholder="Script in Markdown…"
						bind:value={editScript}
					></textarea>
				</div>

				<div class="md-section">
					<div class="md-head">
						<span><Camera size={15} /> Shot list</span>
						<button class="action-btn" on:click={() => makeShotList(detail)}>
							Ask HQ to make one
						</button>
					</div>
					<textarea
						class="md-area"
						rows="6"
						placeholder="Shot list in Markdown…"
						bind:value={editShotList}
					></textarea>
				</div>

				<div class="md-section">
					<div class="md-head"><span><Pencil size={15} /> Notes</span></div>
					<textarea
						class="md-area"
						rows="3"
						placeholder="Notes…"
						bind:value={editNotes}
					></textarea>
				</div>
			</div>

			<div class="modal-footer">
				<button
					class="ghost-sm danger"
					on:click={() =>
						act(async () => {
							await content.deleteItem(detail.id);
							detail = null;
						})}><Trash2 size={14} /> Delete</button>
				<button class="primary-sm" on:click={saveDetail}>Save</button>
			</div>
		</div>
	</div>
{/if}

<style>
	/* ── page shell ── */
	.page {
		width: 100%;
		max-width: var(--page-max, 1360px);
		margin: 0 auto;
		display: flex;
		flex-direction: column;
		padding: 0 32px 24px;
		box-sizing: border-box;
		gap: 12px;
		overflow: hidden;
	}

	.page-header {
		display: flex;
		align-items: center;
		gap: 16px;
		flex-shrink: 0;
		padding-top: 4px;
	}

	.header-left {
		display: flex;
		align-items: center;
		gap: 8px;
	}

	h2 {
		margin: 0;
		font-size: 1.1rem;
	}

	/* ── tabs ── */
	.tab-bar {
		display: flex;
		gap: 4px;
		background: var(--surface);
		border: 1px solid var(--border);
		border-radius: 40px;
		padding: 4px;
	}

	.tab {
		background: none;
		border: none;
		color: var(--text-secondary);
		padding: 6px 18px;
		border-radius: 40px;
		font: inherit;
		font-size: 0.85rem;
		font-weight: 500;
		cursor: pointer;
		transition: 0.2s;
	}

	.tab.active {
		background: white;
		color: var(--color-primary);
		font-weight: 600;
	}

	/* ── buttons ── */
	.primary-sm {
		background: white;
		color: var(--color-primary);
		border: none;
		border-radius: 10px;
		padding: 8px 14px;
		font: inherit;
		font-size: 0.82rem;
		font-weight: 600;
		cursor: pointer;
		display: inline-flex;
		align-items: center;
		gap: 5px;
		margin-left: auto;
	}

	.primary-sm:disabled {
		opacity: 0.5;
		cursor: default;
	}

	.ghost-sm {
		background: none;
		border: 1px dashed var(--border-strong);
		color: var(--text-secondary);
		border-radius: 10px;
		padding: 7px 12px;
		font: inherit;
		font-size: 0.82rem;
		cursor: pointer;
	}

	.ghost-sm.danger {
		border-color: rgba(255, 80, 80, 0.5);
		color: rgba(255, 120, 120, 0.9);
	}

	.icon-btn {
		background: none;
		border: none;
		color: var(--text-secondary);
		cursor: pointer;
		display: flex;
		align-items: center;
		padding: 4px;
		border-radius: 6px;
	}

	.icon-btn:hover {
		color: var(--text-primary);
		background: var(--surface-hover);
	}

	.action-btn {
		background: var(--surface);
		border: 1px solid var(--border);
		color: var(--text-secondary);
		border-radius: 8px;
		padding: 4px 9px;
		font: inherit;
		font-size: 0.72rem;
		font-weight: 500;
		cursor: pointer;
		display: inline-flex;
		align-items: center;
		gap: 4px;
		transition: 0.15s;
	}

	.action-btn:hover {
		color: var(--text-primary);
		background: var(--surface-hover);
	}

	.action-btn.advance {
		border-color: rgba(110, 231, 160, 0.4);
		color: rgba(110, 231, 160, 0.9);
	}

	/* ── add panel ── */
	.add-panel {
		background: var(--surface);
		border: 1px solid var(--border);
		border-radius: 16px;
		padding: 14px 16px;
		flex-shrink: 0;
	}

	.add-form {
		display: flex;
		flex-direction: column;
		gap: 8px;
	}

	.add-row {
		display: flex;
		gap: 8px;
		align-items: center;
		flex-wrap: wrap;
	}

	.title-input {
		flex: 2;
		min-width: 180px;
	}
	.pick {
		flex: 0 0 150px;
		min-width: 0;
	}
	.pick.wide {
		flex: 1 1 220px;
	}

	input,
	textarea,
	select {
		background: var(--input-bg);
		border: 1px solid var(--border);
		color: var(--text-primary);
		border-radius: 10px;
		padding: 8px 12px;
		font: inherit;
		font-size: 0.83rem;
		box-sizing: border-box;
	}

	input::placeholder,
	textarea::placeholder {
		color: var(--text-faint);
	}

	select option {
		color: #222;
	}

	/* ── kanban ── */
	.kanban {
		flex: 1;
		display: grid;
		/* narrow laptop windows: the board scrolls sideways instead of squeezing cards */
		grid-template-columns: repeat(5, minmax(210px, 1fr));
		gap: 12px;
		overflow-x: auto;
		align-items: start;
		flex: none;
	}

	.kanban-col {
		background: var(--surface);
		border: 1px solid var(--border);
		border-radius: 16px;
		padding: 14px 12px;
		display: flex;
		flex-direction: column;
		gap: 8px;
		min-height: 180px;
		box-sizing: border-box;
	}

	.col-head {
		display: flex;
		align-items: center;
		gap: 8px;
		margin-bottom: 4px;
		flex-shrink: 0;
	}

	.status-pill {
		font-size: 0.72rem;
		padding: 3px 10px;
		border-radius: 20px;
		font-weight: 600;
		text-transform: uppercase;
		letter-spacing: 0.04em;
	}

	.col-count {
		font-size: 0.75rem;
		color: var(--text-muted);
		margin-left: auto;
	}

	.item-card {
		background: var(--input-bg);
		border: 1px solid var(--border);
		border-radius: 12px;
		padding: 10px 12px;
		display: flex;
		flex-direction: column;
		gap: 6px;
		cursor: pointer;
		text-align: left;
		color: inherit;
		font: inherit;
		transition: 0.15s;
		flex-shrink: 0;
	}

	.item-card:hover {
		background: var(--surface-hover);
		border-color: var(--border-strong);
	}

	.card-top {
		display: flex;
		align-items: center;
		gap: 6px;
		flex-wrap: wrap;
	}

	.ch-badge {
		font-size: 0.65rem;
		padding: 2px 8px;
		border-radius: 20px;
		font-weight: 600;
		text-transform: uppercase;
		letter-spacing: 0.04em;
	}

	.due-badge {
		font-size: 0.68rem;
		color: var(--text-muted);
		margin-left: auto;
	}

	.card-title {
		font-size: 0.85rem;
		font-weight: 500;
		line-height: 1.35;
	}

	.card-meta {
		font-size: 0.72rem;
		color: var(--text-muted);
	}

	.card-actions {
		display: flex;
		gap: 4px;
		flex-wrap: wrap;
	}

	.empty-col {
		color: var(--text-faint);
		font-size: 0.8rem;
		text-align: center;
		padding: 12px 0;
	}

	/* ── week view ── */
	.tab-bar.hidden {
		display: none;
	}
	.week-title {
		margin: 0 8px 0 0;
		font-size: 1rem;
	}
	.week-nav {
		margin-top: 8px;
		display: flex;
		align-items: center;
		gap: 12px;
		flex-shrink: 0;
	}

	.week-label {
		font-size: 0.88rem;
		color: var(--text-secondary);
		font-weight: 500;
	}

	.week-grid-wrap {
		flex: 1;
		overflow: auto;
		min-height: 0;
	}

	.week-grid {
		display: grid;
		grid-template-columns: 100px repeat(7, 1fr);
		gap: 2px;
		min-width: 700px;
	}

	.week-cell {
		padding: 8px;
		border-radius: 8px;
		font-size: 0.78rem;
	}

	.header-cell {
		background: var(--surface);
		color: var(--text-secondary);
		font-weight: 600;
		text-align: center;
	}

	.header-cell.today {
		color: var(--text-primary);
		background: var(--surface-hover);
	}

	.corner {
		background: none;
	}

	.ch-label {
		background: var(--surface);
		color: var(--text-secondary);
		font-weight: 600;
		display: flex;
		align-items: center;
		padding-left: 10px;
	}

	.day-cell {
		background: var(--input-bg);
		border: 1px solid var(--border);
		display: flex;
		flex-direction: column;
		gap: 4px;
		min-height: 44px;
	}

	.week-item {
		background: transparent;
		border: none;
		color: var(--text-primary);
		font: inherit;
		font-size: 0.72rem;
		padding: 4px 6px;
		border-radius: 6px;
		text-align: left;
		cursor: pointer;
		line-height: 1.3;
		width: 100%;
	}

	.week-item:hover {
		background: var(--surface-hover);
	}

	/* ── modal ── */
	.overlay {
		position: fixed;
		inset: 0;
		background: rgba(0, 0, 0, 0.5);
		display: flex;
		align-items: center;
		justify-content: center;
		z-index: 50;
		padding: 16px;
	}

	.modal {
		background: var(--surface-modal);
		border: 1px solid var(--border);
		border-radius: 20px;
		padding: 24px;
		width: min(760px, 100%);
		max-height: 90vh;
		display: flex;
		flex-direction: column;
		gap: 16px;
		color: #fff;
		overflow-y: auto;
	}

	.modal-head {
		display: flex;
		align-items: flex-start;
		gap: 10px;
	}

	.modal-title {
		flex: 1;
		display: flex;
		align-items: center;
		gap: 10px;
		flex-wrap: wrap;
	}

	.modal-fields {
		display: flex;
		flex-direction: column;
		gap: 8px;
	}

	.field-row {
		display: flex;
		gap: 12px;
		align-items: center;
		flex-wrap: wrap;
	}

	.field-row label {
		display: flex;
		align-items: center;
		gap: 8px;
		font-size: 0.83rem;
		color: var(--text-secondary);
	}

	.meta-row {
		gap: 8px;
	}

	.meta-chip {
		font-size: 0.75rem;
		color: var(--text-muted);
		background: var(--surface);
		padding: 3px 10px;
		border-radius: 20px;
		border: 1px solid var(--border);
	}

	.posted-link {
		font-size: 0.78rem;
		color: rgba(110, 231, 160, 0.9);
		word-break: break-all;
	}

	.modal-tabs {
		display: flex;
		flex-direction: column;
		gap: 14px;
	}

	.md-section {
		display: flex;
		flex-direction: column;
		gap: 6px;
	}

	.md-head {
		display: flex;
		align-items: center;
		justify-content: space-between;
		font-size: 0.83rem;
		color: var(--text-secondary);
		font-weight: 600;
	}

	.md-head span {
		display: flex;
		align-items: center;
		gap: 6px;
	}

	.md-area {
		resize: vertical;
		font-family: 'Poppins', monospace;
		line-height: 1.5;
		font-size: 0.82rem;
		width: 100%;
		box-sizing: border-box;
	}

	.modal-footer {
		display: flex;
		align-items: center;
		justify-content: flex-end;
		gap: 8px;
		flex-shrink: 0;
	}

	/* ── misc ── */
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

	.muted {
		color: var(--text-muted);
	}

	/* ── mobile ── */
	@media (max-width: 768px) {
		.page {
			min-height: 0;
			padding: 0 14px 90px;
			overflow-y: auto;
			height: auto;
		}

		.kanban {
			grid-template-columns: repeat(2, 1fr);
			overflow: visible;
			height: auto;
			flex: none;
		}

		.week-grid {
			grid-template-columns: 80px repeat(7, minmax(90px, 1fr));
		}
	}

	@media (max-width: 600px) {
		.kanban {
			grid-template-columns: 1fr;
		}

		.add-row {
			flex-direction: column;
			align-items: stretch;
		}
		.pick,
		.pick.wide {
			flex: none;
		}

		.title-input {
			min-width: unset;
		}
	}
</style>
