<script>
	// One branch's own page: its pay and priority, connection points, pages, memos, and
	// the whole team: every manager with their full persona and voice, and the standing
	// workers under them with what each is doing now. Reached by clicking a branch on
	// /hq/company. Nothing here asks for data entry; editing personas is optional.
	import { tick } from 'svelte';
	import { page } from '$app/stores';
	import { user } from '$lib/stores/auth';
	import { addToast } from '$lib/stores/toast';
	import * as hq from '$lib/hq';
	import { payroll, nodeStats, pointsFor, packageBranch, buildTree } from '$lib/company';
	import { personaText, TTS_VOICES } from '$lib/personas';
	import { say, stop } from '$lib/speech';
	import { ORG } from '$lib/departments';
	import ManagerAvatar from '$lib/components/ManagerAvatar.svelte';
	import {
		ArrowLeft,
		Lock,
		Unlock,
		Volume2,
		Square,
		Plus,
		Minus,
		Shield,
		Pencil,
		Presentation,
		Download,
		X,
		ArrowRight
	} from 'lucide-svelte';

	let company = undefined;
	let loadError = '';
	let budget = 50;
	let editing = null; // manager id
	let playing = null; // slug being heard
	let focus = '';

	$: slug = $page.params.slug;
	$: if ($user && company === undefined && !loadError) load();

	async function load() {
		try {
			const all = await hq.loadAll();
			if (all.private) return (company = { private: true });
			budget = all.settings?.share ?? 50;
			company = await hq.loadCompany();
			await tick();
			jumpToHash();
		} catch (e) {
			loadError = e.message;
		}
	}

	function jumpToHash() {
		focus = decodeURIComponent(location.hash.slice(1));
		if (focus) document.getElementById(focus)?.scrollIntoView({ behavior: 'smooth', block: 'center' });
	}

	$: tree = company?.tree ?? [];
	$: branch = tree.find((b) => b.slug === slug);
	$: preview = tree.length ? payroll(tree, company.pitches) : {};
	$: bySlug = Object.fromEntries((company?.nodes ?? []).map((n) => [n.slug, n]));
	$: dept = ORG.departments.find((d) => d.id === slug) ?? null;
	$: jobsOf = (id) => (company?.orders ?? []).filter((o) => o.agent_id === id).slice(0, 5);
	$: memos = branch
		? (company?.memos ?? [])
				.filter((m) => [branch.slug, ...branch.managers.map((x) => x.slug)].some((s) => s === m.from_slug || s === m.to_slug))
				.slice(0, 5)
		: [];
	$: takes = tree.flatMap((t) => (t.connections ?? []).filter((c) => c.to === slug).map((c) => ({ from: t, gives: c.gives })));
	$: pendingHere = branch ? company.pitches.filter((p) => p.decision === 'pending' && branch.managers.some((m) => m.slug === p.manager_slug)).length : 0;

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

	const setProfile = (m, k, v) => {
		const profile = { ...(m.profile ?? {}), [k]: v };
		save(m, { profile, persona: personaText(profile) });
	};
	const setVoice = (m, k, v) => save(m, { voice: { ...(m.voice ?? {}), [k]: v } });

	function setConnection(i, patch) {
		const cs = [...(branch.connections ?? [])];
		if (patch === null) cs.splice(i, 1);
		else cs[i] = { ...cs[i], ...patch };
		save(branch, { connections: cs });
	}

	async function addManager() {
		try {
			await hq.addAgent({
				kind: 'manager',
				parent_id: branch.id,
				slug: `${branch.slug}-m${Date.now().toString(36).slice(-4)}`,
				name: `New manager ${branch.managers.length + 1}`,
				title: 'Role',
				color: branch.color,
				icon: branch.icon,
				skill: 'research'
			});
			company = undefined;
			await load();
		} catch (e) {
			addToast(e.message, 'error');
		}
	}

	function exportBranch() {
		const pkg = packageBranch(branch, tree, dept);
		const url = URL.createObjectURL(new Blob([JSON.stringify(pkg, null, 2)], { type: 'application/json' }));
		const a = Object.assign(document.createElement('a'), { href: url, download: `branch-${branch.slug}.json` });
		a.click();
		URL.revokeObjectURL(url);
	}

	async function hear(p) {
		stop();
		if (playing === p.slug) return (playing = null);
		playing = p.slug;
		const line =
			p.kind === 'worker'
				? `Hi Jeff, I'm ${p.name}, ${(p.title ?? '').toLowerCase()} on the ${branch.name} team. ${p.profile?.role ?? ''}`
				: p.profile?.opens
					? `Morning Jeff, ${p.name} here. ${p.profile.opens.replace(/^With [^:]*:\s*/i, '').replace(/^"|"$/g, '')}`
					: `Hi Jeff, I'm ${p.name}, your ${p.title}.`;
		await say(line, p.voice ?? {});
		if (playing === p.slug) playing = null;
	}

	const STATUS = { queued: 'Queued', claimed: 'Picked up', running: 'Working', done: 'Done', partial: 'Partly done', failed: 'Failed', cancelled: 'Cancelled' };
	const fmt = (ts) => new Date(ts).toLocaleDateString([], { month: 'short', day: 'numeric' });
	const list = (s) => s.split(/[;\n]/).map((x) => x.trim()).filter(Boolean);
</script>

<svelte:head><title>{branch?.name ?? 'Branch'} · Company</title></svelte:head>
<svelte:window on:hashchange={jumpToHash} />

{#if !$user}
	<div class="center-msg"><Shield size={40} /><h2>Sign in to see your company</h2></div>
{:else if company?.private}
	<div class="center-msg"><Shield size={40} /><h2>HQ is private</h2></div>
{:else if loadError}
	<div class="center-msg"><p>{loadError}</p></div>
{:else if company === undefined}
	<div class="center-msg"><p class="muted">Loading…</p></div>
{:else if company === null || !branch}
	<div class="center-msg">
		<h2>No branch called “{slug}”</h2>
		<a href="/hq/company" class="ghost"><ArrowLeft size={14} /> Back to the company</a>
	</div>
{:else}
		{@const share = Number(branch.pay_share ?? preview[branch.slug]?.share ?? 0)}
	<div class="page" style="--c:{branch.color}">
		<header class="top">
			<a href="/hq/company" class="back"><ArrowLeft size={16} /> Company</a>
			<nav class="switcher" aria-label="Branches">
				{#each tree as t (t.id)}
					<a href="/hq/company/{t.slug}" class:on={t.slug === slug} style="--c:{t.color}" on:click={() => (editing = null)}>{t.name}</a>
				{/each}
			</nav>
			<a href="/hq/meeting" class="primary"><Presentation size={15} /> Meeting{#if pendingHere}<span class="count">{pendingHere}</span>{/if}</a>
		</header>

		<section class="hero">
			<div>
				<h1><span class="dot"></span>{branch.name}</h1>
				<p class="muted">{branch.description ?? ''}</p>
			</div>
			<div class="hero-actions">
				<button class="ghost" on:click={exportBranch} title="Download this branch as a standalone package"><Download size={14} /> Package branch</button>
				<button class="ghost" on:click={() => save(branch, { status: branch.status === 'paused' ? 'active' : 'paused' })}>{branch.status === 'paused' ? 'Reopen branch' : 'Pause branch'}</button>
			</div>
		</section>

		<section class="cards">
			<div class="card">
				<h3>Pay</h3>
				<div class="big">{Math.round(share)}<span>%</span></div>
				<div class="track"><div class="fill" style="width:{share}%"></div></div>
				<p class="muted small">≈ {pointsFor(share, budget)} window points a night</p>
				<p class="muted small">{branch.pay_note ?? preview[branch.slug]?.note ?? ''}</p>
				<div class="row">
					<span class="small muted">Priority</span>
					<div class="seg" role="group" aria-label="Priority">
						{#each [1, 2, 3, 4, 5] as v}
							<button class:on={branch.priority === v} on:click={() => save(branch, { priority: v })}>{v}</button>
						{/each}
					</div>
					<button class="icon" title={branch.pay_locked ? 'Pay set by hand: unlock' : 'Lock pay at this value'}
						on:click={() => save(branch, { pay_locked: !branch.pay_locked, pay_share: share })}>
						{#if branch.pay_locked}<Lock size={14} />{:else}<Unlock size={14} />{/if}
					</button>
				</div>
			</div>

			<div class="card">
				<h3>Connection points</h3>
				{#each branch.connections ?? [] as c, i}
					<div class="conn">
						<div class="row wrap">
							<span class="small muted">Gives</span>
							{#each tree.filter((t) => t.slug !== slug) as t}
								<button class="chip" class:on={c.to === t.slug} style="--c:{t.color}" on:click={() => setConnection(i, { to: t.slug })}>{t.name}</button>
							{/each}
							<button class="icon sm" title="Remove" on:click={() => setConnection(i, null)}><X size={12} /></button>
						</div>
						<input value={c.gives} aria-label="What it gives" on:change={(e) => setConnection(i, { gives: e.target.value })} />
					</div>
				{/each}
				{#each takes as t}
					<p class="small"><span class="muted">Gets from</span> <a href="/hq/company/{t.from.slug}" style="color:{t.from.color}">{t.from.name}</a>: {t.gives}</p>
				{/each}
				{#if !(branch.connections ?? []).length && !takes.length}<p class="muted small">Stands alone: no data in or out.</p>{/if}
				<button class="link" on:click={() => setConnection((branch.connections ?? []).length, { to: tree.find((t) => t.slug !== slug)?.slug, gives: 'what it shares' })}><Plus size={12} /> Connection</button>
			</div>

			<div class="card">
				<h3>Pages and memos</h3>
				{#if dept?.pages?.length}
					<div class="row wrap">
						{#each dept.pages as pg}<a class="chip" href={pg.href}>{pg.label} <ArrowRight size={12} /></a>{/each}
					</div>
				{:else if dept?.status === 'held'}
					<p class="muted small">Its pages are held until a tool can fill them (no hand entry).</p>
				{/if}
				{#each memos as mm}
					<p class="small memo"><strong>{bySlug[mm.from_slug]?.name ?? mm.from_slug}</strong> → {bySlug[mm.to_slug]?.name ?? mm.to_slug}: {mm.body} <span class="muted">{fmt(mm.created_at)}</span></p>
				{:else}
					<p class="muted small">No memos yet.</p>
				{/each}
			</div>
		</section>

		<h2 class="section">Team</h2>
		<section class="team">
			{#each branch.managers as m (m.id)}
				{@const st = nodeStats(company.pitches.filter((p) => p.manager_slug === m.slug))}
				{@const pr = m.profile ?? {}}
				<article class="mgr" id={m.slug} class:focus={focus === m.slug} class:paused={m.status === 'paused'}>
					<header class="mhead">
						<ManagerAvatar dept={{ ...m, color: branch.color, icon: branch.icon }} speaking={playing === m.slug} size={52} />
						<div class="grow">
							<h3>{m.name} <span class="muted">{m.title}</span></h3>
							<div class="muted small">{Math.round(m.pay_share ?? preview[m.slug]?.share ?? 0)}% pay · {st.keeps} of {st.votes} kept{st.plateau ? ' · plateau' : ''}{m.status === 'paused' ? ' · on leave' : ''}</div>
						</div>
						<button class="icon" title="Hear {m.name}" on:click={() => hear(m)}>{#if playing === m.slug}<Square size={14} />{:else}<Volume2 size={15} />{/if}</button>
						<button class="icon" title="Edit persona and voice" class:on={editing === m.id} on:click={() => (editing = editing === m.id ? null : m.id)}><Pencil size={14} /></button>
					</header>

					{#if editing === m.id}
						<div class="edit">
							<div class="two">
								<label>Name<input value={m.name} on:change={(e) => save(m, { name: e.target.value })} /></label>
								<label>Role<input value={m.title ?? ''} on:change={(e) => save(m, { title: e.target.value })} /></label>
							</div>
							<label>Personality<textarea rows="3" value={pr.personality ?? ''} on:change={(e) => setProfile(m, 'personality', e.target.value)}></textarea></label>
							<label>How they talk<textarea rows="3" value={pr.style ?? ''} on:change={(e) => setProfile(m, 'style', e.target.value)}></textarea></label>
							<label>Job<textarea rows="3" value={pr.role ?? ''} on:change={(e) => setProfile(m, 'role', e.target.value)}></textarea></label>
							<label>Tracks (one per line)<textarea rows="3" value={(pr.tracks ?? []).join('\n')} on:change={(e) => setProfile(m, 'tracks', list(e.target.value))}></textarea></label>
							<label>Opens a pitch<input value={pr.opens ?? ''} on:change={(e) => setProfile(m, 'opens', e.target.value)} /></label>
							<label>Never<input value={pr.never ?? ''} on:change={(e) => setProfile(m, 'never', e.target.value)} /></label>
							<div class="lbl">Voice</div>
							<div class="row wrap">
								{#each TTS_VOICES as v}
									<button class="chip" class:on={(m.voice?.tts ?? 'alloy') === v} on:click={() => setVoice(m, 'tts', v)}>{v}</button>
								{/each}
							</div>
							<label>Delivery (how the voice model should say it)<textarea rows="2" value={m.voice?.style ?? ''} on:change={(e) => setVoice(m, 'style', e.target.value)}></textarea></label>
							<div class="row">
								<span class="small muted">Workers per shift</span>
								<div class="stepper">
									<button aria-label="Fewer" disabled={(m.max_workers ?? 3) <= 0} on:click={() => save(m, { max_workers: (m.max_workers ?? 3) - 1 })}><Minus size={12} /></button>
									<span>{m.max_workers ?? 3}</span>
									<button aria-label="More" disabled={(m.max_workers ?? 3) >= 6} on:click={() => save(m, { max_workers: (m.max_workers ?? 3) + 1 })}><Plus size={12} /></button>
								</div>
								<span class="grow"></span>
								<button class="ghost" on:click={() => save(m, { status: m.status === 'paused' ? 'active' : 'paused' })}>{m.status === 'paused' ? 'Bring back' : 'Send on leave'}</button>
							</div>
						</div>
					{:else}
						<div class="persona">
							{#if pr.personality}<p>{pr.personality}</p>{:else if m.persona}<p>{m.persona}</p>{/if}
							{#if pr.style}<p class="small"><span class="lbl">How they talk</span>{pr.style}</p>{/if}
							{#if pr.role}<p class="small"><span class="lbl">Job</span>{pr.role}</p>{/if}
							{#if pr.tracks?.length}
								<div class="lbl">Tracks</div>
								<ul class="tags">{#each pr.tracks as t}<li>{t}</li>{/each}</ul>
							{/if}
							{#if pr.sources?.length}<p class="small muted"><span class="lbl">Data from</span>{pr.sources.join(' · ')}</p>{/if}
							{#if pr.opens}<blockquote class="small">{pr.opens}</blockquote>{/if}
						</div>
					{/if}

					<div class="workers">
						<div class="lbl">Workers</div>
						{#each m.workers ?? [] as w (w.id)}
							{@const jobs = jobsOf(w.id)}
							<div class="worker" id={w.slug} class:focus={focus === w.slug}>
								<span class="wdot">{w.name.slice(0, 1)}</span>
								<div class="grow">
									<div><strong>{w.name}</strong> <span class="muted small">{w.title}</span></div>
									<div class="small">{w.profile?.role ?? ''}</div>
									{#if w.profile?.personality}<div class="small muted">{w.profile.personality} {w.profile.style ?? ''}</div>{/if}
									{#if jobs.length}<div class="small"><span class="st {jobs[0].status}"></span>{jobs[0].title} · {STATUS[jobs[0].status] ?? jobs[0].status}</div>{/if}
								</div>
								<button class="icon sm" title="Hear {w.name}" on:click={() => hear(w)}>{#if playing === w.slug}<Square size={12} />{:else}<Volume2 size={13} />{/if}</button>
							</div>
						{:else}
							<p class="muted small">No standing workers; {m.name} hires them per job.</p>
						{/each}
						{#each jobsOf(m.id) as o (o.id)}
							<div class="job small"><span class="st {o.status}"></span><span class="grow">{o.title}</span><span class="muted">{STATUS[o.status] ?? o.status}</span></div>
						{/each}
					</div>
				</article>
			{/each}
			<button class="add" on:click={addManager}><Plus size={16} /> Add a manager</button>
		</section>
	</div>
{/if}

<style>
	.page {
		width: 100%;
		max-width: 1280px;
		margin: 0 auto;
		box-sizing: border-box;
		padding: 0 32px 40px;
		display: flex;
		flex-direction: column;
		gap: 18px;
	}
	.top {
		display: flex;
		align-items: center;
		gap: 16px;
	}
	.back {
		display: inline-flex;
		align-items: center;
		gap: 6px;
		color: var(--text-secondary);
		text-decoration: none;
		font-size: 0.9rem;
		flex: none;
	}
	.switcher {
		flex: 1;
		display: flex;
		gap: 4px;
		overflow-x: auto;
		scrollbar-width: none;
	}
	.switcher a {
		padding: 6px 12px;
		border-radius: 30px;
		color: var(--text-secondary);
		text-decoration: none;
		font-size: 0.85rem;
		white-space: nowrap;
		border: 1px solid transparent;
	}
	.switcher a:hover {
		color: var(--text-primary);
	}
	.switcher a.on {
		color: var(--text-primary);
		border-color: var(--c);
	}
	.hero {
		display: flex;
		align-items: flex-end;
		justify-content: space-between;
		gap: 20px;
		padding-bottom: 14px;
		border-bottom: 1px solid var(--border);
	}
	h1 {
		margin: 0;
		font-size: 1.9rem;
		font-weight: 650;
		display: flex;
		align-items: center;
		gap: 12px;
	}
	.hero p {
		margin: 6px 0 0;
	}
	.dot {
		width: 12px;
		height: 12px;
		border-radius: 50%;
		background: var(--c);
	}
	.hero-actions {
		display: flex;
		gap: 8px;
		flex: none;
	}
	.cards {
		display: grid;
		grid-template-columns: repeat(3, minmax(0, 1fr));
		gap: 14px;
	}
	.card {
		background: var(--surface);
		border: 1px solid var(--border);
		border-radius: 14px;
		padding: 16px;
		display: flex;
		flex-direction: column;
		gap: 8px;
		min-width: 0;
	}
	h3 {
		margin: 0;
		font-size: 0.8rem;
		font-weight: 600;
		text-transform: uppercase;
		letter-spacing: 0.08em;
		color: var(--text-muted, var(--text-secondary));
	}
	.big {
		font-size: 2.2rem;
		font-weight: 650;
		line-height: 1;
	}
	.big span {
		font-size: 1rem;
		color: var(--text-secondary);
	}
	.track {
		height: 4px;
		background: var(--track, var(--border));
		border-radius: 4px;
		overflow: hidden;
	}
	.fill {
		height: 100%;
		background: var(--c);
	}
	p {
		margin: 0;
	}
	.row {
		display: flex;
		align-items: center;
		gap: 8px;
	}
	.row.wrap {
		flex-wrap: wrap;
	}
	.grow {
		flex: 1;
		min-width: 0;
	}
	.seg {
		display: inline-flex;
		border: 1px solid var(--border);
		border-radius: 30px;
		padding: 2px;
	}
	.seg button {
		background: none;
		border: none;
		color: var(--text-secondary);
		font: inherit;
		font-size: 0.8rem;
		width: 28px;
		height: 24px;
		border-radius: 30px;
		cursor: pointer;
	}
	.seg button.on {
		background: var(--c);
		color: #111;
		font-weight: 600;
	}
	.chip {
		display: inline-flex;
		align-items: center;
		gap: 4px;
		background: none;
		border: 1px solid var(--border);
		color: var(--text-secondary);
		border-radius: 30px;
		padding: 3px 10px;
		font: inherit;
		font-size: 0.78rem;
		cursor: pointer;
		text-decoration: none;
	}
	.chip:hover {
		color: var(--text-primary);
	}
	.chip.on {
		border-color: var(--c, var(--color-primary));
		color: var(--text-primary);
		background: color-mix(in srgb, var(--c, var(--color-primary)) 14%, transparent);
	}
	.conn {
		display: flex;
		flex-direction: column;
		gap: 6px;
		padding-bottom: 8px;
		border-bottom: 1px dashed var(--border);
	}
	input,
	textarea {
		background: var(--input-bg);
		color: var(--text-primary);
		border: 1px solid var(--border);
		border-radius: 8px;
		padding: 7px 9px;
		font: inherit;
		font-size: 0.85rem;
		width: 100%;
		box-sizing: border-box;
		resize: vertical;
	}
	.memo {
		line-height: 1.45;
	}
	.section {
		margin: 6px 0 0;
		font-size: 1.1rem;
		font-weight: 600;
	}
	.team {
		display: grid;
		grid-template-columns: repeat(auto-fill, minmax(380px, 1fr));
		gap: 14px;
		align-items: start;
	}
	.mgr {
		background: var(--surface);
		border: 1px solid var(--border);
		border-radius: 14px;
		padding: 16px;
		display: flex;
		flex-direction: column;
		gap: 12px;
		transition: border-color 0.3s;
		scroll-margin: 80px;
	}
	.mgr.focus {
		border-color: var(--c);
	}
	.mgr.paused {
		opacity: 0.55;
	}
	.mhead {
		display: flex;
		align-items: center;
		gap: 12px;
	}
	.mhead h3 {
		text-transform: none;
		letter-spacing: 0;
		font-size: 1.05rem;
		color: var(--text-primary);
	}
	.mhead h3 span {
		font-weight: 400;
		font-size: 0.9rem;
	}
	.persona {
		display: flex;
		flex-direction: column;
		gap: 8px;
		line-height: 1.5;
		font-size: 0.92rem;
	}
	.lbl {
		display: block;
		font-size: 0.7rem;
		text-transform: uppercase;
		letter-spacing: 0.08em;
		color: var(--text-muted, var(--text-secondary));
		margin-bottom: 2px;
	}
	.tags {
		display: flex;
		flex-wrap: wrap;
		gap: 6px;
		list-style: none;
		margin: 0;
		padding: 0;
	}
	.tags li {
		font-size: 0.78rem;
		border: 1px solid var(--border);
		border-radius: 20px;
		padding: 2px 9px;
		color: var(--text-secondary);
	}
	blockquote {
		margin: 0;
		padding: 6px 12px;
		border-left: 2px solid var(--c);
		color: var(--text-secondary);
		font-style: italic;
	}
	.workers {
		border-top: 1px solid var(--border);
		padding-top: 10px;
		display: flex;
		flex-direction: column;
		gap: 10px;
	}
	.worker {
		display: flex;
		gap: 10px;
		align-items: flex-start;
		line-height: 1.4;
		scroll-margin: 80px;
		border-radius: 8px;
	}
	.worker.focus {
		outline: 1px solid var(--c);
		outline-offset: 4px;
	}
	.wdot {
		flex: none;
		width: 24px;
		height: 24px;
		border-radius: 50%;
		border: 1.5px solid var(--c);
		display: grid;
		place-items: center;
		font-size: 0.7rem;
		font-weight: 600;
		margin-top: 2px;
	}
	.job {
		display: flex;
		align-items: center;
		gap: 8px;
	}
	.st {
		display: inline-block;
		width: 7px;
		height: 7px;
		border-radius: 50%;
		background: #94a3b8;
		margin-right: 6px;
		flex: none;
	}
	.st.running {
		background: #38bdf8;
	}
	.st.claimed {
		background: #fcd34d;
	}
	.st.done {
		background: #6ee7a0;
	}
	.st.failed {
		background: #fca5a5;
	}
	.edit {
		display: flex;
		flex-direction: column;
		gap: 10px;
	}
	.edit label {
		display: flex;
		flex-direction: column;
		gap: 4px;
		font-size: 0.78rem;
		color: var(--text-secondary);
	}
	.two {
		display: grid;
		grid-template-columns: 1fr 1fr;
		gap: 10px;
	}
	.stepper {
		display: inline-flex;
		align-items: center;
		border: 1px solid var(--border);
		border-radius: 30px;
	}
	.stepper button {
		background: none;
		border: none;
		color: var(--text-primary);
		width: 28px;
		height: 26px;
		display: grid;
		place-items: center;
		cursor: pointer;
	}
	.stepper button:disabled {
		opacity: 0.3;
		cursor: default;
	}
	.stepper span {
		min-width: 16px;
		text-align: center;
		font-size: 0.85rem;
	}
	.primary {
		display: inline-flex;
		align-items: center;
		gap: 8px;
		background: var(--color-primary);
		color: var(--on-primary, #fff);
		border-radius: 30px;
		padding: 8px 16px;
		text-decoration: none;
		font-size: 0.88rem;
		flex: none;
	}
	.count {
		background: rgba(255, 255, 255, 0.22);
		border-radius: 20px;
		padding: 0 7px;
		font-size: 0.78rem;
	}
	.ghost {
		display: inline-flex;
		align-items: center;
		gap: 6px;
		background: none;
		border: 1px solid var(--border);
		color: var(--text-secondary);
		border-radius: 30px;
		padding: 6px 12px;
		font: inherit;
		font-size: 0.8rem;
		cursor: pointer;
		text-decoration: none;
	}
	.icon {
		background: none;
		border: 1px solid transparent;
		color: var(--text-secondary);
		width: 32px;
		height: 32px;
		border-radius: 50%;
		display: grid;
		place-items: center;
		cursor: pointer;
		flex: none;
	}
	.icon:hover,
	.icon.on {
		border-color: var(--border);
		color: var(--text-primary);
	}
	.icon.sm {
		width: 26px;
		height: 26px;
	}
	.link {
		display: inline-flex;
		align-items: center;
		gap: 4px;
		background: none;
		border: none;
		color: var(--text-secondary);
		font: inherit;
		font-size: 0.8rem;
		padding: 0;
		cursor: pointer;
		align-self: flex-start;
	}
	.add {
		display: flex;
		align-items: center;
		justify-content: center;
		gap: 8px;
		min-height: 120px;
		background: none;
		border: 1px dashed var(--border);
		border-radius: 14px;
		color: var(--text-secondary);
		font: inherit;
		cursor: pointer;
	}
	.center-msg {
		max-width: 520px;
		margin: 80px auto;
		text-align: center;
		display: flex;
		flex-direction: column;
		align-items: center;
		gap: 12px;
	}
	.muted {
		color: var(--text-muted, var(--text-secondary));
	}
	.small {
		font-size: 0.82rem;
	}
	@media (max-width: 1000px) {
		.cards {
			grid-template-columns: 1fr 1fr;
		}
	}
	@media (max-width: 700px) {
		.page {
			padding: 0 14px 30px;
		}
		.cards {
			grid-template-columns: 1fr;
		}
		.team {
			grid-template-columns: 1fr;
		}
		.hero {
			flex-direction: column;
			align-items: flex-start;
		}
		.switcher {
			display: none;
		}
	}
</style>
