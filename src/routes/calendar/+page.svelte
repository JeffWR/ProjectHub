<script>
	// Calendar: the foundation module. Fixed events come in from Apple Calendar and Canvas,
	// departments and agents add flexible blocks, agents propose moves Jeff accepts or skips.
	// No native dropdowns or number spinners: chips, segmented toggles and drag.
	import { onMount, tick } from 'svelte';
	import { user, hqMember } from '$lib/stores/auth';
	import { addToast } from '$lib/stores/toast';
	import * as cal from '$lib/calendar';
	import Segmented from '$lib/components/ui/Segmented.svelte';
	import TimeField from '$lib/components/ui/TimeField.svelte';
	import {
		CalendarRange, ChevronLeft, ChevronRight, RefreshCw, Lock, Check, X, Plus, Shield,
		Trash2, Link2, Bookmark
	} from 'lucide-svelte';

	const END_H = 24;
	const HOUR_PX = 48;

	let view = 'week';
	let anchor = new Date();
	let items = [];
	let proposals = [];
	let lenses = [];
	let sources = {};
	let lens = { ...cal.EMPTY_LENS };
	let activeLensId = null;
	let loaded = false;
	let loadError = '';
	let busy = false;
	let now = new Date();

	let selected = null; // item shown in the side panel
	let draft = null; // quick-add form
	let showSources = false;
	let feedInput = '';
	let savingLens = false;
	let lensName = '';

	$: range = cal.rangeFor(view, anchor);
	$: shown = cal.visibleItems(items, lens);
	$: chips = cal.chipOptions(items);
	$: days = view === 'day' ? [cal.startOfDay(anchor)] : cal.weekDays(anchor);
	// the grid starts at 6 AM, or earlier when something starts earlier
	$: START_H = cal.firstHour(items, days);
	$: GRID_PX = (END_H - START_H) * HOUR_PX;
	$: HOURS = Array.from({ length: END_H - START_H }, (_, i) => START_H + i);
	$: title = headerTitle(view, anchor);

	function headerTitle(v, a) {
		if (v === 'day') return a.toLocaleDateString([], { weekday: 'long', month: 'long', day: 'numeric' });
		if (v === 'month') return a.toLocaleDateString([], { month: 'long', year: 'numeric' });
		const d = v === 'week' ? cal.weekDays(a) : [range.from, cal.addDays(range.to, -1)];
		const s = d[0];
		const e = d[d.length - 1];
		const sm = s.toLocaleDateString([], { month: 'short', day: 'numeric' });
		const em = e.toLocaleDateString([], s.getMonth() === e.getMonth() ? { day: 'numeric' } : { month: 'short', day: 'numeric' });
		return `${sm} to ${em}`;
	}

	async function load() {
		if (!$user || !$hqMember) return;
		busy = true;
		try {
			const r = cal.rangeFor(view, anchor);
			[items, proposals] = await Promise.all([cal.loadRange(r.from, r.to), cal.loadProposals()]);
			loaded = true;
			loadError = '';
		} catch (e) {
			loadError = e.message;
		} finally {
			busy = false;
		}
	}
	async function loadSide() {
		try {
			[lenses, sources] = await Promise.all([cal.loadLenses(), cal.sourceStatus()]);
		} catch {
			/* the main load reports setup problems */
		}
	}

	onMount(() => {
		if (window.innerWidth < 760) view = 'day';
		const t = setInterval(() => (now = new Date()), 60000);
		return () => clearInterval(t);
	});
	let lastKey = '';
	$: key = `${$user?.id}|${$hqMember}|${view}|${cal.rangeFor(view, anchor).from.getTime()}`;
	$: if ($user && $hqMember && key !== lastKey) {
		lastKey = key;
		load();
		if (!lenses.length && !Object.keys(sources).length) loadSide();
	}

	function go(dir) {
		anchor = cal.shiftAnchor(view, anchor, dir);
	}
	function today() {
		anchor = new Date();
	}
	function openDay(d) {
		anchor = d;
		view = 'day';
	}

	// ── lenses ──
	function toggleIn(field, v) {
		lens = { ...lens, [field]: cal.toggle(lens[field], v) };
		activeLensId = null;
	}
	function clearLens() {
		lens = { ...cal.EMPTY_LENS };
		activeLensId = null;
	}
	function useLens(l) {
		if (activeLensId === l.id) return clearLens();
		lens = { ...cal.EMPTY_LENS, ...l.rules };
		activeLensId = l.id;
	}
	async function saveLens() {
		const name = lensName.trim();
		if (!name) return;
		try {
			const l = await cal.saveLens(name, lens);
			lenses = [...lenses, l];
			activeLensId = l.id;
			savingLens = false;
			lensName = '';
		} catch (e) {
			addToast(e.message, 'error');
		}
	}
	async function removeLens(l) {
		try {
			await cal.deleteLens(l.id);
			lenses = lenses.filter((x) => x.id !== l.id);
			if (activeLensId === l.id) clearLens();
		} catch (e) {
			addToast(e.message, 'error');
		}
	}

	// ── drag to move and resize ──
	let drag = null; // { item, mode, x0, y0, colW, dMin, dDays, moved }
	function startDrag(e, item, mode) {
		if (e.button !== 0) return;
		e.stopPropagation();
		const grid = e.currentTarget.closest('.grid-days');
		const colW = grid ? grid.getBoundingClientRect().width / days.length : 1;
		drag = { item, mode, x0: e.clientX, y0: e.clientY, colW, dMin: 0, dDays: 0, moved: false };
		e.currentTarget.setPointerCapture?.(e.pointerId);
	}
	function onMove(e) {
		if (!drag) return;
		const dy = e.clientY - drag.y0;
		const dx = e.clientX - drag.x0;
		if (!drag.moved && Math.abs(dy) + Math.abs(dx) < 4) return;
		if (!cal.canDrag(drag.item)) return;
		drag.moved = true;
		drag.dMin = Math.round(((dy / HOUR_PX) * 60) / 15) * 15;
		drag.dDays = drag.mode === 'move' && view === 'week' ? Math.round(dx / drag.colW) : 0;
		drag = drag;
	}
	async function endDrag() {
		if (!drag) return;
		const d = drag;
		drag = null;
		if (!d.moved) {
			select(d.item);
			return;
		}
		if (!d.dMin && !d.dDays) return;
		const patch = d.mode === 'move' ? cal.moved(d.item, d.dMin, d.dDays) : cal.resized(d.item, d.dMin);
		await save(d.item, patch);
	}
	// The preview while dragging: shift the box without saving yet.
	function preview(it) {
		if (!drag || drag.item.id !== it.id || !drag.moved) return it;
		return { ...it, ...(drag.mode === 'move' ? cal.moved(it, drag.dMin, drag.dDays) : cal.resized(it, drag.dMin)) };
	}
	$: dragView = drag ? shown.map(preview) : shown;

	async function save(item, patch) {
		const before = items;
		items = items.map((x) => (x.id === item.id ? { ...x, ...patch } : x));
		try {
			const row = await cal.updateItem(item.id, patch);
			items = items.map((x) => (x.id === row.id ? row : x));
			if (selected?.id === row.id) selected = row;
		} catch (e) {
			items = before;
			addToast(e.message, 'error');
		}
	}

	function select(it) {
		draft = null;
		selected = it;
	}

	// ── quick add: click empty time ──
	function clickGrid(e, day) {
		if (drag) return;
		const r = e.currentTarget.getBoundingClientRect();
		const mins = Math.max(0, Math.round((((e.clientY - r.top) / HOUR_PX) * 60) / 15) * 15);
		const start = new Date(cal.startOfDay(day).getTime() + (START_H * 60 + mins) * cal.MIN);
		openDraft(start);
	}
	async function openDraft(start = null) {
		selected = null;
		const s = start ?? new Date(Math.ceil(Date.now() / (30 * cal.MIN)) * 30 * cal.MIN);
		draft = {
			title: '',
			day: cal.startOfDay(s),
			time: `${String(s.getHours()).padStart(2, '0')}:${String(s.getMinutes()).padStart(2, '0')}`,
			minutes: 60,
			kind: 'block',
			department: 'academics'
		};
		await tick();
		document.getElementById('draft-title')?.focus();
	}
	async function addDraft() {
		if (!draft?.title.trim()) return;
		const [h, m] = draft.time.split(':').map(Number);
		const start = new Date(draft.day.getTime() + (h * 60 + m) * cal.MIN);
		const end = draft.kind === 'deadline' ? start : new Date(start.getTime() + draft.minutes * cal.MIN);
		try {
			const row = await cal.addItem({
				title: draft.title.trim(),
				starts_at: start.toISOString(),
				ends_at: end.toISOString(),
				kind: draft.kind,
				department: draft.department,
				// a block Jeff places himself stays where he put it
				flex: draft.kind === 'block' ? 'locked' : 'fixed'
			});
			items = [...items, row];
			draft = null;
		} catch (e) {
			addToast(e.message, 'error');
		}
	}
	async function removeItem(it) {
		try {
			await cal.deleteItem(it.id);
			items = items.filter((x) => x.id !== it.id);
			selected = null;
		} catch (e) {
			addToast(e.message, 'error');
		}
	}
	async function decide(p, accept) {
		try {
			await cal.decideProposal(p.id, accept);
			proposals = proposals.filter((x) => x.id !== p.id);
			if (selected?.id === p.id) selected = null;
			await load();
		} catch (e) {
			addToast(e.message, 'error');
		}
	}

	// ── sources ──
	async function saveFeed() {
		try {
			await cal.setCanvasFeed(feedInput);
			feedInput = '';
			sources = await cal.sourceStatus();
			await syncNow();
		} catch (e) {
			addToast(e.message, 'error');
		}
	}
	let syncing = false;
	async function syncNow() {
		syncing = true;
		try {
			const r = await cal.syncCanvas();
			addToast(`Canvas synced: ${r.upserted ?? 0} items`, 'success');
			await load();
		} catch (e) {
			addToast(e.message, 'error');
		} finally {
			syncing = false;
			sources = await cal.sourceStatus().catch(() => sources);
		}
	}
	async function forgetFeed() {
		try {
			await cal.removeCanvasFeed();
			sources = await cal.sourceStatus();
		} catch (e) {
			addToast(e.message, 'error');
		}
	}
	function ago(ts) {
		if (!ts) return 'not yet';
		const m = Math.round((Date.now() - new Date(ts).getTime()) / 60000);
		if (m < 1) return 'just now';
		if (m < 60) return `${m} min ago`;
		if (m < 1440) return `${Math.round(m / 60)} h ago`;
		return new Date(ts).toLocaleDateString([], { month: 'short', day: 'numeric' });
	}

	// ── drawing helpers ──
	const color = (it) => cal.deptOf(it.department).color;
	function boxStyle(b) {
		const w = 100 / b.cols;
		return `top:${b.top * GRID_PX}px;height:${Math.max(b.height * GRID_PX, 16)}px;left:calc(${b.col * w}% + 2px);width:calc(${w}% - 4px);--c:${color(b.item)}`;
	}
	$: nowTop = ((now.getHours() + now.getMinutes() / 60 - START_H) / (END_H - START_H)) * GRID_PX;
	const allDayOn = (list, d) => cal.itemsOnDay(list, d).filter((it) => it.all_day);
	function monthItems(list, d) {
		// deadlines and exams first, so a busy day never hides what is due
		const due = (it) => (it.kind === 'deadline' || it.kind === 'milestone' ? 0 : 1);
		return cal.itemsOnDay(list, d).sort((a, b) => due(a) - due(b) || +new Date(a.starts_at) - +new Date(b.starts_at));
	}
	// timeline: x position in % of the 8-week range
	$: tlRows = cal.timelineRows(shown);
	$: tlWeeks = Array.from({ length: 8 }, (_, i) => cal.addDays(range.from, i * 7));
	function tlX(ts) {
		return ((+new Date(ts) - range.from.getTime()) / (range.to.getTime() - range.from.getTime())) * 100;
	}
	const FLEX_LABEL = { fixed: 'Fixed', flexible: 'Flexible', locked: 'Locked where you put it' };
	const sourceLabel = (it) =>
		it.source === 'apple'
			? `Apple Calendar${it.calendar_name ? ` (${it.calendar_name})` : ''}`
			: it.source === 'canvas'
				? 'Canvas'
				: it.source === 'agent'
					? `Agent${it.proposed_by ? `: ${it.proposed_by}` : ''}`
					: 'You, in the hub';
	const DURATIONS = [
		{ value: 30, label: '30m' },
		{ value: 45, label: '45m' },
		{ value: 60, label: '1h' },
		{ value: 90, label: '1.5h' },
		{ value: 120, label: '2h' }
	];
	const KINDS = [
		{ value: 'block', label: 'Block' },
		{ value: 'event', label: 'Event' },
		{ value: 'deadline', label: 'Deadline' }
	];
	$: deptOptions = Object.entries(cal.DEPARTMENTS).map(([value, d]) => ({ value, label: d.label }));
</script>

<svelte:head><title>Calendar · ProjectHub</title></svelte:head>
<svelte:window on:pointermove={onMove} on:pointerup={endDrag} on:keydown={(e) => e.key === 'Escape' && ((selected = null), (draft = null))} />

{#if !$user || !$hqMember}
	<div class="center-msg">
		<Shield size={40} />
		<h2>The calendar is for HQ members</h2>
		<p>Sign in from the profile button to see your calendar.</p>
	</div>
{:else if !loaded && loadError}
	<div class="center-msg">
		<h2>The calendar isn't set up yet</h2>
		<p>{loadError}</p>
		<p class="muted">Run <code>supabase-calendar.sql</code> in the Supabase SQL editor, then reload.</p>
	</div>
{:else}
	<div class="calendar">
		<header class="topbar">
			<div class="nav">
				<CalendarRange size={20} />
				<h2>{title}</h2>
				<button class="icon-btn" on:click={() => go(-1)} aria-label="Earlier"><ChevronLeft size={18} /></button>
				<button class="pill" on:click={today}>Today</button>
				<button class="icon-btn" on:click={() => go(1)} aria-label="Later"><ChevronRight size={18} /></button>
				{#if busy}<span class="muted small">loading…</span>{/if}
			</div>
			<div class="nav">
				<Segmented
					bind:value={view}
					label="View"
					options={[
						{ value: 'day', label: 'Day' },
						{ value: 'week', label: 'Week' },
						{ value: 'month', label: 'Month' },
						{ value: 'timeline', label: 'Timeline' }
					]}
				/>
				<button class="pill" on:click={() => openDraft()}><Plus size={14} /> Add</button>
				<button class="pill" class:on={showSources} on:click={() => (showSources = !showSources)}><Link2 size={14} /> Sources</button>
			</div>
		</header>

		<!-- lens chips -->
		<div class="chips" role="toolbar" aria-label="Filters">
			<button class="chip" class:on={cal.lensIsEmpty(lens)} on:click={clearLens}>All</button>
			{#each chips.departments as d}
				<button class="chip" class:on={lens.departments.includes(d)} style="--c:{cal.deptOf(d).color}" on:click={() => toggleIn('departments', d)}>
					<span class="dot"></span>{cal.deptOf(d).label}
				</button>
			{/each}
			<span class="sep"></span>
			{#each Object.entries(cal.GROUPS) as [g, def]}
				<button class="chip" class:on={lens.groups.includes(g)} on:click={() => toggleIn('groups', g)}>{def.label}</button>
			{/each}
			{#if chips.refs.length}<span class="sep"></span>{/if}
			{#each chips.refs as r}
				<button class="chip" class:on={lens.refs.includes(r)} on:click={() => toggleIn('refs', r)}>{r}</button>
			{/each}
			{#if lenses.length}<span class="sep"></span>{/if}
			{#each lenses as l (l.id)}
				<span class="chip saved" class:on={activeLensId === l.id}>
					<button class="bare" on:click={() => useLens(l)}><Bookmark size={12} /> {l.name}</button>
					<button class="bare x" on:click={() => removeLens(l)} aria-label="Remove {l.name}"><X size={12} /></button>
				</span>
			{/each}
			{#if !cal.lensIsEmpty(lens) && !activeLensId}
				{#if savingLens}
					<form class="lens-form" on:submit|preventDefault={saveLens}>
						<!-- svelte-ignore a11y-autofocus -->
						<input bind:value={lensName} placeholder="Name this filter" maxlength="60" autofocus />
						<button class="chip on" type="submit">Save</button>
						<button class="chip" type="button" on:click={() => (savingLens = false)}>Cancel</button>
					</form>
				{:else}
					<button class="chip ghost" on:click={() => (savingLens = true)}>+ Save filter</button>
				{/if}
			{/if}
		</div>

		{#if showSources}
			<section class="card sources">
				<div class="src">
					<h3>Apple Calendar</h3>
					{#if sources.apple}
						<p>Synced {ago(sources.apple.last_synced_at)}, {sources.apple.item_count} events. Your Mac copies changes in every 15 minutes.</p>
						{#if sources.apple.last_error}<p class="err">{sources.apple.last_error}</p>{/if}
					{:else}
						<p class="muted">Not connected yet. It runs on your Mac, which reads Apple Calendar and sends the events here. Setup is in <code>docs/calendar.md</code>.</p>
					{/if}
				</div>
				<div class="src">
					<h3>Canvas</h3>
					{#if sources.canvas?.has_feed}
						<p>Synced {ago(sources.canvas.last_synced_at)}, {sources.canvas.item_count} deadlines and events. It also syncs every night.</p>
						{#if sources.canvas.last_error}<p class="err">{sources.canvas.last_error}</p>{/if}
						<div class="row">
							<button class="pill" on:click={syncNow} disabled={syncing}><RefreshCw size={14} /> {syncing ? 'Syncing…' : 'Sync now'}</button>
							<button class="pill quiet" on:click={forgetFeed}>Remove feed</button>
						</div>
					{:else}
						<p class="muted">In Canvas, open Calendar, then Calendar Feed, and copy the link. Paste it once here; it's stored privately and never shown again.</p>
						<form class="row" on:submit|preventDefault={saveFeed}>
							<input class="grow" bind:value={feedInput} placeholder="https://canvas.eee.uci.edu/feeds/calendars/…ics" autocomplete="off" spellcheck="false" />
							<button class="pill on" type="submit" disabled={!feedInput.trim()}>Save and sync</button>
						</form>
					{/if}
				</div>
			</section>
		{/if}

		{#if proposals.length}
			<section class="card proposals">
				<h3>Waiting for you</h3>
				{#each proposals as p (p.id)}
					<div class="prop" style="--c:{color(p)}">
						<span class="dot"></span>
						<div class="grow">
							<strong>{p.title}</strong>
							<span class="muted small">
								{new Date(p.starts_at).toLocaleDateString([], { weekday: 'short', month: 'short', day: 'numeric' })}, {cal.fmtRange(p)}{p.reason ? `. ${p.reason}` : ''}
							</span>
						</div>
						<button class="pill on" on:click={() => decide(p, true)}><Check size={14} /> Accept</button>
						<button class="pill" on:click={() => decide(p, false)}>Skip</button>
					</div>
				{/each}
			</section>
		{/if}

		<div class="body" class:with-panel={selected || draft}>
			<div class="main">
				{#if view === 'week' || view === 'day'}
					<div class="tg">
						<div class="tg-head" style="--n:{days.length}">
							<div class="gutter"></div>
							{#each days as d}
								<button class="dayhead" class:today={cal.sameDay(d, now)} on:click={() => openDay(d)}>
									<span>{d.toLocaleDateString([], { weekday: 'short' })}</span>
									<strong>{d.getDate()}</strong>
								</button>
							{/each}
						</div>
						<div class="tg-allday" style="--n:{days.length}">
							<div class="gutter small muted">all day</div>
							{#each days as d}
								<div class="ad-cell">
									{#each allDayOn(dragView, d) as it (it.id)}
										<button class="ad-item" style="--c:{color(it)}" on:click={() => select(it)}>{it.title}</button>
									{/each}
								</div>
							{/each}
						</div>
						<div class="tg-scroll">
							<div class="tg-grid" style="--n:{days.length};height:{GRID_PX}px">
								<div class="gutter hours">
									{#each HOURS as h, i}
										<span style="top:{i * HOUR_PX}px">{i ? cal.fmtHour(h) : ''}</span>
									{/each}
								</div>
								<div class="grid-days">
									{#each days as d}
										<!-- svelte-ignore a11y-click-events-have-key-events a11y-no-static-element-interactions -->
										<div class="col" on:click={(e) => clickGrid(e, d)}>
											{#each HOURS as _, i}<div class="hline" style="top:{i * HOUR_PX}px"></div>{/each}
											{#if cal.sameDay(d, now) && nowTop > 0 && nowTop < GRID_PX}
												<div class="now" style="top:{nowTop}px"></div>
											{/if}
											{#each cal.layoutDay(dragView, d, START_H, END_H) as b (b.item.id)}
												<!-- svelte-ignore a11y-click-events-have-key-events a11y-no-static-element-interactions -->
												<div
													class="ev {b.item.flex} {b.item.status} {b.item.kind}"
													class:synced={cal.isSynced(b.item)}
													class:sel={selected?.id === b.item.id}
													class:dragging={drag?.item.id === b.item.id && drag.moved}
													style={boxStyle(b)}
													title="{b.item.title}, {cal.fmtRange(b.item)}"
													on:pointerdown={(e) => startDrag(e, b.item, 'move')}
													on:click={(e) => e.stopPropagation()}
												>
													<span class="ev-title">
														{#if b.item.flex === 'locked'}<Lock size={10} />{/if}
														{b.item.title}
													</span>
													{#if b.height * GRID_PX > 30}<span class="ev-time">{cal.fmtRange(b.item)}</span>{/if}
													{#if cal.canDrag(b.item) && !cal.isPoint(b.item)}
														<div class="resize" on:pointerdown={(e) => startDrag(e, b.item, 'resize')}></div>
													{/if}
												</div>
											{/each}
										</div>
									{/each}
								</div>
							</div>
						</div>
						<p class="legend muted small">Solid: fixed. Dashed: flexible. Lock: a block you placed. Drag to move, drag the bottom edge to resize, click empty time to add.</p>
					</div>
				{:else if view === 'month'}
					<div class="month">
						{#each ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'] as w}<div class="mhead">{w}</div>{/each}
						{#each cal.monthGrid(anchor) as d}
							{@const list = monthItems(shown, d)}
							<button class="mcell" class:other={d.getMonth() !== anchor.getMonth()} class:today={cal.sameDay(d, now)} on:click={() => openDay(d)}>
								<span class="mdate">{d.getDate()}</span>
								{#each list.slice(0, 3) as it (it.id)}
									<span class="mitem" style="--c:{color(it)}"><span class="dot"></span>{it.all_day ? '' : cal.fmtTime(it.starts_at) + ' '}{it.title}</span>
								{/each}
								{#if list.length > 3}<span class="muted small">+{list.length - 3} more</span>{/if}
							</button>
						{/each}
					</div>
				{:else}
					<div class="timeline">
						<div class="tl-head">
							<div class="tl-label"></div>
							<div class="tl-track">
								{#each tlWeeks as w, i}
									<span style="left:{(i / 8) * 100}%">{w.toLocaleDateString([], { month: 'short', day: 'numeric' })}</span>
								{/each}
								{#if now >= range.from && now < range.to}<div class="tl-now" style="left:{tlX(now)}%"></div>{/if}
							</div>
						</div>
						{#each tlRows as r (r.key)}
							<div class="tl-row" style="--c:{r.color}">
								<div class="tl-label"><span class="dot"></span>{r.label}</div>
								<div class="tl-track">
									{#each tlWeeks as _, i}<div class="tl-grid" style="left:{(i / 8) * 100}%"></div>{/each}
									{#each r.items as it (it.id)}
										{#if it.kind === 'deadline' || it.kind === 'milestone'}
											<button class="tl-mark {it.kind}" style="left:{tlX(it.starts_at)}%" title="{it.title}, {new Date(it.starts_at).toLocaleDateString([], { weekday: 'short', month: 'short', day: 'numeric' })}" on:click={() => select(it)}>
												<span class="diamond"></span><span class="tl-text">{it.title}</span>
											</button>
										{:else}
											<button class="tl-tick" style="left:{tlX(it.starts_at)}%" title="{it.title}, {new Date(it.starts_at).toLocaleDateString([], { weekday: 'short', month: 'short', day: 'numeric' })}" on:click={() => select(it)} aria-label={it.title}></button>
										{/if}
									{/each}
								</div>
							</div>
						{:else}
							<p class="muted empty">Nothing with a course, project or deadline in these 8 weeks yet. Canvas deadlines show up here once the feed is connected.</p>
						{/each}
						<p class="legend muted small">One row per course or project, 8 weeks from this week. Diamonds are deadlines and exams; small marks are study and training blocks.</p>
					</div>
				{/if}
			</div>

			{#if draft}
				<aside class="card panel">
					<div class="panel-head"><h3>Add to the calendar</h3><button class="icon-btn" on:click={() => (draft = null)} aria-label="Close"><X size={16} /></button></div>
					<form on:submit|preventDefault={addDraft} class="form">
						<input id="draft-title" bind:value={draft.title} placeholder="What is it?" maxlength="300" />
						<div class="muted small">{draft.day.toLocaleDateString([], { weekday: 'long', month: 'short', day: 'numeric' })}</div>
						<TimeField bind:value={draft.time} label="Start" />
						<Segmented bind:value={draft.kind} options={KINDS} label="Kind" size="sm" />
						{#if draft.kind !== 'deadline'}<Segmented bind:value={draft.minutes} options={DURATIONS} label="Length" size="sm" />{/if}
						<div class="dept-chips">
							{#each deptOptions as o}
								<button type="button" class="chip" class:on={draft.department === o.value} style="--c:{cal.deptOf(o.value).color}" on:click={() => (draft.department = o.value)}><span class="dot"></span>{o.label}</button>
							{/each}
						</div>
						<button class="pill on" type="submit" disabled={!draft.title.trim()}><Plus size={14} /> Add</button>
					</form>
				</aside>
			{:else if selected}
				<aside class="card panel" style="--c:{color(selected)}">
					<div class="panel-head">
						<h3><span class="dot"></span>{selected.title}</h3>
						<button class="icon-btn" on:click={() => (selected = null)} aria-label="Close"><X size={16} /></button>
					</div>
					<p>{new Date(selected.starts_at).toLocaleDateString([], { weekday: 'long', month: 'short', day: 'numeric' })}, {cal.fmtRange(selected)}</p>
					<dl>
						<dt>Kind</dt><dd>{cal.KIND_LABEL[selected.kind] ?? selected.kind}</dd>
						<dt>Area</dt><dd>{cal.deptOf(selected.department).label}{selected.project_ref ? `, ${selected.project_ref}` : ''}</dd>
						<dt>Time</dt><dd>{FLEX_LABEL[selected.flex]}</dd>
						<dt>From</dt><dd>{sourceLabel(selected)}</dd>
						{#if selected.location}<dt>Where</dt><dd>{selected.location}</dd>{/if}
					</dl>
					{#if selected.reason}<p class="muted small">{selected.reason}</p>{/if}
					{#if selected.url}<a class="small" href={selected.url} target="_blank" rel="noopener noreferrer">Open in Canvas</a>{/if}
					<div class="row">
						{#if selected.status === 'proposed'}
							<button class="pill on" on:click={() => decide(selected, true)}><Check size={14} /> Accept</button>
							<button class="pill" on:click={() => decide(selected, false)}>Skip</button>
						{:else if cal.isSynced(selected)}
							<p class="muted small">This comes from {sourceLabel(selected)}. Change it there and it updates here.</p>
						{:else}
							{#if selected.flex === 'locked'}
								<button class="pill" on:click={() => save(selected, { flex: 'flexible' })}>Let agents move it</button>
							{:else if selected.flex === 'flexible'}
								<button class="pill" on:click={() => save(selected, { flex: 'locked' })}><Lock size={14} /> Keep it here</button>
							{/if}
							{#if ['block', 'review', 'training'].includes(selected.kind)}
								<button class="pill" class:on={selected.status === 'done'} on:click={() => save(selected, { status: selected.status === 'done' ? 'planned' : 'done' })}><Check size={14} /> Done</button>
							{/if}
							<button class="pill quiet" on:click={() => removeItem(selected)}><Trash2 size={14} /> Delete</button>
						{/if}
					</div>
				</aside>
			{/if}
		</div>
	</div>
{/if}

<style>
	.calendar {
		max-width: var(--page-max, 1280px);
		margin: 0 auto;
		padding: 16px 20px 40px;
		display: flex;
		flex-direction: column;
		gap: 12px;
	}
	.topbar,
	.nav,
	.row {
		display: flex;
		align-items: center;
		gap: 8px;
		flex-wrap: wrap;
	}
	.topbar {
		justify-content: space-between;
	}
	.topbar h2 {
		margin: 0 8px 0 4px;
		font-size: 1.25rem;
		font-weight: 700;
		min-width: 9ch;
	}
	.icon-btn,
	.pill,
	.chip,
	.bare {
		font: inherit;
		color: var(--text-primary);
		cursor: pointer;
	}
	.icon-btn {
		background: none;
		border: 1px solid var(--border);
		border-radius: 10px;
		padding: 6px;
		display: inline-flex;
	}
	.pill {
		display: inline-flex;
		align-items: center;
		gap: 6px;
		background: var(--input-bg);
		border: 1px solid var(--border);
		border-radius: 999px;
		padding: 6px 12px;
		font-size: 0.85rem;
	}
	.pill.on {
		background: var(--color-primary);
		border-color: var(--color-primary);
		color: var(--on-primary);
	}
	.pill.quiet {
		color: var(--text-secondary);
	}
	.pill:disabled {
		opacity: 0.5;
		cursor: default;
	}
	.chips {
		display: flex;
		flex-wrap: wrap;
		gap: 6px;
		align-items: center;
	}
	.chip {
		--c: var(--text-secondary);
		display: inline-flex;
		align-items: center;
		gap: 6px;
		background: transparent;
		border: 1px solid var(--border);
		border-radius: 999px;
		padding: 4px 11px;
		font-size: 0.8rem;
		color: var(--text-secondary);
	}
	.chip.on {
		border-color: var(--c, var(--color-primary));
		color: var(--text-primary);
		background: color-mix(in srgb, var(--c, var(--color-primary)) 16%, transparent);
	}
	.chip.ghost {
		border-style: dashed;
	}
	.chip.saved {
		padding: 0 4px 0 10px;
	}
	.bare {
		background: none;
		border: 0;
		padding: 4px 2px;
		display: inline-flex;
		align-items: center;
		gap: 4px;
		color: inherit;
	}
	.bare.x {
		opacity: 0.6;
	}
	.sep {
		width: 1px;
		height: 18px;
		background: var(--border);
		margin: 0 2px;
	}
	.dot {
		width: 8px;
		height: 8px;
		border-radius: 50%;
		background: var(--c);
		display: inline-block;
		flex: none;
	}
	.lens-form {
		display: inline-flex;
		gap: 6px;
	}
	.lens-form input,
	.form input,
	.row input {
		background: var(--input-bg);
		border: 1px solid var(--border);
		border-radius: 10px;
		color: var(--text-primary);
		padding: 7px 10px;
		font: inherit;
		font-size: 0.85rem;
	}
	.grow {
		flex: 1;
		min-width: 0;
	}
	.card {
		background: var(--surface);
		border: 1px solid var(--border);
		border-radius: 16px;
		padding: 16px;
	}
	.card h3 {
		margin: 0 0 8px;
		font-size: 0.95rem;
		font-weight: 600;
		display: flex;
		align-items: center;
		gap: 8px;
	}
	.card p {
		margin: 0 0 8px;
		font-size: 0.85rem;
	}
	.sources {
		display: grid;
		grid-template-columns: 1fr 1fr;
		gap: 20px;
	}
	.err {
		color: var(--danger);
	}
	.prop {
		display: flex;
		align-items: center;
		gap: 10px;
		padding: 8px 0;
		border-top: 1px solid var(--border);
	}
	.prop .grow {
		display: flex;
		flex-direction: column;
	}
	.muted {
		color: var(--text-muted);
	}
	.small {
		font-size: 0.75rem;
	}

	.body {
		display: grid;
		grid-template-columns: 1fr;
		gap: 12px;
		align-items: start;
	}
	.body.with-panel {
		grid-template-columns: 1fr 300px;
	}
	.main {
		min-width: 0;
	}
	.panel {
		position: sticky;
		top: 12px;
		display: flex;
		flex-direction: column;
		gap: 10px;
	}
	.panel-head {
		display: flex;
		justify-content: space-between;
		align-items: flex-start;
		gap: 8px;
	}
	.panel dl {
		display: grid;
		grid-template-columns: auto 1fr;
		gap: 4px 12px;
		margin: 0;
		font-size: 0.82rem;
	}
	.panel dt {
		color: var(--text-muted);
	}
	.panel dd {
		margin: 0;
	}
	.form {
		display: flex;
		flex-direction: column;
		gap: 10px;
	}
	.dept-chips {
		display: flex;
		flex-wrap: wrap;
		gap: 6px;
	}

	/* ── week / day grid ── */
	.tg {
		background: var(--surface);
		border: 1px solid var(--border);
		border-radius: 16px;
		overflow: hidden;
	}
	.tg-head,
	.tg-allday {
		display: grid;
		grid-template-columns: 56px repeat(var(--n), 1fr);
		border-bottom: 1px solid var(--border);
	}
	.gutter {
		padding: 6px;
		text-align: right;
	}
	.dayhead {
		background: none;
		border: 0;
		border-left: 1px solid var(--border);
		color: var(--text-secondary);
		padding: 8px 4px;
		display: flex;
		gap: 6px;
		justify-content: center;
		align-items: baseline;
		cursor: pointer;
		font: inherit;
		font-size: 0.8rem;
	}
	.dayhead strong {
		font-size: 1.05rem;
		color: var(--text-primary);
	}
	.dayhead.today strong {
		background: var(--color-primary);
		color: var(--on-primary);
		border-radius: 999px;
		padding: 0 7px;
	}
	.ad-cell {
		border-left: 1px solid var(--border);
		padding: 3px;
		display: flex;
		flex-direction: column;
		gap: 2px;
		min-height: 22px;
	}
	.ad-item {
		--c: var(--text-secondary);
		text-align: left;
		background: color-mix(in srgb, var(--c) 20%, transparent);
		border: 0;
		border-left: 3px solid var(--c);
		border-radius: 4px;
		color: var(--text-primary);
		font: inherit;
		font-size: 0.72rem;
		padding: 2px 6px;
		white-space: nowrap;
		overflow: hidden;
		text-overflow: ellipsis;
		cursor: pointer;
	}
	.tg-scroll {
		max-height: 68vh;
		overflow-y: auto;
	}
	.tg-grid {
		display: grid;
		grid-template-columns: 56px 1fr;
		position: relative;
	}
	.hours {
		position: relative;
		padding: 0;
	}
	.hours span {
		position: absolute;
		right: 8px;
		transform: translateY(-50%);
		font-size: 0.68rem;
		color: var(--text-muted);
	}
	.grid-days {
		display: grid;
		grid-template-columns: repeat(var(--n), 1fr);
		position: relative;
	}
	.col {
		position: relative;
		border-left: 1px solid var(--border);
		cursor: copy;
	}
	.hline {
		position: absolute;
		left: 0;
		right: 0;
		border-top: 1px solid var(--border);
		opacity: 0.6;
	}
	.now {
		position: absolute;
		left: 0;
		right: 0;
		border-top: 2px solid var(--color-primary);
		z-index: 3;
	}
	.now::before {
		content: '';
		position: absolute;
		left: -4px;
		top: -5px;
		width: 8px;
		height: 8px;
		border-radius: 50%;
		background: var(--color-primary);
	}
	.ev {
		position: absolute;
		box-sizing: border-box;
		border-radius: 6px;
		padding: 3px 6px;
		font-size: 0.72rem;
		line-height: 1.25;
		overflow: hidden;
		background: color-mix(in srgb, var(--c) 18%, var(--surface));
		border: 1px solid color-mix(in srgb, var(--c) 70%, transparent);
		border-left: 3px solid var(--c);
		color: var(--text-primary);
		cursor: grab;
		z-index: 2;
		touch-action: none;
		user-select: none;
	}
	.ev.synced {
		cursor: pointer;
	}
	.ev.flexible,
	.ev.locked {
		border-style: dashed;
		border-left-style: solid;
		background: color-mix(in srgb, var(--c) 10%, var(--surface));
	}
	.ev.proposed {
		border: 1.5px dotted var(--c);
		background: repeating-linear-gradient(135deg, color-mix(in srgb, var(--c) 10%, transparent) 0 6px, transparent 6px 12px);
		opacity: 0.9;
	}
	.ev.done {
		opacity: 0.55;
	}
	.ev.deadline,
	.ev.milestone {
		border-radius: 999px;
		border-color: var(--warning);
		border-left-color: var(--warning);
	}
	.ev.sel {
		box-shadow: 0 0 0 2px var(--color-primary);
	}
	.ev.dragging {
		opacity: 0.85;
		box-shadow: var(--shadow);
		cursor: grabbing;
		z-index: 4;
	}
	.ev-title {
		display: flex;
		align-items: center;
		gap: 3px;
		font-weight: 600;
		white-space: nowrap;
		overflow: hidden;
		text-overflow: ellipsis;
	}
	.ev-time {
		display: block;
		color: var(--text-secondary);
		white-space: nowrap;
	}
	.resize {
		position: absolute;
		left: 0;
		right: 0;
		bottom: 0;
		height: 7px;
		cursor: ns-resize;
	}
	.legend {
		padding: 8px 12px;
		margin: 0;
	}

	/* ── month ── */
	.month {
		display: grid;
		grid-template-columns: repeat(7, 1fr);
		background: var(--surface);
		border: 1px solid var(--border);
		border-radius: 16px;
		overflow: hidden;
	}
	.mhead {
		padding: 8px;
		font-size: 0.75rem;
		color: var(--text-muted);
		text-align: center;
		border-bottom: 1px solid var(--border);
	}
	.mcell {
		min-height: 104px;
		background: none;
		border: 0;
		border-top: 1px solid var(--border);
		border-left: 1px solid var(--border);
		padding: 6px;
		text-align: left;
		display: flex;
		flex-direction: column;
		gap: 3px;
		color: var(--text-primary);
		font: inherit;
		cursor: pointer;
		min-width: 0;
	}
	.mcell:nth-child(7n + 1) {
		border-left: 0;
	}
	.mcell.other {
		opacity: 0.45;
	}
	.mdate {
		font-size: 0.8rem;
		font-weight: 600;
	}
	.mcell.today .mdate {
		color: var(--color-primary);
	}
	.mitem {
		display: flex;
		align-items: center;
		gap: 5px;
		font-size: 0.7rem;
		white-space: nowrap;
		overflow: hidden;
		text-overflow: ellipsis;
	}

	/* ── timeline ── */
	.timeline {
		background: var(--surface);
		border: 1px solid var(--border);
		border-radius: 16px;
		padding: 8px 12px;
	}
	.tl-head,
	.tl-row {
		display: grid;
		grid-template-columns: 160px 1fr;
		align-items: center;
	}
	.tl-row {
		min-height: 44px;
		border-top: 1px solid var(--border);
	}
	.tl-label {
		display: flex;
		align-items: center;
		gap: 8px;
		font-size: 0.82rem;
		font-weight: 600;
		overflow: hidden;
	}
	.tl-track {
		position: relative;
		height: 36px;
	}
	.tl-head .tl-track span {
		position: absolute;
		top: 10px;
		font-size: 0.7rem;
		color: var(--text-muted);
	}
	.tl-grid {
		position: absolute;
		top: 0;
		bottom: 0;
		border-left: 1px solid var(--border);
		opacity: 0.6;
	}
	.tl-now {
		position: absolute;
		top: 0;
		bottom: -2000px;
		border-left: 2px solid var(--color-primary);
		z-index: 1;
		pointer-events: none;
	}
	.tl-mark {
		position: absolute;
		top: 50%;
		transform: translate(-6px, -50%);
		display: flex;
		align-items: center;
		gap: 5px;
		background: none;
		border: 0;
		padding: 0;
		color: var(--text-primary);
		font: inherit;
		font-size: 0.7rem;
		cursor: pointer;
		max-width: 160px;
		z-index: 2;
	}
	.diamond {
		width: 10px;
		height: 10px;
		transform: rotate(45deg);
		background: var(--c);
		flex: none;
	}
	.tl-mark.milestone .diamond {
		background: var(--warning);
		width: 12px;
		height: 12px;
	}
	.tl-text {
		white-space: nowrap;
		overflow: hidden;
		text-overflow: ellipsis;
	}
	.tl-tick {
		position: absolute;
		top: 50%;
		width: 4px;
		height: 14px;
		transform: translate(-2px, -50%);
		border-radius: 2px;
		background: color-mix(in srgb, var(--c) 60%, transparent);
		border: 0;
		cursor: pointer;
		padding: 0;
	}
	.empty {
		padding: 16px 0;
		font-size: 0.85rem;
	}

	.center-msg {
		display: flex;
		flex-direction: column;
		align-items: center;
		text-align: center;
		gap: 8px;
		padding: 80px 20px;
		color: var(--text-secondary);
	}

	@media (max-width: 900px) {
		.body.with-panel {
			grid-template-columns: 1fr;
		}
		.panel {
			position: static;
		}
		.sources {
			grid-template-columns: 1fr;
		}
		.tl-head,
		.tl-row {
			grid-template-columns: 100px 1fr;
		}
	}
</style>
