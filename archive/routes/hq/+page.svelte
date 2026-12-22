<script>
	// HQ: the agent command center. You give orders, rules, focus and a token budget;
	// your computer's overnight-agent picks them up and posts finishing reports here.
	import { onMount } from 'svelte';
	import { user } from '$lib/stores/auth';
	import { addToast } from '$lib/stores/toast';
	import * as hq from '$lib/hq';
	import MeetingCard from '$lib/components/MeetingCard.svelte';
	import Picker from '$lib/components/ui/Picker.svelte';
	import Segmented from '$lib/components/ui/Segmented.svelte';
	import Stepper from '$lib/components/ui/Stepper.svelte';
	import TimeField from '$lib/components/ui/TimeField.svelte';
	import IntegrationsPanel from '$lib/components/IntegrationsPanel.svelte';
	import {
		Send,
		Pause,
		Play,
		Laptop,
		ScrollText,
		Shield,
		Users,
		X,
		RotateCcw,
		Trash2,
		Copy,
		Gauge,
		Settings2,
		ChevronDown
	} from 'lucide-svelte';

	let data = null;
	let loading = false;
	let loadError = '';
	let showAdmin = false; // integrations + access stay folded away until asked for

	// forms
	let order = {
		title: '',
		instructions: '',
		agent_id: '',
		skill: 'research',
		priority: 2,
		when: 'now',
		share: null
	};
	let rule = { kind: 'rule', text: '', agent_id: '' };
	let agentForm = { name: '', skill: 'research', area: '', description: '' };
	let deviceName = 'My Mac';
	let newToken = '';
	let report = null;
	let showAgentForm = false;

	const SKILLS = ['research', 'produce', 'hsbg'];
	const STATUS_LABEL = {
		queued: 'Queued',
		claimed: 'Picked up',
		running: 'Working',
		done: 'Done',
		partial: 'Partly done',
		failed: 'Failed',
		cancelled: 'Cancelled'
	};

	let accessNote = '';
	async function askAccess() {
		try {
			await hq.requestAccess(accessNote);
			addToast('Request sent', 'success');
			await refresh();
		} catch (e) {
			addToast(e.message, 'error');
		}
	}
	$: pending = (data?.access?.requests ?? []).filter((r) => r.status === 'pending');

	async function refresh() {
		if (!$user) return;
		loading = true;
		try {
			data = await hq.loadAll();
			loadError = '';
		} catch (e) {
			loadError = e.message;
		} finally {
			loading = false;
		}
	}

	onMount(() => {
		const t = setInterval(() => document.visibilityState === 'visible' && refresh(), 30000);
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

	$: agentsById = Object.fromEntries((data?.agents ?? []).map((a) => [a.id, a]));
	$: online = (data?.devices ?? []).filter(hq.isOnline);
	$: active = (data?.orders ?? []).filter((o) =>
		['queued', 'claimed', 'running'].includes(o.status)
	);
	$: finished = (data?.orders ?? []).filter(
		(o) => !['queued', 'claimed', 'running'].includes(o.status)
	);
	$: unread = (data?.reports ?? []).filter((r) => !r.read).length;

	function pickAgent() {
		const a = agentsById[order.agent_id];
		if (a) order.skill = a.skill;
	}

	function submitOrder() {
		if (!order.title.trim()) return;
		const run_after = order.when === 'tonight' ? hq.nextNight(data.settings.night_at) : new Date();
		act(
			async () => {
				await hq.addOrder({
					title: order.title.trim(),
					instructions: order.instructions.trim(),
					agent_id: order.agent_id || null,
					skill: order.skill,
					priority: Number(order.priority),
					share: order.share == null || order.share === '' ? null : Number(order.share),
					run_after: run_after.toISOString()
				});
				order = { ...order, title: '', instructions: '', share: null };
			},
			order.when === 'tonight' ? 'Order queued for tonight' : 'Order sent'
		);
	}

	function submitRule() {
		if (!rule.text.trim()) return;
		act(async () => {
			await hq.addRule({
				kind: rule.kind,
				text: rule.text.trim(),
				agent_id: rule.agent_id || null
			});
			rule = { ...rule, text: '' };
		});
	}

	function submitAgent() {
		if (!agentForm.name.trim()) return;
		act(async () => {
			await hq.addAgent({ ...agentForm, name: agentForm.name.trim() });
			agentForm = { name: '', skill: 'research', area: '', description: '' };
			showAgentForm = false;
		}, 'Agent hired');
	}

	function saveSetting(patch) {
		act(async () => {
			data.settings = await hq.saveSettings(data.settings.user_id, patch);
		});
	}

	async function connect() {
		try {
			newToken = await hq.connectDevice(deviceName.trim() || 'My computer');
			await refresh();
		} catch (e) {
			addToast(e.message, 'error');
		}
	}

	$: connectCmd = newToken
		? `python3 agent.py hq connect --url ${hq.supabaseUrl} --key ${hq.supabaseAnonKey} --token ${newToken}`
		: '';

	function copy(text) {
		navigator.clipboard.writeText(text).then(() => addToast('Copied', 'success'));
	}

	async function open(id) {
		try {
			report = await hq.openReport(id);
			data.reports = data.reports.map((r) => (r.id === id ? { ...r, read: true } : r));
		} catch (e) {
			addToast(e.message, 'error');
		}
	}

	const fmtTime = (ts) =>
		new Date(ts).toLocaleString([], {
			month: 'short',
			day: 'numeric',
			hour: 'numeric',
			minute: '2-digit'
		});
</script>

<svelte:head><title>HQ · ProjectHub</title></svelte:head>

{#if !$user}
	<div class="center-msg">
		<Shield size={40} />
		<h2>HQ is for you only</h2>
		<p>Sign in from the profile button (top right) to command your agents.</p>
	</div>
{:else if data?.private}
	<div class="center-msg">
		<Shield size={40} />
		<h2>HQ is invite-only for now</h2>
		<p>
			HQ sends orders to an AI agent running on your own computer overnight. It is in a small
			private beta while the agent setup gets easier.
		</p>
		{#if data.request?.status === 'pending'}
			<p class="pill">
				Request sent {hq.ago(data.request.created_at)}. You'll get HQ in your menu once approved.
			</p>
		{:else if data.request?.status === 'declined'}
			<p class="muted">Your request wasn't approved this round.</p>
		{:else}
			<form class="form request" on:submit|preventDefault={askAccess}>
				<textarea
					rows="3"
					maxlength="500"
					placeholder="Optional: what would you use agents for?"
					bind:value={accessNote}
				></textarea>
				<button class="primary" type="submit">Request access</button>
			</form>
		{/if}
	</div>
{:else if !data}
	<div class="center-msg">
		{#if loadError}
			<h2>HQ isn't set up yet</h2>
			<p>{loadError}</p>
			<p class="muted">Run <code>supabase-hq.sql</code> in the Supabase SQL editor, then reload.</p>
		{:else}
			<p>Loading HQ…</p>
		{/if}
	</div>
{:else}
	<div class="hq">
		<!-- STATUS BAR -->
		<header class="statusbar">
			<div class="pill {online.length ? 'ok' : 'off'}">
				<Laptop size={16} />
				{#if online.length}
					{online.map((d) => d.name).join(', ')} online
					{#if online.some((d) => d.status?.running)}· working{/if}
				{:else}
					No computer online
				{/if}
			</div>
			<div class="pill">
				<Gauge size={16} />
				Budget {data.settings.share}% of a 5-hour window
				{#if online[0]?.status?.window_pct != null}· window {Math.round(
						online[0].status.window_pct
					)}% used{/if}
			</div>
			<button
				class="pill btn {data.settings.paused ? 'warn' : ''}"
				on:click={() => saveSetting({ paused: !data.settings.paused })}
				title="Kill switch: computers take no new orders while paused"
			>
				{#if data.settings.paused}<Play size={16} /> Paused · resume{:else}<Pause size={16} /> Pause all
					agents{/if}
			</button>
		</header>

		<MeetingCard />

		<div class="grid">
			<!-- COLUMN 1: what came back (reports) and what's running -->
			<div class="stack">
			<!-- COLUMN 2: REPORTS -->
			<section class="card">
				<h3>
					<ScrollText size={18} /> Reports {#if unread}<span class="count">{unread} new</span>{/if}
				</h3>
				{#each data.reports as r (r.id)}
					<button class="item report {r.read ? '' : 'unread'}" on:click={() => open(r.id)}>
						<div class="item-main">
							<strong>{r.title}</strong>
							<span class="muted small">
								{fmtTime(r.created_at)}{#if r.stop}{' · '}{r.stop}{/if}{#if r.spent != null}{' · '}{Number(r.spent).toFixed(1)}%{/if}
							</span>
						</div>
					</button>
				{:else}
					<p class="muted small">Finished work lands here.</p>
				{/each}
			</section>

				<section class="card">
					<h3><Send size={18} /> Orders</h3>
				<h4>In progress ({active.length})</h4>
				{#each active as o (o.id)}
					<div class="item">
						<div class="item-main">
							<span class="badge {o.status}">{STATUS_LABEL[o.status]}</span>
							<strong>{o.title}</strong>
							<span class="muted small">
								{agentsById[o.agent_id]?.name ?? o.skill}
								· {o.status === 'queued' ? `starts ${hq.ago(o.run_after)}` : hq.ago(o.claimed_at)}
							</span>
						</div>
						<button
							class="icon"
							title="Cancel"
							on:click={() => act(() => hq.cancelOrder(o.id), 'Cancelled')}><X size={16} /></button
						>
					</div>
				{:else}
					<p class="muted small">Nothing queued.</p>
				{/each}

				<h4>Finished</h4>
				{#each finished.slice(0, 12) as o (o.id)}
					<div class="item">
						<div class="item-main">
							<span class="badge {o.status}">{STATUS_LABEL[o.status]}</span>
							<strong>{o.title}</strong>
							<span class="muted small">
								{hq.ago(o.finished_at ?? o.created_at)}{#if o.spent != null}{' · '}used {Number(o.spent).toFixed(1)}%{/if}
							</span>
							{#if o.summary}<span class="small">{o.summary}</span>{/if}
						</div>
						<button
							class="icon"
							title="Run again"
							on:click={() => act(() => hq.requeueOrder(o.id), 'Re-queued')}
							><RotateCcw size={16} /></button
						>
						<button class="icon" title="Delete" on:click={() => act(() => hq.deleteOrder(o.id))}
							><Trash2 size={16} /></button
						>
					</div>
				{/each}
				</section>
			</div>

			<!-- COLUMN 2: give direction, machines and budget -->
			<div class="stack">
				<section class="card">
					<h3><Send size={18} /> New order</h3>
				<form on:submit|preventDefault={submitOrder} class="form">
					<input placeholder="What should get done?" bind:value={order.title} maxlength="200" />
					{#if order.title.trim()}
					<textarea
						rows="4"
						placeholder="Instructions, context, what a great result looks like…"
						bind:value={order.instructions}
					></textarea>
					<div class="row order-who">
						<Picker
							label="Agent"
							bind:value={order.agent_id}
							on:change={pickAgent}
							options={[
								{ value: '', label: 'Any agent' },
								...data.agents.filter((a) => a.status === 'active').map((a) => ({ value: a.id, label: a.name, hint: a.area }))
							]}
						/>
						<Segmented
							label="Skill"
							size="sm"
							bind:value={order.skill}
							disabled={!!order.agent_id}
							options={SKILLS.map((s) => ({ value: s, label: s }))}
						/>
					</div>
					<div class="row wrap">
						<Segmented
							label="Priority"
							size="sm"
							bind:value={order.priority}
							options={[
								{ value: 1, label: 'High' },
								{ value: 2, label: 'Normal' },
								{ value: 3, label: 'Low' }
							]}
						/>
						<Segmented
							label="When"
							size="sm"
							bind:value={order.when}
							options={[
								{ value: 'now', label: 'Now' },
								{ value: 'tonight', label: 'Tonight', title: `Starts at ${data.settings.night_at.slice(0, 5)}` }
							]}
						/>
						<span class="budget" title="Budget for this order (% of a 5-hour window). Empty = default.">
							<span class="muted small">Budget</span>
							<Stepper
								label="Budget for this order"
								size="sm"
								nullable
								min={1}
								max={100}
								step={5}
								suffix="%"
								placeholder={String(data.settings.share)}
								bind:value={order.share}
							/>
						</span>
					</div>
					<button class="primary" type="submit">Send order</button>
					{/if}
				</form>

				</section>
				<section class="card">
				<h3><Shield size={18} /> Rules, focus & insights</h3>
				<p class="muted small">Every agent reads these before each step of work.</p>
				<form on:submit|preventDefault={submitRule} class="form">
					<div class="row">
						<Segmented
							label="Kind"
							size="sm"
							bind:value={rule.kind}
							options={[
								{ value: 'rule', label: 'Rule' },
								{ value: 'focus', label: 'Focus' },
								{ value: 'insight', label: 'Insight' }
							]}
						/>
						<Picker
							label="Who it applies to"
							size="sm"
							bind:value={rule.agent_id}
							options={[{ value: '', label: 'All agents' }, ...data.agents.map((a) => ({ value: a.id, label: a.name }))]}
						/>
					</div>
					<div class="row">
						<input placeholder="e.g. Cite a source for every number" bind:value={rule.text} />
						<button class="primary" type="submit" disabled={!rule.text.trim()}>Add</button>
					</div>
				</form>
				{#each data.rules as r (r.id)}
					<div class="item {r.active ? '' : 'dim'}">
						<label class="item-main rule">
							<input
								type="checkbox"
								checked={r.active}
								on:change={(e) => act(() => hq.setRuleActive(r.id, e.target.checked))}
							/>
							<span class="badge {r.kind}">{r.kind}</span>
							<span>{r.text}</span>
							{#if r.agent_id}<span class="muted small">· {agentsById[r.agent_id]?.name}</span>{/if}
						</label>
						<button class="icon" title="Delete" on:click={() => act(() => hq.deleteRule(r.id))}
							><Trash2 size={16} /></button
						>
					</div>
				{/each}

				</section>
				<section class="card">
				<h3><Laptop size={18} /> Computers</h3>
				{#each data.devices as d (d.id)}
					<div class="item">
						<div class="item-main">
							<strong><span class="dot {hq.isOnline(d) ? 'ok' : ''}"></span>{d.name}</strong>
							<span class="muted small">
								checked in {hq.ago(d.last_seen)}{#if d.status?.running}{' · '}working on {d.status.running}{/if}
							</span>
						</div>
						<button
							class="icon"
							title="Disconnect"
							on:click={() => act(() => hq.removeDevice(d.id), 'Disconnected')}
							><Trash2 size={16} /></button
						>
					</div>
				{/each}
				{#if newToken}
					<div class="token">
						<p class="small">
							Run this once in your <code>overnight-agent</code> folder. The token is shown only now.
						</p>
						<code class="cmd">{connectCmd}</code>
						<div class="row">
							<button class="primary" on:click={() => copy(connectCmd)}
								><Copy size={14} /> Copy</button
							>
							<button class="ghost" on:click={() => (newToken = '')}>Done</button>
						</div>
					</div>
				{:else}
					<div class="row">
						<input bind:value={deviceName} />
						<button class="primary" on:click={connect}>Connect a computer</button>
					</div>
				{/if}

				<h3 class="gap"><Gauge size={18} /> Token budget</h3>
				<div class="settings">
					<label
						>Default share per run
						<Stepper
							label="Default share per run"
							size="sm"
							min={1}
							max={100}
							step={5}
							suffix="%"
							value={data.settings.share}
							on:change={(e) => saveSetting({ share: e.detail })}
						/>
					</label>
					<label
						>Never push the 5-hour window past
						<Stepper
							label="Window ceiling"
							size="sm"
							min={10}
							max={100}
							step={5}
							suffix="%"
							value={data.settings.ceiling}
							on:change={(e) => saveSetting({ ceiling: e.detail })}
						/>
					</label>
					<label
						>"Tonight" orders start at
						<span class="time-pick"
							><TimeField
								label="Tonight start time"
								size="sm"
								value={data.settings.night_at.slice(0, 5)}
								on:change={(e) => saveSetting({ night_at: e.detail })}
							/></span
						>
					</label>
				</div>
				</section>
			</div>

			<!-- COLUMN 3: the team -->
			<div class="stack">
				<section class="card">
				<h3><Users size={18} /> Agents</h3>
				<div class="agent-list">
				{#each data.agents as a (a.id)}
					<div class="item {a.status === 'paused' ? 'dim' : ''}">
						<div class="item-main">
							<strong>{a.name}</strong>
							<span class="muted small"
								>{a.skill}{#if a.area}{' · '}{a.area}{/if}{#if a.description}{' · '}{a.description}{/if}</span
							>
						</div>
						<button
							class="icon"
							title={a.status === 'active' ? 'Pause' : 'Resume'}
							on:click={() =>
								act(() => hq.setAgentStatus(a.id, a.status === 'active' ? 'paused' : 'active'))}
						>
							{#if a.status === 'active'}<Pause size={16} />{:else}<Play size={16} />{/if}
						</button>
						<button class="icon" title="Remove" on:click={() => act(() => hq.deleteAgent(a.id))}
							><Trash2 size={16} /></button
						>
					</div>
				{/each}
				</div>
				{#if showAgentForm}
					<form on:submit|preventDefault={submitAgent} class="form">
						<input placeholder="Name, e.g. Ironman Coach" bind:value={agentForm.name} />
						<div class="row">
							<Segmented label="Skill" size="sm" bind:value={agentForm.skill} options={SKILLS.map((s) => ({ value: s, label: s }))} />
							<input placeholder="Area" bind:value={agentForm.area} />
						</div>
						<input placeholder="What it does" bind:value={agentForm.description} />
						<button class="primary" type="submit">Hire</button>
					</form>
				{:else}
					<button class="ghost" on:click={() => (showAgentForm = true)}>+ Hire an agent</button>
				{/if}

				</section>
				{#if data.admin}
				<button class="admin-toggle" aria-expanded={showAdmin} on:click={() => (showAdmin = !showAdmin)}>
					<Settings2 size={15} /> Integrations & HQ access
					{#if pending.length}<span class="count">{pending.length} waiting</span>{/if}
					<ChevronDown size={15} class={showAdmin ? 'flip' : ''} />
				</button>
				{#if showAdmin}
		<IntegrationsPanel />
		<section class="card access">
			<h3>
				<Users size={18} /> HQ access {#if pending.length}<span class="count"
						>{pending.length} waiting</span
					>{/if}
			</h3>
			<p class="muted small">
				Anyone can sign up for tasks, timer and stats. HQ is invite-only: approve people here and
				they get an empty HQ of their own. Nobody ever sees your orders, rules or reports.
			</p>
			{#each pending as r (r.user_id)}
				<div class="item">
					<div class="item-main">
						<strong>{r.email}</strong>
						<span class="muted small"
							>asked {hq.ago(r.created_at)}{#if r.note}: "{r.note}"{/if}</span
						>
					</div>
					<button
						class="primary"
						on:click={() => act(() => hq.approveAccess(r.user_id), 'Approved')}>Approve</button
					>
					<button class="ghost" on:click={() => act(() => hq.declineAccess(r.user_id), 'Declined')}
						>Decline</button
					>
				</div>
			{:else}
				<p class="muted small">No one is waiting.</p>
			{/each}
			<h3 class="gap">Members</h3>
			{#each data.access.members as m (m.user_id)}
				<div class="item">
					<div class="item-main">
						<strong>{m.email}</strong>
						<span class="muted small">{m.role} · since {hq.ago(m.added_at)}</span>
					</div>
					{#if m.role !== 'admin'}
						<button
							class="icon"
							title="Remove from HQ"
							on:click={() => act(() => hq.removeMember(m.user_id), 'Removed')}
							><X size={16} /></button
						>
					{/if}
				</div>
			{/each}
		</section>
				{/if}
	{/if}
			</div>
		</div>
	</div>


	{#if report}
		<div class="overlay" on:click|self={() => (report = null)} role="presentation">
			<div class="modal">
				<div class="modal-head">
					<h3>{report.title}</h3>
					<button class="icon" on:click={() => (report = null)}><X size={18} /></button>
				</div>
				<p class="muted small">
					{fmtTime(report.created_at)}{#if report.stop}{' · '}stopped: {report.stop}{/if}
				</p>
				<pre class="body">{report.body}</pre>
			</div>
		</div>
	{/if}
{/if}

<style>
	.hq {
		/* a dashboard that grows with its content; the window scrolls, cards never cut off */
		width: 100%;
		max-width: var(--page-max, 1360px);
		margin: 0 auto;
		display: flex;
		flex-direction: column;
		padding: 8px 20px 20px;
		box-sizing: border-box;
		gap: 16px;
	}
	.statusbar {
		display: flex;
		gap: 10px;
		flex-wrap: wrap;
	}
	.pill {
		display: inline-flex;
		align-items: center;
		gap: 8px;
		padding: 7px 14px;
		border-radius: 999px;
		background: var(--surface);
		border: 1px solid var(--border);
		font-size: 0.82rem;
		color: var(--text-secondary);
	}
	.pill.ok {
		color: var(--text-primary);
	}
	.pill.ok :global(svg) {
		color: var(--success);
	}
	.pill.off :global(svg) {
		opacity: 0.5;
	}
	.pill.btn {
		cursor: pointer;
		font: inherit;
		font-size: 0.85rem;
		margin-left: auto;
	}
	.pill.warn {
		background: color-mix(in srgb, var(--warning) 22%, transparent);
		color: var(--text-primary);
	}
	.grid {
		display: grid;
		grid-template-columns: 1.25fr 1fr 1fr;
		gap: 16px;
		align-items: start;
	}
	.stack {
		display: flex;
		flex-direction: column;
		gap: 16px;
		min-width: 0;
	}
	.card {
		background: var(--surface);
		border: 1px solid var(--border);
		border-radius: var(--radius-lg, 18px);
		padding: 18px;
		box-shadow: var(--shadow);
		min-width: 0;
	}
	h3 {
		display: flex;
		align-items: center;
		gap: 8px;
		margin: 0 0 12px;
		font-size: 0.95rem;
		font-weight: 600;
		letter-spacing: -0.01em;
	}
	h3 :global(svg) {
		width: 16px;
		height: 16px;
		color: var(--text-muted);
	}
	h3.gap {
		margin-top: 24px;
	}
	h4 {
		margin: 20px 0 8px;
		font-size: 0.72rem;
		font-weight: 600;
		text-transform: uppercase;
		letter-spacing: 0.06em;
		color: var(--text-muted);
	}
	.form {
		display: flex;
		flex-direction: column;
		gap: 8px;
		margin-bottom: 8px;
	}
	.row {
		display: flex;
		gap: 8px;
		align-items: center;
	}
	.row > * {
		flex: 1;
		min-width: 0;
	}
	.row > .narrow,
	.row > .narrow-sel {
		flex: 0 0 90px;
	}
	.row > button {
		flex: 0 0 auto;
	}
	input,
	textarea,
	select {
		background: var(--input-bg);
		border: 1px solid var(--border);
		color: var(--text-primary);
		border-radius: 10px;
		padding: 9px 12px;
		font: inherit;
		font-size: 0.85rem;
		box-sizing: border-box;
	}
	textarea {
		resize: vertical;
	}
	select option {
		color: #222;
	}
	input:focus,
	textarea:focus,
	select:focus {
		outline: none;
		border-color: var(--border-strong);
		box-shadow: 0 0 0 3px color-mix(in srgb, var(--color-primary) 22%, transparent);
	}
	input[type='checkbox'] {
		accent-color: var(--color-primary);
		width: 15px;
		height: 15px;
		padding: 0;
	}
	input::placeholder,
	textarea::placeholder {
		color: var(--text-faint);
	}
	button {
		font: inherit;
		cursor: pointer;
	}
	.primary {
		background: var(--color-primary);
		color: var(--on-primary);
		border: none;
		border-radius: 10px;
		padding: 9px 14px;
		font-weight: 600;
		font-size: 0.85rem;
		display: inline-flex;
		align-items: center;
		gap: 6px;
		justify-content: center;
	}
	.primary:hover:not(:disabled) {
		filter: brightness(1.06);
	}
	.primary:disabled {
		opacity: 0.4;
		cursor: default;
	}
	.ghost {
		background: none;
		border: 1px dashed var(--border-strong);
		color: var(--text-secondary);
		border-radius: 10px;
		padding: 8px 12px;
		font-size: 0.85rem;
	}
	.icon {
		background: none;
		border: none;
		color: var(--text-muted);
		padding: 4px;
		border-radius: 6px;
		display: flex;
	}
	.icon:hover {
		color: var(--text-primary);
		background: var(--surface-hover);
	}
	.item {
		display: flex;
		align-items: flex-start;
		gap: 6px;
		padding: 10px 12px;
		border-radius: var(--radius-md, 12px);
		background: var(--card-bg);
		border: 1px solid var(--card-border);
		color: var(--card-text);
		margin-bottom: 8px;
		width: 100%;
		box-sizing: border-box;
		text-align: left;
	}
	.item .muted {
		color: var(--card-muted);
	}
	.item.report {
		cursor: pointer;
	}
	.item.report:hover {
		border-color: var(--border-strong);
	}
	.item.unread {
		border-color: var(--border-strong);
	}
	.item.unread strong::before {
		content: '';
		display: inline-block;
		width: 7px;
		height: 7px;
		border-radius: 50%;
		margin: 0 7px 2px 0;
		background: var(--color-primary);
	}
	.item.dim {
		opacity: 0.5;
	}
	.item-main {
		flex: 1;
		display: flex;
		flex-direction: column;
		gap: 3px;
		min-width: 0;
		font-size: 0.88rem;
	}
	.item-main.rule {
		flex-direction: row;
		flex-wrap: wrap;
		align-items: center;
		gap: 6px;
		cursor: pointer;
	}
	.badge {
		align-self: flex-start;
		font-size: 0.68rem;
		font-weight: 600;
		padding: 2px 8px;
		border-radius: 999px;
		color: var(--card-text-2);
		background: color-mix(in srgb, var(--card-text) 8%, transparent);
		text-transform: uppercase;
		letter-spacing: 0.04em;
	}
	.badge.running,
	.badge.claimed {
		background: color-mix(in srgb, var(--success) 16%, transparent);
		color: var(--success);
	}
	.badge.done {
		background: color-mix(in srgb, var(--success) 16%, transparent);
		color: var(--success);
	}
	.badge.failed {
		background: color-mix(in srgb, var(--danger) 16%, transparent);
		color: var(--danger);
	}
	.badge.partial {
		background: color-mix(in srgb, var(--warning) 16%, transparent);
		color: var(--warning);
	}
	.badge.focus {
		background: color-mix(in srgb, var(--info) 16%, transparent);
		color: var(--info);
	}
	.badge.insight {
		background: color-mix(in srgb, #a78bfa 16%, transparent);
		color: #a78bfa;
	}
	.count {
		font-size: 0.72rem;
		font-weight: 600;
		background: var(--color-primary);
		color: var(--on-primary);
		border-radius: 999px;
		padding: 1px 8px;
	}
	.small {
		font-size: 0.78rem;
	}
	.muted {
		color: var(--text-muted);
	}
	.dot {
		display: inline-block;
		width: 8px;
		height: 8px;
		border-radius: 50%;
		background: var(--text-faint);
		margin-right: 6px;
	}
	.dot.ok {
		background: var(--success);
	}
	.token {
		background: var(--input-bg);
		border-radius: 12px;
		padding: 12px;
		display: flex;
		flex-direction: column;
		gap: 8px;
	}
	.cmd {
		font-size: 0.72rem;
		word-break: break-all;
		user-select: all;
	}
	.settings {
		display: flex;
		flex-direction: column;
		gap: 10px;
		font-size: 0.85rem;
	}
	.settings label {
		display: flex;
		justify-content: space-between;
		align-items: center;
		gap: 8px;
		color: var(--text-secondary);
	}
	.time-pick {
		width: 130px;
		flex-shrink: 0;
	}
	.row.wrap {
		flex-wrap: wrap;
	}
	.row.wrap > * {
		flex: 0 0 auto;
	}
	.budget {
		margin-left: auto;
		display: inline-flex;
		align-items: center;
		gap: 6px;
	}
	.row.order-who > :global(.seg) {
		flex: 0 0 auto;
	}
	.row.order-who {
		flex-wrap: wrap;
	}
	.row.order-who > :global(.picker) {
		flex: 1 1 130px;
	}
	.center-msg {
		height: 100%;
		display: flex;
		flex-direction: column;
		align-items: center;
		justify-content: center;
		text-align: center;
		gap: 4px;
		padding: 24px;
	}
	.overlay {
		position: fixed;
		inset: 0;
		background: rgba(0, 0, 0, 0.45);
		display: flex;
		align-items: center;
		justify-content: center;
		z-index: 50;
	}
	.modal {
		background: var(--surface-modal);
		border: 1px solid var(--border);
		border-radius: 20px;
		padding: 24px;
		width: min(820px, 92vw);
		max-height: 85vh;
		display: flex;
		flex-direction: column;
		color: var(--text-primary);
	}
	.modal-head {
		display: flex;
		justify-content: space-between;
		align-items: center;
	}
	.modal-head h3 {
		margin: 0;
	}
	.body {
		white-space: pre-wrap;
		font-family: inherit;
		font-size: 0.88rem;
		line-height: 1.55;
		overflow-y: auto;
		margin: 8px 0 0;
	}
	code {
		font-size: 0.8rem;
	}

	/* laptop windows: two columns, the team + machines column goes full width below */
	@media (max-width: 1200px) and (min-width: 769px) {
		.grid {
			grid-template-columns: 1fr 1fr;
		}
		.grid > .stack:nth-child(3) {
			grid-column: 1 / -1;
		}
		.agent-list {
			display: grid;
			grid-template-columns: repeat(auto-fill, minmax(240px, 1fr));
			column-gap: 8px;
		}
	}
	@media (max-width: 768px) {
		.hq {
			width: 100%;
			max-width: 100vw;
			padding: 12px 14px 90px;
			overflow-y: auto;
			height: auto;
		}
		.grid {
			grid-template-columns: minmax(0, 1fr);
		}
		.card {
			overflow: visible;
			min-width: 0;
		}
		.statusbar {
			flex-wrap: nowrap;
			overflow-x: auto;
			scrollbar-width: none;
			margin: 0 -14px;
			padding: 0 14px;
		}
		.statusbar .pill {
			flex-shrink: 0;
			white-space: nowrap;
		}
		.form input,
		.form textarea,
		.form select {
			font-size: 16px; /* stops iOS zooming into fields */
		}
		.pill.btn {
			margin-left: 0;
		}
	}

	.access {
		margin-top: 0;
	}
	.admin-toggle {
		display: flex;
		align-items: center;
		gap: 8px;
		width: 100%;
		padding: 12px 16px;
		background: var(--surface);
		border: 1px dashed var(--border-strong);
		border-radius: var(--radius-lg, 18px);
		color: var(--text-secondary);
		font: inherit;
		font-size: 0.88rem;
		cursor: pointer;
	}
	.admin-toggle:hover {
		color: var(--text-primary);
	}
	.admin-toggle :global(svg:last-child) {
		margin-left: auto;
		transition: transform 0.15s;
	}
	.admin-toggle :global(.flip) {
		transform: rotate(180deg);
	}
	.request {
		width: 100%;
		max-width: 420px;
		margin-top: 8px;
	}
</style>
