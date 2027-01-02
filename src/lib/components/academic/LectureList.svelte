<script>
	// The way into a lecture without going through Today: the week the academic engine
	// planned, day by day. Each one opens its session.
	import RichText from '$lib/math/RichText.svelte';
	import { onMount } from 'svelte';
	import { supabase } from '$lib/supabase';
	import { ChevronRight } from 'lucide-svelte';
	import { activityLabel, isCurrent, sessionHref } from '$lib/academic/plan.js';

	const today = new Date().toLocaleDateString('en-CA');
	let days = null; // [[date, items]]
	let note = '';

	onMount(async () => {
		const { data, error } = await supabase.from('academic_plan').select('course_id,plan');
		if (error) return (note = "The study plan isn't set up on the database yet.");
		const items = (data ?? [])
			.filter((r) => isCurrent(r, today))
			.flatMap((r) => r.plan.week.map((i) => ({ ...i, course: r.course_id })))
			.filter((i) => i.day >= today);
		if (!items.length) return (note = 'Nothing is planned for the next few days.');
		const by = new Map();
		for (const i of items.sort((a, b) => a.day.localeCompare(b.day)))
			by.set(i.day, [...(by.get(i.day) ?? []), i]);
		days = [...by];
	});
	const name = (d) =>
		d === today
			? 'Today'
			: new Date(`${d}T12:00`).toLocaleDateString([], { weekday: 'long', month: 'short', day: 'numeric' });
</script>

<div class="list">
	<h1>Lectures</h1>
	{#if days}
		{#each days as [day, items] (day)}
			<section>
				<h2>{name(day)}</h2>
				{#each items as i (i.course + i.topic_id)}
					<a href={sessionHref(i.course, i.topic_id)}>
						<span>
							<small>{activityLabel(i.activity)} · {i.minutes} min</small>
							<strong><RichText text={i.title} /></strong>
						</span>
						<ChevronRight size={18} />
					</a>
				{/each}
			</section>
		{/each}
	{:else}
		<p>{note || 'Loading…'}</p>
	{/if}
</div>

<style>
	.list {
		width: 100%;
		max-width: 760px;
		margin: 0 auto;
		padding: 10px 20px 24px;
		box-sizing: border-box;
	}
	h1 {
		margin: 0 0 18px;
		font-size: 1.4rem;
		color: var(--text-primary);
	}
	h2 {
		margin: 0;
		font-size: 0.95rem;
		color: var(--text-secondary);
	}
	section {
		display: flex;
		flex-direction: column;
		gap: 8px;
		margin-bottom: 22px;
	}
	p {
		color: var(--text-secondary);
	}
	a {
		display: flex;
		align-items: center;
		justify-content: space-between;
		gap: 12px;
		padding: 14px 18px;
		border: 1px solid var(--border);
		border-radius: 16px;
		background: var(--surface);
		color: var(--text-primary);
		text-decoration: none;
	}
	a:hover {
		border-color: var(--border-strong);
	}
	a span {
		display: flex;
		flex-direction: column;
		gap: 2px;
		min-width: 0;
	}
	small,
	a :global(svg) {
		flex-shrink: 0;
		color: var(--text-muted);
	}
</style>
