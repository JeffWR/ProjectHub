<script>
	// Today. On top, the one thing to do next; under it a thin line for how full the day is,
	// then every part of the day placed in a time between calendar events. The week sits
	// beside it, one row a day. Lessons open on the Learning page, not here.
	import { onMount } from 'svelte';
	import { Flag, ArrowRight } from 'lucide-svelte';
	import RichText from '$lib/math/RichText.svelte';
	import { addToast } from '$lib/stores/toast';
	import {
		createShield,
		isLocked,
		fmtMinutes,
		canPick,
		weekday,
		monthDay,
		zoned
	} from '$lib/shield';
	import { paceText } from '$lib/shield/week.js';
	import { livePlan, nextUp } from '$lib/shield/slots.js';
	import Held from './Held.svelte';
	import Tick from './Tick.svelte';

	export let userId;
	const shield = createShield(userId);
	let now = new Date();
	let openDay = null; // a day opened in the week list

	onMount(() => {
		shield.load().catch((e) => addToast(e.message, 'error'));
		const t = setInterval(() => (now = new Date()), 30000);
		return () => clearInterval(t);
	});
	const act = async (fn) => {
		try {
			await fn();
		} catch (e) {
			addToast(e.message, 'error');
		}
	};
	const time = (iso) =>
		new Date(iso).toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' });
	const learn = (key) => `/study?node=${encodeURIComponent(key)}`;
	const mins = (s) => Math.round((new Date(s.end) - new Date(s.start)) / 6e4);

	$: ({ status, error, day, live, ctx, saved } = $shield);
	$: items = day ? index(day) : {};
	$: plan = day ? livePlan(day, ctx, live, now) : null;
	$: next = plan ? nextUp(plan, live, now) : null;
	$: nextItem = next && items[next.ref];
	$: rows = plan ? agenda(plan, ctx, now) : [];
	$: week = day?.week ?? [];
	$: unpicked = !!day && day.picks.n > 0 && live.picked.length < day.picks.n;

	// the thin line: what today holds, against what it can hold
	$: planned = plan
		? plan.slots.reduce((t, s) => t + mins(s), 0) +
			plan.noSlot.reduce((t, r) => t + (items[r]?.minutes ?? 0), 0)
		: 0;
	$: doneMin = plan
		? plan.slots.filter((s) => live.done.has(s.ref)).reduce((t, s) => t + mins(s), 0)
		: 0;
	$: scale = Math.max(1, day?.room ?? 0, planned);
	$: budgetText = day
		? `${fmtMinutes(planned)} planned of ${fmtMinutes(day.room)} the day can hold, ${fmtMinutes(doneMin)} done`
		: '';

	/** Every part of today by ref, with where it opens. */
	function index(day) {
		const out = {};
		for (const l of day.lessons)
			out[l.ref] = { ...l, kind: 'lesson', href: learn(l.key), go: 'Learn it' };
		for (const f of day.floor)
			out[f.ref] = {
				...f,
				kind: 'floor',
				href: f.ref === 'skills' && f.from ? learn(f.from.key) : f.href,
				go: f.ref === 'train' ? 'Open Training' : f.ref === 'apply' ? 'Open Career' : 'Learn it'
			};
		for (const o of day.picks.options)
			out[o.ref] = { ...o, kind: 'pick', detail: o.why, go: o.href ? 'Open it' : null };
		out.picks = {
			ref: 'picks',
			kind: 'picks',
			title: `Pick ${day.picks.n} of these`,
			minutes: Math.min(60, day.picks.minutes),
			detail: `${fmtMinutes(day.picks.minutes)} to spend on what you choose`
		};
		return out;
	}
	/** Blocks, calendar events and the free time between them, in order. */
	function agenda(plan, ctx, now) {
		const fixed = new Set(plan.slots.filter((s) => s.fixed).map((s) => s.start));
		const list = [
			...plan.slots.map((s) => ({ ...s, kind: 'block' })),
			...(ctx.events ?? [])
				.filter(
					(e) =>
						zoned(new Date(e.start), ctx.timeZone).date === day.date &&
						!(e.kind === 'training' && fixed.has(new Date(e.start).toISOString()))
				)
				.map((e, i) => ({
					kind: 'event',
					ref: `ev:${i}`,
					title: e.title,
					start: e.start,
					end: e.end
				}))
		].sort((a, b) => new Date(a.start) - new Date(b.start));
		const out = [];
		let end = null;
		let marked = false;
		for (const x of list) {
			if (!marked && new Date(x.start) > now) {
				if (out.length) out.push({ kind: 'now', ref: 'now' });
				marked = true;
			} else if (new Date(x.end) > now) marked = true;
			const gap = end ? Math.round((new Date(x.start) - end) / 6e4) : 0;
			if (gap >= 30) out.push({ kind: 'free', ref: `free:${x.ref}`, gap });
			out.push(x);
			end = end && end > new Date(x.end) ? end : new Date(x.end);
		}
		return out;
	}
	const sub = (x) =>
		live.auto[x.ref]
			? `Done, ${live.auto[x.ref]}`
			: x.course && x.topic
				? `${x.course} · ${x.topic}`
				: (x.detail ?? '');
	const finish = (ref, on) => act(() => shield.setDone(ref, on));
	const daySay = (d) =>
		[
			d.training.map((t) => `${t.title} ${fmtMinutes(t.minutes)}`).join(' + '),
			d.booked.length ? `${d.booked.length} booked` : ''
		]
			.filter(Boolean)
			.join(' · ');
</script>

{#if status === 'loading'}
	<section class="today-plan wait"><p>Planning your day…</p></section>
{:else if status === 'error'}
	<section class="today-plan wait">
		<p>Couldn't plan today: {error}</p>
		<button type="button" class="pill" on:click={() => shield.load()}>Try again</button>
	</section>
{:else if day}
	<section class="today-plan" aria-label="Today's plan">
		<div class="main">
			<!-- the one thing to do next -->
			<div class="next">
				{#if nextItem}
					<small class="when"
						>{#if next.now}Now, until {time(next.end)}{:else if next.start}Next, at {time(
								next.start
							)}{:else}Next, when you find a moment{/if} · {fmtMinutes(
							next.start ? mins(next) : nextItem.minutes
						)}</small
					>
					<div class="nrow">
						{#if nextItem.kind !== 'picks'}<Tick
								on={live.done.has(nextItem.ref)}
								locked={isLocked(live, nextItem.ref)}
								label={nextItem.title}
								on:toggle={(e) => finish(nextItem.ref, e.detail)}
							/>{/if}
						<div class="nt">
							<h2>
								{#if nextItem.href}<a href={nextItem.href}><RichText text={nextItem.title} /></a
									>{:else}<RichText text={nextItem.title} />{/if}
							</h2>
							{#if sub(nextItem)}<p class="why"><RichText text={sub(nextItem)} /></p>{/if}
						</div>
						{#if nextItem.href && nextItem.go}<a class="pill primary go" href={nextItem.href}
								>{nextItem.go} <ArrowRight size={15} /></a
							>{/if}
					</div>
					{#if nextItem.kind === 'picks'}
						<div class="picks">
							{#each day.picks.options as o (o.ref)}
								{@const on = live.picked.includes(o.ref)}
								{@const can = canPick(day, live.picked, o.ref)}
								<div class="row">
									<div class="t">
										<strong><RichText text={o.title} /></strong><span
											><RichText
												text={[`${o.minutes} min`, o.area, on || can.ok ? o.why : can.why]
													.filter(Boolean)
													.join(' · ')}
											/></span
										>
									</div>
									<button
										type="button"
										class="pick"
										class:on
										aria-pressed={on}
										disabled={!on && !can.ok}
										on:click={() => act(() => shield.pick(o.ref, !on))}
										>{on ? 'Picked' : 'Pick'}</button
									>
								</div>
							{/each}
						</div>
					{/if}
				{:else}
					<small class="when">Today</small>
					<h2>Everything for today is done</h2>
					<p class="why"><RichText text={day.headline} /></p>
				{/if}
			</div>

			<!-- how full the day is: one line, the numbers on hover -->
			<div
				class="budget"
				class:over={planned > day.room}
				role="img"
				aria-label={budgetText}
				title={budgetText}
			>
				<i class="done" style="width: {(doneMin / scale) * 100}%"></i><i
					class="left"
					style="width: {(Math.max(0, planned - doneMin) / scale) * 100}%"
				></i>
			</div>

			<!-- the day, with every part in a time -->
			<div class="sched">
				<h3>Today <small><RichText text={day.headline} /></small></h3>
				<ol>
					{#each rows as r (r.ref)}
						{#if r.kind === 'free'}
							<li class="free">{fmtMinutes(r.gap)} free</li>
						{:else if r.kind === 'now'}
							<li class="nowline"><span>{time(now)}</span></li>
						{:else if r.kind === 'event'}
							<li class="event" class:past={new Date(r.end) <= now}>
								<time>{time(r.start)}</time>
								<div class="box">
									<strong><RichText text={r.title} /></strong><span>until {time(r.end)}</span>
								</div>
							</li>
						{:else}
							{@const x = items[r.ref] ?? r}
							<li
								class="block {x.kind}"
								class:done={live.done.has(r.ref)}
								class:sel={next?.ref === r.ref}
							>
								<time>{time(r.start)}</time>
								<div class="box" style="min-height: {Math.min(110, Math.max(44, mins(r)))}px">
									{#if x.kind !== 'picks'}<Tick
											on={live.done.has(r.ref)}
											locked={isLocked(live, r.ref)}
											label={x.title}
											on:toggle={(e) => finish(r.ref, e.detail)}
										/>{/if}
									<div class="t">
										{#if x.href}<a href={x.href}><strong><RichText text={x.title} /></strong></a
											>{:else}<strong><RichText text={x.title} /></strong>{/if}
										<span
											><RichText
												text={[
													`${mins(r)} min`,
													r.fixed ? 'from your calendar' : '',
													r.moved ? 'moved, its time had passed' : '',
													live.auto[r.ref] ? `done, ${live.auto[r.ref]}` : ''
												]
													.filter(Boolean)
													.join(' · ')}
											/></span
										>
									</div>
								</div>
							</li>
						{/if}
					{/each}
				</ol>
				{#if plan.noSlot.length}
					<h3>No time left today for</h3>
					{#each plan.noSlot as ref (ref)}
						{@const x = items[ref]}
						{#if x}
							<div class="row" class:done={live.done.has(ref)}>
								{#if x.kind !== 'picks'}<Tick
										on={live.done.has(ref)}
										locked={isLocked(live, ref)}
										label={x.title}
										on:toggle={(e) => finish(ref, e.detail)}
									/>{/if}
								<div class="t">
									{#if x.href}<a href={x.href}><strong><RichText text={x.title} /></strong></a
										>{:else}<strong><RichText text={x.title} /></strong>{/if}
									<span>{x.minutes} min, still here if you find a moment</span>
								</div>
							</div>
						{/if}
					{/each}
				{/if}
				{#if day.slotsNote}<p class="look">{day.slotsNote}</p>{/if}
			</div>
		</div>

		<aside class="side">
			<!-- the week, one row a day -->
			<h3>
				This week <small
					>{week.reduce((s, d) => s + d.lessons.length, 0)} lessons, levelled over seven days</small
				>
			</h3>
			<ol class="wk">
				{#each week as d, i (d.date)}
					<li>
						<button
							type="button"
							class="wd"
							class:on={openDay === d.date}
							aria-expanded={openDay === d.date}
							title="{fmtMinutes(d.load)} planned of {fmtMinutes(d.room)} free"
							on:click={() => (openDay = openDay === d.date ? null : d.date)}
						>
							<span class="top"
								><span class="nm"><b>{i ? weekday(d.date, 'short') : 'Today'}</b></span>
								<span class="meter"
									><i style="width: {Math.min(100, (d.load / Math.max(1, d.room)) * 100)}%"
									></i></span
								>
								<span class="ct"
									>{d.lessons.length} lesson{d.lessons.length === 1
										? ''
										: 's'}{#if d.flags.length}<Flag size={12} />{/if}</span
								></span
							>
							<small class="dsub"
								>{monthDay(d.date)}{#if daySay(d)}{' · '}<RichText text={daySay(d)} />{/if}</small
							>
						</button>
						{#if openDay === d.date}
							<ul class="dl">
								{#each d.flags as f}<li class="flag">
										<Flag size={11} /><RichText text={f} />
									</li>{/each}
								{#each d.lessons as l (l.ref)}
									<li class:done={live.done.has(l.ref)}>
										<a href={learn(l.key)}><RichText text={l.title} /></a>
										<small>{l.minutes} min · <RichText text={l.course} /></small>
									</li>
								{:else}<li><small>No lessons this day.</small></li>{/each}
								{#each d.booked as b (b.ref)}
									<li>
										<RichText text={b.title} />
										<small>{fmtMinutes(b.minutes)}{b.part ? ', one part of it' : ''}, booked</small>
									</li>
								{/each}
							</ul>
						{/if}
					</li>
				{/each}
			</ol>
			{#each day.pace ?? [] as p (p.course)}<p class="why pace" class:late={p.late}>
					<RichText text={paceText(p)} />
				</p>{/each}

			{#if unpicked && nextItem?.kind !== 'picks'}
				<h3>
					Pick {day.picks.n} of these <small>{fmtMinutes(day.picks.minutes)} to spend</small>
				</h3>
				{#each day.picks.options as o (o.ref)}
					{@const on = live.picked.includes(o.ref)}
					{@const can = canPick(day, live.picked, o.ref)}
					<div class="row">
						<div class="t">
							<strong><RichText text={o.title} /></strong><span
								><RichText
									text={[`${o.minutes} min`, on || can.ok ? o.why : can.why]
										.filter(Boolean)
										.join(' · ')}
								/></span
							>
						</div>
						<button
							type="button"
							class="pick"
							class:on
							aria-pressed={on}
							disabled={!on && !can.ok}
							on:click={() => act(() => shield.pick(o.ref, !on))}>{on ? 'Picked' : 'Pick'}</button
						>
					</div>
				{/each}
			{/if}
			{#if day.held.length}
				<h3>Moved to a better day</h3>
				<Held
					held={day.held}
					dropped={live.dropped}
					on:drop={(e) => act(() => shield.drop(e.detail.ref, e.detail.on))}
				/>
			{/if}
			{#if !saved}<p class="look">
					Ticks last for this tab only until supabase-shield.sql is run.
				</p>{/if}
		</aside>
	</section>
{/if}

<style>
	.today-plan {
		display: grid;
		grid-template-columns: minmax(0, 1.75fr) minmax(280px, 1fr);
		gap: 36px;
		background: var(--surface);
		border: 1px solid var(--border);
		border-radius: 20px;
		padding: 24px 28px;
	}
	.wait {
		grid-template-columns: 1fr;
		min-height: 200px;
		place-items: center;
		color: var(--text-muted);
	}
	.main,
	.side {
		min-width: 0;
	}
	.side {
		padding-left: 32px;
		border-left: 1px solid var(--border);
	}

	/* next up */
	.next {
		padding: 18px 20px;
		border-radius: 16px;
		background: var(--nav-active-bg);
	}
	.when {
		font-size: 0.78rem;
		font-weight: 600;
		text-transform: uppercase;
		letter-spacing: 0.05em;
		color: var(--text-muted);
	}
	.nrow {
		display: flex;
		align-items: center;
		gap: 14px;
		margin-top: 6px;
	}
	.nt {
		flex: 1;
		min-width: 0;
	}
	h2 {
		margin: 0;
		font-size: 1.6rem;
		letter-spacing: -0.02em;
		overflow-wrap: anywhere;
	}
	h2 a,
	.t a,
	.dl a {
		color: inherit;
		text-decoration: none;
	}
	h2 a:hover,
	.t a:hover strong,
	.dl a:hover {
		text-decoration: underline;
		text-underline-offset: 4px;
		text-decoration-color: var(--color-primary);
	}
	.go {
		flex: none;
		white-space: nowrap;
		display: inline-flex;
		align-items: center;
		gap: 6px;
		text-decoration: none;
	}
	.picks {
		margin-top: 12px;
	}

	/* the day budget, one line */
	.budget {
		display: flex;
		height: 6px;
		margin: 14px 2px 0;
		border-radius: 999px;
		background: color-mix(in srgb, var(--border-strong) 45%, transparent);
		overflow: hidden;
	}
	.budget i {
		display: block;
		height: 100%;
	}
	.budget .done {
		background: var(--success);
	}
	.budget .left {
		background: var(--color-primary);
	}
	.budget.over .left {
		background: var(--warning);
	}

	/* schedule */
	h3 {
		margin: 22px 0 8px;
		font-size: 1rem;
	}
	.side > h3:first-child {
		margin-top: 0;
	}
	h3 small {
		margin-left: 6px;
		font-size: 0.8rem;
		font-weight: 400;
		color: var(--text-muted);
	}
	ol {
		list-style: none;
		margin: 0;
		padding: 0;
	}
	.sched li {
		display: flex;
		gap: 12px;
		align-items: stretch;
		margin-bottom: 6px;
	}
	.sched time {
		flex: 0 0 64px;
		padding-top: 10px;
		font-size: 0.78rem;
		color: var(--text-muted);
		text-align: right;
		font-variant-numeric: tabular-nums;
	}
	.box {
		flex: 1;
		min-width: 0;
		display: flex;
		align-items: center;
		gap: 12px;
		padding: 8px 12px;
		border-radius: 10px;
		border-left: 3px solid var(--border-strong);
		background: color-mix(in srgb, var(--border) 35%, transparent);
	}
	.block .box {
		border-left-color: var(--color-primary);
		background: color-mix(in srgb, var(--color-primary) 10%, transparent);
	}
	.block.lesson .box {
		border-left-color: #8db8ff;
		background: rgba(141, 184, 255, 0.14);
	}
	.block.floor .box {
		border-left-color: #c9ced8;
		background: color-mix(in srgb, var(--border-strong) 40%, transparent);
	}
	.block.sel .box {
		box-shadow: inset 0 0 0 1px var(--color-primary);
	}
	.event .box {
		flex-direction: column;
		align-items: flex-start;
		gap: 1px;
	}
	.event strong {
		font-size: 0.88rem;
	}
	.event span {
		font-size: 0.76rem;
		color: var(--text-muted);
	}
	.past,
	.done .box {
		opacity: 0.55;
	}
	.free {
		padding-left: 76px;
		font-size: 0.76rem;
		color: var(--text-muted);
	}
	.sched li.nowline {
		height: 14px;
		align-items: center;
	}
	.nowline::after {
		content: '';
		flex: 1;
		height: 2px;
		background: rgba(255, 80, 80, 0.7);
	}
	.nowline span {
		flex: 0 0 64px;
		text-align: right;
		font-size: 0.72rem;
		color: rgba(255, 80, 80, 0.9);
		font-weight: 600;
	}

	/* rows (no-time list, picks) */
	.row {
		display: flex;
		align-items: center;
		gap: 12px;
		padding: 10px 0;
		border-top: 1px solid var(--border);
	}
	h3 + .row,
	.picks .row:first-child {
		border-top: 0;
	}
	.t {
		flex: 1;
		min-width: 0;
	}
	.t strong {
		display: block;
		font-size: 0.92rem;
		overflow-wrap: anywhere;
	}
	.t span {
		display: block;
		font-size: 0.78rem;
		color: var(--text-muted);
	}
	.done strong {
		color: var(--text-muted);
	}

	/* the week, one row a day */
	.wd {
		box-sizing: border-box;
		display: flex;
		flex-direction: column;
		gap: 2px;
		width: 100%;
		padding: 8px 10px;
		border: 0;
		border-radius: 10px;
		background: none;
		text-align: left;
		font: inherit;
		color: var(--text-primary);
		cursor: pointer;
	}
	.top {
		display: flex;
		align-items: center;
		gap: 12px;
	}
	.wd:hover {
		background: color-mix(in srgb, var(--nav-active-bg) 50%, transparent);
	}
	.wd.on {
		background: var(--nav-active-bg);
	}
	.nm {
		flex: 0 0 52px;
		font-size: 0.88rem;
	}
	.meter {
		flex: 1;
		min-width: 0;
		height: 8px;
		border-radius: 999px;
		background: color-mix(in srgb, var(--border-strong) 45%, transparent);
		overflow: hidden;
	}
	.meter i {
		display: block;
		height: 100%;
		border-radius: 999px;
		background: #8db8ff;
	}
	.ct {
		display: inline-flex;
		align-items: center;
		gap: 5px;
		font-size: 0.82rem;
		color: var(--text-secondary);
		white-space: nowrap;
	}
	.ct :global(svg) {
		color: var(--color-primary);
	}
	.dsub {
		padding-left: 64px;
		font-size: 0.74rem;
		color: var(--text-muted);
		overflow: hidden;
		text-overflow: ellipsis;
		white-space: nowrap;
	}
	.dl {
		list-style: none;
		margin: 2px 0 8px 72px;
		padding: 0;
		font-size: 0.84rem;
	}
	.dl li {
		padding: 4px 0;
	}
	.dl small {
		display: block;
		color: var(--text-muted);
		font-size: 0.74rem;
	}
	.dl .flag {
		display: flex;
		gap: 5px;
		align-items: baseline;
		color: var(--color-primary);
	}
	.why {
		margin: 4px 0 0;
		font-size: 0.84rem;
		color: var(--text-muted);
	}
	.pace {
		margin-left: 10px;
		font-size: 0.78rem;
	}
	.late {
		color: var(--warning);
	}
	.look {
		margin: 14px 0 0;
		font-size: 0.8rem;
		color: var(--text-muted);
	}

	/* buttons */
	.pill,
	.pick {
		border: 0;
		border-radius: 999px;
		padding: 10px 20px;
		font: inherit;
		font-size: 0.88rem;
		font-weight: 600;
		background: var(--nav-active-bg);
		color: var(--nav-active-text);
		cursor: pointer;
	}
	.primary {
		background: var(--color-primary);
		color: var(--on-primary);
	}
	.pick {
		flex: none;
		padding: 7px 15px;
		font-size: 0.8rem;
		background: none;
		border: 1px solid var(--border-strong);
		color: var(--text-primary);
	}
	.pick.on {
		background: var(--surface);
		border-color: transparent;
	}
	.pick:disabled {
		opacity: 0.4;
		cursor: default;
	}

	@media (max-width: 1000px) {
		.today-plan {
			grid-template-columns: minmax(0, 1fr);
			gap: 26px;
		}
		.side {
			padding: 22px 0 0;
			border-left: 0;
			border-top: 1px solid var(--border);
		}
	}
	@media (max-width: 768px) {
		.today-plan {
			padding: 16px 14px;
		}
		.next {
			padding: 14px;
		}
		.nrow {
			flex-wrap: wrap;
		}
		.go {
			box-sizing: border-box;
			width: 100%;
			justify-content: center;
		}
		h2 {
			font-size: 1.3rem;
		}
		.sched time,
		.nowline span {
			flex-basis: 52px;
		}
		.free {
			padding-left: 64px;
		}
	}
</style>
