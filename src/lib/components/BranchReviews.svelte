<script>
	import { onMount } from 'svelte';
	import { supabase } from '$lib/supabase';
	import { addToast } from '$lib/stores/toast';
	import { GitBranch, ExternalLink, GitCompare, Check, X, Clock, RefreshCw } from 'lucide-svelte';

	const REPOS = [
		{ full: 'JeffWR/ProjectHub', base: 'claude/agent-hq' },
		{ full: 'JeffWR/overnight-agent', base: 'claude/project-thread-tq7d63' }
	];

	let items = [];
	let decisions = {};
	let notes = {};
	let loading = true;
	let fetchError = '';

	onMount(async () => {
		await loadDecisions();
		await fetchBranches();
	});

	async function loadDecisions() {
		const { data, error } = await supabase.from('hq_branch_reviews').select('*');
		if (error) {
			console.warn('branch reviews load:', error.message);
			return;
		}
		if (!data) return;
		const d = {};
		const n = {};
		for (const r of data) {
			const k = `${r.repo}/${r.branch}`;
			d[k] = { decision: r.decision, note: r.note };
			n[k] = r.note;
		}
		decisions = d;
		notes = n;
	}

	async function fetchBranches() {
		loading = true;
		fetchError = '';
		const all = [];

		for (const { full, base } of REPOS) {
			let res;
			try {
				res = await fetch(`https://api.github.com/repos/${full}/branches?per_page=100`);
			} catch (e) {
				fetchError = 'Network error fetching branches';
				continue;
			}
			if (res.status === 403 || res.status === 429) {
				fetchError = 'GitHub rate limit — try again in 1 min';
				break;
			}
			if (!res.ok) continue;

			const list = await res.json();
			const overnight = list.filter((b) => b.name.startsWith('overnight/'));

			for (const b of overnight) {
				let message = b.commit.sha.slice(0, 7);
				let date = null;
				try {
					const cr = await fetch(b.commit.url);
					if (cr.ok) {
						const c = await cr.json();
						message = c.commit?.message?.split('\n')[0] ?? message;
						date = c.commit?.committer?.date ?? c.commit?.author?.date ?? null;
					} else if (cr.status === 403 || cr.status === 429) {
						if (!fetchError) fetchError = 'GitHub rate limit on commit fetch';
					}
				} catch (_) {}

				// GitHub compare URLs don't need encoding for slashes, but do for special chars
				const enc = (s) => s.replace(/ /g, '%20');
				all.push({
					repo: full,
					branch: b.name,
					sha: b.commit.sha,
					message,
					date,
					compareUrl: `https://github.com/${full}/compare/${enc(base)}...${enc(b.name)}`,
					prUrl: `https://github.com/${full}/compare/${enc(base)}...${enc(b.name)}?expand=1`
				});
			}
		}

		items = all;
		loading = false;
	}

	async function decide(repo, branch, decision) {
		const key = `${repo}/${branch}`;
		const note = notes[key] ?? '';
		const { error } = await supabase
			.from('hq_branch_reviews')
			.upsert({ repo, branch, decision, note }, { onConflict: 'user_id,repo,branch' });
		if (error) {
			addToast(error.message, 'error');
			return;
		}
		decisions = { ...decisions, [key]: { decision, note } };
		addToast(
			decision === 'keep'
				? `Keep: ${branch}`
				: decision === 'drop'
					? `Drop: ${branch}`
					: `Later: ${branch}`,
			'success'
		);
	}

	function relTime(ts) {
		if (!ts) return '';
		const s = Math.round((Date.now() - new Date(ts).getTime()) / 1000);
		if (s < 60) return 'just now';
		if (s < 3600) return `${Math.round(s / 60)}m ago`;
		if (s < 86400) return `${Math.round(s / 3600)}h ago`;
		return `${Math.round(s / 86400)}d ago`;
	}

	const shortRepo = (full) => full.split('/')[1];
</script>

<div class="br-header">
	<h3><GitBranch size={18} /> Branches to review</h3>
	<button class="refresh-btn" on:click={fetchBranches} disabled={loading} title="Refresh">
		<span class="spin-wrap" class:spinning={loading}><RefreshCw size={14} /></span>
	</button>
</div>

{#if loading}
	<p class="muted small">Fetching branches…</p>
{:else if fetchError}
	<p class="muted small warn-text">{fetchError}</p>
{:else if items.length === 0}
	<p class="muted small">No overnight/* branches found in either repo.</p>
{:else}
	<div class="branch-list">
		{#each items as item (item.repo + '/' + item.branch)}
			{@const key = `${item.repo}/${item.branch}`}
			{@const dec = decisions[key]}
			<div class="branch-item {dec ? dec.decision : ''}">
				<div class="branch-top">
					<span class="repo-tag">{shortRepo(item.repo)}</span>
					<span class="branch-name">{item.branch.replace('overnight/', '')}</span>
					{#if dec}<span class="badge dec-{dec.decision}">{dec.decision}</span>{/if}
					<div class="spacer"></div>
					{#if item.date}<span class="muted small">{relTime(item.date)}</span>{/if}
					<a
						href={item.compareUrl}
						target="_blank"
						rel="noreferrer"
						class="link-btn"
						title="Compare against base"
					>
						<GitCompare size={13} /> Compare
					</a>
					<a
						href={item.prUrl}
						target="_blank"
						rel="noreferrer"
						class="link-btn accent"
						title="Open pull request"
					>
						<ExternalLink size={13} /> Open PR
					</a>
				</div>
				<p class="commit-msg">{item.message}</p>
				<div class="branch-actions">
					<input
						class="note-input"
						placeholder="Note (optional)"
						value={notes[key] ?? ''}
						on:input={(e) => {
							notes = { ...notes, [key]: e.target.value };
						}}
					/>
					<button
						class="verdict keep {dec?.decision === 'keep' ? 'active' : ''}"
						on:click={() => decide(item.repo, item.branch, 'keep')}
					>
						<Check size={13} /> Keep
					</button>
					<button
						class="verdict later {dec?.decision === 'later' ? 'active' : ''}"
						on:click={() => decide(item.repo, item.branch, 'later')}
					>
						<Clock size={13} /> Later
					</button>
					<button
						class="verdict drop {dec?.decision === 'drop' ? 'active' : ''}"
						on:click={() => decide(item.repo, item.branch, 'drop')}
					>
						<X size={13} /> Drop
					</button>
				</div>
			</div>
		{/each}
	</div>
{/if}

<style>
	.br-header {
		display: flex;
		align-items: center;
		margin: 0 0 12px;
	}
	.br-header h3 {
		flex: 1;
		display: flex;
		align-items: center;
		gap: 8px;
		margin: 0;
		font-size: 1rem;
	}
	.refresh-btn {
		background: none;
		border: none;
		color: var(--text-muted);
		cursor: pointer;
		padding: 4px;
		border-radius: 6px;
		display: flex;
	}
	.refresh-btn:hover {
		color: var(--text-primary);
		background: var(--surface-hover);
	}
	.refresh-btn:disabled {
		opacity: 0.4;
		cursor: default;
	}
	.spin-wrap {
		display: inline-flex;
	}
	.spinning {
		animation: spin 1s linear infinite;
	}
	@keyframes spin {
		to {
			transform: rotate(360deg);
		}
	}
	.branch-list {
		display: grid;
		grid-template-columns: repeat(auto-fill, minmax(340px, 1fr));
		gap: 8px;
	}
	.branch-item {
		background: var(--surface);
		border: 1px solid var(--border);
		border-radius: 12px;
		padding: 12px 14px;
		display: flex;
		flex-direction: column;
		gap: 6px;
		transition: border-color 0.15s;
	}
	.branch-item.keep {
		border-color: rgba(110, 231, 160, 0.4);
	}
	.branch-item.drop {
		border-color: rgba(255, 80, 80, 0.3);
		opacity: 0.65;
	}
	.branch-item.later {
		border-color: rgba(255, 196, 0, 0.35);
	}
	.branch-top {
		display: flex;
		align-items: center;
		gap: 7px;
		flex-wrap: wrap;
	}
	.spacer {
		flex: 1;
	}
	.repo-tag {
		font-size: 0.68rem;
		padding: 2px 7px;
		border-radius: 20px;
		background: var(--surface-hover);
		color: var(--text-muted);
		text-transform: uppercase;
		letter-spacing: 0.04em;
		white-space: nowrap;
	}
	.branch-name {
		font-size: 0.88rem;
		font-weight: 600;
		color: var(--text-primary);
	}
	.badge {
		font-size: 0.65rem;
		padding: 1px 7px;
		border-radius: 20px;
		text-transform: uppercase;
		letter-spacing: 0.04em;
	}
	.dec-keep {
		background: rgba(110, 231, 160, 0.3);
	}
	.dec-drop {
		background: rgba(255, 80, 80, 0.3);
	}
	.dec-later {
		background: rgba(255, 196, 0, 0.3);
	}
	.link-btn {
		display: inline-flex;
		align-items: center;
		gap: 4px;
		font-size: 0.75rem;
		color: var(--text-muted);
		text-decoration: none;
		padding: 2px 6px;
		border-radius: 6px;
		white-space: nowrap;
	}
	.link-btn:hover {
		color: var(--text-primary);
		background: var(--surface-hover);
	}
	.link-btn.accent {
		color: var(--text-secondary);
	}
	.commit-msg {
		margin: 0;
		font-size: 0.8rem;
		color: var(--text-secondary);
		white-space: nowrap;
		overflow: hidden;
		text-overflow: ellipsis;
	}
	.branch-actions {
		display: flex;
		gap: 6px;
		align-items: center;
		margin-top: 2px;
	}
	.note-input {
		flex: 1;
		min-width: 0;
		background: var(--input-bg);
		border: 1px solid var(--border);
		color: var(--text-primary);
		border-radius: 8px;
		padding: 5px 10px;
		font: inherit;
		font-size: 0.78rem;
		box-sizing: border-box;
	}
	.note-input::placeholder {
		color: var(--text-faint);
	}
	.verdict {
		display: inline-flex;
		align-items: center;
		gap: 4px;
		font: inherit;
		font-size: 0.78rem;
		cursor: pointer;
		padding: 5px 10px;
		border-radius: 8px;
		border: 1px solid var(--border);
		background: var(--surface);
		color: var(--text-secondary);
		white-space: nowrap;
		transition: 0.15s;
	}
	.verdict:hover {
		color: var(--text-primary);
		background: var(--surface-hover);
	}
	.verdict.keep.active {
		background: rgba(110, 231, 160, 0.25);
		border-color: rgba(110, 231, 160, 0.5);
		color: #6ee7a0;
	}
	.verdict.drop.active {
		background: rgba(255, 80, 80, 0.2);
		border-color: rgba(255, 80, 80, 0.4);
		color: #ff8080;
	}
	.verdict.later.active {
		background: rgba(255, 196, 0, 0.2);
		border-color: rgba(255, 196, 0, 0.4);
		color: #ffc400;
	}
	.muted {
		color: var(--text-muted);
	}
	.small {
		font-size: 0.78rem;
	}
	.warn-text {
		color: rgba(255, 160, 80, 0.9);
	}
</style>
