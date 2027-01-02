<script>
	// Calendar: a week at a time, or the whole year on one screen. The week is a time grid:
	// drag down a day to make a block, and drag the modules' tasks onto it to give them a time.
	// Click a day's name to plan it, mark a landmark or log a win; a day in the year opens in
	// its week. In the year view, wide screens show a row per month and phones turn the grid
	// so months are columns.
	import RichText from '$lib/math/RichText.svelte';
	import { tick } from 'svelte';
	import { ChevronLeft, ChevronRight, X, Check, Shield } from 'lucide-svelte';
	import { user } from '$lib/stores/auth';
	import { addToast } from '$lib/stores/toast';
	import WeekView from '$lib/components/WeekView.svelte';
	import Segmented from '$lib/components/ui/Segmented.svelte';
	import * as yr from '$lib/year';
	import * as wk from '$lib/year/week.js';

	const today = yr.toDay(new Date());
	let items = [];
	let state = 'idle'; // idle | loading | ready | nosetup | error
	let loadError = '';
	let year = Number(today.slice(0, 4));
	let filter = null; // an area id
	let view = 'week';
	let anchor = today; // any day of the week shown
	let training = [];
	let events = []; // hq_events in the week shown
	let eventsState = 'ok'; // ok | nosetup
	let studyPlans = [];
	let career = [];
	let removedBlock = null;
	let sel = null; // the open day
	let cursor = today; // the one day Tab lands on; arrows move it
	let gridEl;
	let panelEl;

	let kind = 'plan';
	let area = 'acad';
	let title = '';
	let detail = '';
	let titleEl;
	let saving = false;
	let removed = null;

	const VIEWS = [
		{ value: 'week', label: 'Week' },
		{ value: 'year', label: 'Year' }
	];
	const KINDS = [
		{ value: 'plan', label: 'Plan' },
		{ value: 'landmark', label: 'Landmark' },
		{ value: 'win', label: 'Win' }
	];
	const SECTIONS = [
		{ kind: 'landmark', name: 'Landmarks', none: 'No landmark.' },
		{ kind: 'note', name: 'Notes' }, // only shown when there is one
		{ kind: 'plan', name: 'Plan', none: 'Nothing planned.' },
		{ kind: 'win', name: 'Wins', none: 'No wins logged.' }
	];

	async function load() {
		state = 'loading';
		try {
			items = await yr.loadItems();
			state = 'ready';
		} catch (e) {
			loadError = e.message;
			state = e.notSetUp ? 'nosetup' : 'error';
		}
	}
	$: if ($user && state === 'idle') load();

	$: days = yr.yearDays(year);
	$: map = yr.byDay(items);
	$: if (Number(cursor.slice(0, 4)) !== year) cursor = today.startsWith(`${year}-`) ? today : `${year}-01-01`;
	$: ahead = yr.upcoming(items, today);
	$: next = ahead[0];
	$: race = ahead.find((i) => i.area === 'tri' && i !== next);
	$: week = yr.weekDays(anchor);
	$: if (state === 'ready' || state === 'nosetup') loadWeek(week[0]);
	$: tasks = wk.moduleTasks({ days: week, training, studyPlans, apps: career, today });
	$: dayTraining = training.filter((t) => t.date === sel);
	$: open = sel ? yr.onDay(map, sel) : null;

	function look(day, map, filter) {
		const d = yr.onDay(map, day);
		const all = [...d.landmark, ...d.note, ...d.plan, ...d.win];
		return {
			d,
			color: d.landmark.length ? yr.areaOf(d.landmark[0].area).color : null,
			dim: !!filter && !all.some((i) => i.area === filter),
			tip: [yr.fmtDay(day, { weekday: 'short', month: 'short', day: 'numeric' }), ...all.map((i) => i.title)].join('\n')
		};
	}

	let weekFrom = '';
	let careerLoaded = false;
	async function loadWeek(from) {
		if (from === weekFrom) return;
		weekFrom = from;
		const to = yr.addDays(from, 6);
		const start = wk.toRange(from, 0, 0).start;
		const end = wk.toRange(yr.addDays(from, 7), 0, 0).start;
		const [t, ev, sp, ca] = await Promise.all([
			yr.loadTraining(from, to),
			yr.loadEvents(start, end).then(
				(rows) => ({ rows }),
				(e) => ({ rows: [], err: e })
			),
			yr.loadStudyPlans(from, to),
			careerLoaded ? null : yr.loadCareer()
		]);
		if (from !== weekFrom) return; // a slower, older week never replaces a newer one
		training = t;
		events = ev.rows;
		eventsState = ev.err ? 'nosetup' : 'ok';
		studyPlans = sp;
		if (ca) {
			career = ca;
			careerLoaded = true;
		}
	}
	async function toggleTraining(t) {
		try {
			await yr.setTrainingDone(t.id, !t.done);
			training = training.map((x) => (x.id === t.id ? { ...x, done: !t.done } : x));
		} catch (e) {
			addToast(`Couldn't save: ${e.message}`, 'error');
		}
	}

	// ── blocks on the week grid (hq_events): shown at once, put back if the save fails ──
	async function saveBlock({ id, title, kind, day, start, end, source }) {
		const when = wk.toRange(day, start, end);
		const before = events;
		if (id) {
			events = events.map((e) => (e.id === id ? { ...e, title, kind, ...when } : e));
			try {
				const row = await yr.updateEvent(id, { title, kind, ...when });
				events = events.map((e) => (e.id === id ? row : e));
			} catch (e) {
				events = before;
				addToast(`Couldn't save: ${e.message}`, 'error');
			}
			return;
		}
		const tmp = { id: `tmp-${Date.now()}`, title, kind, source: source || 'calendar', ...when };
		events = [...events, tmp];
		try {
			const row = await yr.addEvent({ title, kind, source: tmp.source, ...when });
			events = events.map((e) => (e.id === tmp.id ? row : e));
		} catch (e) {
			events = events.filter((x) => x.id !== tmp.id);
			addToast(`Couldn't save: ${e.message}`, 'error');
		}
	}
	function placeTask({ task, day, start }) {
		const len = Math.max(wk.STEP, Math.min(240, wk.snap(task.minutes)));
		saveBlock({
			title: task.title,
			kind: task.kind,
			day,
			start,
			end: Math.min(wk.DAY_MIN, start + len),
			source: task.key
		});
	}
	async function removeBlock(id) {
		const ev = events.find((e) => e.id === id);
		if (!ev) return;
		events = events.filter((e) => e.id !== id);
		try {
			await yr.deleteEvent(id);
			removedBlock = ev;
		} catch (e) {
			events = [...events, ev];
			addToast(`Couldn't delete: ${e.message}`, 'error');
		}
	}
	async function undoBlock() {
		const { id, ...ev } = removedBlock;
		removedBlock = null;
		try {
			events = [...events, await yr.addEvent(ev)];
		} catch (e) {
			addToast(`Couldn't put it back: ${e.message}`, 'error');
		}
	}
	function move(n) {
		if (view === 'year') year += n;
		else anchor = yr.addDays(anchor, 7 * n);
		sel = null;
	}
	function goToday() {
		anchor = cursor = today;
		year = Number(today.slice(0, 4));
		sel = null;
	}
	function setView(v) {
		sel = null;
		if (v === 'year') {
			// from this week, late December opens on the year ahead
			year = week.includes(today) ? yr.openingYear(items, today) : Number(anchor.slice(0, 4));
			cursor = anchor;
		}
		view = v;
	}
	$: atToday = view === 'week' ? week.includes(today) : year === Number(today.slice(0, 4));

	async function openDay(day, focusPanel = true) {
		year = Number(day.slice(0, 4));
		view = 'week';
		anchor = day;
		if (sel !== day) removed = null;
		sel = cursor = day;
		await tick();
		if (focusPanel) panelEl?.focus();
	}
	async function closeDay() {
		sel = null;
		await tick();
		document.querySelector(`.page [data-day="${cursor}"]`)?.focus();
	}
	async function gridKey(e) {
		// arrows follow what's on screen: on phones the months run across
		cursor = e.target.dataset.day ?? cursor;
		const turned = matchMedia('(max-width: 768px)').matches;
		const day = (n) => yr.addDays(cursor, n);
		const month = (n) => yr.addMonths(cursor, n);
		const to = {
			ArrowLeft: () => (turned ? month(-1) : day(-1)),
			ArrowRight: () => (turned ? month(1) : day(1)),
			ArrowUp: () => (turned ? day(-1) : month(-1)),
			ArrowDown: () => (turned ? day(1) : month(1))
		}[e.key]?.();
		if (!to) return;
		e.preventDefault();
		year = Number(to.slice(0, 4));
		cursor = to;
		await tick();
		gridEl?.querySelector(`[data-day="${to}"]`)?.focus();
	}

	async function add() {
		if (!title.trim() || !sel || saving) return titleEl?.focus();
		saving = true;
		try {
			const row = await yr.addItem({ kind, day: sel, area, title: title.trim(), detail: detail.trim() });
			items = [...items, row];
			title = detail = '';
			titleEl?.focus();
		} catch (e) {
			addToast(`Couldn't save: ${e.message}`, 'error');
		} finally {
			saving = false;
		}
	}
	async function toggle(it) {
		try {
			const row = await yr.setDone(it.id, !it.done);
			items = items.map((i) => (i.id === it.id ? row : i));
		} catch (e) {
			addToast(`Couldn't save: ${e.message}`, 'error');
		}
	}
	async function remove(it) {
		try {
			await yr.deleteItem(it.id);
			items = items.filter((i) => i.id !== it.id);
			removed = it;
		} catch (e) {
			addToast(`Couldn't delete: ${e.message}`, 'error');
		}
	}
	async function undo() {
		try {
			const row = await yr.addItem(removed);
			items = [...items, row];
			removed = null;
		} catch (e) {
			addToast(`Couldn't put it back: ${e.message}`, 'error');
		}
	}
	const sub = (i) =>
		[yr.areaOf(i.area).name, i.detail, i.end_day && i.end_day !== i.day ? `${yr.fmtDay(i.day)} to ${yr.fmtDay(i.end_day)}` : '', i.note]
			.filter(Boolean)
			.join(' · ');
</script>

<svelte:head><title>Calendar · ProjectHub</title></svelte:head>
<svelte:window on:keydown={(e) => sel && e.key === 'Escape' && closeDay()} />

{#if !$user}
	<div class="center-msg">
		<Shield size={40} />
		<h2>Sign in to see your year</h2>
		<p>Use the profile button in the top right.</p>
	</div>
{:else}
	<div class="page">
		<header>
			<div class="yr">
				<button class="ib" aria-label="Previous {view}" on:click={() => move(-1)}><ChevronLeft size={18} /></button>
				<h1 class:wk={view === 'week'}>{view === 'week' ? yr.weekLabel(week) : year}</h1>
				<button class="ib" aria-label="Next {view}" on:click={() => move(1)}><ChevronRight size={18} /></button>
				{#if !atToday}<button class="tdy" on:click={goToday}>Today</button>{/if}
			</div>
			<div class="stats">
				{#each [next, race].filter(Boolean) as it (it.id)}
					<button class="stat" style="--c:{yr.areaOf(it.area).color}" on:click={() => openDay(it.day)}>
						<b>{yr.countdown(it, today)}</b><small><RichText text={it.title} /></small>
					</button>
				{/each}
			</div>
		</header>

		{#if state === 'nosetup'}
			<p class="notice">Saving isn't set up yet. Run <code>supabase-year.sql</code> in the Supabase SQL editor, then reload.</p>
		{:else if state === 'error'}
			<p class="notice">Couldn't load your calendar: {loadError} <button class="link" on:click={load}>Try again</button></p>
		{/if}

		<div class="bar">
			<Segmented value={view} options={VIEWS} label="Calendar view" on:change={(e) => setView(e.detail)} />
			<div class="chips" role="group" aria-label="Show one area">
				{#each yr.AREAS as a (a.id)}
					<button class="chip" style="--c:{a.color}" class:off={filter && filter !== a.id} aria-pressed={filter === a.id} on:click={() => (filter = filter === a.id ? null : a.id)}><i></i>{a.name}</button>
				{/each}
			</div>
		</div>

		{#if view === 'week'}
			{#if eventsState === 'nosetup'}
				<p class="notice">Time blocks aren't set up yet. Run <code>supabase-today.sql</code> in the Supabase SQL editor, then reload.</p>
			{/if}
			{#if removedBlock}
				<p class="undo bar-undo" role="status">Removed "<RichText text={removedBlock.title} />". <button class="link" on:click={undoBlock}>Undo</button> <button class="link" on:click={() => (removedBlock = null)}>Dismiss</button></p>
			{/if}
			<WeekView
				days={week}
				{map}
				{events}
				{tasks}
				{today}
				{sel}
				{filter}
				canSave={eventsState === 'ok'}
				on:open={(e) => openDay(e.detail)}
				on:toggle={(e) => toggle(e.detail)}
				on:train={(e) => toggleTraining(e.detail)}
				on:save={(e) => saveBlock(e.detail)}
				on:remove={(e) => removeBlock(e.detail)}
				on:place={(e) => placeTask(e.detail)}
			/>
		{:else}
			<section class="board" aria-busy={state === 'loading'}>
				<!-- svelte-ignore a11y_no_noninteractive_element_interactions -->
				<div class="grid" role="group" aria-label="Days of {year}" bind:this={gridEl} on:keydown={gridKey}>
					{#each yr.MONTHS as m, i}<span class="mn" style="--m:{i + 2}">{m}</span>{/each}
					{#each Array(31) as _, i}<span class="dn" style="--d:{i + 2}">{i + 1}</span>{/each}
					{#each days as c (c.day)}
						{@const v = look(c.day, map, filter)}
						<button
							class="d"
							class:we={c.weekend}
							class:lm={v.color}
							class:sel={c.day === sel}
							class:today={c.day === today}
							class:past={c.day < today}
							class:dim={v.dim}
							style="--m:{c.month + 2};--d:{c.date + 1};{v.color ? `--c:${v.color}` : ''}"
							data-day={c.day}
							title={v.tip}
							aria-label={v.tip.replaceAll('\n', ', ')}
							tabindex={c.day === cursor ? 0 : -1}
							on:click={() => openDay(c.day)}
						>
							{#if v.d.win.length}<span class="star">★</span>{/if}
							{#if v.d.note.length}<span class="nt" style="--n:{yr.areaOf(v.d.note[0].area).color}"></span>{/if}
							{#if v.d.plan.length}
								<span class="dots">{#each v.d.plan.slice(0, 4) as p (p.id)}<i class:done={p.done} style="--c:{yr.areaOf(p.area).color}"></i>{/each}</span>
							{/if}
						</button>
					{/each}
				</div>
				<div class="key">
					<span><i class="k-lm"></i>Landmark</span>
					<span><i class="k-dot"></i>Plan</span>
					<span><i class="k-nt"></i>Note</span>
					<span><span class="k-star">★</span>Win</span>
					<span><i class="k-today"></i>Today</span>
				</div>
			</section>
		{/if}
	</div>

	{#if sel}
		<!-- svelte-ignore a11y_no_noninteractive_tabindex -->
		<aside class="panel" aria-label="Day planner" tabindex="-1" bind:this={panelEl}>
			<div class="hd">
				<h2>
					{yr.fmtDay(sel, { weekday: 'long', month: 'long', day: 'numeric' })}
					<small>{sel === today ? 'Today' : sel > today ? `in ${yr.daysBetween(today, sel)} day${yr.daysBetween(today, sel) === 1 ? '' : 's'}` : sel.slice(0, 4)}</small>
				</h2>
				<button class="ib" aria-label="Previous day" on:click={() => openDay(yr.addDays(sel, -1), false)}><ChevronLeft size={18} /></button>
				<button class="ib" aria-label="Next day" on:click={() => openDay(yr.addDays(sel, 1), false)}><ChevronRight size={18} /></button>
				<button class="ib" aria-label="Close" on:click={closeDay}><X size={18} /></button>
			</div>
			<div class="body">
				{#if dayTraining.length}
					<section>
						<h3>Training</h3>
						{#each dayTraining as t (t.id)}
							<div class="it" class:done={t.done} style="--c:{yr.areaOf('tri').color}">
								<button class="ck" aria-label="Mark {t.title || t.sport} {t.done ? 'not done' : 'done'}" on:click={() => toggleTraining(t)}>{#if t.done}<Check size={14} />{/if}</button>
								<div class="tx"><span><RichText text={t.title || t.sport} /></span><small><RichText text={[yr.sessionLine(t), 'from your Training plan'].filter(Boolean).join(' · ')} /></small></div>
							</div>
						{/each}
					</section>
				{/if}
				{#each SECTIONS.filter((s) => s.none || open[s.kind].length) as s (s.kind)}
					<section>
						<h3>{s.name}</h3>
						{#each open[s.kind] as it (it.id)}
							<div class="it" class:done={it.done} style="--c:{yr.areaOf(it.area).color}">
								{#if s.kind === 'plan'}
									<button class="ck" aria-label={it.done ? `Mark ${it.title} not done` : `Mark ${it.title} done`} on:click={() => toggle(it)}>{#if it.done}<Check size={14} />{/if}</button>
								{/if}
								<div class="tx"><span><RichText text={it.title} /></span><small><RichText text={sub(it)} /></small></div>
								<button class="rm" aria-label="Delete {it.title}" on:click={() => remove(it)}><X size={16} /></button>
							</div>
						{:else}
							<p class="none">{s.none}</p>
						{/each}
					</section>
				{/each}
				{#if removed}
					<p class="undo" role="status">Removed "<RichText text={removed.title} />". <button class="link" on:click={undo}>Undo</button></p>
				{/if}

				{#if state === 'ready'}
					<form on:submit|preventDefault={add} autocomplete="off">
						<Segmented bind:value={kind} options={KINDS} label="What to add" full />
						<input type="text" maxlength="200" bind:value={title} bind:this={titleEl} aria-label="Title" placeholder={kind === 'win' ? 'What did you do?' : kind === 'landmark' ? 'Race, exam or contest' : 'What are you planning?'} />
						<input type="text" maxlength="100" bind:value={detail} aria-label={kind === 'win' ? 'Result' : 'Time'} placeholder={kind === 'win' ? 'Result, optional' : 'Time, optional'} />
						<div class="chips" role="group" aria-label="Area">
							{#each yr.AREAS as a (a.id)}
								<button type="button" class="chip" style="--c:{a.color}" aria-pressed={area === a.id} on:click={() => (area = a.id)}><i></i>{a.name}</button>
							{/each}
						</div>
						<button class="go" type="submit" disabled={saving}>{kind === 'win' ? 'Log this win' : kind === 'landmark' ? 'Mark landmark' : 'Add to plan'}</button>
					</form>
				{/if}
			</div>
		</aside>
	{/if}
{/if}

<style>
	.page {
		width: 100%;
		max-width: var(--page-max);
		padding: 12px 20px 32px;
		box-sizing: border-box;
	}
	.center-msg {
		margin: auto;
		padding: 80px 20px;
		text-align: center;
		color: var(--text-secondary);
	}
	header {
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		justify-content: space-between;
		gap: 12px 28px;
		margin-bottom: 14px;
	}
	.yr {
		display: flex;
		align-items: center;
		gap: 10px;
	}
	h1 {
		margin: 0;
		font-size: 2.6rem;
		line-height: 1;
		letter-spacing: -0.03em;
		font-variant-numeric: tabular-nums;
	}
	h1.wk {
		font-size: 1.7rem;
	}
	.tdy {
		min-height: 36px;
		padding: 0 14px;
		border: 1px solid var(--border);
		border-radius: 999px;
		background: var(--surface);
		font-size: 0.85rem;
	}
	.bar {
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		gap: 10px 16px;
		margin-bottom: 12px;
	}
	h2 {
		margin: 0;
		flex: 1;
		font-size: 1.15rem;
	}
	h2 small {
		display: block;
		margin-top: 3px;
		font-size: 0.8rem;
		font-weight: 400;
		color: var(--text-muted);
	}
	h3 {
		margin: 0 0 8px;
		font-size: 0.85rem;
		color: var(--text-secondary);
	}
	button {
		color: inherit;
		cursor: pointer;
	}
	.ib {
		width: 36px;
		height: 36px;
		display: grid;
		place-items: center;
		flex: none;
		padding: 0;
		border: 1px solid var(--border);
		border-radius: var(--radius-sm);
		background: var(--surface);
	}
	.ib:hover {
		border-color: var(--border-strong);
	}
	.stats {
		display: flex;
		flex-wrap: wrap;
		gap: 10px 26px;
	}
	.stat {
		padding: 0 0 0 12px;
		border: 0;
		border-left: 3px solid var(--c);
		background: none;
		text-align: left;
	}
	.stat b {
		display: block;
		font-size: 1.4rem;
		line-height: 1.15;
	}
	.stat small {
		font-size: 0.82rem;
		color: var(--text-secondary);
	}
	.notice {
		margin: 0 0 14px;
		padding: 10px 14px;
		border: 1px solid var(--border-strong);
		border-radius: var(--radius-md);
		background: var(--surface);
		font-size: 0.9rem;
	}
	.link {
		padding: 0;
		border: 0;
		background: none;
		font-size: inherit;
		font-weight: 600;
		text-decoration: underline;
	}
	.chips {
		display: flex;
		flex-wrap: wrap;
		gap: 6px;
	}
	.chip {
		display: inline-flex;
		align-items: center;
		gap: 7px;
		min-height: 34px;
		padding: 3px 12px;
		border: 1px solid var(--border);
		border-radius: 999px;
		background: var(--surface);
		font-size: 0.82rem;
	}
	.chip i {
		width: 9px;
		height: 9px;
		border-radius: 50%;
		background: var(--c);
	}
	.chip[aria-pressed='true'] {
		border-color: var(--c);
		box-shadow: inset 0 0 0 1px var(--c);
	}
	.chip.off {
		opacity: 0.5;
	}

	/* ── the year ── */
	.board {
		padding: 14px;
		border: 1px solid var(--border);
		border-radius: var(--radius-lg);
		background: var(--surface);
	}
	.grid {
		display: grid;
		grid-template-columns: 36px repeat(31, minmax(0, 1fr));
		gap: 3px;
	}
	.mn,
	.dn {
		font-size: 0.72rem;
		color: var(--text-muted);
		font-variant-numeric: tabular-nums;
	}
	.mn {
		grid-row: var(--m);
		grid-column: 1;
		align-self: center;
		font-weight: 600;
	}
	.dn {
		grid-row: 1;
		grid-column: var(--d);
		text-align: center;
	}
	.d {
		--cell: color-mix(in srgb, var(--text-primary) 8%, transparent);
		grid-row: var(--m);
		grid-column: var(--d);
		position: relative;
		height: clamp(32px, 5.2vh, 60px);
		min-width: 0;
		padding: 0;
		border: 1.5px solid transparent;
		border-radius: 6px;
		background: var(--cell);
	}
	.d.we {
		--cell: color-mix(in srgb, var(--text-primary) 4%, transparent);
	}
	.d.lm {
		border-color: var(--c);
		background: color-mix(in srgb, var(--c) 32%, transparent);
	}
	.d.past {
		opacity: 0.5;
	}
	.d.dim {
		opacity: 0.18;
	}
	.d:hover {
		border-color: var(--text-secondary);
	}
	.d.today {
		box-shadow: 0 0 0 2px var(--color-primary);
	}
	.d.sel {
		box-shadow: 0 0 0 2px var(--text-primary);
	}
	.star {
		position: absolute;
		top: 0;
		left: 3px;
		font-size: 0.7rem;
		line-height: 1.3;
	}
	.nt {
		position: absolute;
		top: 5px;
		right: 4px;
		width: 8px;
		height: 2px;
		border-radius: 1px;
		background: var(--n);
	}
	.dots {
		position: absolute;
		left: 3px;
		right: 3px;
		bottom: 3px;
		display: flex;
		gap: 2px;
		overflow: hidden;
	}
	.dots i {
		flex: none;
		width: 5px;
		height: 5px;
		border-radius: 50%;
		background: var(--c);
	}
	.dots i.done {
		opacity: 0.4;
	}
	.key {
		display: flex;
		flex-wrap: wrap;
		gap: 6px 18px;
		margin-top: 12px;
		font-size: 0.78rem;
		color: var(--text-secondary);
	}
	.key span {
		display: inline-flex;
		align-items: center;
		gap: 6px;
	}
	.key i {
		width: 12px;
		height: 12px;
		border-radius: 3px;
	}
	.k-lm {
		border: 1.5px solid var(--text-secondary);
		background: color-mix(in srgb, var(--text-secondary) 32%, transparent);
		box-sizing: border-box;
	}
	.key .k-dot {
		width: 6px;
		height: 6px;
		border-radius: 50%;
		background: var(--text-secondary);
	}
	.key .k-nt {
		width: 8px;
		height: 2px;
		border-radius: 1px;
		background: var(--text-secondary);
	}
	.k-today {
		box-shadow: inset 0 0 0 2px var(--color-primary);
	}

	/* ── the day ── */
	.panel {
		position: fixed;
		inset: 0 0 0 auto;
		z-index: 200;
		width: min(400px, 100%);
		box-sizing: border-box;
		display: flex;
		flex-direction: column;
		border-left: 1px solid var(--border-strong);
		background: var(--surface-modal);
		box-shadow: -12px 0 40px rgba(0, 0, 0, 0.3);
		outline: none;
	}
	.hd {
		display: flex;
		align-items: center;
		gap: 6px;
		padding: 16px;
		border-bottom: 1px solid var(--border);
	}
	.body {
		flex: 1;
		display: flex;
		flex-direction: column;
		gap: 20px;
		padding: 16px;
		overflow-y: auto;
	}
	.it {
		display: flex;
		align-items: flex-start;
		gap: 10px;
		margin-bottom: 6px;
		padding: 10px;
		border-left: 3px solid var(--c);
		border-radius: var(--radius-sm);
		background: color-mix(in srgb, var(--text-primary) 6%, transparent);
	}
	.tx {
		flex: 1;
		min-width: 0;
		overflow-wrap: anywhere;
	}
	.tx small {
		display: block;
		font-size: 0.78rem;
		color: var(--text-secondary);
	}
	.it.done .tx span {
		text-decoration: line-through;
		color: var(--text-muted);
	}
	.ck {
		width: 24px;
		height: 24px;
		flex: none;
		display: grid;
		place-items: center;
		padding: 0;
		border: 1.5px solid var(--c);
		border-radius: 6px;
		background: none;
	}
	.rm {
		width: 28px;
		height: 28px;
		flex: none;
		display: grid;
		place-items: center;
		padding: 0;
		border: 0;
		background: none;
		color: var(--text-muted);
	}
	.rm:hover {
		color: var(--text-primary);
	}
	.bar-undo {
		margin: 0 0 10px;
	}
	.none,
	.undo {
		margin: 0;
		font-size: 0.88rem;
		color: var(--text-muted);
	}
	form {
		display: grid;
		gap: 10px;
		padding-top: 18px;
		border-top: 1px solid var(--border);
	}
	input {
		width: 100%;
		min-height: 44px;
		box-sizing: border-box;
		padding: 8px 12px;
		border: 1px solid var(--border-strong);
		border-radius: var(--radius-sm);
		background: var(--input-bg);
		color: var(--text-primary);
		font-size: 1rem;
	}
	input::placeholder {
		color: var(--text-muted);
	}
	.go {
		min-height: 44px;
		border: 0;
		border-radius: var(--radius-sm);
		background: var(--color-primary);
		color: var(--on-primary);
		font-weight: 600;
	}
	.go:disabled {
		opacity: 0.6;
	}

	/* Phones: months across, days down, so the year fits with no sideways scroll */
	@media (max-width: 768px) {
		.page {
			padding: 14px 10px 24px;
		}
		.board {
			padding: 10px 8px;
		}
		.grid {
			grid-template-columns: 18px repeat(12, minmax(0, 1fr));
			gap: 2px;
		}
		.mn {
			grid-row: 1;
			grid-column: var(--m);
			justify-self: center;
			font-size: 0.66rem;
		}
		.dn {
			grid-row: var(--d);
			grid-column: 1;
			align-self: center;
			font-size: 0.66rem;
		}
		.d {
			grid-row: var(--d);
			grid-column: var(--m);
			height: 26px;
			border-radius: 4px;
		}
		.bar .chips {
			width: 100%;
			flex-wrap: nowrap;
			overflow-x: auto;
			scrollbar-width: none;
		}
		h1.wk {
			font-size: 1.3rem;
		}
		.bar .chips .chip {
			flex: none;
		}
	}
</style>
