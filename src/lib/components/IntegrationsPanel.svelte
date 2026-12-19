<script>
	// HQ > Integrations (admins only). Paste an app's keys once; the secret is
	// write-only (stored in Supabase Vault, never shown again). Then connect.
	import { onMount } from 'svelte';
	import { addToast } from '$lib/stores/toast';
	import * as integ from '$lib/integrations';
	import { Plug, Check, ExternalLink, KeyRound } from 'lucide-svelte';

	let status = {};
	let strava = { connected: false };
	let editing = {}; // provider -> true while the key form is open
	let form = Object.fromEntries(integ.INTEGRATIONS.map((p) => [p.id, { clientId: '', secret: '' }]));
	let busy = '';
	let loadError = '';

	async function refresh() {
		try {
			[status, strava] = await Promise.all([integ.loadStatus(), integ.stravaStatus()]);
			loadError = '';
		} catch (e) {
			loadError = e.message;
		}
	}
	onMount(refresh);

	function openForm(p) {
		form[p.id] = { clientId: status[p.id]?.client_id ?? '', secret: '' };
		editing[p.id] = true;
	}

	async function run(key, fn, ok) {
		busy = key;
		try {
			await fn();
			if (ok) addToast(ok, 'success');
			await refresh();
		} catch (e) {
			addToast(e.message, 'error');
		} finally {
			busy = '';
		}
	}

	async function save(p) {
		const f = form[p.id];
		await run(p.id + ':save', () => integ.saveKeys(p.id, f.clientId.trim(), f.secret.trim()), `${p.name} keys saved`);
		if (status[p.id]?.has_secret) {
			editing[p.id] = false;
			form[p.id] = { clientId: '', secret: '' }; // drop the secret from memory
		}
	}

	$: connectedTo = (id) => (id === 'strava' ? strava : { connected: false });
</script>

<section class="integrations" id="integrations">
	<h3><Plug size={18} /> Integrations</h3>
	<p class="muted small">
		Tools your departments pull data from, so nothing is typed in by hand. Keys are entered once;
		secrets are stored encrypted and never shown again.
	</p>
	{#if loadError}
		<p class="muted small">Integrations aren't set up yet ({loadError}). Run supabase-integrations.sql.</p>
	{/if}

	{#each integ.INTEGRATIONS as p (p.id)}
		{@const s = status[p.id]}
		{@const conn = connectedTo(p.id)}
		<div class="integ">
			<div class="head">
				<div class="title">
					<strong>{p.name}</strong>
					<span class="muted small">Feeds {p.feeds}</span>
				</div>
				{#if conn.connected}
					<span class="pill ok"><Check size={13} /> Connected{conn.athlete_name ? ` as ${conn.athlete_name}` : ''}</span>
				{:else if s?.has_secret}
					<span class="pill">Keys saved, not connected</span>
				{:else}
					<span class="pill off">Not set up</span>
				{/if}
			</div>

			{#if editing[p.id] || !s?.has_secret}
				<p class="muted small">
					{p.setupHint}
					<a href={p.setupUrl} target="_blank" rel="noopener">Open <ExternalLink size={12} /></a>
				</p>
				<form class="keys" on:submit|preventDefault={() => save(p)} autocomplete="off">
					<label>
						<span>Client ID</span>
						<input
							type="text"
							inputmode="text"
							bind:value={form[p.id].clientId}
							placeholder="e.g. 123456"
							spellcheck="false"
						/>
					</label>
					<label>
						<span>Client Secret</span>
						<input
							type="password"
							bind:value={form[p.id].secret}
							placeholder={s?.has_secret ? 'Saved (leave blank to keep it)' : 'Paste once, never shown again'}
							autocomplete="new-password"
							spellcheck="false"
						/>
					</label>
					<div class="row">
						<button
							class="primary"
							type="submit"
							disabled={busy === p.id + ':save' || !form[p.id].clientId.trim() || (!s?.has_secret && !form[p.id].secret.trim())}
						>
							<KeyRound size={15} /> {busy === p.id + ':save' ? 'Saving…' : 'Save keys'}
						</button>
						{#if s?.has_secret}
							<button class="ghost" type="button" on:click={() => (editing[p.id] = false)}>Cancel</button>
						{/if}
					</div>
				</form>
			{:else}
				<p class="muted small">Client ID {s.client_id} · secret saved · updated {new Date(s.updated_at).toLocaleDateString()}</p>
				<div class="row">
					{#if p.connectable}
						{#if conn.connected}
							<button
								class="ghost"
								disabled={busy === p.id + ':disc'}
								on:click={() => run(p.id + ':disc', () => integ.disconnect(p.id), `${p.name} disconnected`)}
								>Disconnect</button
							>
						{:else}
							<button
								class="primary"
								disabled={busy === p.id + ':conn'}
								on:click={() => run(p.id + ':conn', () => integ.connect(p.id))}
								>Connect {p.name}</button
							>
						{/if}
					{/if}
					<button class="ghost" on:click={() => openForm(p)}>Replace keys</button>
					<button
						class="ghost danger"
						disabled={busy === p.id + ':rm'}
						on:click={() => run(p.id + ':rm', () => integ.removeKeys(p.id), `${p.name} keys removed`)}
						>Remove keys</button
					>
				</div>
			{/if}
		</div>
	{/each}
</section>

<style>
	.integrations {
		background: var(--surface);
		border: 1px solid var(--border);
		border-radius: 18px;
		padding: 18px;
		box-shadow: var(--shadow);
		margin-top: 20px;
	}
	.integrations h3 {
		display: flex;
		align-items: center;
		gap: 8px;
		margin: 0 0 6px;
		font-size: 0.95rem;
		font-weight: 600;
	}
	.integ {
		border: 1px solid var(--border);
		border-radius: 12px;
		padding: 14px 16px;
		margin-top: 12px;
		background: var(--surface-hover);
	}
	.head {
		display: flex;
		align-items: center;
		justify-content: space-between;
		gap: 12px;
	}
	.title {
		display: flex;
		flex-direction: column;
		gap: 2px;
	}
	.pill {
		display: inline-flex;
		align-items: center;
		gap: 4px;
		font-size: 0.8rem;
		padding: 4px 10px;
		border-radius: 999px;
		background: var(--nav-active-bg);
		color: var(--text-secondary);
		white-space: nowrap;
	}
	.pill.ok {
		color: var(--success);
	}
	.pill.off {
		color: var(--text-muted);
	}
	.keys {
		display: grid;
		grid-template-columns: 1fr 1fr;
		gap: 10px;
		margin-top: 8px;
	}
	.keys label {
		display: flex;
		flex-direction: column;
		gap: 4px;
		font-size: 0.85rem;
		color: var(--text-secondary);
	}
	.keys input {
		background: var(--input-bg);
		border: 1px solid var(--border-strong);
		border-radius: 8px;
		color: var(--text-primary);
		padding: 9px 11px;
		font: inherit;
	}
	.keys .row {
		grid-column: 1 / -1;
	}
	.row {
		display: flex;
		gap: 8px;
		flex-wrap: wrap;
		margin-top: 8px;
	}
	button {
		display: inline-flex;
		align-items: center;
		gap: 6px;
		border-radius: 8px;
		padding: 8px 14px;
		font: inherit;
		font-weight: 600;
		cursor: pointer;
	}
	.primary {
		background: var(--color-primary);
		color: var(--on-primary);
		border: none;
	}
	.ghost {
		background: transparent;
		color: var(--text-secondary);
		border: 1px solid var(--border-strong);
	}
	.danger {
		color: var(--danger);
	}
	button:disabled {
		opacity: 0.5;
		cursor: default;
	}
	a {
		color: var(--color-primary);
		display: inline-flex;
		align-items: center;
		gap: 2px;
	}
	.muted {
		color: var(--text-muted);
	}
	.small {
		font-size: 0.85rem;
	}
	@media (max-width: 640px) {
		.keys {
			grid-template-columns: 1fr;
		}
	}
</style>
