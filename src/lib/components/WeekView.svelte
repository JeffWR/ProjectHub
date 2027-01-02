<script>
	// One week of the calendar as a time grid, like Apple Calendar. Drag down a day to make a
	// block, then name it and pick what it's for. Drag a block to move it, its bottom edge to
	// change its length, and a task from the strip above the grid to give it a time.
	// The strip holds each day's landmarks, plans and wins, and the tasks the modules
	// (Learning, Training, Career) hand the day that don't have a time yet.
	// The Calendar page owns the data: this component only says what changed.
	import RichText from '$lib/math/RichText.svelte';
	import { createEventDispatcher, onMount, tick } from 'svelte';
	import { Check, X, BookOpen, Bike, Briefcase, Trash2 } from 'lucide-svelte';
	import * as yr from '$lib/year/core.js';
	import * as wk from '$lib/year/week.js';

	export let days = []; // seven 'YYYY-MM-DD'
	export let map = new Map(); // yr.byDay(items)
	export let events = []; // hq_events rows
	export let tasks = new Map(); // wk.moduleTasks(...)
	export let today = '';
	export let sel = null;
	export let filter = null; // an area id
	export let canSave = true; // false until hq_events is set up
	// open: day · toggle: year item · train: training session · save: block · remove: block · place: task
	const dispatch = createEventDispatcher();

	const HOURS = Array.from({ length: 24 }, (_, h) => h);
	const ICON = { Learning: BookOpen, Training: Bike, Career: Briefcase };
	// what each area of the filter chips covers on the grid
	const AREA_KINDS = {
		acad: ['study', 'class'],
		tri: ['training'],
		boat: ['training'],
		work: ['work'],
		life: ['personal']
	};

	let wrap; // scrolls both ways; the day heads and the hours stay put
	let topEl;
	let colEls = {};
	let now = new Date();
	let drag = null; // { mode: create|move|resize|place, ... }
	let ghost = null; // { day, start, end, kind, title, id? } drawn while dragging
	let draft = null; // the open editor: { id?, day, start, end, title, kind, source, task? }
	let titleEl;
	let editorEl;
	let hold = null; // touch: a press rests a moment before it drags, so a swipe still scrolls

	$: byDay = wk.blocksByDay(events, days);
	$: taskByKey = new Map([...tasks.values()].flat().map((t) => [t.key, t]));
	$: cols = days.map((day) => {
		const d = yr.onDay(map, day);
		const show = (list) => list.filter((i) => !filter || i.area === filter);
		const hidden = new Set([draft?.id, ghost?.id].filter(Boolean));
		return {
			day,
			landmark: show(d.landmark),
			note: show(d.note),
			plan: show(d.plan),
			win: show(d.win),
			tasks: wk
				.unplaced(tasks.get(day) ?? [], events)
				.filter((t) => !filter || (AREA_KINDS[filter] ?? []).includes(t.kind)),
			blocks: wk.layout((byDay.get(day) ?? []).filter((b) => !hidden.has(b.id)))
		};
	});
	$: nowMin = now.getHours() * 60 + now.getMinutes();
	$: editorSide = draft && days.indexOf(draft.day) >= 4 ? 'left' : 'right';
	const dimmed = (kind, filter) => !!filter && !(AREA_KINDS[filter] ?? []).includes(kind);
	const label = (day) => yr.fmtDay(day, { weekday: 'long', month: 'long', day: 'numeric' });
	const lenOf = (t) => Math.max(wk.STEP, Math.min(240, wk.snap(t.minutes)));
	const fromFor = (day) => (day === today ? Math.max(480, nowMin + 15) : 480);

	onMount(() => {
		// open on the morning, like a paper planner
		const first = colEls[days[0]];
		if (wrap && first) {
			const grid =
				first.getBoundingClientRect().top - wrap.getBoundingClientRect().top + wrap.scrollTop;
			wrap.scrollTop = Math.max(0, grid + hourPx() * 7 - topEl.offsetHeight - 8);
		}
		// on a phone the week scrolls sideways: start with today in view
		const col = colEls[today];
		if (wrap && col && wrap.scrollWidth > wrap.clientWidth) {
			const gutter = col.parentElement.firstElementChild.getBoundingClientRect().right;
			wrap.scrollLeft += col.getBoundingClientRect().left - gutter;
		}
		const t = setInterval(() => (now = new Date()), 60000);
		return () => clearInterval(t);
	});

	const hourPx = () => (colEls[days[0]]?.getBoundingClientRect().height ?? 24 * 48) / 24;
	const minAt = (day, clientY) => {
		const r = colEls[day]?.getBoundingClientRect();
		return r ? wk.minutesAt(clientY - r.top, r.height / 24) : 0;
	};
	const dayAt = (clientX) =>
		days.find((d) => {
			const r = colEls[d]?.getBoundingClientRect();
			return r && clientX >= r.left && clientX < r.right;
		});
	const pct = (min) => (min * 100) / wk.DAY_MIN;
	const style = (b) =>
		`top:${pct(b.start)}%;height:${pct(b.end - b.start)}%;--k:${wk.kindOf(b.kind).color}`;
	const place = (b) =>
		`${style(b)};left:calc(${(b.col / b.cols) * 100}% + 1px);width:calc(${100 / b.cols}% - 3px)`;

	// ── pointer: one handler starts each drag; window listeners finish it ──
	function begin(e, start) {
		if (e.button > 0 || !canSave) return;
		if (e.pointerType === 'mouse') {
			e.preventDefault();
			return start();
		}
		// touch and pen: rest ~0.3 s first; moving before that is a scroll
		clearTimeout(hold?.t);
		hold = {
			x0: e.clientX,
			y0: e.clientY,
			t: setTimeout(() => {
				hold = null;
				navigator.vibrate?.(10);
				start();
			}, 300)
		};
	}
	function downCol(e, day) {
		if (e.target !== e.currentTarget && !e.target.classList.contains('hr')) return;
		if (draft) return closeEditor(); // a click away from an open editor only closes it
		const y = e.clientY;
		begin(e, () => {
			const m = minAt(day, y);
			drag = { mode: 'create', day, a: m, moved: false, x0: e.clientX, y0: y };
			ghost = { day, ...wk.dragSpan(m, m + 60, 30), kind: 'personal', title: '' };
		});
	}
	function downBlock(e, b, day, edge = false) {
		e.stopPropagation();
		const { clientX: x, clientY: y } = e;
		if (draft && draft.id !== b.id) closeEditor();
		begin(e, () => {
			drag = {
				mode: edge ? 'resize' : 'move',
				id: b.id,
				day,
				span: { start: b.start, end: b.end },
				grab: minAt(day, y) - b.start,
				moved: false,
				x0: x,
				y0: y,
				b
			};
		});
	}
	function downTask(e, t, day) {
		if (e.target.closest('.ck')) return;
		const { clientX: x, clientY: y } = e;
		if (draft) closeEditor();
		begin(e, () => (drag = { mode: 'place', task: t, day, moved: false, x0: x, y0: y }));
	}

	function onMove(e) {
		if (hold && Math.hypot(e.clientX - hold.x0, e.clientY - hold.y0) > 8) {
			clearTimeout(hold.t);
			hold = null;
		}
		if (!drag) return;
		if (!drag.moved && Math.hypot(e.clientX - drag.x0, e.clientY - drag.y0) < 5) return;
		drag.moved = true;
		if (drag.mode === 'create') {
			ghost = { ...ghost, ...wk.dragSpan(drag.a, minAt(drag.day, e.clientY)) };
		} else if (drag.mode === 'move') {
			const day = dayAt(e.clientX) ?? ghost?.day ?? drag.day;
			const len = drag.span.end - drag.span.start;
			const start = Math.min(
				wk.DAY_MIN - len,
				Math.max(0, wk.snap(minAt(day, e.clientY) - drag.grab))
			);
			ghost = { id: drag.id, day, start, end: start + len, kind: drag.b.kind, title: drag.b.title };
		} else if (drag.mode === 'resize') {
			ghost = {
				id: drag.id,
				day: drag.day,
				...wk.stretch(drag.span, minAt(drag.day, e.clientY)),
				kind: drag.b.kind,
				title: drag.b.title
			};
		} else if (drag.mode === 'place') {
			const day = dayAt(e.clientX);
			const top = day && colEls[day].getBoundingClientRect().top;
			const len = lenOf(drag.task);
			ghost =
				day && e.clientY >= top
					? {
							day,
							...wk.shift({ start: 0, end: len }, minAt(day, e.clientY) - len / 2),
							kind: drag.task.kind,
							title: drag.task.title
						}
					: null;
		}
	}
	function onUp() {
		clearTimeout(hold?.t);
		hold = null;
		const d = drag;
		const g = ghost;
		drag = ghost = null;
		if (!d) return;
		if (d.mode === 'create') {
			const span = d.moved && g ? { start: g.start, end: g.end } : wk.dragSpan(d.a, d.a + 60, 30);
			openEditor({ day: d.day, ...span, title: '', kind: 'personal', source: null });
		} else if (d.mode === 'move' || d.mode === 'resize') {
			if (!d.moved) return edit(d.b, d.day);
			if (g)
				dispatch('save', {
					id: d.id,
					title: d.b.title,
					kind: d.b.kind,
					day: g.day,
					start: g.start,
					end: g.end
				});
		} else if (d.mode === 'place') {
			if (d.moved) return g && dispatch('place', { task: d.task, day: g.day, start: g.start });
			// a tap gives the task the day's first free time; drag it from there if it's wrong
			tapTask(d.task, d.day);
		}
	}
	function tapTask(t, day) {
		dispatch('place', {
			task: t,
			day,
			start: wk.firstFree(byDay.get(day) ?? [], lenOf(t), fromFor(day))
		});
	}
	function onTouchMove(e) {
		if (drag) e.preventDefault(); // a drag in progress, not a scroll
	}

	// ── the editor ──
	async function openEditor(d) {
		draft = { ...d };
		await tick();
		editorEl?.scrollIntoView({ block: 'nearest', inline: 'nearest' });
		titleEl?.focus({ preventScroll: true });
		titleEl?.select();
	}
	const edit = (b, day) =>
		openEditor({
			id: b.id,
			day,
			start: b.start,
			end: b.end,
			title: b.title,
			kind: b.kind,
			source: b.source,
			task: taskByKey.get(b.source)
		});
	function closeEditor() {
		draft = null;
	}
	function save() {
		if (!draft) return;
		dispatch('save', { ...draft, title: draft.title.trim() || 'New event' });
		draft = null;
	}
	function remove() {
		dispatch('remove', draft.id);
		draft = null;
	}
	function editorKey(e) {
		if (e.key !== 'Escape') return;
		e.stopPropagation();
		closeEditor();
	}
	function colKey(e, day) {
		if (e.target !== e.currentTarget || (e.key !== 'Enter' && e.key !== ' ')) return;
		e.preventDefault();
		if (!canSave) return;
		const start = wk.firstFree(byDay.get(day) ?? [], 60, day === today ? fromFor(day) : 540);
		openEditor({ day, start, end: start + 60, title: '', kind: 'personal', source: null });
	}
</script>

<svelte:window on:pointermove={onMove} on:pointerup={onUp} on:pointercancel={onUp} />

<!-- svelte-ignore a11y_no_static_element_interactions -->
<div
	class="wv"
	class:dragging={!!drag?.moved}
	bind:this={wrap}
	on:touchmove|nonpassive={onTouchMove}
>
	<div class="inner">
		<div class="top" bind:this={topEl}>
			<div class="row heads">
				<span class="gut"></span>
				{#each cols as c (c.day)}
					<button
						class="head"
						class:today={c.day === today}
						class:sel={c.day === sel}
						data-day={c.day}
						aria-label="Open {label(c.day)}"
						on:click={() => dispatch('open', c.day)}
					>
						<span>{yr.fmtDay(c.day, { weekday: 'short' })}</span><b>{Number(c.day.slice(8))}</b>
					</button>
				{/each}
			</div>

			<div class="row strip">
				<span class="gut lbl">Tasks</span>
				{#each cols as c (c.day)}
					<div class="cell" class:past={c.day < today} data-cell={c.day}>
						{#each c.landmark as i (i.id)}
							<div class="lm" style="--c:{yr.areaOf(i.area).color}">
								<RichText text={i.title} />
							</div>
						{/each}
						{#each c.plan as i (i.id)}
							<div class="chip" class:done={i.done} style="--k:{yr.areaOf(i.area).color}">
								<button
									class="ck"
									aria-label="Mark {i.title} {i.done ? 'not done' : 'done'}"
									on:click={() => dispatch('toggle', i)}
									>{#if i.done}<Check size={11} />{/if}</button
								>
								<span class="t"><RichText text={i.title} /></span>
							</div>
						{/each}
						{#each c.tasks as t (t.key)}
							<!-- svelte-ignore a11y_no_static_element_interactions -->
							<div
								class="chip task"
								class:done={t.done}
								style="--k:{wk.kindOf(t.kind).color}"
								title="{t.module}: drag onto the grid, or tap for the first free time"
								on:pointerdown={(e) => downTask(e, t, c.day)}
							>
								{#if t.module === 'Training' && t.id}
									<button
										class="ck"
										aria-label="Mark {t.title} {t.done ? 'not done' : 'done'}"
										on:click={() => dispatch('train', { id: t.id, done: t.done })}
										>{#if t.done}<Check size={11} />{/if}</button
									>
								{:else}
									<svelte:component this={ICON[t.module]} size={12} />
								{/if}
								<button
									class="t tb"
									aria-label="Schedule {t.title}{t.sub ? `, ${t.sub}` : ''}"
									on:keydown={(e) => e.key === 'Enter' && (e.preventDefault(), tapTask(t, c.day))}
									><RichText text={t.title} /></button
								>
							</div>
						{/each}
						{#each c.win as i (i.id)}
							<div class="chip" style="--k:{yr.areaOf(i.area).color}">
								<span class="star">★</span><span class="t"><RichText text={i.title} /></span>
							</div>
						{/each}
						{#each c.note as i (i.id)}<p class="note" style="--c:{yr.areaOf(i.area).color}">
								<RichText text={i.title} />
							</p>{/each}
					</div>
				{/each}
			</div>
		</div>
		<div class="row grid">
			<div class="gut hours" aria-hidden="true">
				{#each HOURS as h}<span style="top:{pct(h * 60)}%">{h ? wk.fmtTime(h * 60) : ''}</span
					>{/each}
			</div>
			{#each cols as c (c.day)}
				<!-- svelte-ignore a11y_no_noninteractive_tabindex a11y_no_noninteractive_element_interactions -->
				<div
					class="col"
					class:today={c.day === today}
					class:past={c.day < today}
					role="group"
					tabindex="0"
					aria-label="{label(c.day)}. Drag down to add a block, or press Enter."
					data-col={c.day}
					bind:this={colEls[c.day]}
					on:pointerdown={(e) => downCol(e, c.day)}
					on:keydown={(e) => colKey(e, c.day)}
				>
					{#each HOURS as h}<i class="hr" style="top:{pct(h * 60)}%"></i>{/each}
					{#each c.blocks as b (b.id)}
						{@const t = taskByKey.get(b.source)}
						<button
							class="blk"
							class:dim={dimmed(b.kind, filter)}
							class:done={t?.done}
							class:short={b.end - b.start < 45}
							style={place(b)}
							aria-label="{b.title}, {wk.fmtSpan(b.start, b.end)}, {wk.kindOf(b.kind)
								.name}. Enter to edit."
							on:pointerdown={(e) => downBlock(e, b, c.day)}
							on:keydown={(e) => e.key === 'Enter' && (e.preventDefault(), edit(b, c.day))}
						>
							<span class="bt"
								>{#if t}<svelte:component this={ICON[t.module]} size={11} />{/if}<RichText
									text={b.title}
								/></span
							>
							<small>{wk.fmtSpan(b.start, b.end)}</small>
							<!-- svelte-ignore a11y_no_static_element_interactions -->
							<span class="edge" on:pointerdown={(e) => downBlock(e, b, c.day, true)}></span>
						</button>
					{/each}
					{#if ghost && ghost.day === c.day}
						<div class="blk ghost" style="{style(ghost)};left:1px;width:calc(100% - 3px)">
							<span class="bt"
								>{#if ghost.title}<RichText text={ghost.title} />{:else}New event{/if}</span
							>
							<small>{wk.fmtSpan(ghost.start, ghost.end)}</small>
						</div>
					{/if}
					{#if draft && draft.day === c.day}
						<div class="blk ghost open" style="{style(draft)};left:1px;width:calc(100% - 3px)">
							<span class="bt"
								>{#if draft.title.trim()}<RichText text={draft.title} />{:else}New event{/if}</span
							>
							<small>{wk.fmtSpan(draft.start, draft.end)}</small>
						</div>
						<!-- svelte-ignore a11y_no_noninteractive_element_interactions -->
						<form
							class="editor {editorSide}"
							bind:this={editorEl}
							style="top:min({pct(draft.start)}%, calc(100% - 260px))"
							aria-label="Block"
							on:submit|preventDefault={save}
							on:keydown={editorKey}
							on:pointerdown|stopPropagation
							autocomplete="off"
						>
							<div class="eh">
								<input
									bind:this={titleEl}
									bind:value={draft.title}
									maxlength="200"
									placeholder="New event"
									aria-label="Block name"
								/>
								<button type="button" class="x" aria-label="Close" on:click={closeEditor}
									><X size={16} /></button
								>
							</div>
							<p class="when">
								{yr.fmtDay(draft.day, { weekday: 'short', month: 'short', day: 'numeric' })} · {wk.fmtSpan(
									draft.start,
									draft.end
								)} · {wk.fmtLength(draft.end - draft.start)}
							</p>
							<div class="kinds" role="radiogroup" aria-label="What it's for">
								{#each wk.KINDS as k (k.id)}
									<button
										type="button"
										role="radio"
										aria-checked={draft.kind === k.id}
										class="kc"
										style="--k:{k.color}"
										on:click={() => (draft.kind = k.id)}><i></i>{k.name}</button
									>
								{/each}
							</div>
							{#if draft.task}
								<p class="from">
									From {draft.task.module}{draft.task.sub ? `, ${draft.task.sub}` : ''}.
									<a href={draft.task.href}>Open {draft.task.module}</a>
								</p>
							{/if}
							<div class="acts">
								{#if draft.id}<button
										type="button"
										class="del"
										aria-label="Delete block"
										on:click={remove}><Trash2 size={15} /></button
									>{/if}
								<button type="submit" class="go">{draft.id ? 'Save' : 'Add'}</button>
							</div>
						</form>
					{/if}
					{#if c.day === today}<i class="now" style="top:{pct(nowMin)}%"></i>{/if}
				</div>
			{/each}
		</div>
	</div>
</div>

<style>
	.wv {
		--gut: 52px;
		--hour: 48px;
		--bar: color-mix(in srgb, var(--text-primary) 18%, transparent);
		border: 1px solid var(--border);
		border-radius: var(--radius-lg);
		background: var(--surface);
		height: max(480px, calc(100vh - 215px));
		overflow: auto;
		scrollbar-width: thin;
		scrollbar-color: var(--bar) transparent;
		user-select: none;
		-webkit-user-select: none;
	}
	.wv.dragging,
	.wv.dragging * {
		cursor: grabbing !important;
	}
	.inner {
		min-width: 720px;
	}
	.row {
		display: grid;
		grid-template-columns: var(--gut) repeat(7, minmax(0, 1fr));
	}
	button {
		color: inherit;
		cursor: pointer;
		font: inherit;
	}
	/* the day heads and the task strip stay on top, the hours on the left */
	.top {
		position: sticky;
		top: 0;
		z-index: 6;
		background: var(--surface);
	}
	.gut {
		position: sticky;
		left: 0;
		z-index: 4;
		background: var(--surface);
	}

	/* day heads */
	.heads {
		border-bottom: 1px solid var(--border);
	}
	.head {
		display: flex;
		align-items: baseline;
		justify-content: center;
		gap: 6px;
		padding: 10px 4px 8px;
		border: 0;
		border-left: 1px solid var(--border);
		background: none;
	}
	.head span {
		font-size: 0.82rem;
		color: var(--text-secondary);
	}
	.head b {
		min-width: 30px;
		padding: 2px 6px;
		border-radius: 999px;
		font-size: 1.15rem;
		font-variant-numeric: tabular-nums;
	}
	.head.today b {
		background: var(--color-primary);
		color: var(--on-primary);
	}
	.head.sel {
		box-shadow: inset 0 -2px 0 var(--text-primary);
	}
	.head:hover span {
		color: var(--text-primary);
	}

	/* the strip: landmarks, plans, wins and the modules' tasks without a time yet */
	.strip {
		border-bottom: 1px solid var(--border-strong);
	}
	.lbl {
		padding: 8px 6px 0 0;
		font-size: 0.7rem;
		color: var(--text-muted);
		text-align: right;
	}
	.cell {
		display: flex;
		flex-direction: column;
		gap: 3px;
		min-width: 0;
		min-height: 34px;
		padding: 5px 4px;
		border-left: 1px solid var(--border);
	}
	.cell.past {
		opacity: 0.6;
	}
	.lm {
		padding: 3px 6px;
		border-radius: 5px;
		border: 1.5px solid var(--c);
		background: color-mix(in srgb, var(--c) 30%, transparent);
		font-size: 0.76rem;
		font-weight: 600;
		overflow-wrap: anywhere;
	}
	.chip {
		display: flex;
		align-items: center;
		gap: 5px;
		min-width: 0;
		padding: 3px 6px;
		border-radius: 5px;
		background: color-mix(in srgb, var(--k) 16%, transparent);
		font-size: 0.76rem;
		line-height: 1.3;
	}
	.chip :global(svg) {
		flex: none;
		color: var(--k);
	}
	.chip.task {
		cursor: grab;
		touch-action: pan-y;
		border: 1px dashed color-mix(in srgb, var(--k) 60%, transparent);
	}
	.chip.task:hover {
		background: color-mix(in srgb, var(--k) 26%, transparent);
	}
	.t {
		min-width: 0;
		overflow: hidden;
		text-overflow: ellipsis;
		white-space: nowrap;
	}
	.tb {
		flex: 1;
		padding: 0;
		border: 0;
		background: none;
		text-align: left;
		cursor: inherit;
	}
	.chip.done .t {
		text-decoration: line-through;
		color: var(--text-muted);
	}
	.ck {
		width: 15px;
		height: 15px;
		flex: none;
		display: grid;
		place-items: center;
		padding: 0;
		border: 1.5px solid var(--k);
		border-radius: 4px;
		background: none;
	}
	.star {
		font-size: 0.7rem;
	}
	.note {
		margin: 0;
		padding-left: 6px;
		border-left: 2px solid var(--c);
		font-size: 0.72rem;
		color: var(--text-secondary);
	}

	/* the time grid */
	.wv::-webkit-scrollbar {
		width: 8px;
		height: 8px;
	}
	.wv::-webkit-scrollbar-track,
	.wv::-webkit-scrollbar-corner {
		background: transparent;
	}
	.wv::-webkit-scrollbar-thumb {
		border-radius: 8px;
		background: var(--bar);
	}
	.grid {
		height: calc(var(--hour) * 24);
	}
	.hours span {
		position: absolute;
		right: 6px;
		transform: translateY(-50%);
		font-size: 0.68rem;
		color: var(--text-muted);
		white-space: nowrap;
		font-variant-numeric: tabular-nums;
	}
	.col {
		position: relative;
		border-left: 1px solid var(--border);
		touch-action: pan-x pan-y;
		cursor: crosshair;
		outline: none;
	}
	.col:focus-visible {
		box-shadow: inset 0 0 0 2px var(--color-primary);
	}
	.col.today {
		background: color-mix(in srgb, var(--color-primary) 5%, transparent);
	}
	.hr {
		position: absolute;
		left: 0;
		right: 0;
		height: 0;
		border-top: 1px solid color-mix(in srgb, var(--text-primary) 8%, transparent);
		pointer-events: none;
	}
	.blk {
		position: absolute;
		z-index: 1;
		box-sizing: border-box;
		display: flex;
		flex-direction: column;
		gap: 1px;
		min-height: 14px;
		padding: 3px 6px;
		overflow: hidden;
		border: 0;
		border-left: 3px solid var(--k);
		border-radius: 5px;
		background: color-mix(in srgb, var(--k) 26%, var(--surface));
		text-align: left;
		font-size: 0.76rem;
		line-height: 1.25;
		cursor: grab;
		touch-action: pan-y;
	}
	.blk:hover {
		background: color-mix(in srgb, var(--k) 36%, var(--surface));
	}
	.blk:focus-visible {
		outline: 2px solid var(--text-primary);
	}
	.blk.short {
		flex-direction: row;
		align-items: center;
		gap: 6px;
		padding-block: 0 1px;
	}
	.blk.dim {
		opacity: 0.25;
	}
	.blk.done .bt {
		text-decoration: line-through;
		opacity: 0.7;
	}
	.bt {
		display: flex;
		align-items: center;
		gap: 4px;
		min-width: 0;
		font-weight: 600;
		overflow: hidden;
		text-overflow: ellipsis;
		white-space: nowrap;
	}
	.bt :global(svg) {
		flex: none;
	}
	.blk small {
		font-size: 0.7rem;
		color: var(--text-secondary);
		white-space: nowrap;
	}
	.edge {
		position: absolute;
		left: 0;
		right: 0;
		bottom: 0;
		height: 7px;
		cursor: ns-resize;
	}
	.ghost {
		z-index: 3;
		pointer-events: none;
		background: color-mix(in srgb, var(--k) 45%, var(--surface));
		box-shadow: 0 4px 14px rgba(0, 0, 0, 0.35);
		opacity: 0.95;
	}
	.ghost.open {
		outline: 2px solid var(--k);
	}
	.now {
		position: absolute;
		z-index: 2;
		left: -4px;
		right: 0;
		height: 2px;
		background: #ff4d4f;
		pointer-events: none;
	}
	.now::before {
		content: '';
		position: absolute;
		left: 0;
		top: -3px;
		width: 8px;
		height: 8px;
		border-radius: 50%;
		background: #ff4d4f;
	}

	/* the editor, beside the block it's for */
	.editor {
		position: absolute;
		z-index: 5;
		width: 264px;
		box-sizing: border-box;
		display: grid;
		gap: 10px;
		padding: 12px;
		border: 1px solid var(--border-strong);
		border-radius: var(--radius-md);
		background: var(--surface-modal);
		box-shadow: 0 14px 40px rgba(0, 0, 0, 0.45);
		cursor: default;
		user-select: text;
		-webkit-user-select: text;
	}
	.editor.right {
		left: calc(100% + 6px);
	}
	.editor.left {
		right: calc(100% + 6px);
	}
	.eh {
		display: flex;
		gap: 6px;
	}
	.eh input {
		flex: 1 1 0;
		width: 100%;
		min-width: 0;
		min-height: 38px;
		padding: 6px 10px;
		border: 1px solid var(--border-strong);
		border-radius: var(--radius-sm);
		background: var(--input-bg);
		color: var(--text-primary);
		font-size: 0.98rem;
		font-weight: 600;
	}
	.x,
	.del {
		width: 34px;
		height: 34px;
		flex: none;
		display: grid;
		place-items: center;
		padding: 0;
		border: 0;
		border-radius: var(--radius-sm);
		background: none;
		color: var(--text-muted);
	}
	.x:hover,
	.del:hover {
		color: var(--text-primary);
		background: color-mix(in srgb, var(--text-primary) 8%, transparent);
	}
	.when,
	.from {
		margin: 0;
		font-size: 0.8rem;
		color: var(--text-secondary);
	}
	.from a {
		color: inherit;
		font-weight: 600;
	}
	.kinds {
		display: flex;
		flex-wrap: wrap;
		gap: 5px;
	}
	.kc {
		display: inline-flex;
		align-items: center;
		gap: 6px;
		min-height: 30px;
		padding: 2px 10px;
		border: 1px solid var(--border);
		border-radius: 999px;
		background: var(--surface);
		font-size: 0.78rem;
	}
	.kc i {
		width: 8px;
		height: 8px;
		border-radius: 50%;
		background: var(--k);
	}
	.kc[aria-checked='true'] {
		border-color: var(--k);
		box-shadow: inset 0 0 0 1px var(--k);
		background: color-mix(in srgb, var(--k) 16%, var(--surface));
	}
	.acts {
		display: flex;
		justify-content: flex-end;
		gap: 6px;
	}
	.del {
		margin-right: auto;
	}
	.go {
		min-height: 34px;
		padding: 0 18px;
		border: 0;
		border-radius: var(--radius-sm);
		background: var(--color-primary);
		color: var(--on-primary);
		font-weight: 600;
	}

	@media (max-width: 768px) {
		.wv {
			--gut: 40px;
			--hour: 44px;
		}
		.wv {
			height: max(520px, calc(100vh - 190px));
		}
		.editor {
			position: fixed;
			left: 10px !important;
			right: 10px !important;
			top: auto !important;
			bottom: 14px;
			width: auto;
		}
	}
</style>
