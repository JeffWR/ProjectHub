<script>
	// Option 4, into your calendar. Every part of the day has a time, placed in the gaps the
	// calendar leaves, and the same blocks go to the phone as a private calendar whose notes
	// hold the whole lesson. On the site a block opens beside the day.
	import { onMount } from 'svelte';
	import { Smartphone } from 'lucide-svelte';
	import RichText from '$lib/math/RichText.svelte';
	import { addToast } from '$lib/stores/toast';
	import { createShield, isLocked, toLesson, fmtMinutes, canPick, zoned } from '$lib/shield';
	import { toPlace, refit } from '$lib/shield/slots.js';
	import Lesson from './Lesson.svelte';
	import FloorDetail from './FloorDetail.svelte';
	import Held from './Held.svelte';
	import QA from './QA.svelte';
	import Tick from './Tick.svelte';
	import PhoneFeed from './PhoneFeed.svelte';

	export let userId;
	const shield = createShield(userId);
	let open = null; // the block shown beside the day; null = the one for now
	let phone = false;
	let panelEl;
	let now = new Date();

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

	$: ({ status, error, day, live, ctx, saved } = $shield);
	$: picksDone =
		!!live?.picked.length &&
		live.picked.length >= day.picks.n &&
		live.picked.every((r) => live.done.has(r));
	$: isDone = (ref) => (ref === 'picks' ? picksDone : live.done.has(ref));
	$: items = day ? Object.fromEntries(toPlace(day).map((x) => [x.ref, x])) : {};
	$: rows = day ? agenda(day, ctx, now) : [];
	$: slots = day?.slots ?? [];
	$: current = slots.find((s) => !isDone(s.ref) && new Date(s.end) > now);
	$: late = slots.filter((s) => !isDone(s.ref) && !s.fixed && new Date(s.end) <= now);
	$: showing = open ?? current?.ref ?? late[0]?.ref ?? slots[0]?.ref ?? null;
	$: slot = slots.find((s) => s.ref === showing);
	$: lesson = day?.lessons.find((l) => l.ref === showing);
	// a short block leaves room, so the next lesson is ready underneath
	$: ahead =
		slot && !lesson
			? day.lessons.find(
					(l) => !live.done.has(l.ref) && slots.some((s) => s.ref === l.ref && s.start > slot.start)
				)
			: null;
	$: floor = day?.floor.find((f) => f.ref === showing);
	$: left = slots.filter((s) => !isDone(s.ref)).length;
	$: recall = (day?.recall ?? [])
		.map((r) => ({ ...r, qa: question(ctx.contents[r.key]) }))
		.filter((r) => r.qa);

	/** Blocks, calendar events and the free time between them, in order. */
	function agenda(day, ctx, now) {
		const fixed = new Set(day.slots.filter((s) => s.fixed).map((s) => s.start));
		const list = [
			...day.slots.map((s) => ({ ...s, kind: 'block' })),
			...ctx.events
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
			if (!marked && new Date(x.end) > now && new Date(x.start) > now) {
				if (out.length) out.push({ kind: 'now', ref: 'now' });
				marked = true;
			} else if (new Date(x.end) > now) marked = true;
			const gap = end ? Math.round((new Date(x.start) - end) / 6e4) : 0;
			if (gap >= 30) out.push({ kind: 'free', ref: `free${x.ref}`, gap });
			out.push(x);
			end = end && end > new Date(x.end) ? end : new Date(x.end);
		}
		return out;
	}
	function question(content) {
		if (!content) return null;
		const l = toLesson({ node_key: 'x', title: '', content });
		const all = [...l.check, ...l.problems, ...l.extra].filter((q) => q.a);
		return all.length ? all[Number(day.date.slice(-2)) % all.length] : null;
	}
	function show(ref) {
		open = ref;
		phone = false;
		if (window.innerWidth <= 900)
			setTimeout(() => panelEl?.scrollIntoView({ block: 'start', behavior: 'smooth' }), 0);
	}
	const hourNow = () => zoned(new Date(), ctx.timeZone).hour;
	const move = (only = null) =>
		act(async () => {
			const done = new Set([...live.done, ...(picksDone ? ['picks'] : [])]);
			const next = refit(day, ctx, done, { hour: hourNow(), only });
			await shield.savePlan(next);
			if (only) {
				const s = next.slots.find((x) => x.ref === only);
				addToast(
					s ? `Moved to ${time(s.start)}` : 'No room left today, so it has no time now',
					'success'
				);
			}
		});
	const finish = (ref, on) =>
		act(async () => {
			await shield.setDone(ref, on);
			if (on && open === ref) open = null;
		});
</script>

{#if status === 'loading'}
	<section class="cal wait"><p>Finding room in your day…</p></section>
{:else if status === 'error'}
	<section class="cal wait">
		<p>Couldn't plan today: {error}</p>
		<button type="button" class="pill" on:click={() => shield.load()}>Try again</button>
	</section>
{:else if day}
	<section class="cal" aria-label="Today's schedule">
		<header>
			<div>
				<h2>
					{#if current}{new Date(current.start) <= now ? 'Now' : time(current.start)}: <RichText
							text={items[current.ref]?.title ?? current.title}
						/>{:else if left}Your last block has passed{:else}Everything is done{/if}
				</h2>
				<p class="why">
					<RichText text={day.headline} />{#if day.slotsNote}{' '}{day.slotsNote}{/if}
				</p>
			</div>
			<button type="button" class="pill" aria-expanded={phone} on:click={() => (phone = !phone)}
				><Smartphone size={15} /> Put it on your phone</button
			>
		</header>
		{#if phone}<PhoneFeed ready={ctx.setUp} />{/if}
		{#if late.length}
			<div class="late">
				<span
					>{late.length === 1 ? 'One block has' : `${late.length} blocks have`} passed unfinished.</span
				>
				<button type="button" class="pill" on:click={() => move()}
					>Fit what's left into the rest of today</button
				>
			</div>
		{/if}

		<div class="cols">
			<div class="rail">
				<ol>
					{#each rows as r (r.ref)}
						{#if r.kind === 'free'}
							<li class="free">{fmtMinutes(r.gap)} free</li>
						{:else if r.kind === 'now'}
							<li class="now"><span>{time(now)}</span></li>
						{:else if r.kind === 'event'}
							<li class="event" class:past={new Date(r.end) <= now}>
								<time>{time(r.start)}</time>
								<div class="box">
									<strong><RichText text={r.title} /></strong><span>until {time(r.end)}</span>
								</div>
							</li>
						{:else}
							{@const mins = Math.round((new Date(r.end) - new Date(r.start)) / 6e4)}
							<li class="block" class:sel={showing === r.ref} class:done={isDone(r.ref)}>
								<time>{time(r.start)}</time>
								<div class="box" style="min-height: {Math.min(150, Math.max(46, mins * 1.1))}px">
									{#if r.ref !== 'picks'}<Tick
											on={live.done.has(r.ref)}
											locked={isLocked(live, r.ref)}
											label={r.title}
											on:toggle={(e) => finish(r.ref, e.detail)}
										/>{/if}
									<button type="button" class="t" on:click={() => show(r.ref)}>
										<strong><RichText text={r.title} /></strong>
										<span
											>{live.auto[r.ref]
												? `Done, ${live.auto[r.ref]}`
												: `${mins} min${r.fixed ? ', from your calendar' : ''}`}</span
										>
									</button>
								</div>
							</li>
						{/if}
					{/each}
				</ol>
				{#if day.noSlot?.length}
					<h3>No time left for</h3>
					{#each day.noSlot as ref (ref)}
						<div class="row">
							{#if ref !== 'picks'}<Tick
									on={live.done.has(ref)}
									locked={isLocked(live, ref)}
									label={items[ref]?.title ?? ref}
									on:toggle={(e) => finish(ref, e.detail)}
								/>{/if}
							<button type="button" class="t" on:click={() => show(ref)}
								><strong><RichText text={items[ref]?.title ?? ref} /></strong><span
									>{items[ref]?.minutes} min, still here if you find a moment</span
								></button
							>
						</div>
					{/each}
				{/if}
				{#if day.held.length}
					<h3>Not on today's calendar</h3>
					<Held
						held={day.held}
						dropped={live.dropped}
						on:drop={(e) => act(() => shield.drop(e.detail.ref, e.detail.on))}
					/>
				{/if}
			</div>

			<article bind:this={panelEl}>
				{#if showing}
					<div class="ptop">
						<div>
							<small
								>{#if slot}{time(slot.start)} to {time(slot.end)}{:else}No time yet{/if}{#if lesson}{' · '}<RichText
										text={`${lesson.course} · ${lesson.topic}`}
									/>{/if}</small
							>
							<h3><RichText text={items[showing]?.title ?? ''} /></h3>
						</div>
						{#if slot && !slot.fixed && !isDone(showing)}<button
								type="button"
								class="quiet"
								on:click={() => move(showing)}>Move later</button
							>{/if}
					</div>
				{/if}
				{#if lesson}
					{#key lesson.key}<Lesson
							lesson={toLesson(
								{
									node_key: lesson.key,
									course: lesson.course,
									title: lesson.title,
									content: ctx.contents[lesson.key] ?? {}
								},
								lesson.topic
							)}
						/>{/key}
				{:else if floor}
					<FloorDetail item={floor} contents={ctx.contents} />
				{:else if showing === 'picks'}
					<p class="why">Pick {day.picks.n} of these. {fmtMinutes(day.picks.minutes)} to spend.</p>
					{#each day.picks.options as o (o.ref)}
						{@const on = live.picked.includes(o.ref)}
						{@const can = canPick(day, live.picked, o.ref)}
						<div class="row">
							{#if on}<Tick
									on={live.done.has(o.ref)}
									locked={isLocked(live, o.ref)}
									label={o.title}
									on:toggle={(e) => act(() => shield.setDone(o.ref, e.detail))}
								/>{/if}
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
								disabled={!can.ok}
								on:click={() => act(() => shield.pick(o.ref, !on))}>{on ? 'Picked' : 'Pick'}</button
							>
						</div>
					{/each}
				{/if}
				{#if showing && showing !== 'picks' && !isLocked(live, showing)}<button
						type="button"
						class="pill main"
						on:click={() => finish(showing, !live.done.has(showing))}
						>{live.done.has(showing) ? 'Mark not done' : 'Done'}</button
					>{/if}
				{#if ahead}
					<div class="ahead">
						<small>Next lesson, at {time(slots.find((s) => s.ref === ahead.ref).start)}</small>
						<h3><RichText text={ahead.title} /></h3>
						{#key ahead.key}<Lesson
								lesson={toLesson(
									{
										node_key: ahead.key,
										course: ahead.course,
										title: ahead.title,
										content: ctx.contents[ahead.key] ?? {}
									},
									ahead.topic
								)}
							/>{/key}
					</div>
				{/if}
				{#each lesson ? recall : [] as r (r.key)}
					<p class="look">
						<RichText
							text={`Look back: ${r.title}, ${r.days === 1 ? 'yesterday' : `${r.days} days ago`}`}
						/>
					</p>
					<QA q={r.qa.q} a={r.qa.a} />
				{/each}
			</article>
		</div>
		{#if !saved}<p class="look">
				Changes last for this tab only until supabase-shield.sql is run.
			</p>{/if}
	</section>
{/if}

<style>
	.cal {
		background: var(--surface);
		border: 1px solid var(--border);
		border-radius: 20px;
		padding: 24px 28px;
	}
	.wait {
		min-height: 200px;
		display: grid;
		place-items: center;
		color: var(--text-muted);
	}
	header {
		display: flex;
		justify-content: space-between;
		align-items: flex-start;
		gap: 24px;
	}
	h2 {
		margin: 0;
		font-size: 1.6rem;
		letter-spacing: -0.02em;
		overflow-wrap: anywhere;
	}
	.why {
		margin: 4px 0 0;
		font-size: 0.84rem;
		color: var(--text-muted);
	}
	.late {
		display: flex;
		align-items: center;
		justify-content: space-between;
		gap: 16px;
		margin-top: 18px;
		padding: 12px 16px;
		border-radius: 12px;
		background: var(--nav-active-bg);
		font-size: 0.88rem;
	}
	.cols {
		display: grid;
		grid-template-columns: minmax(300px, 0.8fr) minmax(0, 1.5fr);
		gap: 40px;
		margin-top: 22px;
	}
	ol {
		list-style: none;
		margin: 0;
		padding: 0;
	}
	li {
		display: grid;
		grid-template-columns: 72px 1fr;
		margin-bottom: 6px;
	}
	time {
		padding-top: 12px;
		font-size: 0.78rem;
		font-variant-numeric: tabular-nums;
		color: var(--text-muted);
	}
	.box {
		display: flex;
		align-items: flex-start;
		gap: 10px;
		min-width: 0;
		padding: 9px 12px;
		border-radius: 10px;
	}
	.block .box {
		background: var(--nav-active-bg);
	}
	.block.sel .box {
		box-shadow: inset 0 0 0 1.5px var(--color-primary);
	}
	.block.done .box {
		background: none;
		box-shadow: inset 0 0 0 1px var(--border);
	}
	.event .box {
		flex-direction: column;
		gap: 0;
		border: 1px dashed var(--border-strong);
	}
	.event strong {
		font-size: 0.88rem;
		font-weight: 600;
	}
	.event span,
	.t span {
		display: block;
		font-size: 0.78rem;
		color: var(--text-muted);
	}
	.past {
		opacity: 0.55;
	}
	.free {
		display: block;
		padding: 4px 0 8px 84px;
		font-size: 0.76rem;
		color: var(--text-muted);
	}
	.now {
		display: flex;
		align-items: center;
		gap: 10px;
		font-size: 0.76rem;
		font-weight: 600;
		color: var(--color-primary);
	}
	.now::after {
		content: '';
		flex: 1;
		height: 1.5px;
		background: var(--color-primary);
	}
	.t {
		flex: 1;
		min-width: 0;
		padding: 2px 0;
		border: 0;
		background: none;
		text-align: left;
		font: inherit;
		color: var(--text-primary);
	}
	button.t {
		align-self: stretch;
		display: flex;
		flex-direction: column;
		justify-content: flex-start;
		cursor: pointer;
	}
	.t strong {
		display: block;
		font-size: 0.9rem;
		overflow-wrap: anywhere;
	}
	.done strong {
		color: var(--text-muted);
	}
	h3 {
		margin: 24px 0 6px;
		font-size: 0.95rem;
	}
	.row {
		display: flex;
		align-items: center;
		gap: 12px;
		padding: 11px 0;
		border-top: 1px solid var(--border);
	}
	article {
		min-width: 0;
		padding-left: 40px;
		border-left: 1px solid var(--border);
		scroll-margin: 16px;
	}
	.ptop {
		display: flex;
		justify-content: space-between;
		align-items: flex-start;
		gap: 16px;
		margin-bottom: 14px;
	}
	.ptop small {
		font-size: 0.8rem;
		color: var(--text-muted);
	}
	.ptop h3 {
		margin: 2px 0 0;
		font-size: 1.4rem;
		letter-spacing: -0.02em;
	}
	.pill,
	.pick {
		display: inline-flex;
		align-items: center;
		gap: 8px;
		flex: none;
		border: 0;
		border-radius: 999px;
		padding: 10px 18px;
		font: inherit;
		font-size: 0.86rem;
		font-weight: 600;
		background: var(--nav-active-bg);
		color: var(--nav-active-text);
		cursor: pointer;
	}
	.late .pill,
	.main {
		background: var(--color-primary);
		color: var(--on-primary);
	}
	.main {
		margin-top: 16px;
	}
	.pick {
		padding: 7px 15px;
		font-size: 0.8rem;
		background: none;
		border: 1px solid var(--border-strong);
		color: var(--text-primary);
	}
	.pick.on {
		background: var(--nav-active-bg);
		border-color: transparent;
		color: var(--nav-active-text);
	}
	.pick:disabled {
		opacity: 0.4;
		cursor: default;
	}
	.quiet {
		flex: none;
		border: 0;
		background: none;
		padding: 8px;
		font: inherit;
		font-size: 0.82rem;
		color: var(--text-secondary);
		text-decoration: underline;
		text-underline-offset: 3px;
		cursor: pointer;
	}
	.ahead {
		margin-top: 28px;
		padding-top: 20px;
		border-top: 1px solid var(--border);
	}
	.ahead small {
		font-size: 0.8rem;
		color: var(--text-muted);
	}
	.ahead h3 {
		margin: 2px 0 14px;
		font-size: 1.15rem;
	}
	.look {
		margin: 18px 0 0;
		font-size: 0.82rem;
		color: var(--text-muted);
	}
	@media (max-width: 900px) {
		.ahead {
			display: none;
		}
		.cols {
			grid-template-columns: minmax(0, 1fr);
			gap: 26px;
		}
		article {
			padding: 22px 0 0;
			border-left: 0;
			border-top: 1px solid var(--border-strong);
		}
	}
	@media (max-width: 768px) {
		.cal {
			padding: 18px 16px;
		}
		header,
		.late {
			flex-direction: column;
			align-items: flex-start;
			gap: 14px;
		}
		h2 {
			font-size: 1.35rem;
		}
		li {
			grid-template-columns: 62px 1fr;
		}
		.free {
			padding-left: 74px;
		}
	}
</style>
