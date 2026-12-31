<script>
	// Option 5, the level week. Seven days side by side, each filled to about the same share of
	// what it can hold. Today opens underneath with everything on it; any later day opens too,
	// so a lesson can be read, and finished, early.
	import { onMount } from 'svelte';
	import { Flag } from 'lucide-svelte';
	import RichText from '$lib/math/RichText.svelte';
	import { addToast } from '$lib/stores/toast';
	import {
		createShield,
		isLocked,
		toLesson,
		fmtMinutes,
		canPick,
		weekday,
		monthDay
	} from '$lib/shield';
	import { paceText } from '$lib/shield/week.js';
	import Lesson from './Lesson.svelte';
	import FloorDetail from './FloorDetail.svelte';
	import Held from './Held.svelte';
	import QA from './QA.svelte';
	import Tick from './Tick.svelte';

	export let userId;
	const shield = createShield(userId);
	let picked = null; // the day shown underneath, null = today
	let open = null; // what is open on the right, null = the first thing left
	let panelEl;

	onMount(() => shield.load().catch((e) => addToast(e.message, 'error')));
	const act = async (fn) => {
		try {
			await fn();
		} catch (e) {
			addToast(e.message, 'error');
		}
	};

	$: ({ status, error, day, live, ctx, saved } = $shield);
	$: week = day?.week ?? [];
	$: shown = week.find((d) => d.date === picked) ?? week[0];
	$: isToday = shown === week[0];
	$: top = Math.max(1, ...week.map((d) => Math.max(d.base, d.load)));
	$: total = week.reduce((s, d) => s + d.lessons.length, 0);
	$: counts = week.map((d) => d.lessons.length);
	$: items = !shown
		? []
		: isToday
			? [...day.lessons.slice(0, 1), ...day.floor, ...day.lessons.slice(1)]
			: shown.lessons;
	$: showing = open ?? items.find((x) => !live.done.has(x.ref))?.ref ?? items[0]?.ref ?? null;
	$: item = items.find((x) => x.ref === showing);
	$: finished = items.filter((x) => live.done.has(x.ref)).length;
	$: recall = (day?.recall ?? [])
		.map((r) => ({ ...r, qa: question(ctx.contents[r.key]) }))
		.filter((r) => r.qa);

	function question(content) {
		if (!content) return null;
		const l = toLesson({ node_key: 'x', title: '', content });
		const all = [...l.check, ...l.problems, ...l.extra].filter((q) => q.a);
		return all.length ? all[Number(day.date.slice(-2)) % all.length] : null;
	}
	/** What fills a day's column, bottom to top. */
	const fill = (d, floor) => {
		const lessons = d.lessons.reduce((s, l) => s + l.minutes, 0);
		const booked = d.booked.reduce((s, b) => s + b.minutes, 0);
		return [
			{ kind: 'taken', minutes: Math.max(0, d.base - d.room) },
			{ kind: 'floor', minutes: floor },
			{ kind: 'lesson', minutes: lessons },
			{ kind: 'booked', minutes: booked },
			{ kind: 'free', minutes: Math.max(0, d.room - d.load) }
		].filter((x) => x.minutes);
	};
	const floorOf = (d) =>
		d.load -
		d.lessons.reduce((s, l) => s + l.minutes, 0) -
		d.booked.reduce((s, b) => s + b.minutes, 0);
	const say = (d) =>
		[
			`${weekday(d.date)}, ${d.lessons.length} lesson${d.lessons.length === 1 ? '' : 's'}`,
			`${fmtMinutes(d.load)} of ${fmtMinutes(d.room)}`,
			...d.training.map((t) => `${t.title} ${fmtMinutes(t.minutes)}`),
			...d.flags
		].join(', ');
	function pickDay(d) {
		picked = d.date;
		open = null;
	}
	function show(ref) {
		open = ref;
		if (window.innerWidth <= 900)
			setTimeout(() => panelEl?.scrollIntoView({ block: 'start', behavior: 'smooth' }), 0);
	}
	const finish = (ref, on) =>
		act(async () => {
			await shield.setDone(ref, on);
			if (on && open === ref) open = null;
		});
</script>

{#if status === 'loading'}
	<section class="week wait"><p>Levelling your week…</p></section>
{:else if status === 'error'}
	<section class="week wait">
		<p>Couldn't plan the week: {error}</p>
		<button type="button" class="pill" on:click={() => shield.load()}>Try again</button>
	</section>
{:else if day}
	<section class="week" aria-label="This week">
		<header>
			<h2>
				{total
					? `${total} lessons over seven days, ${Math.min(...counts)} to ${Math.max(...counts)} a day`
					: 'Every lesson is done. The floor and your picks remain'}
			</h2>
			{#each day.pace as p (p.course)}<p class="why" class:late={p.late}>
					<RichText text={paceText(p)} />
				</p>{/each}
		</header>

		<div class="days">
			{#each week as d, i (d.date)}
				<button
					type="button"
					class="day"
					class:on={d === shown}
					aria-pressed={d === shown}
					aria-label={say(d)}
					on:click={() => pickDay(d)}
				>
					<span class="name"
						><b>{i ? weekday(d.date, 'short') : 'Today'}</b><small>{monthDay(d.date)}</small></span
					>
					<span class="bar">
						{#each fill(d, floorOf(d)) as s (s.kind)}<i
								class={s.kind}
								style="height: {(s.minutes / top) * 100}%"
							></i>{/each}
					</span>
					<span class="sum"
						><b>{d.lessons.length}<em>{' '}lesson{d.lessons.length === 1 ? '' : 's'}</em></b>
						<span class="more">
							{#each d.training as t}<small
									><RichText text={t.title} /> {fmtMinutes(t.minutes)}</small
								>{/each}
							{#each d.booked as b}<small
									><RichText text={b.title} />{b.part ? ', part' : ''}
									{fmtMinutes(b.minutes)}</small
								>{/each}
						</span>
						{#each d.flags as f}<small class="flag"
								><Flag size={11} /><em><RichText text={f} /></em></small
							>{/each}
					</span>
				</button>
			{/each}
		</div>
		<p class="key">
			<i class="floor"></i>Every day <i class="lesson"></i>Lessons <i class="booked"></i>Booked work
			<i class="taken"></i>Taken by sleep, training or your calendar
			<i class="free"></i>Free
		</p>

		<div class="cols">
			<div class="rail">
				<h3>
					{isToday ? 'Today' : weekday(shown.date)}
					<small
						>{fmtMinutes(shown.load)} of {fmtMinutes(shown.room)}{#if isToday && finished}, {finished}
							of {items.length} done{/if}</small
					>
				</h3>
				{#if shown.why.length}<p class="why"><RichText text={shown.why.join(' · ')} /></p>{/if}
				{#each items as x (x.ref)}
					<div class="row" class:done={live.done.has(x.ref)} class:sel={showing === x.ref}>
						<Tick
							on={live.done.has(x.ref)}
							locked={isLocked(live, x.ref)}
							label={x.title}
							on:toggle={(e) => finish(x.ref, e.detail)}
						/>
						<button type="button" class="t" on:click={() => show(x.ref)}>
							<strong><RichText text={x.title} /></strong>
							<span
								><RichText
									text={live.auto[x.ref]
										? `Done, ${live.auto[x.ref]}`
										: [`${x.minutes} min`, x.course ?? x.detail].filter(Boolean).join(' · ')}
								/></span
							>
						</button>
					</div>
				{:else}<p class="why">No lessons this day.</p>{/each}
				{#if isToday && day.picks.options.length}
					<h3>
						Pick {day.picks.n} of these <small>{fmtMinutes(day.picks.minutes)} to spend</small>
					</h3>
					{#each day.picks.options as o (o.ref)}
						{@const on = live.picked.includes(o.ref)}
						{@const can = canPick(day, live.picked, o.ref)}
						<div class="row" class:done={live.done.has(o.ref)}>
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
				{#if isToday && day.held.length}
					<h3>Moved to a better day</h3>
					<Held
						held={day.held}
						dropped={live.dropped}
						on:drop={(e) => act(() => shield.drop(e.detail.ref, e.detail.on))}
					/>
				{/if}
				{#if !isToday && shown.booked.length}
					<h3>Booked</h3>
					{#each shown.booked as b (b.ref)}
						<div class="row">
							<div class="t">
								<strong><RichText text={b.title} /></strong><span
									>{fmtMinutes(b.minutes)}{b.part ? ', one part of it' : ''}</span
								>
							</div>
						</div>
					{/each}
				{/if}
			</div>

			<article bind:this={panelEl}>
				{#if item}
					<small
						>{#if item.key}<RichText
								text={`${item.course} · ${item.topic} · ${item.why}`}
							/>{:else}Every day{/if}</small
					>
					<h3 class="big"><RichText text={item.title} /></h3>
					{#if item.key}
						{#key item.key}<Lesson
								lesson={toLesson(
									{
										node_key: item.key,
										course: item.course,
										title: item.title,
										content: ctx.contents[item.key] ?? {}
									},
									item.topic
								)}
							/>{/key}
					{:else}<FloorDetail {item} contents={ctx.contents} />{/if}
					{#if !isLocked(live, item.ref)}<button
							type="button"
							class="pill main"
							on:click={() => finish(item.ref, !live.done.has(item.ref))}
							>{live.done.has(item.ref) ? 'Mark not done' : isToday ? 'Done' : 'Done early'}</button
						>{/if}
				{/if}
				{#each isToday ? recall : [] as r (r.key)}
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
				Ticks last for this tab only until supabase-shield.sql is run.
			</p>{/if}
	</section>
{/if}

<style>
	.week {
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
	h2 {
		margin: 0 0 6px;
		font-size: 1.6rem;
		letter-spacing: -0.02em;
	}
	.why {
		margin: 2px 0 0;
		font-size: 0.84rem;
		color: var(--text-muted);
	}
	.why + .row {
		margin-top: 8px;
	}
	.late {
		color: var(--warning);
	}
	.days {
		display: grid;
		grid-template-columns: repeat(7, minmax(0, 1fr));
		gap: 10px;
		margin-top: 22px;
	}
	.day {
		display: flex;
		flex-direction: column;
		gap: 10px;
		min-width: 0;
		padding: 12px;
		border: 0;
		border-radius: 14px;
		background: none;
		text-align: left;
		font: inherit;
		color: var(--text-primary);
		cursor: pointer;
	}
	.day:hover {
		background: color-mix(in srgb, var(--nav-active-bg) 50%, transparent);
	}
	.day.on {
		background: var(--nav-active-bg);
	}
	.name {
		display: flex;
		justify-content: space-between;
		align-items: baseline;
		font-size: 0.9rem;
	}
	.day small {
		display: block;
		font-size: 0.75rem;
		color: var(--text-muted);
	}
	.bar {
		display: flex;
		flex-direction: column-reverse;
		gap: 2px;
		height: 170px;
	}
	.bar i {
		border-radius: 5px;
	}
	.sum {
		font-size: 0.88rem;
		overflow-wrap: anywhere;
	}
	.sum em {
		font-style: normal;
	}
	.day .flag {
		display: flex;
		gap: 5px;
		align-items: baseline;
		color: var(--color-primary);
	}
	.flag :global(svg) {
		flex: none;
	}
	i.floor {
		background: #c9ced8;
	}
	i.lesson {
		background: #8db8ff;
	}
	i.booked {
		background: #f3b56b;
	}
	i.taken {
		background: repeating-linear-gradient(-45deg, var(--border-strong) 0 3px, transparent 3px 8px);
	}
	i.free {
		box-shadow: inset 0 0 0 1px var(--border-strong);
	}
	.key {
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		gap: 4px 8px;
		margin: 14px 0 0 12px;
		font-size: 0.76rem;
		color: var(--text-muted);
	}
	.key i {
		width: 11px;
		height: 11px;
		margin-left: 8px;
		border-radius: 3px;
	}
	.key i:first-child {
		margin-left: 0;
	}
	.cols {
		display: grid;
		grid-template-columns: minmax(300px, 0.8fr) minmax(0, 1.5fr);
		gap: 40px;
		margin-top: 26px;
		padding-top: 22px;
		border-top: 1px solid var(--border);
	}
	h3 {
		margin: 26px 0 4px;
		font-size: 1rem;
	}
	.rail > h3:first-child {
		margin-top: 0;
	}
	h3 small {
		margin-left: 6px;
		font-size: 0.8rem;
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
		padding: 0;
		border: 0;
		background: none;
		text-align: left;
		font: inherit;
		color: var(--text-primary);
	}
	button.t {
		cursor: pointer;
	}
	.t strong {
		display: block;
		font-size: 0.92rem;
		overflow-wrap: anywhere;
	}
	.t span {
		display: block;
		font-size: 0.8rem;
		color: var(--text-muted);
	}
	.done strong {
		color: var(--text-muted);
	}
	.sel strong {
		text-decoration: underline;
		text-underline-offset: 4px;
		text-decoration-color: var(--color-primary);
	}
	article {
		min-width: 0;
		padding-left: 40px;
		border-left: 1px solid var(--border);
		scroll-margin: 16px;
	}
	article > small {
		font-size: 0.8rem;
		color: var(--text-muted);
	}
	.big {
		margin: 2px 0 14px;
		font-size: 1.4rem;
		letter-spacing: -0.02em;
	}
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
	.main {
		margin-top: 16px;
		background: var(--color-primary);
		color: var(--on-primary);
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
	.look {
		margin: 18px 0 0;
		font-size: 0.82rem;
		color: var(--text-muted);
	}
	@media (max-width: 900px) {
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
		.week {
			padding: 18px 16px;
		}
		h2 {
			font-size: 1.35rem;
		}
		.days {
			gap: 2px;
			margin: 18px -8px 0;
		}
		.day {
			align-items: center;
			padding: 8px 4px;
			text-align: center;
		}
		.name {
			flex-direction: column;
			align-items: center;
			font-size: 0.78rem;
		}
		.day small {
			font-size: 0.66rem;
			white-space: nowrap;
		}
		.bar {
			width: 26px;
			height: 120px;
		}
		.more,
		.sum em {
			display: none;
		}
		.day .flag {
			justify-content: center;
		}
	}
</style>
