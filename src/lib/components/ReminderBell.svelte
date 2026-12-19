<script>
	import { onMount } from 'svelte';
	import { Bell, BellDot, Check, Clock } from 'lucide-svelte';
	import { user } from '$lib/stores/auth';
	import { loadDue, markDone, snooze, fmtDue } from '$lib/reminders';

	let due = [];
	let open = false;
	let bellEl;

	async function refresh() {
		if (!$user) return;
		try { due = await loadDue(); } catch { due = []; }
	}

	onMount(() => {
		refresh();
		const t = setInterval(() => document.visibilityState === 'visible' && refresh(), 60_000);

		function onDocClick(e) {
			if (open && bellEl && !bellEl.contains(e.target)) open = false;
		}
		document.addEventListener('click', onDocClick);
		return () => { clearInterval(t); document.removeEventListener('click', onDocClick); };
	});

	$: if ($user) refresh();

	async function done(id) {
		await markDone(id);
		await refresh();
	}

	async function snooze1h(id) {
		await snooze(id, 1);
		await refresh();
	}
</script>

{#if $user}
	<div class="bell-wrap" bind:this={bellEl}>
		<button
			class="bell-btn"
			class:has-due={due.length > 0}
			on:click|stopPropagation={() => (open = !open)}
			title="Reminders"
			aria-label="Reminders"
		>
			{#if due.length > 0}
				<BellDot size={20} />
				<span class="badge">{due.length > 9 ? '9+' : due.length}</span>
			{:else}
				<Bell size={20} />
			{/if}
		</button>

		{#if open}
			<div class="dropdown" role="dialog" aria-label="Due reminders">
				<div class="dropdown-header">
					<span>Due reminders</span>
					<a href="/reminders" on:click={() => (open = false)}>Manage all →</a>
				</div>

				{#if due.length === 0}
					<p class="empty">All caught up!</p>
				{:else}
					<ul>
						{#each due as r (r.id)}
							<li>
								<div class="r-title">{r.title}</div>
								<div class="r-due">{fmtDue(r.due)}</div>
								<div class="r-actions">
									<button class="act done-btn" on:click={() => done(r.id)} title="Mark done">
										<Check size={14} /> Done
									</button>
									<button class="act snooze-btn" on:click={() => snooze1h(r.id)} title="Snooze 1 hour">
										<Clock size={14} /> 1h
									</button>
								</div>
							</li>
						{/each}
					</ul>
				{/if}
			</div>
		{/if}
	</div>
{/if}

<style>
	.bell-wrap {
		position: relative;
	}

	.bell-btn {
		background: var(--surface);
		border: 1px solid var(--border-strong);
		color: var(--text-secondary);
		width: 44px;
		height: 44px;
		border-radius: 50%;
		cursor: pointer;
		display: flex;
		align-items: center;
		justify-content: center;
		transition: 0.2s;
		position: relative;
	}

	.bell-btn:hover {
		background: var(--surface-hover);
		color: var(--text-primary);
	}

	.bell-btn.has-due {
		color: #f59e0b;
		border-color: rgba(245, 158, 11, 0.4);
	}

	.badge {
		position: absolute;
		top: 4px;
		right: 4px;
		background: #ef4444;
		color: #fff;
		font-size: 0.6rem;
		font-weight: 700;
		line-height: 1;
		padding: 1px 4px;
		border-radius: 10px;
		min-width: 14px;
		text-align: center;
	}

	.dropdown {
		position: absolute;
		top: calc(100% + 10px);
		right: 0;
		width: 300px;
		background: var(--surface-modal);
		border: 1px solid var(--border-strong);
		border-radius: 16px;
		backdrop-filter: blur(20px);
		-webkit-backdrop-filter: blur(20px);
		box-shadow: 0 8px 32px rgba(0, 0, 0, 0.3);
		z-index: 200;
		overflow: hidden;
	}

	.dropdown-header {
		display: flex;
		justify-content: space-between;
		align-items: center;
		padding: 14px 16px 10px;
		border-bottom: 1px solid var(--border);
		font-size: 0.85rem;
		font-weight: 600;
		color: var(--text-primary);
	}

	.dropdown-header a {
		font-size: 0.75rem;
		font-weight: 500;
		color: var(--text-muted);
		text-decoration: none;
		padding: 0;
		border-radius: 0;
		background: none;
		border: none;
	}

	.dropdown-header a:hover {
		color: var(--text-primary);
	}

	.empty {
		padding: 16px;
		text-align: center;
		color: var(--text-muted);
		font-size: 0.85rem;
		margin: 0;
	}

	ul {
		list-style: none;
		padding: 0;
		margin: 0;
		max-height: 320px;
		overflow-y: auto;
	}

	li {
		padding: 10px 16px;
		border-bottom: 1px solid var(--border);
	}

	li:last-child {
		border-bottom: none;
	}

	.r-title {
		font-size: 0.85rem;
		font-weight: 600;
		color: var(--text-primary);
		margin-bottom: 2px;
		white-space: nowrap;
		overflow: hidden;
		text-overflow: ellipsis;
	}

	.r-due {
		font-size: 0.75rem;
		color: #f59e0b;
		margin-bottom: 6px;
	}

	.r-actions {
		display: flex;
		gap: 6px;
	}

	.act {
		display: flex;
		align-items: center;
		gap: 4px;
		font-size: 0.75rem;
		font-weight: 600;
		padding: 4px 10px;
		border-radius: 20px;
		border: 1px solid var(--border-strong);
		cursor: pointer;
		background: var(--surface);
		color: var(--text-secondary);
		font-family: 'Poppins', sans-serif;
		transition: 0.15s;
	}

	.act:hover {
		background: var(--surface-hover);
		color: var(--text-primary);
	}

	.done-btn:hover {
		border-color: rgba(34, 197, 94, 0.4);
		color: #22c55e;
	}

	.snooze-btn:hover {
		border-color: rgba(99, 102, 241, 0.4);
		color: #818cf8;
	}
</style>
