<script>
	// Option 3, the day budget. One bar shows the whole day in minutes: what sleep and training
	// took, what the floor costs, the lessons, and what is left to spend. Every ask has a price
	// and Jeff trades: add one, put a lesson back, or change the size of the day.
	import { onMount } from 'svelte';
	import { ChevronDown } from 'lucide-svelte';
	import RichText from '$lib/math/RichText.svelte';
	import Segmented from '$lib/components/ui/Segmented.svelte';
	import { addToast } from '$lib/stores/toast';
	import { createShield, isLocked, toLesson, fmtMinutes } from '$lib/shield';
	import { budget, tradeFor, backRef, sizeRef, SIZES } from '$lib/shield/budget.js';
	import Lesson from './Lesson.svelte';
	import FloorDetail from './FloorDetail.svelte';
	import QA from './QA.svelte';
	import Tick from './Tick.svelte';

	export let userId;
	const shield = createShield(userId);
	let open = null; // ref shown underneath; null = first unfinished lesson
	let panelEl;

	onMount(() => shield.load().catch((e) => addToast(e.message, 'error')));
	const act = async (...ps) => {
		try {
			for (const p of ps) await p();
		} catch (e) {
			addToast(e.message, 'error');
		}
	};

	$: ({ status, error, day, live, ctx, saved } = $shield);
	$: b = day ? budget(day, ctx.marks) : null;
	$: kept = b ? b.lessons.filter((l) => !l.back) : [];
	$: showing =
		open === 'none' ? null : (open ?? kept.find((l) => !live.done.has(l.ref))?.ref ?? null);
	$: lessonOpen = b?.lessons.find((l) => l.ref === showing);
	$: floorOpen = b && day.floor.find((f) => f.ref === showing);
	$: mine = b ? [...b.floor, ...kept, ...b.asks.filter((a) => a.on)] : [];
	$: finished = mine.filter((x) => live.done.has(x.ref)).length;
	$: recall = (day?.recall ?? [])
		.map((r) => ({ ...r, qa: question(ctx.contents[r.key]) }))
		.filter((r) => r.qa);

	function question(content) {
		if (!content) return null;
		const l = toLesson({ node_key: 'x', title: '', content });
		const all = [...l.check, ...l.problems, ...l.extra].filter((q) => q.a);
		return all.length ? all[Number(day.date.slice(-2)) % all.length] : null;
	}
	function setSize(v) {
		act(
			...SIZES.filter((s) => s.value !== 'shield' && s.value !== v && s.value === b.size).map(
				(s) => () => shield.mark(sizeRef(s.value), 'picked', false)
			),
			...(v === 'shield' ? [] : [() => shield.mark(sizeRef(v), 'picked', true)])
		);
	}
	const add = (a) => act(() => shield.mark(a.ref, 'picked', !a.on));
	const swap = (a, l) =>
		act(
			() => shield.mark(backRef(l.ref), 'picked', true),
			() => shield.mark(a.ref, 'picked', true)
		);
	const putBack = (l) => act(() => shield.mark(backRef(l.ref), 'picked', !l.back));
	function show(ref) {
		open = showing === ref ? 'none' : ref;
		if (open !== 'none')
			setTimeout(() => panelEl?.scrollIntoView({ block: 'nearest', behavior: 'smooth' }), 0);
	}
	const signed = (s) => (s.minutes ? `${s.text}, ${s.minutes} min` : s.text);
</script>

{#if status === 'loading'}
	<section class="budget wait"><p>Counting today's minutes…</p></section>
{:else if status === 'error'}
	<section class="budget wait">
		<p>Couldn't work out today: {error}</p>
		<button type="button" class="pill" on:click={() => shield.load()}>Try again</button>
	</section>
{:else if day}
	<section class="budget" aria-label="Today's budget">
		<header>
			<div>
				<h2>
					{fmtMinutes(b.room)} today{#if b.free > 0}, {fmtMinutes(b.free)} still free{:else if b.free < 0}<span
							class="over">, {fmtMinutes(-b.free)} over</span
						>{:else}, all spent{/if}
				</h2>
				<p class="why">
					Normally {fmtMinutes(day.base)}. {#each day.signals as s, i (s.kind)}{i
							? ' · '
							: ''}<RichText text={signed(s)} />{/each}
				</p>
			</div>
			<Segmented
				size="sm"
				label="Size of the day"
				value={b.size}
				options={SIZES}
				on:change={(e) => setSize(e.detail)}
			/>
		</header>

		<div class="gauge" role="img" aria-label="{fmtMinutes(b.used)} of {fmtMinutes(b.room)} planned">
			{#each b.segments as s (s.id)}
				<div
					class="seg {s.kind}"
					class:done={live.done.has(s.id)}
					style="flex: {s.minutes} 0 0"
					title="{s.label}, {s.minutes} min"
				>
					<span><RichText text={s.label} /></span><small>{s.minutes}</small>
				</div>
			{/each}
			{#if b.scale > Math.max(b.room, b.used)}<div
					class="seg lost"
					style="flex: {b.scale - Math.max(b.room, b.used)} 0 0"
					title="Taken by sleep, training or your calendar"
				>
					<span>Taken</span><small>{b.scale - Math.max(b.room, b.used)}</small>
				</div>{/if}
		</div>

		<div class="cols">
			<div>
				<h3>Every day <small>{finished} of {mine.length} done</small></h3>
				{#each day.floor as f (f.ref)}
					<div class="row" class:done={live.done.has(f.ref)} class:sel={showing === f.ref}>
						<Tick
							on={live.done.has(f.ref)}
							locked={isLocked(live, f.ref)}
							label={f.title}
							on:toggle={(e) => act(() => shield.setDone(f.ref, e.detail))}
						/>
						<button
							type="button"
							class="t"
							aria-expanded={showing === f.ref}
							on:click={() => show(f.ref)}
						>
							<strong><RichText text={f.title} /></strong>
							<span
								><RichText
									text={live.auto[f.ref]
										? `Done, ${live.auto[f.ref]}`
										: `${f.minutes} min · ${f.detail}`}
								/></span
							>
						</button>
					</div>
				{/each}
			</div>
			<div>
				<h3>Lessons</h3>
				{#each b.lessons as l (l.ref)}
					<div
						class="row"
						class:done={live.done.has(l.ref) || l.back}
						class:sel={showing === l.ref}
					>
						{#if !l.back}<Tick
								on={live.done.has(l.ref)}
								label={l.title}
								on:toggle={(e) => act(() => shield.setDone(l.ref, e.detail))}
							/>{/if}
						<button
							type="button"
							class="t"
							aria-expanded={showing === l.ref}
							disabled={l.back}
							on:click={() => show(l.ref)}
						>
							<strong><RichText text={l.title} /></strong>
							<span
								><RichText
									text={l.back
										? 'Put back. It is first in line tomorrow.'
										: `${l.minutes} min · ${l.course} · ${l.why}`}
								/></span
							>
						</button>
						{#if l.back || (kept.length > 1 && !live.done.has(l.ref))}<button
								type="button"
								class="quiet"
								on:click={() => putBack(l)}>{l.back ? 'Take' : 'Put back'}</button
							>{/if}
					</div>
				{:else}<p class="why">Every lesson with notes is done.</p>{/each}
			</div>
			<div>
				<h3>
					Spend the rest <small>{b.free > 0 ? `${fmtMinutes(b.free)} free` : 'nothing free'}</small>
				</h3>
				{#each b.asks as a (a.ref)}
					{@const trade = tradeFor(b, a)}
					<div class="row" class:done={live.done.has(a.ref) || a.dropped}>
						{#if a.on}<Tick
								on={live.done.has(a.ref)}
								locked={isLocked(live, a.ref)}
								label={a.title}
								on:toggle={(e) => act(() => shield.setDone(a.ref, e.detail))}
							/>{/if}
						<div class="t">
							<strong><RichText text={a.title} /></strong>
							<span
								><RichText
									text={a.dropped
										? 'Dropped by you'
										: [
												`${fmtMinutes(a.minutes)}`,
												a.short ? `${fmtMinutes(a.short)} short` : '',
												a.area,
												a.why
											]
												.filter(Boolean)
												.join(' · ')}
								/></span
							>
							{#if a.short && !a.dropped}
								{#if trade}<button type="button" class="link" on:click={() => swap(a, trade)}
										>Swap for <RichText text={trade.title} /></button
									>
								{:else}<span
										><RichText
											text={a.reason
												? `Held. ${a.reason.split('. ').at(-1)}`
												: 'Held for a day with more room.'}
										/></span
									>{/if}
								<button type="button" class="link" on:click={() => act(() => shield.drop(a.ref))}
									>Drop</button
								>
							{/if}
						</div>
						{#if a.dropped}<button
								type="button"
								class="quiet"
								on:click={() => act(() => shield.drop(a.ref, false))}>Undo</button
							>
						{:else if a.on || !a.short}<button
								type="button"
								class="pick"
								class:on={a.on}
								aria-pressed={a.on}
								on:click={() => add(a)}>{a.on ? 'Added' : 'Add'}</button
							>{/if}
					</div>
				{:else}<p class="why">No one is asking for time today.</p>{/each}
			</div>
		</div>

		{#if lessonOpen || floorOpen}
			<article bind:this={panelEl}>
				<button
					type="button"
					class="ptop"
					on:click={() => (open = 'none')}
					aria-label="Close {(lessonOpen ?? floorOpen).title}"
				>
					<span
						><small
							><RichText
								text={lessonOpen ? `${lessonOpen.course} · ${lessonOpen.topic}` : 'Every day'}
							/></small
						><strong><RichText text={(lessonOpen ?? floorOpen).title} /></strong></span
					>
					<ChevronDown size={18} />
				</button>
				{#if lessonOpen}
					<Lesson
						lesson={toLesson(
							{
								node_key: lessonOpen.key,
								course: lessonOpen.course,
								title: lessonOpen.title,
								content: ctx.contents[lessonOpen.key] ?? {}
							},
							lessonOpen.topic
						)}
						columns
					/>
					<button
						type="button"
						class="pill main"
						on:click={() =>
							act(
								() => shield.setDone(lessonOpen.ref, !live.done.has(lessonOpen.ref)),
								async () => (open = null)
							)}>{live.done.has(lessonOpen.ref) ? 'Mark not done' : 'Done with this lesson'}</button
					>
				{:else}<FloorDetail item={floorOpen} contents={ctx.contents} />{/if}
			</article>
		{/if}
		{#each recall as r (r.key)}
			<p class="look">
				<RichText
					text={`Look back, free of charge: ${r.title}, ${r.days === 1 ? 'yesterday' : `${r.days} days ago`}`}
				/>
			</p>
			<QA q={r.qa.q} a={r.qa.a} />
		{/each}
		{#if !saved}<p class="note">
				Choices last for this tab only until supabase-shield.sql is run.
			</p>{/if}
	</section>
{/if}

<style>
	.budget {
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
	}
	.over {
		color: var(--warning);
	}
	.why {
		margin: 4px 0 0;
		font-size: 0.84rem;
		color: var(--text-muted);
	}
	.gauge {
		display: flex;
		gap: 3px;
		height: 58px;
		margin: 20px 0 26px;
	}
	.seg {
		min-width: 0;
		display: flex;
		flex-direction: column;
		justify-content: center;
		padding: 0 10px;
		border-radius: 8px;
		overflow: hidden;
		transition: flex 0.35s ease;
		color: #0b0e12;
	}
	.seg span {
		font-size: 0.78rem;
		font-weight: 600;
		white-space: nowrap;
		overflow: hidden;
		text-overflow: ellipsis;
	}
	.seg small {
		font-size: 0.72rem;
		opacity: 0.75;
	}
	.floor {
		background: #c9ced8;
	}
	.lesson {
		background: #8db8ff;
	}
	.ask {
		background: #f3b56b;
	}
	.free {
		background: none;
		box-shadow: inset 0 0 0 1.5px var(--border-strong);
		color: var(--text-secondary);
	}
	.lost {
		background: repeating-linear-gradient(-45deg, var(--border) 0 4px, transparent 4px 9px);
		color: var(--text-muted);
	}
	.seg.done {
		opacity: 0.45;
	}
	.cols {
		display: grid;
		grid-template-columns: 1fr 1.1fr 1.1fr;
		gap: 36px;
	}
	.cols > div {
		min-width: 0;
	}
	h3 {
		margin: 0 0 4px;
		font-size: 0.95rem;
	}
	h3 small {
		margin-left: 4px;
		font-weight: 400;
		color: var(--text-muted);
	}
	.row {
		display: flex;
		align-items: center;
		gap: 12px;
		padding: 11px 0;
		border-top: 1px solid var(--border);
	}
	h3 + .row {
		border-top: 0;
	}
	.t {
		flex: 1;
		min-width: 0;
		text-align: left;
		border: 0;
		background: none;
		padding: 0;
		font: inherit;
		color: var(--text-primary);
	}
	button.t:not(:disabled) {
		cursor: pointer;
	}
	.t strong {
		display: block;
		font-size: 0.92rem;
	}
	.t span {
		display: block;
		font-size: 0.8rem;
		color: var(--text-muted);
	}
	.done .t strong {
		color: var(--text-muted);
	}
	.sel .t strong {
		text-decoration: underline;
		text-underline-offset: 4px;
		text-decoration-color: var(--color-primary);
	}
	.link,
	.quiet {
		border: 0;
		background: none;
		padding: 6px 12px 6px 0;
		font: inherit;
		font-size: 0.8rem;
		color: var(--text-secondary);
		cursor: pointer;
	}
	.link {
		text-decoration: underline;
		text-underline-offset: 3px;
	}
	.quiet {
		padding: 8px;
		color: var(--text-muted);
	}
	.link:hover,
	.quiet:hover {
		color: var(--text-primary);
	}
	.pick {
		border: 1px solid var(--border-strong);
		background: none;
		border-radius: 999px;
		padding: 7px 15px;
		font: inherit;
		font-size: 0.8rem;
		font-weight: 600;
		color: var(--text-primary);
		cursor: pointer;
	}
	.pick.on {
		background: var(--nav-active-bg);
		border-color: transparent;
		color: var(--nav-active-text);
	}
	article {
		margin-top: 24px;
		padding-top: 18px;
		border-top: 1px solid var(--border-strong);
		scroll-margin: 20px;
	}
	.ptop {
		display: flex;
		justify-content: space-between;
		align-items: center;
		width: 100%;
		margin-bottom: 14px;
		padding: 0;
		border: 0;
		background: none;
		text-align: left;
		font: inherit;
		color: var(--text-primary);
		cursor: pointer;
	}
	.ptop small {
		display: block;
		font-size: 0.8rem;
		color: var(--text-muted);
	}
	.ptop strong {
		font-size: 1.4rem;
		letter-spacing: -0.02em;
	}
	.ptop :global(svg) {
		transform: rotate(180deg);
		color: var(--text-muted);
	}
	.pill {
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
	.main {
		margin-top: 12px;
		background: var(--color-primary);
		color: var(--on-primary);
	}
	.look,
	.note {
		margin: 18px 0 0;
		font-size: 0.82rem;
		color: var(--text-muted);
	}
	@media (max-width: 1100px) {
		.cols {
			grid-template-columns: 1fr 1fr;
		}
	}
	@media (max-width: 768px) {
		.budget {
			padding: 18px 16px;
		}
		header {
			flex-direction: column;
			gap: 14px;
		}
		h2 {
			font-size: 1.35rem;
		}
		.cols {
			grid-template-columns: 1fr;
			gap: 24px;
		}
		/* standing up, so the names stay readable on a phone */
		.gauge {
			flex-direction: column;
			height: 270px;
		}
		.seg {
			flex-direction: row;
			align-items: center;
			justify-content: space-between;
			padding: 0 12px;
		}
	}
</style>
