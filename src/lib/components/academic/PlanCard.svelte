<script>
	// How the courses planned by the academic engine are going: today's items, the pace and
	// anything it warns about. Shield gives the items their time; this says where they stand.
	import RichText from '$lib/math/RichText.svelte';
	import { onMount } from 'svelte';
	import { supabase } from '$lib/supabase';
	import { GraduationCap, ChevronRight, Check, TriangleAlert } from 'lucide-svelte';
	import { activityLabel, finishedRefs, isCurrent, paceLabel, sessionHref } from '$lib/academic/plan.js';

	const today = new Date().toLocaleDateString('en-CA');
	let plans = null;
	let done = new Set();
	let problem = '';

	onMount(async () => {
		const [p, s] = await Promise.all([
			supabase.from('academic_plan').select('course_id,plan').order('course_id'),
			supabase.from('academic_sessions').select('topic_id,day,status').eq('day', today)
		]);
		if (p.error) problem = "The study plan isn't set up on the database yet.";
		plans = p.data ?? [];
		done = finishedRefs(s.data, today);
	});

	const shortDay = (d) =>
		new Date(`${d}T12:00`).toLocaleDateString([], { weekday: 'short', month: 'short', day: 'numeric' });
	const count = (n, one) => `${n} ${one}${n === 1 ? '' : 's'}`;
	const next = (plan) => (plan.week ?? []).map((i) => i.day).filter((d) => d > today).sort()[0];
</script>

<section class="card plan">
	<h3><GraduationCap size={16} /> Study plan</h3>
	{#if problem}
		<p class="muted small">{problem}</p>
	{:else if plans && !plans.length}
		<p class="muted small">No study plan yet.</p>
	{:else if plans}
		{#each plans as { course_id, plan } (course_id)}
			{#if !isCurrent({ plan }, today)}
				<p class="muted small">
					The last plan is from {shortDay(plan.date)}. Publish a new one to carry on.
				</p>
			{:else}
				{@const items = plan.week.filter((i) => i.day === today)}
				<p class="pace">
					<span class="flag {plan.pace.flag}">{paceLabel(plan.pace.flag)}</span>
					<span class="muted small"
						>{count(plan.pace.topics_remaining, 'topic')} left, {count(
							plan.pace.days_remaining,
							'day'
						)} to go</span
					>
				</p>
				{#each items as i (i.topic_id)}
					{@const over = done.has(`class:${i.topic_id}`)}
					<a class="item" class:over href={sessionHref(course_id, i.topic_id)}>
						<span class="main">
							<small>{activityLabel(i.activity)} · {i.minutes} min</small>
							<strong><RichText text={i.title} /></strong>
						</span>
						{#if over}<Check size={16} />{:else}<ChevronRight size={16} />{/if}
					</a>
				{:else}
					<p class="muted small">
						Nothing today.{#if next(plan)} Next: {shortDay(next(plan))}.{/if}
					</p>
				{/each}
				{#each plan.warnings ?? [] as w (w)}
					<p class="warn small"><TriangleAlert size={14} /><span><RichText text={w} /></span></p>
				{/each}
				<p class="muted small">Planned {shortDay(plan.date)}</p>
			{/if}
		{/each}
	{/if}
</section>

<style>
	.plan {
		display: flex;
		flex-direction: column;
		gap: 8px;
		background: var(--surface);
		border: 1px solid var(--border);
		border-radius: 20px;
		padding: 18px;
		flex-shrink: 0;
	}
	h3 {
		display: flex;
		align-items: center;
		gap: 7px;
		margin: 0;
		font-size: 0.95rem;
	}
	p {
		margin: 0;
	}
	.pace {
		display: flex;
		align-items: center;
		flex-wrap: wrap;
		gap: 8px;
	}
	.flag {
		padding: 3px 10px;
		border-radius: 999px;
		border: 1px solid currentColor;
		font-size: 0.76rem;
		font-weight: 600;
		color: var(--success);
	}
	.flag.behind {
		color: var(--warning);
	}
	.flag.lock_in {
		color: var(--danger);
	}
	.item {
		display: flex;
		align-items: center;
		justify-content: space-between;
		gap: 10px;
		padding: 11px 14px;
		border-radius: 14px;
		border: 1px solid var(--border);
		background: var(--input-bg);
		color: var(--text-primary);
		text-decoration: none;
	}
	.item:hover {
		border-color: var(--border-strong);
	}
	.item :global(svg) {
		flex-shrink: 0;
		color: var(--text-muted);
	}
	.main {
		display: flex;
		flex-direction: column;
		gap: 2px;
		min-width: 0;
	}
	.main small {
		color: var(--text-muted);
	}
	.main strong {
		font-size: 0.92rem;
	}
	.over strong {
		color: var(--text-muted);
		font-weight: 500;
	}
	.item.over :global(svg) {
		color: var(--success);
	}
	.warn {
		display: flex;
		gap: 7px;
		color: var(--text-secondary);
	}
	.warn :global(svg) {
		flex-shrink: 0;
		margin-top: 2px;
		color: var(--warning);
	}
	.muted {
		color: var(--text-muted);
	}
	.small {
		font-size: 0.8rem;
	}
</style>
