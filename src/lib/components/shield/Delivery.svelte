<script>
	// Today, in three even columns. Left: the week as strips, the agents with the pull requests
	// waiting for review, and the month as two rows of dots. Middle: today as a vertical
	// calendar. Right: the one thing to do next, what to pick from, and what moved or got done.
	// Cards on the left and right line up row by row; lessons open on the Learning page.
	import { onMount } from 'svelte';
	import {
		Flag,
		ArrowRight,
		CalendarRange,
		Calendar,
		Clock,
		Bot,
		Layers,
		CalendarClock,
		GraduationCap,
		Activity,
		Briefcase,
		ExternalLink
	} from 'lucide-svelte';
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
	import { dayBars, barBox, SPAN } from '$lib/shield/strips.js';
	import { monthDots, nextDates } from '$lib/shield/month.js';
	import { areaOf } from '$lib/year/core.js';
	import { loadPRs, cachedPRs, repo, dueToday } from '$lib/prs.js';
	import * as hq from '$lib/hq';
	import Held from './Held.svelte';
	import Tick from './Tick.svelte';

	export let userId;
	/** hq.loadAll() result, for the agents card */
	export let hqData = null;

	const shield = createShield(userId);
	let now = new Date();
	let openDay = null; // a day opened in the week card
	let prs = cachedPRs();
	let prError = '';

	onMount(() => {
		shield.load().catch((e) => addToast(e.message, 'error'));
		loadPRs()
			.then((l) => (prs = l))
			.catch((e) => (prError = e.message));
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

	// colours: the Calendar page's areas, plus Career, which has none there
	const CAREER = '#f0a53a';
	const HUB = areaOf('hub').color;
	const COLOR = {
		lesson: areaOf('acad').color,
		skills: areaOf('acad').color,
		train: areaOf('tri').color,
		apply: CAREER,
		picks: HUB,
		pick: HUB,
		booked: areaOf('content').color,
		event: areaOf('life').color,
		block: HUB
	};
	const AREA_COLOR = {
		Career: CAREER,
		Tasks: HUB,
		Agents: HUB,
		Calendar: areaOf('life').color,
		Study: areaOf('acad').color,
		Training: areaOf('tri').color
	};
	const colorOf = (area) => AREA_COLOR[area] ?? HUB;

	$: ({ status, error, day, live, ctx, saved } = $shield);
	$: items = day ? index(day) : {};
	$: plan = day ? livePlan(day, ctx, live, now) : null;
	$: next = plan ? nextUp(plan, live, now) : null;
	$: nextItem = next && items[next.ref];
	$: week = day?.week ?? [];
	$: tz = ctx?.timeZone;

	// what comes after the next thing
	$: then = plan
		? plan.slots
				.filter(
					(s) =>
						s.ref !== next?.ref &&
						!live.done.has(s.ref) &&
						new Date(s.end) > now &&
						(!next?.start || new Date(s.start) >= new Date(next.start))
				)
				.slice(0, 4)
		: [];

	// the thin line: what today holds, against what it can hold
	$: planned = plan
		? plan.slots.reduce((t, s) => t + mins(s), 0) +
			plan.noSlot.reduce((t, r) => t + (items[r]?.minutes ?? 0), 0)
		: 0;
	$: doneMin = plan
		? plan.slots.filter((s) => live.done.has(s.ref)).reduce((t, s) => t + mins(s), 0)
		: 0;
	$: scale = Math.max(1, day?.room ?? 0, planned);
	$: free = day ? Math.max(0, day.room - planned) : 0;
	$: budgetText = day
		? `${fmtMinutes(planned)} planned of ${fmtMinutes(day.room)} the day can hold, ${fmtMinutes(doneMin)} done`
		: '';

	// the vertical calendar
	$: cal = plan ? calendar(plan, ctx, day) : null;

	// the week strips
	$: strips = day ? week.map((d, i) => dayBars(d, ctx, i === 0 ? plan : null, kindOfSlot)) : [];

	// the month
	$: dots = day ? monthDots(ctx.landmarks, day.date) : [[], []];
	$: coming = day ? nextDates(dots, day.date, 3) : [];

	// agents
	$: orders = hqData?.orders ?? [];
	$: agentsById = Object.fromEntries((hqData?.agents ?? []).map((a) => [a.id, a]));
	$: working = orders.filter((o) => ['claimed', 'running'].includes(o.status));
	$: tonight = orders.filter((o) => o.status === 'queued' && new Date(o.run_after) > now);
	$: reviews = prs.filter((p) => !p.draft);
	$: due = day ? prs.filter((p) => dueToday(p, day.date, tz, zoned)) : [];

	// the picks, split by size
	$: quick = day ? day.picks.options.filter((o) => o.minutes <= 20) : [];
	$: bigger = day ? day.picks.options.filter((o) => o.minutes > 20) : [];

	// done today
	$: done = day
		? Object.values(items)
				.filter((x) => x.kind !== 'picks' && live.done.has(x.ref))
				.map((x) => ({ ...x, at: plan?.slots.find((s) => s.ref === x.ref)?.start }))
				.sort((a, b) => (a.at ?? '').localeCompare(b.at ?? ''))
		: [];

	// the tiles on top
	$: lessons = day?.lessons ?? [];
	$: lessonsLeft = lessons.filter((l) => !live.done.has(l.ref)).length;
	$: trainItem = items.train;
	$: trainSlot = plan?.slots.find((s) => s.ref === 'train');
	$: applyItem = items.apply;

	function kindOfSlot(s) {
		const x = items[s.ref];
		if (!x) return 'block';
		if (x.kind === 'lesson') return 'lesson';
		if (x.kind === 'pick') return 'pick';
		if (x.kind === 'picks') return 'picks';
		return s.ref; // train, apply, skills
	}

	/** Every part of today by ref, with where it opens. */
	function index(day) {
		const out = {};
		for (const l of day.lessons)
			out[l.ref] = { ...l, kind: 'lesson', href: l.href ?? learn(l.key), go: l.go ?? 'Learn it' };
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

	const local = (iso) => zoned(new Date(iso), tz);
	const hourOn = (iso, date) => {
		const z = local(iso);
		return z.date < date ? 0 : z.date > date ? 24 : z.hour;
	};

	/** Blocks and calendar events of today, placed on an hour scale. */
	function calendar(plan, ctx, day) {
		const fixed = new Set(plan.slots.filter((s) => s.fixed).map((s) => s.start));
		const list = [
			...plan.slots.map((s) => ({ ...s, kind: 'block' })),
			...(ctx.events ?? [])
				.filter(
					(e) =>
						local(e.start).date <= day.date &&
						local(e.end).date >= day.date &&
						!(e.kind === 'training' && fixed.has(new Date(e.start).toISOString()))
				)
				.map((e, i) => ({
					kind: 'event',
					ref: `ev:${i}`,
					title: e.title,
					start: e.start,
					end: e.end,
					train: e.kind === 'training'
				}))
		]
			.map((x) => ({ ...x, a: hourOn(x.start, day.date), b: hourOn(x.end, day.date) }))
			.filter((x) => x.b > x.a)
			.sort((x, y) => x.a - y.a);
		const h0 = Math.min(SPAN[0], Math.floor(Math.min(24, ...list.map((x) => x.a))));
		const h1 = Math.max(SPAN[1] - 1, Math.ceil(Math.max(0, ...list.map((x) => x.b))));
		return { list, h0, h1 };
	}
	const pct = (h, c) => ((h - c.h0) / (c.h1 - c.h0)) * 100;
	const hourLabel = (h) =>
		h === 0 || h === 24 ? '12 AM' : h === 12 ? '12 PM' : h < 12 ? `${h} AM` : `${h - 12} PM`;
	$: nowZ = tz ? local(now.toISOString()) : null;
	$: nowH = day && nowZ && nowZ.date === day.date ? nowZ.hour : null;

	const sub = (x) =>
		live.auto[x.ref]
			? `Done, ${live.auto[x.ref]}`
			: x.course && x.topic
				? `${x.course} · ${x.topic}`
				: (x.detail ?? '');
	const colorOfItem = (x) =>
		x.kind === 'lesson'
			? COLOR.lesson
			: x.kind === 'pick'
				? colorOf(x.area)
				: (COLOR[x.ref] ?? COLOR.block);
	const finish = (ref, on) => act(() => shield.setDone(ref, on));
	const daySay = (d) =>
		[
			`${d.lessons.length} lesson${d.lessons.length === 1 ? '' : 's'}`,
			d.training.map((t) => `${t.title} ${fmtMinutes(t.minutes)}`).join(' + '),
			d.booked.length ? `${d.booked.length} booked` : ''
		]
			.filter(Boolean)
			.join(' · ');
	const dotTip = (d) =>
		`${weekday(d.day, 'short')}, ${monthDay(d.day)}: ${d.items.map((x) => x.title).join(', ')}`;
	const monthName = (date) =>
		new Date(`${date}T12:00:00Z`).toLocaleDateString('en-US', { month: 'long', timeZone: 'UTC' });
</script>

{#if status === 'loading'}
	<section class="wait"><p>Planning your day…</p></section>
{:else if status === 'error'}
	<section class="wait">
		<p>Couldn't plan today: {error}</p>
		<button type="button" class="pick" on:click={() => shield.load()}>Try again</button>
	</section>
{:else if day}
	<div class="delivery">
		<!-- one tile per area, all the same size -->
		<div class="tiles">
			<div class="tile" style="--c: {COLOR.lesson}">
				<span class="t-label"><GraduationCap size={13} /> Academics</span>
				<strong
					>{lessons.length
						? lessonsLeft
							? `${lessonsLeft} of ${lessons.length} lesson${lessons.length === 1 ? '' : 's'} left`
							: 'Lessons done'
						: 'No lessons today'}</strong
				>
				<span class="muted small"
					>{#if day.pace?.[0]}<RichText
							text={day.pace[0].exam
								? `${day.pace[0].course}: ${day.pace[0].exam.title} ${monthDay(day.pace[0].exam.day)}`
								: `${day.pace[0].course}: ${day.pace[0].left} left`}
						/>{:else}from your Study tree{/if}</span
				>
				<span class="bar"
					><i
						style="width: {lessons.length
							? ((lessons.length - lessonsLeft) / lessons.length) * 100
							: 0}%"
					></i></span
				>
			</div>
			<div class="tile" style="--c: {COLOR.train}">
				<span class="t-label"><Activity size={13} /> Training</span>
				<strong
					>{#if trainItem}<RichText text={trainItem.title} />{:else}Rest day{/if}</strong
				>
				<span class="muted small"
					>{#if !trainItem}from your training plan{:else if live.done.has('train')}Done{:else}{fmtMinutes(
							trainItem.minutes
						)}{trainSlot ? `, at ${time(trainSlot.start)}` : ''}{/if}</span
				>
				<span class="bar"><i style="width: {live.done.has('train') ? 100 : 0}%"></i></span>
			</div>
			<div class="tile" style="--c: {CAREER}">
				<span class="t-label"><Briefcase size={13} /> Career</span>
				<strong
					>{#if applyItem}<RichText text={applyItem.title} />{:else}No application today{/if}</strong
				>
				<span class="muted small"
					>{#if !applyItem}from the Career page{:else if live.done.has('apply')}Done{:else}<RichText
							text={applyItem.detail ?? ''}
						/>{/if}</span
				>
				<span class="bar"><i style="width: {live.done.has('apply') ? 100 : 0}%"></i></span>
			</div>
			<div class="tile" style="--c: {HUB}">
				<span class="t-label"><Bot size={13} /> Project Hub</span>
				<strong
					>{reviews.length
						? `${reviews.length} PR${reviews.length === 1 ? '' : 's'} to review`
						: 'No PRs waiting'}</strong
				>
				<span class="muted small"
					>{working.length} agent{working.length === 1 ? '' : 's'} working · {tonight.length} queued for
					tonight</span
				>
				<span class="bar"><i style="width: {reviews.length ? 0 : 100}%"></i></span>
			</div>
		</div>

		<div class="board">
			<!-- LEFT: the week, one strip a day -->
			<section class="card week" aria-label="This week">
				<div class="ch">
					<h3><CalendarRange size={16} /> This week</h3>
					<small>{week.reduce((s, d) => s + d.lessons.length, 0)} lessons over 7 days</small>
				</div>
				<ol class="wk">
					{#each week as d, i (d.date)}
						<li>
							<button
								type="button"
								class="wrow"
								class:today={i === 0}
								class:open={openDay === d.date}
								aria-expanded={openDay === d.date}
								title="{fmtMinutes(d.load)} planned of {fmtMinutes(d.room)} free"
								on:click={() => (openDay = openDay === d.date ? null : d.date)}
							>
								<span class="wd"
									><b>{i ? weekday(d.date, 'short') : 'Today'}</b>
									<small>{Number(d.date.slice(8))}</small></span
								>
								<span class="wcol">
									<span class="strip">
										{#each strips[i] ?? [] as b}
											{@const box = barBox(b)}
											<i
												style="left: {box.left}%; width: {box.width}%; background: {COLOR[b.kind] ??
													COLOR.block}"
												title={b.title}
											></i>
										{/each}
										{#if i === 0 && nowH != null}<em
												style="left: {barBox({ a: nowH, b: nowH }).left}%"
											></em>{/if}
									</span>
									<small class="wnote"
										><RichText text={daySay(d)} />{#if d.flags.length}
											<span class="flag"><Flag size={11} /> <RichText text={d.flags[0]} /></span
											>{/if}</small
									>
								</span>
							</button>
							{#if openDay === d.date}
								<ul class="dl">
									{#each d.lessons as l (l.ref)}
										<li class:done={live.done.has(l.ref)}>
											<a href={l.href ?? learn(l.key)}><b><RichText text={l.title} /></b></a>
											<small>{l.minutes} min · <RichText text={l.course} /></small>
										</li>
									{:else}<li><small>No lessons this day.</small></li>{/each}
									{#each d.booked as b (b.ref)}
										<li>
											<b><RichText text={b.title} /></b>
											<small
												>{fmtMinutes(b.minutes)}{b.part ? ', one part of it' : ''}, booked</small
											>
										</li>
									{/each}
								</ul>
							{/if}
						</li>
					{/each}
				</ol>
			</section>

			<!-- LEFT: agents and the pull requests waiting for review -->
			<section class="card agents" aria-label="Agents and PR reviews">
				<div class="ch">
					<h3><Bot size={16} /> Agents and PR reviews</h3>
					<small>{working.length} working · {tonight.length} tonight</small>
				</div>
				{#each working as o (o.id)}
					<div class="arow">
						<span class="badge">{o.status}</span>
						<b><RichText text={o.title} /></b>
						<small
							>{agentsById[o.agent_id]?.name ?? o.skill} · {hq.ago(
								o.claimed_at ?? o.created_at
							)}</small
						>
					</div>
				{/each}
				<h4>Pull requests waiting for you</h4>
				{#each prs as p (p.number)}
					<div class="prrow">
						<span class="prn">#{p.number}</span>
						<div class="pt">
							<b><RichText text={p.title} /></b>
							<small>{p.draft ? 'draft · ' : ''}opened {hq.ago(p.created)}</small>
						</div>
						<a class="pick" href={p.url} target="_blank" rel="noopener"
							>{p.draft ? 'Open' : 'Review'} <ExternalLink size={12} /></a
						>
					</div>
				{:else}
					<p class="muted small">
						{prError
							? `Couldn't reach GitHub: ${prError}`
							: repo
								? 'No pull requests are open.'
								: 'Pull requests show here on the live site.'}
					</p>
				{/each}
				{#if tonight.length}
					<h4>Tonight</h4>
					{#each tonight as o (o.id)}
						<div class="arow">
							<b><RichText text={o.title} /></b>
							<small>{agentsById[o.agent_id]?.name ?? o.skill} · starts {hq.ago(o.run_after)}</small
							>
						</div>
					{/each}
				{/if}
			</section>

			<!-- LEFT: the month as two rows of dots, and the course pace -->
			<section class="card month" aria-label="This month">
				<div class="ch">
					<h3><Calendar size={16} /> {monthName(day.date)}</h3>
					<small>hover a dot for what it is</small>
				</div>
				<div class="dots">
					{#each dots as row, r}
						<div class="mrow">
							<small class="ml">{r ? 17 : 1}</small>
							{#each row as d (d.day)}
								<span
									class="md"
									class:big={d.big}
									class:today={d.today}
									class:past={d.past}
									class:key={d.items.length}
									style={d.color ? `--c: ${d.color}` : ''}
									role="img"
									aria-label={d.items.length ? dotTip(d) : monthDay(d.day)}
								>
									<i></i>
									{#if d.items.length}
										<span class="tip"
											><b>{weekday(d.day, 'short')}, {monthDay(d.day)}</b>
											{#each d.items as x}<span class="ti" style="--c: {x.area.color}"
													><RichText text={x.title} /></span
												>{/each}</span
										>
									{/if}
								</span>
							{/each}
						</div>
					{/each}
				</div>
				{#if coming.length}
					<p class="mnext">
						Next:
						{#each coming as d, i}{#if i}{' · '}{/if}<span style="color: {d.color}"
								><RichText text={d.items[0].title} /> {monthDay(d.day)}</span
							>{/each}
					</p>
				{/if}
				{#if day.pace?.length}
					<h4>Courses at this pace</h4>
					{#each day.pace as p (p.course)}
						<p class="pace" class:late={p.late}><RichText text={paceText(p)} /></p>
					{/each}
				{/if}
			</section>

			<!-- MIDDLE: today as a vertical calendar -->
			<section class="card sched" aria-label="Today's schedule">
				<div class="ch">
					<h3><Clock size={16} /> Today</h3>
					<small><RichText text={day.headline} /></small>
				</div>
				<div class="tl">
					{#each Array.from({ length: cal.h1 - cal.h0 + 1 }, (_, i) => cal.h0 + i) as h}
						<div class="hr" style="top: {pct(h, cal)}%"><span>{hourLabel(h)}</span><i></i></div>
					{/each}
					{#if nowH != null && nowH > cal.h0}
						<div class="past" style="height: {Math.min(100, pct(nowH, cal))}%"></div>
					{/if}
					{#each cal.list as r (r.ref)}
						{@const x = r.kind === 'event' ? r : (items[r.ref] ?? r)}
						{@const c = r.kind === 'event' ? (r.train ? COLOR.train : COLOR.event) : colorOfItem(x)}
						{@const tall = r.b - r.a >= 0.75}
						<div
							class="ev"
							class:event={r.kind === 'event'}
							class:done={live.done.has(r.ref)}
							class:sel={next?.ref === r.ref}
							class:tall
							style="top: {pct(r.a, cal)}%; height: calc({pct(r.b, cal) -
								pct(r.a, cal)}% - 3px); --c: {c}"
						>
							{#if r.kind !== 'event' && x.kind !== 'picks'}<Tick
									on={live.done.has(r.ref)}
									locked={isLocked(live, r.ref)}
									label={x.title}
									on:toggle={(e) => finish(r.ref, e.detail)}
								/>{/if}
							<div class="evt">
								{#if x.href}<a href={x.href}><b><RichText text={x.title} /></b></a>{:else}<b
										><RichText text={x.title} /></b
									>{/if}
								{#if tall}<small
										>{time(r.start)} to {time(r.end)}{r.fixed || r.kind === 'event'
											? ' · from your calendar'
											: ''}{r.moved ? ' · moved, its time had passed' : ''}</small
									>{/if}
							</div>
							{#if !tall}<span class="when">{time(r.start)}</span>{/if}
						</div>
					{/each}
					{#if nowH != null && nowH >= cal.h0 && nowH <= cal.h1}
						<div class="now" style="top: {pct(nowH, cal)}%">
							<span>{time(now.toISOString())}</span>
						</div>
					{/if}
				</div>
				{#if plan.noSlot.length}
					<h4>No time left today for</h4>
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
								<div class="pt">
									{#if x.href}<a href={x.href}><b><RichText text={x.title} /></b></a>{:else}<b
											><RichText text={x.title} /></b
										>{/if}
									<small>{x.minutes} min, still here if you find a moment</small>
								</div>
							</div>
						{/if}
					{/each}
				{/if}
				{#if day.slotsNote}<p class="look">{day.slotsNote}</p>{/if}
			</section>

			<!-- RIGHT: the one thing to do next -->
			<section class="next" aria-label="Next up">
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
				{:else}
					<small class="when">Today</small>
					<h2>Everything for today is done</h2>
					<p class="why"><RichText text={day.headline} /></p>
				{/if}
				{#if then.length}
					<h4>Then</h4>
					{#each then as s (s.ref)}
						{@const x = items[s.ref] ?? s}
						<div class="thenrow">
							<span class="dot" style="background: {colorOfItem(x)}"></span>
							<b><RichText text={x.title} /></b>
							<small>{time(s.start)}</small>
						</div>
					{/each}
				{/if}
				<div class="bwrap">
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
					<small
						>{fmtMinutes(doneMin)} done · {fmtMinutes(Math.max(0, planned - doneMin))} planned{free
							? ` · ${fmtMinutes(free)} free`
							: ''}</small
					>
				</div>
			</section>

			<!-- RIGHT: what to pick from -->
			<section class="card picks" aria-label="Pick from these">
				<div class="ch">
					<h3>
						<Layers size={16} />
						{day.picks.n ? `Pick ${day.picks.n} of these` : 'Pick from these'}
					</h3>
					<small
						>{day.picks.minutes ? `${fmtMinutes(day.picks.minutes)} to spend · ` : ''}picks get a
						time</small
					>
				</div>
				{#each [['Quick, 20 min or less', quick], ['Bigger, over 20 min', bigger]] as [label, list]}
					{#if list.length}
						<h4>{label}</h4>
						{#each list as o (o.ref)}
							{@const on = live.picked.includes(o.ref)}
							{@const can = canPick(day, live.picked, o.ref)}
							<div class="prow">
								<span class="dot" style="background: {colorOf(o.area)}"></span>
								<div class="pt">
									<b><RichText text={o.title} /></b>
									<small
										>{#if o.area}<span style="color: {colorOf(o.area)}">{o.area}</span> ·
										{/if}<RichText
											text={[`${o.minutes} min`, on || can.ok ? o.why : can.why]
												.filter(Boolean)
												.join(' · ')}
										/></small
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
					{/if}
				{/each}
				{#if due.length}
					<h4>Reviews waiting since before today</h4>
					{#each due as p (p.number)}
						<div class="prow">
							<span class="dot" style="background: {HUB}"></span>
							<div class="pt">
								<b><RichText text={`Review PR #${p.number}: ${p.title}`} /></b>
								<small>opened {hq.ago(p.created)}</small>
							</div>
							<a class="pick" href={p.url} target="_blank" rel="noopener">Review</a>
						</div>
					{/each}
				{/if}
				{#if !quick.length && !bigger.length && !due.length}
					<p class="muted small">Nothing extra to pick from today.</p>
				{/if}
			</section>

			<!-- RIGHT: moved to a better day, and done today -->
			<section class="card held" aria-label="Moved and done">
				<div class="ch">
					<h3><CalendarClock size={16} /> Moved to a better day</h3>
					<small>only you drop one</small>
				</div>
				{#if day.held.length}
					<Held
						held={day.held}
						dropped={live.dropped}
						on:drop={(e) => act(() => shield.drop(e.detail.ref, e.detail.on))}
					/>
				{:else}
					<p class="muted small">Nothing moved. Everything fits today.</p>
				{/if}
				{#if done.length}
					<h4>Done today</h4>
					{#each done as x (x.ref)}
						<div class="prow">
							<Tick
								on={true}
								locked={isLocked(live, x.ref)}
								label={x.title}
								on:toggle={(e) => finish(x.ref, e.detail)}
							/>
							<div class="pt">
								<b><RichText text={x.title} /></b>
								<small><RichText text={sub(x)} /></small>
							</div>
							{#if x.at}<small class="when">{time(x.at)}</small>{/if}
						</div>
					{/each}
				{/if}
				{#if !saved}<p class="look">
						Ticks last for this tab only until supabase-shield.sql is run.
					</p>{/if}
			</section>
		</div>
	</div>
{/if}

<style>
	.delivery {
		display: flex;
		flex-direction: column;
		gap: 14px;
	}
	.wait {
		display: grid;
		place-items: center;
		min-height: 200px;
		color: var(--text-muted);
		background: var(--surface);
		border: 1px solid var(--border);
		border-radius: 20px;
	}

	/* tiles: one per area, all the same size */
	.tiles {
		display: grid;
		grid-template-columns: repeat(4, minmax(0, 1fr));
		gap: 14px;
	}
	.tile {
		display: flex;
		flex-direction: column;
		gap: 2px;
		padding: 12px 16px 14px;
		background: var(--surface);
		border: 1px solid var(--border);
		border-radius: var(--radius-lg, 18px);
		min-width: 0;
	}
	.tile strong {
		font-size: 1rem;
		font-weight: 600;
		white-space: nowrap;
		overflow: hidden;
		text-overflow: ellipsis;
	}
	.tile .small {
		white-space: nowrap;
		overflow: hidden;
		text-overflow: ellipsis;
	}
	.t-label {
		height: 18px;
		display: flex;
		align-items: center;
		gap: 6px;
		font-size: 0.72rem;
		text-transform: uppercase;
		letter-spacing: 0.05em;
		font-weight: 600;
		color: var(--c);
	}
	.bar {
		display: block;
		height: 3px;
		border-radius: 999px;
		background: var(--border);
		margin-top: auto;
		padding-top: 0;
		overflow: hidden;
	}
	.tile .small + .bar {
		margin-top: 8px;
	}
	.bar i {
		display: block;
		height: 3px;
		background: var(--c);
	}
	.muted {
		color: var(--text-muted);
	}
	.small {
		font-size: 0.78rem;
	}

	/* the board: three equal columns; side cards line up row by row, the calendar spans all */
	.board {
		display: grid;
		grid-template-columns: repeat(3, minmax(0, 1fr));
		grid-template-areas:
			'week cal next'
			'agents cal picks'
			'month cal held';
		gap: 14px;
	}
	.week {
		grid-area: week;
	}
	.agents {
		grid-area: agents;
	}
	.month {
		grid-area: month;
	}
	.sched {
		grid-area: cal;
		display: flex;
		flex-direction: column;
	}
	.next {
		grid-area: next;
	}
	.picks {
		grid-area: picks;
	}
	.held {
		grid-area: held;
	}
	.card,
	.next {
		min-width: 0;
		border-radius: 20px;
		padding: 18px;
	}
	.card {
		background: var(--surface);
		border: 1px solid var(--border);
	}
	.ch {
		display: flex;
		align-items: center;
		justify-content: space-between;
		gap: 10px;
		margin-bottom: 12px;
	}
	.ch small {
		font-size: 0.78rem;
		color: var(--text-muted);
		text-align: right;
		min-width: 0;
		overflow: hidden;
		text-overflow: ellipsis;
		white-space: nowrap;
	}
	h3 {
		display: flex;
		align-items: center;
		gap: 7px;
		margin: 0;
		font-size: 0.95rem;
		font-weight: 600;
		white-space: nowrap;
		flex: none;
	}
	h4 {
		margin: 14px 0 4px;
		font-size: 0.72rem;
		text-transform: uppercase;
		letter-spacing: 0.06em;
		color: var(--text-muted);
		font-weight: 600;
	}
	a {
		color: inherit;
		text-decoration: none;
	}
	a:hover b,
	h2 a:hover {
		text-decoration: underline;
		text-underline-offset: 4px;
		text-decoration-color: var(--color-primary);
	}
	.look {
		font-size: 0.78rem;
		color: var(--text-muted);
		margin: 10px 0 0;
	}

	/* rows shared by several cards */
	.prow,
	.prrow,
	.row {
		display: flex;
		align-items: center;
		gap: 10px;
		padding: 8px 0;
		border-top: 1px solid var(--border);
	}
	h4 + .prow,
	h4 + .prrow,
	h4 + .row {
		border-top: 0;
	}
	.dot {
		width: 8px;
		height: 8px;
		border-radius: 50%;
		flex: none;
	}
	.pt {
		flex: 1;
		min-width: 0;
		display: flex;
		flex-direction: column;
	}
	.pt b {
		font-size: 0.86rem;
		font-weight: 600;
		overflow-wrap: anywhere;
	}
	.pt small {
		font-size: 0.74rem;
		color: var(--text-muted);
	}
	.pick {
		flex: none;
		display: inline-flex;
		align-items: center;
		gap: 4px;
		font: inherit;
		font-size: 0.76rem;
		font-weight: 600;
		padding: 6px 14px;
		border-radius: 999px;
		border: 1px solid var(--border-strong);
		background: transparent;
		color: var(--text-primary);
		cursor: pointer;
	}
	.pick.on {
		background: var(--nav-active-bg);
		border-color: var(--nav-active-bg);
	}
	.pick:disabled {
		opacity: 0.45;
		cursor: default;
	}
	.done b {
		color: var(--text-muted);
		text-decoration: line-through;
	}
	.when {
		flex: none;
		font-size: 0.72rem;
		color: var(--text-secondary);
	}

	/* the week */
	.wk,
	.dl {
		list-style: none;
		margin: 0;
		padding: 0;
	}
	.wrow {
		width: 100%;
		display: flex;
		align-items: center;
		gap: 10px;
		padding: 5px 8px;
		border: 0;
		border-radius: 10px;
		background: transparent;
		color: inherit;
		font: inherit;
		text-align: left;
		cursor: pointer;
	}
	.wrow:hover,
	.wrow.open {
		background: var(--surface-hover, rgba(255, 255, 255, 0.03));
	}
	.wrow.today {
		background: var(--nav-active-bg);
	}
	.wd {
		width: 62px;
		flex: none;
		display: flex;
		align-items: baseline;
		gap: 5px;
	}
	.wd b {
		font-size: 0.84rem;
		font-weight: 600;
	}
	.wrow.today .wd b {
		color: var(--color-primary);
	}
	.wd small {
		font-size: 0.7rem;
		color: var(--text-muted);
	}
	.wcol {
		flex: 1;
		min-width: 0;
		display: flex;
		flex-direction: column;
		gap: 3px;
	}
	.strip {
		position: relative;
		display: block;
		height: 14px;
		border-radius: 4px;
		background: var(--bg, rgba(0, 0, 0, 0.25));
	}
	.strip i {
		position: absolute;
		top: 2px;
		height: 10px;
		border-radius: 2px;
		opacity: 0.8;
	}
	.wrow.today .strip i {
		opacity: 1;
	}
	.strip em {
		position: absolute;
		top: -3px;
		width: 2px;
		height: 20px;
		background: #ff5050;
	}
	.wnote {
		font-size: 0.7rem;
		color: var(--text-muted);
		white-space: nowrap;
		overflow: hidden;
		text-overflow: ellipsis;
	}
	.flag {
		color: var(--color-primary);
	}
	.dl {
		padding: 4px 8px 8px 80px;
	}
	.dl li {
		display: flex;
		flex-direction: column;
		padding: 4px 0;
		font-size: 0.82rem;
	}
	.dl b {
		font-weight: 600;
	}
	.dl small {
		font-size: 0.72rem;
		color: var(--text-muted);
	}

	/* agents */
	.arow {
		display: flex;
		flex-direction: column;
		gap: 2px;
		padding: 8px 10px;
		border-radius: 10px;
		border: 1px solid var(--border);
		margin-bottom: 6px;
		font-size: 0.84rem;
	}
	.arow small {
		color: var(--text-muted);
		font-size: 0.72rem;
	}
	.badge {
		align-self: flex-start;
		font-size: 0.62rem;
		padding: 2px 7px;
		border-radius: 20px;
		background: var(--nav-active-bg);
		text-transform: uppercase;
		letter-spacing: 0.04em;
	}
	.prn {
		flex: none;
		width: 34px;
		font-size: 0.74rem;
		font-weight: 600;
		color: #14b8d4;
	}

	/* the month */
	.dots {
		display: flex;
		flex-direction: column;
		gap: 14px;
		padding: 4px 0 2px;
	}
	.mrow {
		display: flex;
		align-items: center;
		justify-content: space-between;
	}
	.ml {
		width: 18px;
		font-size: 0.62rem;
		color: var(--text-muted);
	}
	.md {
		position: relative;
		display: grid;
		place-items: center;
		width: 16px;
		height: 16px;
		outline: none;
	}
	.md i {
		width: 7px;
		height: 7px;
		border-radius: 50%;
		background: var(--border-strong);
	}
	.md.past i {
		opacity: 0.5;
	}
	.md.key i {
		width: 9px;
		height: 9px;
		background: var(--c);
		opacity: 1;
	}
	.md.big i {
		width: 11px;
		height: 11px;
		box-shadow: 0 0 0 3px color-mix(in srgb, var(--c) 25%, transparent);
	}
	.md.today i {
		background: var(--color-primary);
		box-shadow:
			0 0 0 2px var(--surface),
			0 0 0 3.5px var(--color-primary);
	}
	.tip {
		display: none;
		position: absolute;
		z-index: 20;
		top: -4px;
		left: 20px;
		width: max-content;
		max-width: 240px;
		padding: 7px 10px;
		border-radius: 10px;
		background: var(--surface-raised, var(--surface));
		border: 1px solid var(--border-strong);
		box-shadow: 0 8px 24px rgba(0, 0, 0, 0.35);
		font-size: 0.74rem;
		line-height: 1.35;
		flex-direction: column;
		gap: 2px;
	}
	.md:hover .tip {
		display: flex;
	}
	.ti {
		color: var(--c);
	}
	.mnext {
		margin: 14px 0 0;
		font-size: 0.78rem;
		color: var(--text-muted);
	}
	.pace {
		margin: 0;
		padding: 7px 0;
		font-size: 0.8rem;
		color: var(--text-secondary);
		border-top: 1px solid var(--border);
	}
	h4 + .pace {
		border-top: 0;
	}
	.pace.late {
		color: var(--warning);
	}

	/* the vertical calendar */
	.tl {
		position: relative;
		flex: 1;
		min-height: 900px;
		margin: 8px 0 8px 48px;
	}
	.hr {
		position: absolute;
		left: -48px;
		right: 0;
		display: flex;
		align-items: center;
		gap: 6px;
		transform: translateY(-50%);
	}
	.hr span {
		width: 40px;
		text-align: right;
		font-size: 0.65rem;
		color: var(--text-muted);
	}
	.hr i {
		flex: 1;
		height: 1px;
		background: var(--border);
	}
	.past {
		position: absolute;
		left: 0;
		right: 0;
		top: 0;
		background: rgba(0, 0, 0, 0.28);
		z-index: 3;
		pointer-events: none;
	}
	.ev {
		position: absolute;
		left: 4px;
		right: 4px;
		z-index: 2;
		display: flex;
		align-items: center;
		gap: 9px;
		padding: 2px 10px;
		overflow: hidden;
		border-radius: 8px;
		border-left: 3px solid var(--c);
		background: color-mix(in srgb, var(--c) 18%, var(--surface));
	}
	.ev.tall {
		align-items: flex-start;
		padding-top: 6px;
	}
	.ev.event {
		background: color-mix(in srgb, var(--c) 10%, var(--surface));
	}
	.ev.sel {
		box-shadow: inset 0 0 0 1.5px var(--color-primary);
		z-index: 4;
	}
	.ev :global(.tick) {
		width: 18px;
		height: 18px;
		flex: 0 0 18px;
	}
	.evt {
		flex: 1;
		min-width: 0;
		display: flex;
		flex-direction: column;
	}
	.evt b {
		display: block;
		font-size: 0.8rem;
		font-weight: 600;
		white-space: nowrap;
		overflow: hidden;
		text-overflow: ellipsis;
	}
	.evt small {
		font-size: 0.68rem;
		color: var(--text-secondary);
	}
	.now {
		position: absolute;
		left: -6px;
		right: 0;
		height: 2px;
		background: rgba(255, 80, 80, 0.75);
		z-index: 5;
		pointer-events: none;
	}
	.now span {
		position: absolute;
		right: 0;
		top: -9px;
		background: #ff5050;
		color: #fff;
		font-size: 0.62rem;
		font-weight: 700;
		padding: 2px 7px;
		border-radius: 999px;
	}

	/* next up */
	.next {
		background: var(--nav-active-bg);
	}
	.next > .when {
		font-size: 0.72rem;
		font-weight: 600;
		text-transform: uppercase;
		letter-spacing: 0.05em;
		color: var(--text-muted);
	}
	.nrow {
		display: flex;
		align-items: center;
		gap: 14px;
		margin-top: 8px;
	}
	.nt {
		flex: 1;
		min-width: 0;
	}
	h2 {
		margin: 0;
		font-size: 1.7rem;
		letter-spacing: -0.02em;
		overflow-wrap: anywhere;
	}
	.why {
		margin: 3px 0 0;
		font-size: 0.84rem;
		color: var(--text-secondary);
	}
	.go {
		flex: none;
		white-space: nowrap;
		display: inline-flex;
		align-items: center;
		gap: 6px;
		text-decoration: none;
	}
	.thenrow {
		display: flex;
		align-items: center;
		gap: 10px;
		padding: 8px 0;
		border-top: 1px solid var(--border-strong);
		font-size: 0.84rem;
	}
	h4 + .thenrow {
		border-top: 0;
	}
	.thenrow b {
		flex: 1;
		min-width: 0;
		font-weight: 600;
	}
	.thenrow small {
		color: var(--text-secondary);
		font-size: 0.74rem;
	}
	.bwrap {
		margin-top: 12px;
		display: flex;
		flex-direction: column;
		gap: 6px;
	}
	.bwrap small {
		font-size: 0.76rem;
		color: var(--text-muted);
	}
	.budget {
		display: flex;
		height: 6px;
		border-radius: 999px;
		background: var(--border);
		overflow: hidden;
	}
	.budget i {
		display: block;
		height: 6px;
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

	/* narrower screens: one column, the next thing first */
	@media (max-width: 1100px) {
		.tiles {
			grid-template-columns: repeat(2, minmax(0, 1fr));
		}
		.board {
			display: flex;
			flex-direction: column;
		}
		.next {
			order: 1;
		}
		.sched {
			order: 2;
		}
		.picks {
			order: 3;
		}
		.week {
			order: 4;
		}
		.agents {
			order: 5;
		}
		.month {
			order: 6;
		}
		.held {
			order: 7;
		}
		.tl {
			min-height: 760px;
		}
	}
	@media (max-width: 560px) {
		.tiles {
			gap: 10px;
		}
		.tile {
			padding: 10px 12px 12px;
		}
		.ch {
			flex-wrap: wrap;
		}
		.ch small {
			white-space: normal;
			text-align: left;
		}
		h2 {
			font-size: 1.35rem;
		}
		.nrow {
			flex-wrap: wrap;
		}
	}
</style>
