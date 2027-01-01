<script>
	// One week of the calendar: a column per day (stacked on phones) with its landmarks,
	// training sessions, plans and wins. The Calendar page owns the data and the day panel.
	import RichText from '$lib/math/RichText.svelte';
	import { createEventDispatcher } from 'svelte';
	import { Check, Plus } from 'lucide-svelte';
	import * as yr from '$lib/year/core.js';
	import RichText from '$lib/math/RichText.svelte';

	export let days = []; // seven 'YYYY-MM-DD'
	export let map = new Map(); // yr.byDay(items)
	export let training = []; // training_plan rows
	export let today = '';
	export let sel = null;
	export let filter = null; // an area id
	const dispatch = createEventDispatcher(); // open: day, toggle: item, train: session

	$: cols = days.map((day) => {
		const d = yr.onDay(map, day);
		const show = (list) => list.filter((i) => !filter || i.area === filter);
		const t = !filter || filter === 'tri' ? training.filter((x) => x.date === day) : [];
		const c = { day, landmark: show(d.landmark), note: show(d.note), training: t, plan: show(d.plan), win: show(d.win) };
		return { ...c, empty: !(c.landmark.length + c.note.length + t.length + c.plan.length + c.win.length) };
	});
</script>

<div class="week">
	{#each cols as c (c.day)}
		<section class="col" class:today={c.day === today} class:past={c.day < today} class:sel={c.day === sel}>
			<button class="head" data-day={c.day} aria-label="Open {yr.fmtDay(c.day, { weekday: 'long', month: 'long', day: 'numeric' })}" on:click={() => dispatch('open', c.day)}>
				<span>{yr.fmtDay(c.day, { weekday: 'short' })}</span><b>{Number(c.day.slice(8))}</b>
				{#if c.day === today}<small>Today</small>{/if}
			</button>
			<div class="items">
				{#each c.landmark as i (i.id)}
					<div class="i lm" style="--c:{yr.areaOf(i.area).color}"><strong><RichText text={i.title} /></strong>{#if i.detail}<small><RichText text={i.detail} /></small>{/if}</div>
				{/each}
				{#each c.training as t (t.id)}
					<div class="i" class:done={t.done} style="--c:{yr.areaOf('tri').color}">
						<button class="ck" aria-label="Mark {t.title || t.sport} {t.done ? 'not done' : 'done'}" on:click={() => dispatch('train', t)}>{#if t.done}<Check size={13} />{/if}</button>
						<div><span class="t"><RichText text={t.title || t.sport} /></span>{#if yr.sessionLine(t)}<small><RichText text={yr.sessionLine(t)} /></small>{/if}</div>
					</div>
				{/each}
				{#each c.plan as i (i.id)}
					<div class="i" class:done={i.done} style="--c:{yr.areaOf(i.area).color}">
						<button class="ck" aria-label="Mark {i.title} {i.done ? 'not done' : 'done'}" on:click={() => dispatch('toggle', i)}>{#if i.done}<Check size={13} />{/if}</button>
						<div><span class="t"><RichText text={i.title} /></span>{#if i.detail}<small><RichText text={i.detail} /></small>{/if}</div>
					</div>
				{/each}
				{#each c.win as i (i.id)}
					<div class="i" style="--c:{yr.areaOf(i.area).color}"><span class="star">★</span><div><span class="t"><RichText text={i.title} /></span>{#if i.detail}<small><RichText text={i.detail} /></small>{/if}</div></div>
				{/each}
				{#each c.note as i (i.id)}<p class="note" style="--c:{yr.areaOf(i.area).color}"><RichText text={i.title} /></p>{/each}
				{#if c.empty}<p class="none">Nothing planned</p>{/if}
			</div>
			<button class="add" aria-label="Add to {yr.fmtDay(c.day, { weekday: 'long' })}" on:click={() => dispatch('open', c.day)}><Plus size={14} /> Add</button>
		</section>
	{/each}
</div>

<style>
	.week {
		display: grid;
		grid-template-columns: repeat(7, minmax(0, 1fr));
		gap: 8px;
	}
	button {
		color: inherit;
		cursor: pointer;
	}
	.col {
		display: flex;
		flex-direction: column;
		min-height: 58vh;
		padding: 8px;
		border: 1px solid var(--border);
		border-radius: var(--radius-md);
		background: var(--surface);
	}
	.col.today {
		border-color: var(--color-primary);
	}
	.col.sel {
		box-shadow: 0 0 0 2px var(--text-primary);
	}
	.col.past .items {
		opacity: 0.65;
	}
	.head {
		display: flex;
		align-items: baseline;
		gap: 8px;
		padding: 4px 6px 10px;
		border: 0;
		background: none;
		text-align: left;
	}
	.head span {
		font-size: 0.85rem;
		color: var(--text-secondary);
	}
	.head b {
		font-size: 1.35rem;
		font-variant-numeric: tabular-nums;
	}
	.head small {
		margin-left: auto;
		font-size: 0.75rem;
		font-weight: 600;
		color: var(--color-primary);
	}
	.items {
		flex: 1;
		display: flex;
		flex-direction: column;
		gap: 6px;
	}
	.i {
		display: flex;
		gap: 8px;
		padding: 8px;
		border-radius: var(--radius-sm);
		background: color-mix(in srgb, var(--text-primary) 6%, transparent);
		font-size: 0.85rem;
		line-height: 1.35;
		overflow-wrap: anywhere;
	}
	.i > div {
		min-width: 0;
	}
	.i.lm {
		display: block;
		border: 1.5px solid var(--c);
		background: color-mix(in srgb, var(--c) 28%, transparent);
	}
	.i small {
		display: block;
		font-size: 0.76rem;
		color: var(--text-secondary);
	}
	.i.done .t {
		text-decoration: line-through;
		color: var(--text-muted);
	}
	.ck {
		width: 20px;
		height: 20px;
		flex: none;
		display: grid;
		place-items: center;
		padding: 0;
		border: 1.5px solid var(--c);
		border-radius: 6px;
		background: none;
	}
	.star {
		width: 20px;
		flex: none;
		text-align: center;
		color: var(--c);
	}
	.note {
		margin: 0;
		padding: 2px 6px 2px 8px;
		border-left: 2px solid var(--c);
		font-size: 0.76rem;
		color: var(--text-secondary);
	}
	.none {
		margin: 0;
		padding: 4px 6px;
		font-size: 0.82rem;
		color: var(--text-muted);
	}
	.add {
		display: flex;
		align-items: center;
		justify-content: center;
		gap: 5px;
		min-height: 36px;
		margin-top: 8px;
		border: 0;
		border-radius: var(--radius-sm);
		background: none;
		font-size: 0.82rem;
		color: var(--text-muted);
	}
	.add:hover {
		background: color-mix(in srgb, var(--text-primary) 6%, transparent);
		color: var(--text-primary);
	}
	@media (max-width: 1000px) {
		.week {
			grid-template-columns: 1fr;
		}
		.col {
			min-height: 0;
		}
		.i .ck {
			width: 26px;
			height: 26px;
		}
	}
</style>
