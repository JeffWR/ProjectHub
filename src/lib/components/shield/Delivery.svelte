<script>
	// Option 2, one thing at a time. The page shows the single next thing with everything it
	// needs, a lesson one step at a time. Finish it and the next arrives. "Not now" sends it to
	// the back. "See the whole day" is there when wanted, closed by default.
	import { onMount } from 'svelte';
	import { ChevronDown, ArrowLeft } from 'lucide-svelte';
	import RichText from '$lib/math/RichText.svelte';
	import { addToast } from '$lib/stores/toast';
	import { createShield, canPick, isLocked, toLesson, lessonSteps, fmtMinutes } from '$lib/shield';
	import { order, whyNow } from '$lib/shield/next.js';
	import Lesson from './Lesson.svelte';
	import FloorDetail from './FloorDetail.svelte';
	import QA from './QA.svelte';
	import Tick from './Tick.svelte';
	import Held from './Held.svelte';

	export let userId;
	const shield = createShield(userId);
	let later = [];
	let step = 0;
	let whole = false;
	let now = new Date();
	let shownRef = null;
	let headEl;

	onMount(() => {
		shield.load().catch((e) => addToast(e.message, 'error'));
		const t = setInterval(() => (now = new Date()), 60000);
		return () => clearInterval(t);
	});
	const act = async (p) => {
		try {
			await p;
			return true;
		} catch (e) {
			addToast(e.message, 'error');
			return false;
		}
	};

	$: ({ status, error, day, live, ctx, saved } = $shield);
	$: hour = now.getHours();
	$: line = day ? order(day, live, { hour, later }) : [];
	// The card stays put while it is being worked on, even if the clock would reorder the line.
	$: item = line.find((x) => x.ref === shownRef) ?? line[0] ?? null;
	$: follow(item);
	$: lesson =
		item?.kind === 'lesson'
			? toLesson(
					{
						node_key: item.key,
						course: item.course,
						title: item.title,
						content: ctx.contents[item.key] ?? {}
					},
					item.topic
				)
			: null;
	$: steps = lesson ? lessonSteps(lesson) : [];
	$: last = step >= steps.length - 1;
	$: recall = (day?.recall ?? [])
		.map((r) => ({ ...r, qa: question(ctx.contents[r.key]) }))
		.filter((r) => r.qa);

	function follow(x) {
		if (!x || x.ref === shownRef) return;
		shownRef = x.ref;
		step = 0;
	}
	function question(content) {
		if (!content) return null;
		const l = toLesson({ node_key: 'x', title: '', content });
		const all = [...l.check, ...l.problems, ...l.extra].filter((q) => q.a);
		return all.length ? all[Number(day.date.slice(-2)) % all.length] : null;
	}
	function top() {
		headEl?.scrollIntoView({ block: 'nearest' });
	}
	function advance(ref) {
		later = later.filter((r) => r !== ref);
		shownRef = null;
		step = 0;
		top();
	}
	async function done() {
		const { ref } = item;
		if (await act(shield.setDone(ref, true))) advance(ref);
	}
	function notNow() {
		const ref = item.ref;
		later = [...later.filter((r) => r !== ref), ref];
		shownRef = null;
		step = 0;
		top();
	}
	function go(n) {
		step += n;
		top();
	}
	const kindLabel = { floor: 'Every day', pick: 'Your pick', choose: 'Your choice' };
	$: everything = day
		? [
				...day.floor,
				...day.lessons,
				...day.picks.options.filter((o) => live.picked.includes(o.ref))
			]
		: [];
</script>

{#if status === 'loading'}
	<section class="one wait"><p>Finding the first thing…</p></section>
{:else if status === 'error'}
	<section class="one wait">
		<p>Couldn't work out today: {error}</p>
		<button type="button" class="ghost" on:click={() => shield.load()}>Try again</button>
	</section>
{:else if day}
	<section class="one" aria-label="Now" bind:this={headEl}>
		<div class="bar" role="img" aria-label="{live.finished} of {live.total} done">
			{#each Array(live.total) as _, i (i)}<i class:on={i < live.finished}></i>{/each}
		</div>

		{#if item}
			<div class="meta">
				<span
					><RichText
						text={item.kind === 'lesson' ? `${item.course} · ${item.topic}` : kindLabel[item.kind]}
					/></span
				>
				<span
					>{item.minutes ? `${item.minutes} min · ` : ''}{live.finished} of {live.total} done</span
				>
			</div>
			<h2><RichText text={item.title} /></h2>
			<p class="why"><RichText text={whyNow(item, { hour, later })} /></p>

			{#if lesson}
				{#if steps.length}
					<ol class="steps">
						{#each steps as s, i (s.id)}
							<li>
								<button
									type="button"
									class:on={i === step}
									class:past={i < step}
									aria-current={i === step ? 'step' : undefined}
									on:click={() => (step = i)}><RichText text={s.title} /></button
								>
							</li>
						{/each}
					</ol>
					{#key item.ref + step}<div class="body">
							<Lesson {lesson} only={steps[step].id} />
						</div>{/key}
				{:else}
					<p class="why">
						The notes for this one aren't on the site yet. Open it on <a href="/study">Study</a>.
					</p>
				{/if}
			{:else if item.kind === 'floor'}
				<div class="body"><FloorDetail {item} contents={ctx.contents} /></div>
			{:else if item.kind === 'choose'}
				<div class="body opts">
					{#each day.picks.options as o (o.ref)}
						{@const on = live.picked.includes(o.ref)}
						{@const can = canPick(day, live.picked, o.ref)}
						<button
							type="button"
							class="opt"
							class:on
							aria-pressed={on}
							disabled={!on && !can.ok}
							on:click={() => act(shield.pick(o.ref, !on))}
						>
							<strong><RichText text={o.title} /></strong>
							<span
								><RichText
									text={!on && !can.ok
										? can.why
										: [fmtMinutes(o.minutes), o.area, o.why].filter(Boolean).join(' · ')}
								/></span
							>
						</button>
					{/each}
				</div>
			{:else if item.href}
				<div class="body"><a class="ghost" href={item.href}>Open it</a></div>
			{/if}

			<div class="acts">
				{#if lesson && step > 0}<button
						type="button"
						class="ghost"
						aria-label="Previous step"
						on:click={() => go(-1)}><ArrowLeft size={16} /></button
					>{/if}
				{#if lesson && !last && steps.length}
					<button type="button" class="main" on:click={() => go(1)}
						>Next: <RichText text={steps[step + 1].title} /></button
					>
				{:else if item.kind === 'choose'}
					<button type="button" class="main" on:click={notNow}
						>{live.picked.length ? 'Go with these' : 'None today'}</button
					>
				{:else}
					<button type="button" class="main" on:click={done}>Done, next</button>
				{/if}
				{#if item.kind !== 'choose' && line.length > 1}<button
						type="button"
						class="quiet"
						on:click={notNow}>Not now</button
					>{/if}
			</div>
		{:else}
			<h2>That's the day.</h2>
			<p class="why">
				Everything Shield put on today is done. Nothing else is waiting for you here.
			</p>
			{#each recall as r (r.key)}
				<p class="look">
					<RichText
						text={`If you like, one question from ${r.title}, ${r.days === 1 ? 'yesterday' : `${r.days} days ago`}`}
					/>
				</p>
				<QA q={r.qa.q} a={r.qa.a} />
			{/each}
		{/if}

		<button type="button" class="whole" aria-expanded={whole} on:click={() => (whole = !whole)}
			>See the whole day <ChevronDown size={16} /></button
		>
		{#if whole}
			<div class="all">
				<div>
					<p class="why">
						<RichText text={day.headline} />
						{#each day.signals as s, i (s.kind)}{i ? ' · ' : ''}<RichText text={s.text} />{/each}
					</p>
					{#each everything as x (x.ref)}
						<div class="row" class:done={live.done.has(x.ref)}>
							<Tick
								on={live.done.has(x.ref)}
								locked={isLocked(live, x.ref)}
								label={x.title}
								on:toggle={(e) => act(shield.setDone(x.ref, e.detail))}
							/>
							<button
								type="button"
								class="jump"
								disabled={live.done.has(x.ref)}
								on:click={() => ((shownRef = x.ref), (step = 0), top())}
								><RichText text={x.title} /></button
							>
							<span>{live.auto[x.ref] ?? fmtMinutes(x.minutes)}</span>
						</div>
					{/each}
				</div>
				<div>
					<h3>Held for later</h3>
					{#if day.held.length}<Held
							held={day.held}
							dropped={live.dropped}
							on:drop={(e) => act(shield.drop(e.detail.ref, e.detail.on))}
						/>{:else}<p class="why">Nothing is being held.</p>{/if}
				</div>
			</div>
		{/if}
		{#if !saved}<p class="note">
				Ticks last for this tab only until supabase-shield.sql is run.
			</p>{/if}
	</section>
{/if}

<style>
	.one {
		background: var(--surface);
		border: 1px solid var(--border);
		border-radius: 20px;
		padding: 26px max(28px, calc(50% - 400px)) 20px;
		min-height: 440px;
		display: flex;
		flex-direction: column;
		box-sizing: border-box;
		scroll-margin-top: 12px;
	}
	.wait {
		align-items: center;
		justify-content: center;
		color: var(--text-muted);
	}
	.bar {
		display: flex;
		gap: 5px;
		margin-bottom: 26px;
	}
	.bar i {
		flex: 1;
		height: 4px;
		border-radius: 4px;
		background: var(--track);
		transition: background 0.3s;
	}
	.bar .on {
		background: var(--success);
	}
	.meta {
		display: flex;
		justify-content: space-between;
		gap: 12px;
		font-size: 0.84rem;
		color: var(--text-muted);
	}
	h2 {
		margin: 6px 0 4px;
		font-size: 2.1rem;
		line-height: 1.15;
		letter-spacing: -0.025em;
	}
	h3 {
		margin: 0 0 4px;
		font-size: 0.9rem;
	}
	.why {
		margin: 0;
		font-size: 0.9rem;
		color: var(--text-muted);
	}
	.steps {
		display: flex;
		flex-wrap: wrap;
		gap: 4px 20px;
		list-style: none;
		margin: 20px 0 0;
		padding: 0;
		border-bottom: 1px solid var(--border);
	}
	.steps button {
		border: 0;
		border-bottom: 2px solid transparent;
		background: none;
		padding: 8px 0;
		font: inherit;
		font-size: 0.86rem;
		color: var(--text-muted);
		cursor: pointer;
	}
	.steps .past {
		color: var(--text-secondary);
	}
	.steps .on {
		color: var(--text-primary);
		font-weight: 600;
		border-color: var(--color-primary);
	}
	.body {
		margin-top: 20px;
	}
	.opts {
		display: grid;
		grid-template-columns: repeat(auto-fill, minmax(240px, 1fr));
		gap: 10px;
	}
	.opt {
		text-align: left;
		padding: 14px 16px;
		border-radius: 14px;
		border: 1px solid var(--border-strong);
		background: var(--input-bg);
		color: var(--text-primary);
		font: inherit;
		cursor: pointer;
	}
	.opt strong,
	.opt span {
		display: block;
	}
	.opt span {
		margin-top: 2px;
		font-size: 0.8rem;
		color: var(--text-muted);
	}
	.opt.on {
		border-color: var(--success);
	}
	.opt:disabled {
		opacity: 0.5;
		cursor: default;
	}
	.acts {
		position: sticky;
		bottom: 0;
		display: flex;
		align-items: center;
		gap: 10px;
		margin-top: 22px;
		padding: 14px 0;
		background: var(--surface);
	}
	.main {
		border: 0;
		border-radius: 999px;
		padding: 12px 24px;
		font: inherit;
		font-size: 0.95rem;
		font-weight: 600;
		background: var(--color-primary);
		color: var(--on-primary);
		cursor: pointer;
	}
	.ghost {
		display: inline-flex;
		align-items: center;
		border: 1px solid var(--border-strong);
		border-radius: 999px;
		padding: 11px 14px;
		background: none;
		color: var(--text-primary);
		font: inherit;
		font-size: 0.86rem;
		text-decoration: none;
		cursor: pointer;
	}
	.quiet,
	.whole {
		border: 0;
		background: none;
		padding: 10px 12px;
		font: inherit;
		font-size: 0.88rem;
		color: var(--text-muted);
		cursor: pointer;
	}
	.quiet:hover,
	.whole:hover {
		color: var(--text-primary);
	}
	.whole {
		align-self: center;
		display: flex;
		align-items: center;
		gap: 6px;
		margin-top: auto;
	}
	.whole[aria-expanded='true'] :global(svg) {
		transform: rotate(180deg);
	}
	.all {
		display: grid;
		grid-template-columns: 1fr 1fr;
		gap: 36px;
		padding: 16px 0 8px;
		border-top: 1px solid var(--border);
	}
	.row {
		display: flex;
		align-items: center;
		gap: 12px;
		padding: 9px 0;
		font-size: 0.88rem;
	}
	.row span {
		color: var(--text-muted);
		font-size: 0.8rem;
		white-space: nowrap;
	}
	.jump {
		flex: 1;
		min-width: 0;
		text-align: left;
		border: 0;
		background: none;
		padding: 4px 0;
		font: inherit;
		color: var(--text-primary);
		cursor: pointer;
	}
	.done .jump {
		color: var(--text-muted);
		cursor: default;
	}
	.look {
		margin: 24px 0 -6px;
		font-size: 0.86rem;
		color: var(--text-secondary);
	}
	.note {
		margin: 8px 0 0;
		text-align: center;
		font-size: 0.78rem;
		color: var(--text-muted);
	}
	@media (max-width: 768px) {
		.one {
			padding: 18px 16px 12px;
		}
		h2 {
			font-size: 1.6rem;
		}
		.steps {
			gap: 2px 14px;
		}
		.all {
			grid-template-columns: 1fr;
			gap: 18px;
		}
		.acts {
			bottom: 62px;
		}
	}
</style>
