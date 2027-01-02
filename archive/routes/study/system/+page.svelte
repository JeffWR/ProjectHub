<script>
	// /study/system: the study system's control room (Academics department). Nothing here is
	// needed day to day; Today shows the blocks. This is where Jeff can see what each
	// agent did, tell them something in plain words, retune a spec, or move a run time.
	import RichText from '$lib/math/RichText.svelte';
	import { onMount } from 'svelte';
	import { user } from '$lib/stores/auth';
	import { addToast } from '$lib/stores/toast';
	import { ago } from '$lib/hq';
	import * as study from '$lib/study/core';
	import { AGENT_INFO, AGENTS } from '$lib/study/agents/index.js';
	import { checkSpec, readSettings } from '$lib/study/spec.js';
	import LearningCard from '$lib/components/study/LearningCard.svelte';
	import Segmented from '$lib/components/ui/Segmented.svelte';
	import TimeField from '$lib/components/ui/TimeField.svelte';
	import '$lib/components/study/study.css';
	import {
		GraduationCap,
		Shield,
		Play,
		PenLine,
		History,
		X,
		MessageSquare,
		RefreshCw,
		Network
	} from 'lucide-svelte';

	let sys = null;
	let error = '';
	let busy = false;

	async function load() {
		try {
			sys = await study.loadSystem();
			error = '';
		} catch (e) {
			error = e.message;
		}
	}
	async function wakeAll() {
		busy = true;
		try {
			const ran = await study.wake();
			addToast(
				ran.length ? `Ran ${ran.length} agent job${ran.length > 1 ? 's' : ''}` : 'Nothing was due',
				'success'
			);
		} catch (e) {
			addToast(e.message, 'error');
		}
		busy = false;
		await load();
	}
	onMount(() => {
		const t = setInterval(() => document.visibilityState === 'visible' && sys && load(), 30000);
		return () => clearInterval(t);
	});
	$: if ($user && !sys && !error)
		study
			.wake()
			.catch(() => {})
			.then(load);

	// ── directives ──
	let say = '';
	async function addDirective() {
		if (!say.trim()) return;
		try {
			const units = sys.modules.flatMap((m) => (m.meta?.units ?? []).map((u) => u.key));
			await study.addDirective(say.trim(), (t) =>
				AGENTS.planner['dummy-v1'].interpret(t, { today: localToday(), units })
			);
			say = '';
			await study.runNow('planner');
			await wakeAll();
		} catch (e) {
			addToast(e.message, 'error');
		}
	}
	const localToday = () => new Date().toLocaleDateString('en-CA');
	async function drop(d) {
		await study.dropDirective(d.id).catch((e) => addToast(e.message, 'error'));
		await load();
	}

	// ── schedule ──
	const TRIGGERS = [
		{ value: 'daily', label: 'Daily' },
		{ value: 'on_results', label: 'On results' },
		{ value: 'manual', label: 'Manual' }
	];
	const scheduleFor = (slug) => sys?.schedule.find((s) => s.agent === slug);
	async function setSchedule(row, patch) {
		try {
			await study.updateSchedule(row.id, patch);
			await load();
		} catch (e) {
			addToast(e.message, 'error');
		}
	}
	async function run(slug) {
		await study.runNow(slug).catch((e) => addToast(e.message, 'error'));
		await wakeAll();
	}

	// ── spec editor ──
	let editing = null; // agent row
	let draft = '';
	let versions = [];
	$: problems = editing ? checkSpec(draft) : [];
	$: draftSettings = editing ? readSettings(draft) : {};
	async function edit(a) {
		editing = a;
		draft = a.spec_md;
		versions = await study.specVersions(a.slug).catch(() => []);
	}
	async function save() {
		try {
			await study.saveSpec(editing, draft);
			addToast(`${editing.name} spec saved`, 'success');
			editing = null;
			await load();
		} catch (e) {
			addToast(e.message, 'error');
		}
	}

	const STATUS_TONE = { done: 'ok', failed: 'bad', running: 'live', pending: 'wait' };
	const pct = (x) => (x == null ? 0 : Math.round(x * 100));
</script>

<svelte:head><title>Study · ProjectHub</title></svelte:head>

{#if !$user}
	<div class="center-msg">
		<Shield size={40} />
		<h2>Sign in to see your study system</h2>
	</div>
{:else if error}
	<div class="center-msg">
		<h2>Setup needed</h2>
		<p>{error}</p>
		<p class="muted">
			Run <code>supabase-study.sql</code> in the Supabase SQL editor, then reload.
		</p>
	</div>
{:else if !sys}
	<div class="center-msg"><p>Loading…</p></div>
{:else}
	<div class="page">
		<header class="top">
			<div>
				<h1><GraduationCap size={22} /> Study system</h1>
				<p class="muted">
					The core stores, wakes and shows. Agents decide what you learn and when, and each one
					follows a spec you can change.
				</p>
			</div>
			<div class="top-actions">
				<a class="sbtn" href="/study"><Network size={14} /> Study map</a>
				<button class="sbtn" on:click={wakeAll} disabled={busy}
					><RefreshCw size={14} /> {busy ? 'Running…' : 'Run what’s due'}</button
				>
			</div>
		</header>

		<div class="grid">
			<div class="col">
				<!-- Its blocks for today -->
				<LearningCard />

				<!-- Modules -->
				{#each sys.modules as m (m.id)}
					<section class="card">
						<h3><RichText text={m.title} /> <span class="muted small">{m.meta?.term ?? ''}</span></h3>
						<p class="muted small">
							{m.items} items · {m.seen} seen · {m.due} due today · priority {m.priority}
						</p>
						<div class="units">
							{#each m.units as u}
								<div class="unit">
									<span class="u-title"><RichText text={u.title} /></span>
									<span class="u-bar"><span style="width: {pct(u.strength)}%"></span></span>
									<span class="muted small">{u.seen}/{u.items}</span>
								</div>
							{/each}
						</div>
						{#if m.meta?.source}<p class="muted tiny">{m.meta.source}</p>{/if}
					</section>
				{:else}
					<section class="card">
						<p class="muted small">No modules yet. Content builds them on its first run.</p>
					</section>
				{/each}

				<!-- Directives -->
				<section class="card">
					<h3><MessageSquare size={16} /> Tell the agents</h3>
					<p class="muted small">
						Plain words, like “quiz on chapters 1 to 3 next week”. The Planner reads them; a smarter
						one later will read more.
					</p>
					<form class="say" on:submit|preventDefault={addDirective}>
						<input bind:value={say} placeholder="Quiz on chapters 1 to 3 next week" />
						<button class="sbtn primary" disabled={!say.trim()}>Tell</button>
					</form>
					{#each sys.directives as d (d.id)}
						<div class="directive">
							<div>
								<span><RichText text={d.text} /></span>
								<span class="muted tiny">
									{#if d.params?.units}focus {d.params.units.join(', ')}{/if}
									{#if d.until_date}
										· until {d.until_date}{/if}
									{#if !d.params?.units && !d.until_date}kept as text{/if}
								</span>
							</div>
							<button class="icon" title="Drop" on:click={() => drop(d)}><X size={14} /></button>
						</div>
					{/each}
				</section>
			</div>

			<div class="col">
				<!-- Agents -->
				{#each sys.agents as a (a.slug)}
					{@const sch = scheduleFor(a.slug)}
					<section class="card agent">
						<div class="a-head">
							<div>
								<h3>
									{a.name} <span class="pill">{a.impl}</span>
									<span class="muted tiny">spec v{a.version}</span>
								</h3>
								<p class="muted small">{AGENT_INFO[a.slug]?.job ?? ''}</p>
							</div>
							<div class="a-acts">
								<button class="sbtn sm" on:click={() => edit(a)}><PenLine size={13} /> Spec</button>
								{#if a.slug !== 'tutor'}
									<button class="sbtn sm" on:click={() => run(a.slug)} disabled={busy}
										><Play size={13} /> Run</button
									>
								{/if}
							</div>
						</div>
						{#if a.slug === 'tutor'}
							<p class="muted tiny">Runs on the page while you answer.</p>
						{:else if sch}
							<div class="sched">
								<Segmented
									size="sm"
									value={sch.trigger}
									options={TRIGGERS}
									label="When {a.name} wakes"
									on:change={(e) =>
										setSchedule(sch, {
											trigger: e.detail,
											at_time: e.detail === 'daily' ? (sch.at_time ?? '06:00') : sch.at_time
										})}
								/>
								{#if sch.trigger === 'daily'}
									<TimeField
										size="sm"
										value={sch.at_time}
										label="Time"
										on:change={(e) => setSchedule(sch, { at_time: e.detail })}
									/>
								{/if}
								<span class="muted tiny"
									>{sch.last_run_at ? `last ${ago(sch.last_run_at)}` : 'not run yet'}</span
								>
							</div>
						{/if}
					</section>
				{/each}

				<!-- Run log -->
				<section class="card grow">
					<h3><History size={16} /> What the agents did</h3>
					{#each sys.runs as r (r.id)}
						<div class="run">
							<span class="dot {STATUS_TONE[r.status]}"></span>
							<div class="r-main">
								<span
									><strong>{AGENT_INFO[r.agent]?.name ?? r.agent}</strong>
									<span class="muted tiny">{r.reason} · {ago(r.created_at)}</span></span
								>
								<span class="muted small"
									><RichText text={r.status === 'failed' ? r.error : (r.output?.summary ?? r.status)} /></span
								>
							</div>
						</div>
					{:else}
						<p class="muted small">No runs yet.</p>
					{/each}
				</section>
			</div>
		</div>
	</div>
{/if}

{#if editing}
	<div class="scrim" role="presentation" on:click|self={() => (editing = null)}>
		<div class="editor" role="dialog" aria-modal="true" aria-label="{editing.name} spec">
			<header>
				<h3>{editing.name} spec</h3>
				<button class="icon" on:click={() => (editing = null)} aria-label="Close"
					><X size={18} /></button
				>
			</header>
			<p class="muted small">
				Prose is what the agent is for; the JSON settings block holds the numbers the current
				version reads. Saving keeps the old version.
			</p>
			<textarea bind:value={draft} spellcheck="false"></textarea>
			{#if problems.length}
				<p class="bad small">{problems.join(' ')}</p>
			{:else}
				<p class="muted tiny">{Object.keys(draftSettings).length} settings</p>
			{/if}
			{#if versions.length}
				<details>
					<summary class="muted small">Earlier versions</summary>
					{#each versions as v (v.id)}
						<div class="ver">
							<span class="small">v{v.version} · {ago(v.created_at)}</span>
							<button class="sbtn sm" on:click={() => (draft = v.spec_md)}>Load</button>
						</div>
					{/each}
				</details>
			{/if}
			<div class="e-acts">
				<button class="sbtn" on:click={() => (draft = editing.spec_md)}>Reset</button>
				<button
					class="sbtn primary"
					on:click={save}
					disabled={problems.length > 0 || draft === editing.spec_md}>Save</button
				>
			</div>
		</div>
	</div>
{/if}

<style>
	.page {
		width: 100%;
		max-width: var(--page-max, 1360px);
		margin: 0 auto;
		padding: 0 32px 32px;
		box-sizing: border-box;
		height: 100%;
		overflow-y: auto;
	}
	.top {
		display: flex;
		justify-content: space-between;
		align-items: flex-start;
		gap: 16px;
		margin-bottom: 16px;
	}
	h1 {
		display: flex;
		align-items: center;
		gap: 10px;
		font-size: 1.4rem;
		margin: 4px 0 6px;
	}
	.top-actions {
		display: flex;
		gap: 8px;
		flex-shrink: 0;
	}
	.top-actions a {
		text-decoration: none;
	}
	.top p {
		margin: 0;
		max-width: 640px;
	}
	.grid {
		display: grid;
		grid-template-columns: minmax(0, 1fr) minmax(0, 1.2fr);
		gap: 14px;
		align-items: start;
	}
	.col {
		display: flex;
		flex-direction: column;
		gap: 14px;
	}
	.card {
		background: var(--surface);
		border: 1px solid var(--border);
		border-radius: 20px;
		padding: 18px;
	}
	h3 {
		display: flex;
		align-items: center;
		gap: 7px;
		flex-wrap: wrap;
		margin: 0 0 6px;
		font-size: 0.95rem;
	}
	.units {
		display: flex;
		flex-direction: column;
		gap: 8px;
		margin-top: 12px;
	}
	.unit {
		display: grid;
		grid-template-columns: minmax(0, 1.4fr) minmax(0, 1fr) auto;
		gap: 10px;
		align-items: center;
		font-size: 0.88rem;
	}
	.u-bar {
		height: 6px;
		border-radius: 6px;
		background: var(--track, var(--border));
		overflow: hidden;
	}
	.u-bar span {
		display: block;
		height: 100%;
		background: var(--color-primary);
	}
	.say {
		display: flex;
		gap: 8px;
		margin: 10px 0;
	}
	.say input {
		flex: 1;
		padding: 9px 14px;
		border-radius: 999px;
		border: 1px solid var(--border);
		background: var(--input-bg);
		color: var(--text-primary);
		font-size: 0.9rem;
	}
	.directive {
		display: flex;
		justify-content: space-between;
		align-items: center;
		gap: 8px;
		padding: 8px 0;
		border-top: 1px solid var(--border);
		font-size: 0.88rem;
	}
	.directive > div {
		display: flex;
		flex-direction: column;
		gap: 2px;
	}
	.a-head {
		display: flex;
		justify-content: space-between;
		gap: 10px;
		align-items: flex-start;
	}
	.a-head p {
		margin: 0;
	}
	.a-acts {
		display: flex;
		gap: 6px;
		flex-shrink: 0;
	}
	.pill {
		font-size: 0.68rem;
		font-weight: 600;
		padding: 2px 8px;
		border-radius: 999px;
		background: var(--input-bg);
		border: 1px solid var(--border);
		color: var(--text-secondary);
	}
	.sched {
		display: flex;
		align-items: center;
		gap: 10px;
		flex-wrap: wrap;
		margin-top: 12px;
	}
	.run {
		display: flex;
		gap: 10px;
		padding: 8px 0;
		border-top: 1px solid var(--border);
	}
	.run:first-of-type {
		border-top: none;
	}
	.r-main {
		display: flex;
		flex-direction: column;
		gap: 2px;
		min-width: 0;
	}
	.dot {
		flex: none;
		width: 8px;
		height: 8px;
		margin-top: 6px;
		border-radius: 50%;
		background: var(--text-faint, var(--border));
	}
	.dot.ok {
		background: var(--success);
	}
	.dot.bad {
		background: var(--danger);
	}
	.dot.live {
		background: var(--color-primary);
	}
	.icon {
		border: none;
		background: none;
		color: var(--text-muted);
		cursor: pointer;
		padding: 4px;
		border-radius: 8px;
		display: flex;
	}
	.sbtn.sm {
		padding: 6px 11px;
		font-size: 0.8rem;
	}
	.muted {
		color: var(--text-muted);
	}
	.small {
		font-size: 0.82rem;
	}
	.tiny {
		font-size: 0.74rem;
	}
	.bad {
		color: var(--danger);
	}
	.center-msg {
		display: flex;
		flex-direction: column;
		align-items: center;
		justify-content: center;
		height: 60vh;
		gap: 8px;
		text-align: center;
		color: var(--text-secondary);
	}
	.scrim {
		position: fixed;
		inset: 0;
		z-index: 200;
		background: rgba(0, 0, 0, 0.55);
		display: grid;
		place-items: center;
		padding: 24px;
	}
	.editor {
		width: min(820px, 100%);
		max-height: 90vh;
		display: flex;
		flex-direction: column;
		gap: 8px;
		padding: 20px 22px;
		background: var(--surface-modal, var(--surface));
		border: 1px solid var(--border);
		border-radius: 22px;
		box-shadow: var(--shadow);
	}
	.editor header {
		display: flex;
		justify-content: space-between;
		align-items: center;
	}
	.editor p {
		margin: 0;
	}
	textarea {
		flex: 1;
		min-height: 360px;
		padding: 14px;
		border-radius: 14px;
		border: 1px solid var(--border);
		background: var(--input-bg);
		color: var(--text-primary);
		font-family: ui-monospace, 'SF Mono', Menlo, monospace;
		font-size: 0.82rem;
		line-height: 1.55;
		resize: vertical;
		tab-size: 2;
	}
	.ver {
		display: flex;
		justify-content: space-between;
		align-items: center;
		padding: 4px 0;
	}
	.e-acts {
		display: flex;
		justify-content: flex-end;
		gap: 8px;
	}
	@media (max-width: 900px) {
		.grid {
			grid-template-columns: 1fr;
		}
		.page {
			padding: 0 16px 24px;
		}
		.top {
			flex-direction: column;
		}
	}
</style>
