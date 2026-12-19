<script>
	// The company: you at the core, branches around you, the managers you talk to on
	// the first ring. Click a branch to open it: every worker under its managers, what
	// each is doing, the branch's pay and its connection points. Nothing here needs
	// data typed in; managers pull from Strava, Calendar, GitHub and the like.
	import { user } from '$lib/stores/auth';
	import { addToast } from '$lib/stores/toast';
	import * as hq from '$lib/hq';
	import { payroll, nodeStats, pointsFor, packageBranch, buildTree } from '$lib/company';
	import { say, stop, loadVoices, voiceNames } from '$lib/speech';
	import { ORG } from '$lib/departments';
	import CircuitTree from '$lib/components/CircuitTree.svelte';
	import ManagerAvatar from '$lib/components/ManagerAvatar.svelte';
	import Picker from '$lib/components/ui/Picker.svelte';
	import Segmented from '$lib/components/ui/Segmented.svelte';
	import Stepper from '$lib/components/ui/Stepper.svelte';
	import {
		ArrowLeft,
		Lock,
		Unlock,
		Volume2,
		Plus,
		Shield,
		RefreshCw,
		MessageSquare,
		Presentation,
		Download,
		X,
		Link2
	} from 'lucide-svelte';

	let company = undefined;
	let loadError = '';
	let voices = [];
	let selected = null; // branch slug
	let editing = null; // manager id
	let budget = 50;
	let busy = false;

	$: if ($user && company === undefined && !loadError) load();

	async function load() {
		try {
			const all = await hq.loadAll();
			if (all.private) return (company = { private: true });
			budget = all.settings?.share ?? 50;
			company = await hq.loadCompany();
			loadVoices().then(() => (voices = voiceNames()));
		} catch (e) {
			loadError = e.message;
		}
	}

	async function setup() {
		busy = true;
		try {
			await hq.seedTree();
			company = undefined;
			await load();
		} catch (e) {
			addToast(e.message, 'error');
		} finally {
			busy = false;
		}
	}

	$: tree = company?.tree ?? [];
	$: preview = tree.length ? payroll(tree, company.pitches) : {};
	$: branch = tree.find((b) => b.slug === selected);
	$: bySlug = Object.fromEntries((company?.nodes ?? []).map((n) => [n.slug, n]));
	$: workersOf = (m) => (company?.orders ?? []).filter((o) => o.agent_id === m.id).slice(0, 8);

	async function save(node, patch, ok) {
		try {
			const row = await hq.saveNode(node.id, patch);
			company.nodes = company.nodes.map((x) => (x.id === node.id ? row : x));
			company.tree = buildTree(company.nodes);
			if (ok) addToast(ok, 'success');
		} catch (e) {
			addToast(e.message, 'error');
		}
	}

	async function recompute() {
		try {
			await hq.applyPayroll(tree, company.pitches);
			company = undefined;
			await load();
			addToast('Pay updated from priorities and votes.', 'success');
		} catch (e) {
			addToast(e.message, 'error');
		}
	}

	async function setShift(on) {
		try {
			await hq.saveSettings($user.id, { shift_auto: on });
			company.settings = { ...company.settings, shift_auto: on };
			addToast(on ? 'Managers will start a shift every night.' : 'Nightly shifts off: managers only work on your orders.', 'success');
		} catch (e) {
			addToast(e.message, 'error');
		}
	}

	async function addManager(b) {
		const n = b.managers.length + 1;
		try {
			await hq.addAgent({
				kind: 'manager',
				parent_id: b.id,
				slug: `${b.slug}-m${Date.now().toString(36).slice(-4)}`,
				name: `New manager ${n}`,
				title: 'Role',
				color: b.color,
				icon: b.icon,
				skill: 'research'
			});
			company = undefined;
			await load();
		} catch (e) {
			addToast(e.message, 'error');
		}
	}

	function setConnection(b, i, patch) {
		const cs = [...(b.connections ?? [])];
		if (patch === null) cs.splice(i, 1);
		else cs[i] = { ...cs[i], ...patch };
		save(b, { connections: cs });
	}

	function exportBranch(b) {
		const pkg = packageBranch(b, tree, deptOf(b));
		const url = URL.createObjectURL(new Blob([JSON.stringify(pkg, null, 2)], { type: 'application/json' }));
		const a = Object.assign(document.createElement('a'), { href: url, download: `branch-${b.slug}.json` });
		a.click();
		URL.revokeObjectURL(url);
	}

	function hear(m) {
		stop();
		say(`Hi Jeff, I'm ${m.name}, your ${m.title}. ${m.description ?? ''}`, m.voice ?? {});
	}

	function onManager(e) {
		selected = e.detail.branch;
		editing = bySlug[e.detail.manager]?.id ?? null;
	}

	// The code side of the same branch (pages, lib, SQL, workers) from src/lib/departments.js.
	const deptOf = (b) => ORG.departments.find((d) => d.id === b.slug) ?? null;
	const setVoice = (m, k, v) => save(m, { voice: { ...(m.voice ?? {}), [k]: v } });
	const fmt = (ts) => new Date(ts).toLocaleDateString([], { month: 'short', day: 'numeric' });
	const STATUS = { queued: 'Queued', claimed: 'Picked up', running: 'Working', done: 'Done', partial: 'Partly done', failed: 'Failed', cancelled: 'Cancelled' };
	$: memosOf = (b) => {
		const mine = new Set([b.slug, ...b.managers.map((m) => m.slug)]);
		return (company?.memos ?? []).filter((m) => mine.has(m.from_slug) || mine.has(m.to_slug)).slice(0, 6);
	};
	$: totalPending = (company?.pitches ?? []).filter((p) => p.decision === 'pending').length;
	$: working = (company?.orders ?? []).filter((o) => ['claimed', 'running'].includes(o.status)).length;
</script>

<svelte:head><title>Company · HQ</title></svelte:head>

{#if !$user}
	<div class="center-msg"><Shield size={40} /><h2>Sign in to see your company</h2></div>
{:else if company?.private}
	<div class="center-msg"><Shield size={40} /><h2>HQ is private</h2></div>
{:else if loadError}
	<div class="center-msg"><p>{loadError}</p></div>
{:else if company === undefined}
	<div class="center-msg"><p>Powering up the board…</p></div>
{:else if company === null}
	<div class="center-msg">
		<h2>The company isn't set up yet</h2>
		<p class="muted">Run <code>supabase-hq-company.sql</code> in the Supabase SQL editor, then reload.</p>
	</div>
{:else if !tree.length}
	<div class="center-msg">
		<h2>Build your company</h2>
		<p class="muted">Six branches around you: Ironman, Academics, Career, Content, Finances and Workshop, with ten managers you can talk to. Rename, re-voice or send any of them on leave later.</p>
		<button class="primary" disabled={busy} on:click={setup}>Hire the team</button>
	</div>
{:else}
	<div class="page" class:open={!!branch}>
		<header class="top">
			<a href="/hq" class="back"><ArrowLeft size={16} /> HQ</a>
			<div class="stats">
				<span><strong>{tree.length}</strong> branches</span>
				<span><strong>{tree.reduce((s, b) => s + b.managers.length, 0)}</strong> managers</span>
				<span><strong>{working}</strong> workers busy</span>
				<span><strong>{budget}%</strong> nightly budget</span>
			</div>
			<a href="/hq/meeting" class="primary"><Presentation size={16} /> Morning meeting{#if totalPending} · {totalPending}{/if}</a>
		</header>

		<div class="main">
			<div class="boardwrap">
				<CircuitTree {tree} orders={company.orders} pitches={company.pitches} {selected}
					on:select={(e) => { selected = e.detail; editing = null; }} on:manager={onManager} />
				{#if !branch}
					<p class="hint muted small">Click a branch to see everyone working in it. Dashed lines are connection points: what one branch hands another.</p>
				{/if}
			</div>

			{#if branch}
				{@const bs = nodeStats(company.pitches.filter((p) => branch.managers.some((m) => m.slug === p.manager_slug)))}
				{@const share = Number(branch.pay_share ?? preview[branch.slug]?.share ?? 0)}
				<aside class="panel" style="--c:{branch.color}">
					<header class="phead">
						<h2>{branch.name}</h2>
						<button class="icon" title="Close" on:click={() => (selected = null)}><X size={16} /></button>
					</header>
					<p class="muted small">{branch.description ?? ''}</p>

					<div class="pay">
						<div class="track"><div class="fill" style="width:{share}%"></div></div>
						<div class="payline">
							<strong>{Math.round(share)}%</strong>
							<span class="muted small">≈ {pointsFor(share, budget)} window pts a night · {bs.keeps}/{bs.votes} kept · ★ {bs.standouts}{bs.plateau ? ' · plateau' : ''}</span>
							<button class="icon sm" title={branch.pay_locked ? 'Pay set by hand: unlock' : 'Lock pay at this value'}
								on:click={() => save(branch, { pay_locked: !branch.pay_locked, pay_share: share })}>
								{#if branch.pay_locked}<Lock size={13} />{:else}<Unlock size={13} />{/if}
							</button>
						</div>
						<div class="muted small">{branch.pay_note ?? preview[branch.slug]?.note ?? ''}</div>
					</div>
					<div class="row small">Priority
						<Segmented
							label="Branch priority"
							size="sm"
							value={branch.priority}
							options={[1, 2, 3, 4, 5].map((n) => ({ value: n, label: String(n) }))}
							on:change={(e) => save(branch, { priority: e.detail })}
						/>
					</div>

					<h4><Link2 size={14} /> Connection points</h4>
					{#each branch.connections ?? [] as c, i}
						<div class="conn small">
							gives
							<span class="conn-to"
								><Picker
									label="Gives to branch"
									size="sm"
									value={c.to}
									options={tree.filter((t) => t.slug !== branch.slug).map((t) => ({ value: t.slug, label: t.name }))}
									on:change={(e) => setConnection(branch, i, { to: e.detail })}
								/></span
							>
							<input value={c.gives} on:change={(e) => setConnection(branch, i, { gives: e.target.value })} />
							<button class="icon sm" on:click={() => setConnection(branch, i, null)}><X size={12} /></button>
						</div>
					{/each}
					{#each tree.filter((t) => (t.connections ?? []).some((c) => c.to === branch.slug)) as t}
						{#each t.connections.filter((c) => c.to === branch.slug) as c}
							<div class="conn small muted">gets from <strong style="color:{t.color}">{t.name}</strong>: {c.gives}</div>
						{/each}
					{/each}
					<button class="link small" on:click={() => setConnection(branch, (branch.connections ?? []).length, { to: tree.find((t) => t.slug !== branch.slug)?.slug, gives: 'what it shares' })}>+ connection</button>

					{#if deptOf(branch)}
						{@const dp = deptOf(branch)}
						<div class="small muted">
							{#if dp.status === 'held'}Its pages are held until a tool can fill them (no hand entry).{/if}
							{#each dp.pages ?? [] as pg}<a class="pagelink" href={pg.href}>Open {pg.label}</a>{/each}
						</div>
					{/if}

					<h4>Managers and their workers</h4>
					{#each branch.managers as m (m.id)}
						{@const st = nodeStats(company.pitches.filter((p) => p.manager_slug === m.slug))}
						<article class="mgr" class:paused={m.status === 'paused'}>
							<div class="head">
								<ManagerAvatar dept={{ ...m, color: branch.color, icon: branch.icon }} size={48} />
								<div class="grow">
									<strong>{m.name}</strong> <span class="muted small">{m.title}</span>
									<div class="muted small">{Math.round(m.pay_share ?? preview[m.slug]?.share ?? 0)}% pay · {st.keeps}/{st.votes} kept{st.plateau ? ' · plateau' : ''}</div>
								</div>
								<button class="icon" title="Hear {m.name}" on:click={() => hear(m)}><Volume2 size={15} /></button>
							</div>
							<ul class="workers">
								{#each workersOf(m) as o (o.id)}
									<li><span class="dot {o.status}"></span><span class="grow">{o.title}</span><span class="muted small">{STATUS[o.status] ?? o.status}</span></li>
								{:else}
									<li class="muted small">No workers right now.</li>
								{/each}
							</ul>
							<button class="link small" on:click={() => (editing = editing === m.id ? null : m.id)}>{editing === m.id ? 'Done' : 'Persona and voice'}</button>
							{#if editing === m.id}
								<div class="edit">
									<div class="two">
										<label>Name<input value={m.name} on:change={(e) => save(m, { name: e.target.value })} /></label>
										<label>Role<input value={m.title ?? ''} on:change={(e) => save(m, { title: e.target.value })} /></label>
									</div>
									<label>Persona (how they think and talk)<textarea rows="3" value={m.persona ?? ''} on:change={(e) => save(m, { persona: e.target.value })}></textarea></label>
									<div class="two">
										<div class="lab">Voice
											<Picker
												label="Voice"
												size="sm"
												value={m.voice?.name ?? ''}
												options={[{ value: '', label: 'Automatic' }, ...voices.map((v) => ({ value: v, label: v }))]}
												on:change={(e) => setVoice(m, 'name', e.detail)}
											/>
										</div>
										<div class="lab">Workers per shift
											<Stepper label="Workers per shift" size="sm" min={0} max={6} value={m.max_workers ?? 3} on:change={(e) => save(m, { max_workers: e.detail })} />
										</div>
									</div>
									<div class="two">
										<label>Pitch {m.voice?.pitch ?? 1}<input type="range" min="0.5" max="1.6" step="0.05" value={m.voice?.pitch ?? 1} on:change={(e) => setVoice(m, 'pitch', Number(e.target.value))} /></label>
										<label>Pace {m.voice?.rate ?? 1}<input type="range" min="0.7" max="1.4" step="0.05" value={m.voice?.rate ?? 1} on:change={(e) => setVoice(m, 'rate', Number(e.target.value))} /></label>
									</div>
									<button class="ghost" on:click={() => save(m, { status: m.status === 'paused' ? 'active' : 'paused' })}>{m.status === 'paused' ? 'Bring back' : 'Send on leave'}</button>
								</div>
							{/if}
						</article>
					{/each}
					<button class="ghost" on:click={() => addManager(branch)}><Plus size={14} /> Add a manager</button>

					<h4><MessageSquare size={14} /> Memos</h4>
					{#each memosOf(branch) as mm}
						<p class="small memo"><strong>{bySlug[mm.from_slug]?.name ?? mm.from_slug}</strong> → {bySlug[mm.to_slug]?.name ?? mm.to_slug}: {mm.body} <span class="muted">{fmt(mm.created_at)}</span></p>
					{:else}
						<p class="muted small">No memos yet.</p>
					{/each}

					<div class="actions">
						<button class="ghost" on:click={() => exportBranch(branch)} title="Download this branch as a standalone package"><Download size={14} /> Package branch</button>
						<button class="ghost" on:click={() => save(branch, { status: branch.status === 'paused' ? 'active' : 'paused' })}>{branch.status === 'paused' ? 'Reopen branch' : 'Pause branch'}</button>
					</div>
				</aside>
			{/if}
		</div>

		<footer class="ceo small">
			<label class="switch">
				<input type="checkbox" checked={company.settings?.shift_auto} on:change={(e) => setShift(e.target.checked)} />
				Nightly shifts at {company.settings?.night_at?.slice(0, 5) ?? '23:30'}: every paid manager plans its own work
			</label>
			<button class="ghost" on:click={recompute}><RefreshCw size={13} /> Recompute pay</button>
			<span class="muted">Last meeting: {company.meetings[0] ? fmt(company.meetings[0].held_at) : 'none yet'}</span>
		</footer>
	</div>
{/if}

<style>
	.page {
		width: 100%;
		height: 100%;
		box-sizing: border-box;
		padding: 0 32px 16px;
		display: flex;
		flex-direction: column;
		gap: 10px;
	}
	.top {
		display: flex;
		align-items: center;
		gap: 16px;
	}
	.stats {
		flex: 1;
		display: flex;
		gap: 18px;
		justify-content: center;
		color: var(--text-secondary);
		font-size: 0.85rem;
	}
	.stats strong {
		color: var(--text-primary);
	}
	.back {
		display: inline-flex;
		align-items: center;
		gap: 6px;
		color: var(--text-secondary);
		text-decoration: none;
	}
	.main {
		flex: 1;
		min-height: 0;
		display: flex;
		gap: 16px;
	}
	.boardwrap {
		flex: 1;
		min-width: 0;
		position: relative;
	}
	.hint {
		position: absolute;
		bottom: 0;
		left: 0;
		right: 0;
		text-align: center;
		margin: 0;
	}
	.panel {
		width: 400px;
		flex: none;
		overflow-y: auto;
		background: var(--surface);
		border: 1px solid var(--border);
		border-top: 4px solid var(--c);
		border-radius: 18px;
		padding: 16px;
		display: flex;
		flex-direction: column;
		gap: 10px;
		animation: slide 0.4s ease-out;
	}
	@keyframes slide {
		from {
			opacity: 0;
			transform: translateX(30px);
		}
	}
	.phead {
		display: flex;
		align-items: center;
	}
	.phead h2 {
		margin: 0;
		flex: 1;
	}
	h4 {
		margin: 8px 0 0;
		display: flex;
		gap: 6px;
		align-items: center;
		font-size: 0.9rem;
	}
	.primary {
		display: inline-flex;
		align-items: center;
		gap: 6px;
		background: var(--color-primary);
		color: #fff;
		border: none;
		border-radius: 30px;
		padding: 9px 18px;
		font: inherit;
		font-weight: 600;
		cursor: pointer;
		text-decoration: none;
	}
	.ghost {
		display: inline-flex;
		align-items: center;
		gap: 6px;
		background: var(--surface-hover);
		border: 1px solid var(--border);
		color: var(--text-primary);
		border-radius: 20px;
		padding: 6px 12px;
		font: inherit;
		font-size: 0.8rem;
		cursor: pointer;
		align-self: flex-start;
	}
	.icon {
		background: var(--surface-hover);
		border: none;
		color: var(--text-primary);
		border-radius: 50%;
		width: 32px;
		height: 32px;
		display: grid;
		place-items: center;
		cursor: pointer;
		flex: none;
	}
	.icon.sm {
		width: 24px;
		height: 24px;
	}
	.track {
		height: 10px;
		background: var(--input-bg);
		border-radius: 10px;
		overflow: hidden;
	}
	.fill {
		height: 100%;
		background: var(--c);
		transition: width 0.6s;
	}
	.payline {
		display: flex;
		align-items: center;
		gap: 8px;
		margin-top: 6px;
	}
	.payline .icon {
		margin-left: auto;
	}
	.row {
		display: flex;
		align-items: center;
		gap: 8px;
	}
	.row input {
		flex: 1;
	}
	.conn {
		display: flex;
		align-items: center;
		gap: 6px;
	}
	.conn input,
	.edit input:not([type='range']),
	.edit textarea {
		background: var(--input-bg);
		border: 1px solid var(--border);
		border-radius: 8px;
		padding: 5px 8px;
		color: var(--text-primary);
		font: inherit;
		font-size: 0.8rem;
	}
	.conn input {
		flex: 1;
		min-width: 0;
	}
	.mgr {
		background: var(--input-bg);
		border-radius: 14px;
		padding: 10px 12px;
		display: flex;
		flex-direction: column;
		gap: 6px;
	}
	.mgr.paused {
		opacity: 0.5;
	}
	.head {
		display: flex;
		gap: 10px;
		align-items: center;
	}
	.grow {
		flex: 1;
		min-width: 0;
	}
	.workers {
		list-style: none;
		margin: 0;
		padding: 0 0 0 8px;
		border-left: 2px solid var(--c);
		display: flex;
		flex-direction: column;
		gap: 4px;
		font-size: 0.82rem;
	}
	.workers li {
		display: flex;
		gap: 8px;
		align-items: center;
	}
	.dot {
		width: 8px;
		height: 8px;
		border-radius: 50%;
		background: #94a3b8;
		flex: none;
	}
	.dot.running {
		background: #38bdf8;
	}
	.dot.claimed {
		background: #fcd34d;
	}
	.dot.done {
		background: #6ee7a0;
	}
	.dot.failed {
		background: #fca5a5;
	}
	.link {
		background: none;
		border: none;
		color: var(--text-secondary);
		text-decoration: underline;
		cursor: pointer;
		align-self: flex-start;
		padding: 0;
		font: inherit;
	}
	.edit {
		display: flex;
		flex-direction: column;
		gap: 8px;
	}
	.edit label {
		display: flex;
		flex-direction: column;
		gap: 3px;
		font-size: 0.75rem;
		color: var(--text-secondary);
	}
	.edit .lab {
		display: flex;
		flex-direction: column;
		align-items: flex-start;
		gap: 3px;
		font-size: 0.75rem;
		color: var(--text-secondary);
	}
	.edit .lab > :global(.picker) {
		width: 100%;
	}
	.conn-to {
		flex: 0 0 120px;
		min-width: 0;
	}
	.two {
		display: grid;
		grid-template-columns: 1fr 1fr;
		gap: 8px;
	}
	.pagelink {
		color: var(--c);
		margin-right: 10px;
		font-weight: 600;
	}
	.memo {
		margin: 2px 0;
	}
	.actions {
		display: flex;
		gap: 8px;
		margin-top: 6px;
	}
	.ceo {
		display: flex;
		gap: 16px;
		align-items: center;
		flex-wrap: wrap;
	}
	.switch {
		display: inline-flex;
		gap: 8px;
		align-items: center;
	}
	.center-msg {
		height: 100%;
		display: flex;
		flex-direction: column;
		align-items: center;
		justify-content: center;
		gap: 10px;
		text-align: center;
		padding: 0 40px;
	}
	.muted {
		color: var(--text-secondary);
	}
	.small {
		font-size: 0.8rem;
	}
	@media (max-width: 900px) {
		.page {
			padding: 0 12px 12px;
			overflow-y: auto;
		}
		.main {
			flex-direction: column;
		}
		.boardwrap {
			min-height: 420px;
		}
		.panel {
			width: auto;
		}
		.stats {
			display: none;
		}
	}
</style>
