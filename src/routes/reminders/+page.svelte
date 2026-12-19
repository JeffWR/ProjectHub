<script>
	import { onMount } from 'svelte';
	import { user } from '$lib/stores/auth';
	import { addToast } from '$lib/stores/toast';
	import { Bell, Shield, Plus, Check, Clock, Trash2, RefreshCw } from 'lucide-svelte';
	import * as rem from '$lib/reminders';

	let data = null;
	let loading = false;
	let loadError = '';

	let form = {
		title: '',
		due: '',
		repeat: 'none',
		channel: 'app',
		source: 'order',
	};

	async function refresh() {
		if (!$user) return;
		loading = true;
		try {
			data = await rem.loadAll();
			loadError = '';
		} catch (e) {
			loadError = e.message;
		} finally {
			loading = false;
		}
	}

	onMount(() => {
		const t = setInterval(() => document.visibilityState === 'visible' && refresh(), 60_000);
		return () => clearInterval(t);
	});

	$: if ($user && !data && !loading && !loadError) refresh();

	async function act(fn, ok) {
		try {
			await fn();
			if (ok) addToast(ok, 'success');
			await refresh();
		} catch (e) {
			addToast(e.message, 'error');
		}
	}

	function submit() {
		if (!form.title.trim() || !form.due) return;
		act(async () => {
			await rem.addReminder({
				title: form.title.trim(),
				due: new Date(form.due).toISOString(),
				repeat: form.repeat,
				channel: form.channel,
				source: form.source,
			});
			form = { title: '', due: '', repeat: 'none', channel: 'app', source: 'order' };
		}, 'Reminder added');
	}

	function done(id) {
		act(() => rem.markDone(id), 'Done');
	}

	function snooze1h(id) {
		act(() => rem.snooze(id, 1), 'Snoozed 1h');
	}

	function snooze24h(id) {
		act(() => rem.snooze(id, 24), 'Snoozed 24h');
	}

	function del(id) {
		act(() => rem.deleteReminder(id));
	}

	const SOURCE_LABEL = { task: 'Task', deadline: 'Deadline', training: 'Training', order: 'Order' };
	const REPEAT_LABEL = { none: 'Once', daily: 'Daily', weekly: 'Weekly' };

	$: now = new Date();
	$: rows = data?.rows ?? [];
	$: overdue  = rows.filter((r) => !r.done && new Date(r.due) <= now && (!r.snoozed_until || new Date(r.snoozed_until) <= now));
	$: upcoming = rows.filter((r) => !r.done && (new Date(r.due) > now || (r.snoozed_until && new Date(r.snoozed_until) > now)));
	$: done_rows = rows.filter((r) => r.done);

	// Default due = now + 1 hour (rounded to minute) for the form
	$: defaultDue = (() => {
		const d = new Date(Date.now() + 3_600_000);
		d.setSeconds(0, 0);
		return d.toISOString().slice(0, 16);
	})();
</script>

<svelte:head><title>Reminders · ProjectHub</title></svelte:head>

{#if !$user}
	<div class="center-msg">
		<Shield size={40} />
		<h2>Sign in to see your reminders</h2>
		<p>Use the profile button (top right) to sign in.</p>
	</div>
{:else if data?.private}
	<div class="center-msg">
		<Shield size={40} />
		<h2>Reminders are private</h2>
		<p>This feature belongs to the site's owner.</p>
	</div>
{:else if !data}
	<div class="center-msg">
		{#if loadError}
			<h2>Reminders not set up</h2>
			<p>{loadError}</p>
			<p class="muted">Run <code>supabase-reminders.sql</code> in the Supabase SQL editor, then reload.</p>
		{:else}
			<p>Loading…</p>
		{/if}
	</div>
{:else}
	<div class="page">
		<header class="page-header">
			<h1><Bell size={22} /> Reminders</h1>
			{#if overdue.length > 0}
				<span class="overdue-chip">{overdue.length} overdue</span>
			{/if}
		</header>

		<div class="grid">
			<!-- ADD FORM -->
			<section class="card">
				<h3><Plus size={18} /> New reminder</h3>
				<form on:submit|preventDefault={submit} class="form">
					<input
						placeholder="What do you need to remember?"
						bind:value={form.title}
						maxlength="200"
					/>
					<div class="row">
						<label class="field-label">
							Due
							<input
								type="datetime-local"
								bind:value={form.due}
								placeholder={defaultDue}
							/>
						</label>
					</div>
					<div class="row">
						<select bind:value={form.repeat} title="Repeat">
							{#each rem.REPEAT as r}
								<option value={r}>{REPEAT_LABEL[r]}</option>
							{/each}
						</select>
						<select bind:value={form.channel} title="Channel">
							<option value="app">In-app</option>
							<option value="email">Email</option>
						</select>
						<select bind:value={form.source} title="Source">
							{#each rem.SOURCE as s}
								<option value={s}>{SOURCE_LABEL[s]}</option>
							{/each}
						</select>
					</div>
					<button class="primary" type="submit" disabled={!form.title.trim() || !form.due}>
						Add reminder
					</button>
				</form>
			</section>

			<!-- LIST -->
			<section class="card list-card">
				<!-- OVERDUE -->
				{#if overdue.length > 0}
					<div class="section-label overdue-label">Overdue</div>
					{#each overdue as r (r.id)}
						<div class="reminder overdue-row">
							<div class="r-info">
								<span class="r-title">{r.title}</span>
								<span class="r-meta">
									{rem.fmtDue(r.due)} ·
									<span class="chip src-{r.source}">{SOURCE_LABEL[r.source]}</span>
									{#if r.repeat !== 'none'}<span class="chip repeat">{REPEAT_LABEL[r.repeat]}</span>{/if}
									{#if r.channel === 'email'}<span class="chip email">Email</span>{/if}
								</span>
							</div>
							<div class="r-actions">
								<button class="act" on:click={() => done(r.id)} title="Mark done"><Check size={14} /></button>
								<button class="act" on:click={() => snooze1h(r.id)} title="Snooze 1h"><Clock size={14} />1h</button>
								<button class="act" on:click={() => snooze24h(r.id)} title="Snooze 24h"><Clock size={14} />24h</button>
								<button class="act del" on:click={() => del(r.id)} title="Delete"><Trash2 size={14} /></button>
							</div>
						</div>
					{/each}
				{/if}

				<!-- UPCOMING -->
				{#if upcoming.length > 0}
					<div class="section-label">Upcoming</div>
					{#each upcoming as r (r.id)}
						<div class="reminder">
							<div class="r-info">
								<span class="r-title">{r.title}</span>
								<span class="r-meta">
									{rem.fmtDue(r.snoozed_until ?? r.due)}
									{#if r.snoozed_until} (snoozed){/if}
									·
									<span class="chip src-{r.source}">{SOURCE_LABEL[r.source]}</span>
									{#if r.repeat !== 'none'}<span class="chip repeat">{REPEAT_LABEL[r.repeat]}</span>{/if}
									{#if r.channel === 'email'}<span class="chip email">Email</span>{/if}
								</span>
							</div>
							<div class="r-actions">
								<button class="act" on:click={() => done(r.id)} title="Mark done"><Check size={14} /></button>
								<button class="act del" on:click={() => del(r.id)} title="Delete"><Trash2 size={14} /></button>
							</div>
						</div>
					{/each}
				{/if}

				{#if overdue.length === 0 && upcoming.length === 0}
					<p class="empty">No active reminders — add one on the left.</p>
				{/if}

				<!-- DONE -->
				{#if done_rows.length > 0}
					<details class="done-section">
						<summary>Done ({done_rows.length})</summary>
						{#each done_rows.slice(0, 20) as r (r.id)}
							<div class="reminder done-row">
								<div class="r-info">
									<span class="r-title done-title">{r.title}</span>
									<span class="r-meta">{rem.fmtDue(r.due)}</span>
								</div>
								<div class="r-actions">
									<button class="act" on:click={() => del(r.id)} title="Delete"><Trash2 size={14} /></button>
								</div>
							</div>
						{/each}
					</details>
				{/if}
			</section>
		</div>
	</div>
{/if}

<style>
	.center-msg {
		display: flex;
		flex-direction: column;
		align-items: center;
		justify-content: center;
		gap: 12px;
		text-align: center;
		padding: 40px;
		color: var(--text-secondary);
	}
	.center-msg h2 { margin: 0; color: var(--text-primary); }
	.center-msg p  { margin: 0; }
	.muted { color: var(--text-muted); font-size: 0.85rem; }
	code  { background: var(--surface); padding: 2px 6px; border-radius: 4px; font-size: 0.8rem; }

	.page {
		padding: 24px 32px;
		max-width: 1100px;
		width: 100%;
		margin: 0 auto;
		height: 100%;
		overflow-y: auto;
		box-sizing: border-box;
	}

	.page-header {
		display: flex;
		align-items: center;
		gap: 12px;
		margin-bottom: 24px;
	}

	.page-header h1 {
		margin: 0;
		font-size: 1.4rem;
		font-weight: 700;
		display: flex;
		align-items: center;
		gap: 10px;
	}

	.overdue-chip {
		background: rgba(239, 68, 68, 0.2);
		color: #ef4444;
		border: 1px solid rgba(239, 68, 68, 0.3);
		padding: 4px 12px;
		border-radius: 20px;
		font-size: 0.8rem;
		font-weight: 600;
	}

	.grid {
		display: grid;
		grid-template-columns: 320px 1fr;
		gap: 20px;
		align-items: start;
	}

	.card {
		background: var(--surface);
		border: 1px solid var(--border);
		border-radius: 20px;
		padding: 24px;
		backdrop-filter: blur(10px);
		-webkit-backdrop-filter: blur(10px);
	}

	.card h3 {
		margin: 0 0 16px;
		font-size: 1rem;
		font-weight: 600;
		display: flex;
		align-items: center;
		gap: 8px;
	}

	.form {
		display: flex;
		flex-direction: column;
		gap: 10px;
	}

	.form input, .form select {
		background: var(--input-bg);
		border: 1px solid var(--border-strong);
		border-radius: 10px;
		color: var(--text-primary);
		padding: 10px 14px;
		font-size: 0.9rem;
		font-family: 'Poppins', sans-serif;
		width: 100%;
		box-sizing: border-box;
	}

	.form input:focus, .form select:focus {
		outline: none;
		border-color: var(--color-primary);
	}

	.field-label {
		font-size: 0.75rem;
		color: var(--text-muted);
		display: flex;
		flex-direction: column;
		gap: 4px;
		width: 100%;
	}

	.row {
		display: flex;
		gap: 8px;
	}

	.row select { flex: 1; }

	.primary {
		background: var(--color-primary);
		color: white;
		border: none;
		padding: 10px 20px;
		border-radius: 10px;
		font-size: 0.9rem;
		font-weight: 600;
		cursor: pointer;
		font-family: 'Poppins', sans-serif;
		transition: 0.2s;
	}

	.primary:hover:not(:disabled) { opacity: 0.9; }
	.primary:disabled { opacity: 0.4; cursor: default; }

	.list-card { padding: 20px; }

	.section-label {
		font-size: 0.75rem;
		font-weight: 600;
		text-transform: uppercase;
		letter-spacing: 0.08em;
		color: var(--text-muted);
		padding: 10px 4px 6px;
		border-top: 1px solid var(--border);
		margin-top: 4px;
	}

	.section-label:first-child { border-top: none; margin-top: 0; }

	.overdue-label { color: #f59e0b; }

	.reminder {
		display: flex;
		justify-content: space-between;
		align-items: center;
		gap: 12px;
		padding: 10px 4px;
		border-bottom: 1px solid var(--border);
	}

	.reminder:last-of-type { border-bottom: none; }

	.overdue-row { background: rgba(245, 158, 11, 0.06); border-radius: 10px; padding: 10px 8px; }

	.r-info {
		display: flex;
		flex-direction: column;
		gap: 2px;
		min-width: 0;
	}

	.r-title {
		font-size: 0.9rem;
		font-weight: 600;
		color: var(--text-primary);
		white-space: nowrap;
		overflow: hidden;
		text-overflow: ellipsis;
	}

	.done-title { opacity: 0.5; text-decoration: line-through; }

	.r-meta {
		font-size: 0.75rem;
		color: var(--text-muted);
		display: flex;
		align-items: center;
		gap: 6px;
		flex-wrap: wrap;
	}

	.overdue-row .r-meta { color: #f59e0b; }

	.chip {
		padding: 1px 7px;
		border-radius: 10px;
		font-size: 0.7rem;
		font-weight: 600;
		background: var(--surface-hover);
		color: var(--text-secondary);
	}

	.chip.src-training { background: rgba(59, 130, 246, 0.15); color: #60a5fa; }
	.chip.src-deadline { background: rgba(239, 68, 68, 0.15);  color: #f87171; }
	.chip.src-task     { background: rgba(34, 197, 94, 0.15);  color: #4ade80; }
	.chip.repeat       { background: rgba(168, 85, 247, 0.15); color: #c084fc; }
	.chip.email        { background: rgba(245, 158, 11, 0.15); color: #fbbf24; }

	.r-actions {
		display: flex;
		gap: 4px;
		flex-shrink: 0;
	}

	.act {
		display: flex;
		align-items: center;
		gap: 3px;
		background: var(--surface);
		border: 1px solid var(--border-strong);
		color: var(--text-secondary);
		padding: 5px 8px;
		border-radius: 8px;
		font-size: 0.75rem;
		font-weight: 600;
		cursor: pointer;
		font-family: 'Poppins', sans-serif;
		transition: 0.15s;
	}

	.act:hover { background: var(--surface-hover); color: var(--text-primary); }
	.act.del:hover { border-color: rgba(239, 68, 68, 0.4); color: #ef4444; }

	.done-row { opacity: 0.6; }

	.empty {
		padding: 24px;
		text-align: center;
		color: var(--text-muted);
		font-size: 0.85rem;
	}

	details.done-section {
		margin-top: 12px;
		border-top: 1px solid var(--border);
		padding-top: 8px;
	}

	details summary {
		font-size: 0.8rem;
		color: var(--text-muted);
		cursor: pointer;
		padding: 4px;
		user-select: none;
	}

	details summary:hover { color: var(--text-primary); }

	@media (max-width: 768px) {
		.page { padding: 16px; }

		.grid {
			grid-template-columns: 1fr;
		}
	}
</style>
