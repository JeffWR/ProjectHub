<script>
	// HQ banner for the company: who has something to pitch, and the button that
	// starts the morning meeting. Quietly hides itself until the company SQL is run.
	import { onMount } from 'svelte';
	import * as hq from '$lib/hq';
	import ManagerAvatar from '$lib/components/ManagerAvatar.svelte';
	import { Presentation, Users } from 'lucide-svelte';

	let company = undefined;
	onMount(async () => {
		try {
			company = await hq.loadCompany();
		} catch {
			company = null;
		}
	});
	// One face per branch; the number is how many of its managers' pitches are waiting.
	$: depts = (company?.tree ?? []).map((b) => ({ ...b, mslugs: b.managers.map((m) => m.slug) }));
	$: waiting = (d) => company.pitches.filter((p) => d.mslugs.includes(p.manager_slug) && p.decision === 'pending').length;
	$: total = (company?.pitches ?? []).filter((p) => p.decision === 'pending').length;
</script>

{#if company === null}
	<div class="banner off small">
		<Presentation size={16} /> Company mode is off. Run <code>supabase-hq-company.sql</code> to run HQ as a company: branches, managers who pitch by voice, a morning meeting.
	</div>
{:else if company}
	<section class="banner">
		<div class="faces">
			{#each depts as d (d.id)}
				<div class="face" title="{d.name}: {waiting(d)} to pitch">
					<ManagerAvatar dept={d} size={44} />
					{#if waiting(d)}<span class="n">{waiting(d)}</span>{/if}
				</div>
			{/each}
		</div>
		<div class="text">
			<strong>{total ? `${total} pitch${total > 1 ? 'es' : ''} waiting` : 'No new pitches'}</strong>
			<span class="muted small">{depts.length ? depts.map((d) => d.name).join(' · ') : 'Build your company to start'}</span>
		</div>
		<a class="ghost" href="/hq/company"><Users size={15} /> Company</a>
		<a class="primary" href="/hq/meeting"><Presentation size={15} /> Morning meeting</a>
	</section>
{/if}

<style>
	.banner {
		display: flex;
		align-items: center;
		gap: 16px;
		background: var(--surface);
		border: 1px solid var(--border);
		border-radius: 20px;
		padding: 12px 18px;
		flex-wrap: wrap;
	}
	.banner.off {
		color: var(--text-secondary);
		padding: 10px 16px;
		gap: 8px;
	}
	.faces {
		display: flex;
	}
	.face {
		position: relative;
		margin-right: -6px;
	}
	.n {
		position: absolute;
		top: -4px;
		right: 2px;
		background: var(--color-primary);
		color: #fff;
		border-radius: 10px;
		font-size: 0.7rem;
		font-weight: 700;
		padding: 1px 6px;
	}
	.text {
		flex: 1;
		display: flex;
		flex-direction: column;
		margin-left: 10px;
	}
	.primary,
	.ghost {
		display: inline-flex;
		align-items: center;
		gap: 6px;
		border-radius: 30px;
		padding: 9px 18px;
		font-weight: 600;
		text-decoration: none;
		font-size: 0.9rem;
	}
	.primary {
		background: var(--color-primary);
		color: #fff;
	}
	.ghost {
		background: var(--surface-hover);
		color: var(--text-primary);
	}
	.muted {
		color: var(--text-secondary);
	}
	.small {
		font-size: 0.8rem;
	}
</style>
