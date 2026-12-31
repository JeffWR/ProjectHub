<script>
	// Option 1, the morning edition. The day is printed once, like a paper: the lead lesson in
	// full, the next ones below it, the floor and today's picks in the margin, and an end.
	// Back issues are kept, so a missed day can be read without piling onto today.
	import { onMount } from 'svelte';
	import { ChevronLeft, ChevronRight, ChevronDown } from 'lucide-svelte';
	import RichText from '$lib/math/RichText.svelte';
	import { addToast } from '$lib/stores/toast';
	import {
		createShield,
		canPick,
		isLocked,
		toLesson,
		fmtMinutes,
		weekday,
		monthDay
	} from '$lib/shield';
	import { pastDays, notesFor } from '$lib/shield/archive.js';
	import Lesson from './Lesson.svelte';
	import FloorDetail from './FloorDetail.svelte';
	import QA from './QA.svelte';
	import Tick from './Tick.svelte';
	import Held from './Held.svelte';

	export let userId;
	const shield = createShield(userId);
	let past = [];
	let issue = -1; // -1 = today, else an index into past
	let backNotes = {};
	let openLesson = null; // ref; null = the first one not done
	let openFloor = null;
	let showHeld = false;

	onMount(async () => {
		await shield.load().catch((e) => addToast(e.message, 'error'));
		if ($shield.day) past = await pastDays($shield.day.date).catch(() => []);
	});

	const act = async (p) => {
		try {
			await p;
		} catch (e) {
			addToast(e.message, 'error');
		}
	};
	async function turn(n) {
		issue += n;
		openLesson = openFloor = null;
		if (issue >= 0) backNotes = await notesFor(past[issue].plan).catch(() => ({}));
	}

	$: ({ status, error, live, ctx, saved } = $shield);
	$: back = issue >= 0;
	$: day = back ? past[issue]?.plan : $shield.day;
	$: notes = back ? backNotes : (ctx?.contents ?? {});
	$: marks = ctx?.marks ?? [];
	// in a back issue a lesson counts as done whenever it was finished
	$: isDone = (ref) =>
		back ? marks.some((m) => m.ref === ref && m.mark === 'done') : live.done.has(ref);
	$: lessons = (day?.lessons ?? []).map((l) => ({
		...l,
		full: toLesson(
			{ node_key: l.key, course: l.course, title: l.title, content: notes[l.key] ?? {} },
			l.topic
		)
	}));
	$: reading = openLesson ?? lessons.find((l) => !isDone(l.ref))?.ref ?? null;
	$: recall = (day?.recall ?? [])
		.map((r) => ({ ...r, qa: pickQuestion(notes[r.key], day.date) }))
		.filter((r) => r.qa);

	/** One question per look back, a different one each time. */
	function pickQuestion(content, date) {
		if (!content) return null;
		const l = toLesson({ node_key: 'x', title: '', content });
		const all = [...l.check, ...l.problems, ...l.extra].filter((q) => q.a);
		return all.length ? all[Number(date.slice(-2)) % all.length] : null;
	}
	async function finish(l, on) {
		await act(shield.setDone(l.ref, on));
		openLesson = null;
	}
</script>

{#if status === 'loading'}
	<section class="edition loading"><p>Printing today's edition…</p></section>
{:else if status === 'error'}
	<section class="edition loading">
		<p>Today's edition didn't print: {error}</p>
		<button type="button" class="pill" on:click={() => shield.load()}>Try again</button>
	</section>
{:else if day}
	<section class="edition" aria-label="Morning edition">
		<header>
			<div>
				<h2>
					{back ? `Back issue: ${weekday(day.date)}, ${monthDay(day.date)}` : 'Morning edition'}
				</h2>
				<p class="head"><RichText text={day.headline} /></p>
				<p class="why">
					{#each day.signals as s, i (s.kind)}{i ? ' · ' : ''}<RichText text={s.text} />{s.minutes
							? ` (${s.minutes} min)`
							: ''}{/each}
				</p>
			</div>
			<div class="turn">
				{#if past.length}
					<button
						type="button"
						aria-label="Older issue"
						disabled={issue >= past.length - 1}
						on:click={() => turn(1)}><ChevronLeft size={18} /></button
					>
					{#if back}<button type="button" class="now" on:click={() => turn(-issue - 1)}
							>Today</button
						>{/if}
					<button type="button" aria-label="Newer issue" disabled={!back} on:click={() => turn(-1)}
						><ChevronRight size={18} /></button
					>
				{/if}
				{#if !back}<span class="count">{live.finished} of {live.total} done</span>{/if}
			</div>
		</header>

		<div class="sheet">
			<main>
				{#each lessons as l, i (l.ref)}
					<article class:open={reading === l.ref} class:done={isDone(l.ref)}>
						<div class="top">
							<Tick on={isDone(l.ref)} label={l.title} on:toggle={(e) => finish(l, e.detail)} />
							<button
								type="button"
								class="title"
								aria-expanded={reading === l.ref}
								on:click={() => (openLesson = reading === l.ref ? 'none' : l.ref)}
							>
								<small><RichText text={`${l.course} · ${l.topic}`} /></small>
								<strong class:lead={i === 0}><RichText text={l.title} /></strong>
								<span><RichText text={`${l.minutes} min · ${l.why}`} /></span>
							</button>
							<ChevronDown size={18} />
						</div>
						{#if reading === l.ref}
							<div class="body">
								<Lesson lesson={l.full} columns />
								<button type="button" class="pill main" on:click={() => finish(l, !isDone(l.ref))}
									>{isDone(l.ref) ? 'Mark not done' : 'Done with this lesson'}</button
								>
							</div>
						{/if}
					</article>
				{/each}
				{#if !lessons.length}<p class="end">
						Every lesson with notes is done. Look-backs keep coming.
					</p>{/if}
				<p class="end">
					{#if !back && live.allDone}That's the whole edition. The rest of the day is yours.{:else}End
						of the edition. Nothing else is coming today.{/if}
				</p>
			</main>

			<aside>
				{#if !back}
					<h3>Every day</h3>
					{#each day.floor as f (f.ref)}
						<div class="row" class:done={isDone(f.ref)}>
							<Tick
								on={isDone(f.ref)}
								locked={isLocked(live, f.ref)}
								label={f.title}
								on:toggle={(e) => act(shield.setDone(f.ref, e.detail))}
							/>
							<button
								type="button"
								class="title"
								aria-expanded={openFloor === f.ref}
								on:click={() => (openFloor = openFloor === f.ref ? null : f.ref)}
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
						{#if openFloor === f.ref}<div class="fold">
								<FloorDetail item={f} contents={notes} />
							</div>{/if}
					{/each}

					{#if day.picks.n}
						<h3>
							Pick {day.picks.n} of these <small>{fmtMinutes(day.picks.minutes)} of room</small>
						</h3>
						{#each day.picks.options as o (o.ref)}
							{@const on = live.picked.includes(o.ref)}
							{@const can = canPick(day, live.picked, o.ref)}
							<div class="row" class:done={isDone(o.ref)} class:off={!on && !can.ok}>
								{#if on}<Tick
										on={isDone(o.ref)}
										locked={isLocked(live, o.ref)}
										label={o.title}
										on:toggle={(e) => act(shield.setDone(o.ref, e.detail))}
									/>{/if}
								<div class="title">
									<strong><RichText text={o.title} /></strong>
									<span
										><RichText
											text={!on && !can.ok
												? can.why
												: [`${o.minutes} min`, o.area, o.why].filter(Boolean).join(' · ')}
										/></span
									>
								</div>
								<button
									type="button"
									class="pick"
									class:on
									aria-pressed={on}
									disabled={!on && !can.ok}
									on:click={() => act(shield.pick(o.ref, !on))}>{on ? 'Picked' : 'Pick'}</button
								>
							</div>
						{/each}
					{/if}

					{#if recall.length}
						<h3>Look back</h3>
						{#each recall as r (r.key)}
							<p class="look">
								<RichText
									text={`${r.title}, ${r.days === 1 ? 'yesterday' : `${r.days} days ago`}`}
								/>
							</p>
							<QA q={r.qa.q} a={r.qa.a} />
						{/each}
					{/if}
				{/if}

				{#if day.held.length}
					<button
						type="button"
						class="heldhead"
						aria-expanded={showHeld}
						on:click={() => (showHeld = !showHeld)}
					>
						{back ? 'Was held' : 'Held for later'} <small>{day.held.length}</small><ChevronDown
							size={16}
						/>
					</button>
					{#if showHeld}
						{#if back}<ul class="was">
								{#each day.held as h (h.ref)}<li><RichText text={h.title} /></li>{/each}
							</ul>
						{:else}<Held
								held={day.held}
								dropped={live.dropped}
								on:drop={(e) => act(shield.drop(e.detail.ref, e.detail.on))}
							/>{/if}
					{/if}
				{/if}
				{#if !saved}<p class="note">
						Ticks last for this tab only until supabase-shield.sql is run.
					</p>{/if}
			</aside>
		</div>
	</section>
{/if}

<style>
	.edition {
		background: var(--surface);
		border: 1px solid var(--border);
		border-radius: 20px;
		padding: 24px 28px 20px;
	}
	.loading {
		min-height: 200px;
		display: grid;
		place-items: center;
		color: var(--text-muted);
	}
	header {
		display: flex;
		justify-content: space-between;
		gap: 24px;
		padding-bottom: 18px;
		border-bottom: 1px solid var(--border-strong);
	}
	h2 {
		margin: 0;
		font-size: 1.7rem;
		letter-spacing: -0.02em;
	}
	.head {
		margin: 6px 0 0;
		font-size: 1rem;
	}
	.why {
		margin: 4px 0 0;
		font-size: 0.82rem;
		color: var(--text-muted);
	}
	.turn {
		display: flex;
		align-items: center;
		align-self: flex-start;
		gap: 6px;
	}
	.turn button {
		min-width: 34px;
		height: 34px;
		display: grid;
		place-items: center;
		border-radius: 999px;
		border: 1px solid var(--border);
		background: none;
		color: var(--text-secondary);
		cursor: pointer;
	}
	.turn .now {
		padding: 0 12px;
		font-size: 0.8rem;
	}
	.turn button:disabled {
		opacity: 0.35;
		cursor: default;
	}
	.count {
		margin-left: 8px;
		font-size: 0.85rem;
		color: var(--text-secondary);
		white-space: nowrap;
	}
	.sheet {
		display: grid;
		grid-template-columns: minmax(0, 1fr) 340px;
		gap: 36px;
		margin-top: 8px;
	}
	main {
		min-width: 0;
	}
	article {
		border-bottom: 1px solid var(--border);
	}
	.top {
		display: flex;
		align-items: center;
		gap: 14px;
		padding: 16px 0;
		color: var(--text-muted);
	}
	.title {
		flex: 1;
		min-width: 0;
		text-align: left;
		border: 0;
		background: none;
		padding: 0;
		font: inherit;
		color: var(--text-primary);
	}
	button.title {
		cursor: pointer;
	}
	.title small {
		display: block;
		font-size: 0.78rem;
		color: var(--text-muted);
	}
	.title strong {
		display: block;
		font-size: 1.1rem;
		line-height: 1.3;
	}
	.open .title strong.lead {
		font-size: 1.6rem;
		letter-spacing: -0.02em;
	}
	.title span {
		font-size: 0.8rem;
		color: var(--text-muted);
	}
	.open .top > :global(svg) {
		transform: rotate(180deg);
	}
	article.done:not(.open) .title strong,
	.row.done .title strong {
		color: var(--text-muted);
	}
	.body {
		padding: 4px 0 24px;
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
		background: var(--color-primary);
		color: var(--on-primary);
		margin-top: 8px;
	}
	.end {
		margin: 18px 0 4px;
		font-size: 0.88rem;
		color: var(--text-muted);
	}
	aside {
		min-width: 0;
		padding-top: 14px;
	}
	h3 {
		margin: 22px 0 4px;
		font-size: 0.95rem;
	}
	aside > h3:first-child {
		margin-top: 0;
	}
	h3 small,
	.heldhead small {
		font-weight: 400;
		color: var(--text-muted);
		margin-left: 4px;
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
	.row .title strong {
		font-size: 0.9rem;
	}
	.off {
		opacity: 0.55;
	}
	.fold {
		padding: 0 0 14px 38px;
	}
	.pick {
		border: 1px solid var(--border-strong);
		background: none;
		border-radius: 999px;
		padding: 6px 13px;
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
	.pick:disabled {
		cursor: default;
	}
	.look {
		margin: 8px 0 -8px;
		font-size: 0.82rem;
		color: var(--text-muted);
	}
	.heldhead {
		display: flex;
		align-items: center;
		gap: 6px;
		width: 100%;
		margin-top: 22px;
		padding: 0 0 8px;
		border: 0;
		background: none;
		font: inherit;
		font-size: 0.95rem;
		font-weight: 700;
		color: var(--text-primary);
		cursor: pointer;
	}
	.was {
		margin: 0;
		padding-left: 18px;
		font-size: 0.85rem;
		color: var(--text-muted);
	}
	.note {
		margin: 18px 0 0;
		font-size: 0.78rem;
		color: var(--text-muted);
	}
	@media (max-width: 1100px) {
		.sheet {
			grid-template-columns: minmax(0, 1fr) 290px;
			gap: 26px;
		}
	}
	@media (max-width: 768px) {
		.edition {
			padding: 18px 16px;
		}
		header {
			flex-direction: column;
			gap: 12px;
		}
		.sheet {
			grid-template-columns: 1fr;
			gap: 8px;
		}
		aside {
			order: -1;
		}
	}
</style>
