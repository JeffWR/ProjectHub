<script>
	// The Lecture page's list: the week the academic engine planned, day by day, with the pace
	// and anything it warns about. This is the only way into a session. Today gives the same
	// items their time in the day and links here.
	import RichText from '$lib/math/RichText.svelte';
	import { onMount } from 'svelte';
	import { supabase } from '$lib/supabase';
	import { ChevronRight, Check, TriangleAlert } from 'lucide-svelte';
	import { activityLabel, finishedRefs, isCurrent, paceLabel, sessionHref } from '$lib/academic/plan.js';

	const today = new Date().toLocaleDateString('en-CA');
	let plans = [];
	let days = [];
	let done = new Set();
	let note = 'Loading…';

	onMount(async () => {
		const [p, s] = await Promise.all([
			supabase.from('academic_plan').select('course_id,plan').order('course_id'),
			supabase.from('academic_sessions').select('topic_id,day,status').eq('day', today)
		]);
		if (p.error) return (note = "The study plan isn't set up on the database yet.");
		done = finishedRefs(s.data, today);
		plans = p.data.filter((r) => isCurrent(r, today));
		const last = p.data.map((r) => r.plan.date).sort().at(-1);
		if (!plans.length)
			return (note = last
				? `The last plan is from ${name(last)}. Publish a new one to carry on.`
				: 'No study plan yet.');
		const by = new Map();
		for (const r of plans)
			for (const i of r.plan.week)
				if (i.day >= today) by.set(i.day, [...(by.get(i.day) ?? []), { ...i, course: r.course_id }]);
		days = [...by].sort(([a], [b]) => a.localeCompare(b));
		note = days.length ? '' : 'Nothing is planned for the next few days.';
	});
	const name = (d) =>
		d === today
			? 'Today'
			: new Date(`${d}T12:00`).toLocaleDateString([], { weekday: 'long', month: 'short', day: 'numeric' });
	const count = (n, one) => `${n} ${one}${n === 1 ? '' : 's'}`;
</script>

<div class="list">
	<h1>Lectures</h1>
	{#each plans as { course_id, plan } (course_id)}
		<p class="pace">
			<span class="flag {plan.pace.flag}">{paceLabel(plan.pace.flag)}</span>
			{count(plan.pace.topics_remaining, 'topic')} left, {count(plan.pace.days_remaining, 'day')} to go
		</p>
		{#each plan.warnings ?? [] as w (w)}
			<p class="warn"><TriangleAlert size={15} /><span><RichText text={w} /></span></p>
		{/each}
	{/each}
	<div class="days">
	{#each days as [day, items] (day)}
		<section>
			<h2>{name(day)}</h2>
			{#each items as i (i.course + i.topic_id)}
				{@const over = day === today && done.has(`class:${i.topic_id}`)}
				<a class:over href={sessionHref(i.course, i.topic_id)}>
					<span>
						<small>{activityLabel(i.activity)} · {i.minutes} min</small>
						<strong><RichText text={i.title} /></strong>
					</span>
					{#if over}<Check size={18} aria-label="Done" />{:else}<ChevronRight size={18} />{/if}
				</a>
			{/each}
		</section>
	{/each}
	</div>
	{#if note}<p>{note}</p>{/if}
</div>

<style>
	.list {
		width: 100%;
		max-width: 1560px;
		margin: 0 auto;
		padding: 10px 20px 24px;
		box-sizing: border-box;
	}
	.days {
		display: grid;
		grid-template-columns: repeat(auto-fill, minmax(min(100%, 340px), 1fr));
		gap: 4px 28px;
		align-items: start;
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
	.pace {
		display: flex;
		align-items: center;
		flex-wrap: wrap;
		gap: 10px;
		margin: 0 0 10px;
		font-size: 0.9rem;
	}
	.flag {
		padding: 3px 10px;
		border-radius: 999px;
		border: 1px solid currentColor;
		font-size: 0.78rem;
		font-weight: 600;
		color: var(--success);
	}
	.flag.behind {
		color: var(--warning);
	}
	.flag.lock_in {
		color: var(--danger);
	}
	.warn {
		display: flex;
		gap: 8px;
		margin: 0 0 8px;
		font-size: 0.86rem;
	}
	.warn :global(svg) {
		flex-shrink: 0;
		margin-top: 2px;
		color: var(--warning);
	}
	section {
		display: flex;
		flex-direction: column;
		gap: 8px;
		margin-top: 22px;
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
	.over strong {
		color: var(--text-muted);
		font-weight: 500;
	}
	.over :global(svg) {
		color: var(--success);
	}
</style>
