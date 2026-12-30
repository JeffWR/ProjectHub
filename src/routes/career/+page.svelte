<script>
	// Career: Morning applications first. Each day the page picks the roles to send (anything
	// closing within a week, new postings, then plan roles up to the day's target; no fixed
	// count), with why each fits and what to mention. One tap marks it applied or skips it.
	// Under it: follow-ups that are due and the full log. The plan doc's roles fill in by
	// themselves, dates follow on their own, and only a role found elsewhere is typed in.
	import { onMount, tick } from 'svelte';
	import { user } from '$lib/stores/auth';
	import { addToast } from '$lib/stores/toast';
	import * as career from '$lib/career';
	import Segmented from '$lib/components/ui/Segmented.svelte';
	import DateField from '$lib/components/ui/DateField.svelte';
	import { Shield, ExternalLink, Plus, X, Check } from 'lucide-svelte';

	const { STATUSES, STATUS_LABEL, fmtShort, fmtDay } = career;

	let apps = null;
	let loading = false;
	let loadError = '';
	let today = career.localDay();

	async function refresh() {
		if (!$user) return;
		loading = true;
		try {
			let rows = await career.loadApplications();
			try {
				const added = await career.seedPlanRoles(rows);
				if (added.length) rows = [...rows, ...added];
			} catch (e) {
				addToast('Could not add the plan’s roles: ' + e.message, 'error');
			}
			apps = rows;
			loadError = '';
		} catch (e) {
			loadError = e.message;
		} finally {
			loading = false;
		}
	}
	$: if ($user && !apps && !loading && !loadError) refresh();

	onMount(() => {
		// The day rolls over at midnight without a reload.
		const t = setInterval(() => (today = career.localDay()), 60000);
		return () => clearInterval(t);
	});

	// ── Saving: show the change at once, put it back if the save fails ───────
	async function save(a, patch, msg = '') {
		const before = apps.find((x) => x.id === a.id);
		const stamp = new Date().toISOString(); // so a skip shows as today's before the reload
		apps = apps.map((x) => (x.id === a.id ? { ...x, ...patch, updated_at: stamp } : x));
		try {
			await career.updateApplication(a.id, patch);
			if (msg) addToast(msg, 'success');
		} catch (e) {
			apps = apps.map((x) => (x.id === a.id ? before : x));
			addToast('Not saved: ' + e.message, 'error');
		}
	}
	function setStatus(a, status) {
		const patch = career.patchForStatus(a, status, today);
		const msg =
			status === 'applied' && a.status === 'to_apply'
				? `${a.company} marked applied. Follow up ${fmtShort(patch.follow_up)}.`
				: status === 'skipped' && a.status === 'to_apply'
					? `Skipped ${a.company}.`
					: '';
		save(a, patch, msg);
	}
	const followedUp = (a) =>
		save(a, { follow_up: career.addDays(today, career.FOLLOW_UP_DAYS) }, `Next check on ${a.company}: ${fmtShort(career.addDays(today, career.FOLLOW_UP_DAYS))}.`);
	function saveText(a, field, value) {
		const v = value.trim();
		if (v !== (a[field] ?? '')) save(a, { [field]: v });
	}

	// ── Adding a role found somewhere else ───────────────────────────────────
	let adding = false;
	let nf = { company: '', role: '', url: '' };
	async function addRole() {
		const url = career.cleanUrl(nf.url);
		if (nf.url.trim() && !url) return addToast('That link doesn’t look like a web address.', 'error');
		try {
			const row = await career.addApplication({ company: nf.company.trim(), role: nf.role.trim(), url });
			apps = [...apps, row];
			addToast(`${row.company} added to your list.`, 'success');
			nf = { company: '', role: '', url: '' };
			adding = false;
			filter = 'to_apply';
		} catch (e) {
			addToast('Not added: ' + e.message, 'error');
		}
	}

	// ── What the page shows ──────────────────────────────────────────────────
	$: list = apps ?? [];
	$: p = career.progress(list, today);
	$: due = career.followUpsDue(list, today);
	$: count = career.counts(list);
	$: m = career.morningList(list, today);
	$: total = m.sent.length + m.todo.length;

	let filter = null; // null: To apply while there is any, else Applied
	$: shownFilter = filter ?? (count.to_apply ? 'to_apply' : 'applied');
	$: filters = [
		...STATUSES.map((s) => ({ value: s.value, label: `${s.label} ${count[s.value]}` })),
		{ value: 'all', label: `All ${list.length}` }
	];
	$: rows = career.sortApps(shownFilter === 'all' ? list : list.filter((a) => a.status === shownFilter), today);
	// To apply and All read best by group (Big tech, Near UCI…), new Simplify postings first.
	$: groups = shownFilter === 'to_apply' || shownFilter === 'all' ? group(rows) : [{ name: '', rows }];
	function group(rs) {
		const out = new Map();
		for (const a of rs) {
			const k = a.category || 'Other';
			if (!out.has(k)) out.set(k, []);
			out.get(k).push(a);
		}
		const g = [...out].map(([name, rows]) => ({ name, rows }));
		return [...g.filter((x) => x.name === 'New on Simplify'), ...g.filter((x) => x.name !== 'New on Simplify')];
	}

	let openId = null;
	async function openRow(a) {
		filter = a.status;
		openId = a.id;
		await tick();
		document.getElementById('app-' + a.id)?.scrollIntoView({ block: 'center', behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' });
	}

	$: dueIds = new Set(due.map((a) => a.id));
	function metaLine(a, today) {
		if (a.status === 'to_apply') return [a.location, a.cpt_note].filter(Boolean).join(' · ');
		const bits = [a.applied_on ? `Applied ${fmtShort(a.applied_on)}` : ''];
		if (a.follow_up) bits.push(a.follow_up <= today ? 'follow-up due' : `follow up ${fmtShort(a.follow_up)}`);
		if (a.referral) bits.push(`referral: ${a.referral}`);
		return bits.filter(Boolean).join(' · ');
	}
	const pct = (done, target) => (target ? Math.min(100, (100 * done) / target) : 0);

	$: early = today < career.FIRST_DAY;
	$: headline = early
		? { big: m.todo.length, rest: `ready for ${fmtDay(career.FIRST_DAY)}` }
		: total
			? { big: m.sent.length, rest: `of ${total} sent today` }
			: { big: '', rest: 'Nothing to send today' };
	$: subline = early
		? 'Your first list from the plan. You can start any of them now.'
		: [
				!total ? (p.next ? `Nothing is closing soon. Next: ${p.next.n} on ${fmtDay(p.next.day)}.` : 'Nothing is closing soon.') : m.todo.length ? `${m.todo.length} left.` : 'Done for today.',
				p.pace ? (p.pace.behind ? `${p.pace.behind} behind the plan since ${fmtShort(career.FIRST_DAY)}.` : `On pace since ${fmtShort(career.FIRST_DAY)}.`) : ''
			]
				.filter(Boolean)
				.join(' ');
</script>

<svelte:head><title>Career · ProjectHub</title></svelte:head>

{#if !$user}
	<div class="center-msg">
		<Shield size={40} />
		<h2>Career is for you only</h2>
		<p>Sign in from the profile button to see your internship log.</p>
	</div>
{:else if !apps}
	<div class="center-msg">
		{#if loadError}
			<h2>Career isn't set up yet</h2>
			<p>{loadError}</p>
			<p>Run <code>supabase-career.sql</code> in the Supabase SQL editor, then reload.</p>
		{:else}
			<p>Loading your applications…</p>
		{/if}
	</div>
{:else}
	<div class="career">
		<header class="lead">
			<p class="kicker">Summer 2027 internships</p>
			<h1>{#if headline.big !== ''}<span>{headline.big}</span> {/if}{headline.rest}</h1>
			<p class="sub-lead">{subline}</p>
		</header>

		<div class="cols">
			<div class="main-col">
				<section class="morning" aria-labelledby="morning-h">
					<h2 id="morning-h">Morning applications</h2>
					{#if m.todo.length}
						<ol class="cards">
							{#each m.todo as a, i (a.id)}
								<li class="card">
									<div class="card-head">
										<span class="num">{i + 1}</span>
										<div class="title">
											<h3>{a.company}</h3>
											<p>{a.role}{a.location ? ` · ${a.location}` : ''}</p>
										</div>
										{#if a.why === 'closing'}<span class="badge hot">Closes {fmtShort(a.closes_on)}</span>
										{:else if a.why === 'new'}<span class="badge">New posting</span>{/if}
									</div>
									{#if a.fit}<p class="fit"><b>Why it fits you.</b> {a.fit}</p>{/if}
									{#if a.talking_points?.length}
										<div class="say">
											<b>What to mention</b>
											<ul>{#each a.talking_points as t}<li>{t}</li>{/each}</ul>
										</div>
									{/if}
									{#if a.cpt_note}<p class="visa"><b>Visa:</b> {a.cpt_note}</p>{/if}
									<div class="cta">
										{#if a.url}<a class="pill" href={a.url} target="_blank" rel="noopener noreferrer"><ExternalLink size={15} /> Open posting</a>{/if}
										<button class="pill primary" on:click={() => setStatus(a, 'applied')}><Check size={15} /> Applied</button>
										<button class="pill ghost" on:click={() => setStatus(a, 'skipped')}>Skip</button>
									</div>
								</li>
							{/each}
						</ol>
					{:else}
						<p class="empty">{total ? 'All sent. Nice work.' : 'Nothing to send today.'} {p.next ? `Next: ${p.next.n} on ${fmtDay(p.next.day)}.` : ''}</p>
					{/if}
					{#if m.sent.length || m.skipped.length}
						<ul class="done-list">
							{#each m.sent as a (a.id)}
								<li><Check size={15} /> <span><b>{a.company}</b> {a.role}</span> <button class="link-btn" on:click={() => setStatus(a, 'to_apply')}>Undo</button></li>
							{/each}
							{#each m.skipped as a (a.id)}
								<li class="skip"><span>Skipped <b>{a.company}</b> {a.role}</span> <button class="link-btn" on:click={() => setStatus(a, 'to_apply')}>Undo</button></li>
							{/each}
						</ul>
					{/if}
				</section>

				<section class="log" aria-labelledby="log-h">
					<h2 id="log-h" class="log-h">Application log</h2>
					<div class="head">
						<Segmented label="Show" size="sm" options={filters} value={shownFilter} on:change={(e) => ((filter = e.detail), (openId = null))} />
						<button class="pill" aria-expanded={adding} on:click={() => (adding = !adding)}>
							{#if adding}<X size={16} /> Close{:else}<Plus size={16} /> Add a role{/if}
						</button>
					</div>

					{#if adding}
						<form class="add" on:submit|preventDefault={addRole}>
							<input aria-label="Company" placeholder="Company" bind:value={nf.company} maxlength="120" />
							<input aria-label="Role" placeholder="Role" bind:value={nf.role} maxlength="200" />
							<input aria-label="Link to the posting" placeholder="Link to the posting" bind:value={nf.url} />
							<button class="pill primary" type="submit" disabled={!nf.company.trim()}>Add</button>
						</form>
					{/if}

					{#if !rows.length}
						<p class="empty">
							{shownFilter === 'to_apply' ? 'Nothing left to apply to. Add a role you found, or check back for new postings.' : `No roles at ${STATUS_LABEL[shownFilter] ?? 'this step'} yet.`}
						</p>
					{/if}

					{#each groups as g (g.name)}
						{#if g.name}<h3 class="group">{g.name} <small>{g.rows.length}</small></h3>{/if}
						<ul class="apps" class:flat={!g.name}>
							{#each g.rows as a (a.id)}
								<li id="app-{a.id}" class:open={openId === a.id} class:due={dueIds.has(a.id)}>
									<div class="row">
										<button class="main" aria-expanded={openId === a.id} on:click={() => (openId = openId === a.id ? null : a.id)}>
											<span class="who"><b>{a.company}</b> {a.role}</span>
											<span class="meta">{metaLine(a, today)}</span>
										</button>
										<div class="acts">
											{#if a.url}
												<a class="pill icon" href={a.url} target="_blank" rel="noopener noreferrer" aria-label="Open the {a.company} posting" title="Open the posting"><ExternalLink size={16} /></a>
											{/if}
											{#if a.status === 'to_apply'}
												<button class="pill primary" on:click={() => setStatus(a, 'applied')}>Mark applied</button>
											{:else if dueIds.has(a.id)}
												<button class="pill warn" on:click={() => followedUp(a)}>Followed up</button>
											{:else}
												<button class="tag s-{a.status}" on:click={() => (openId = openId === a.id ? null : a.id)}>{STATUS_LABEL[a.status]}</button>
											{/if}
										</div>
									</div>
									{#if openId === a.id}
										<div class="detail">
											<div class="field wide">
												<span>Status</span>
												<Segmented label="Status for {a.company}" size="sm" options={STATUSES} value={a.status} on:change={(e) => setStatus(a, e.detail)} />
											</div>
											<div class="field">
												<span>Applied on</span>
												<DateField label="Applied on" size="sm" value={a.applied_on ?? ''} placeholder="Not yet" on:change={(e) => save(a, { applied_on: e.detail || null })} />
											</div>
											<div class="field">
												<span>Follow up</span>
												<DateField label="Follow up" size="sm" value={a.follow_up ?? ''} placeholder="No date" on:change={(e) => save(a, { follow_up: e.detail || null })} />
											</div>
											<label class="field">
												<span>Referral contact</span>
												<input value={a.referral ?? ''} placeholder="Who referred you, or who you asked" maxlength="300" on:blur={(e) => saveText(a, 'referral', e.currentTarget.value)} on:keydown={(e) => e.key === 'Enter' && e.currentTarget.blur()} />
											</label>
											<label class="field">
												<span>Sponsorship and CPT</span>
												<input value={a.cpt_note ?? ''} placeholder="What the posting says about visas" maxlength="500" on:blur={(e) => saveText(a, 'cpt_note', e.currentTarget.value)} on:keydown={(e) => e.key === 'Enter' && e.currentTarget.blur()} />
											</label>
										</div>
									{/if}
								</li>
							{/each}
						</ul>
					{/each}
				</section>
			</div>

			<aside class="side">
				<section>
					<h2>Today</h2>
					{#if total}
						<p class="big">{m.sent.length} <small>/ {total} sent</small></p>
						<div class="track"><i style="width:{pct(m.sent.length, total)}%"></i></div>
					{:else}
						<p class="sub">{p.next ? `Next target: ${p.next.n} on ${fmtDay(p.next.day)}.` : 'The plan’s targets are over. Keep going at your own pace.'}</p>
					{/if}
					{#if p.week.target}
						<p class="sub week">This week: {p.week.done} of {p.week.target}</p>
						<div class="track thin"><i style="width:{pct(p.week.done, p.week.target)}%"></i></div>
					{/if}
				</section>

				<section>
					<h2>{due.length ? `${due.length} follow-up${due.length === 1 ? '' : 's'} due` : 'Follow-ups'}</h2>
					{#if due.length}
						<ul class="due-list">
							{#each due.slice(0, 6) as a (a.id)}
								<li>
									<button class="link-btn plain" on:click={() => openRow(a)}><b>{a.company}</b> <span>applied {a.applied_on ? fmtShort(a.applied_on) : ''}</span></button>
									<button class="pill sm" on:click={() => followedUp(a)}>Followed up</button>
								</li>
							{/each}
						</ul>
					{:else}
						<p class="sub">None due. Each one comes up a week after you apply.</p>
					{/if}
				</section>

				<section>
					<h2>Where they stand</h2>
					<ol class="funnel">
						{#each STATUSES.slice(1) as s (s.value)}
							<li><button class="link-btn plain" on:click={() => ((filter = s.value), (openId = null))}>{s.label}<b>{count[s.value]}</b></button></li>
						{/each}
					</ol>
				</section>
			</aside>
		</div>
	</div>
{/if}

<style>
	.career {
		width: 100%;
		max-width: var(--page-max);
		box-sizing: border-box;
		margin: 0 auto;
		padding: 0 24px 32px;
	}
	h1, h2, h3, p { margin: 0; }
	h2 { font-size: 1.25rem; font-weight: 700; line-height: 1.2; letter-spacing: -0.02em; }
	button { color: inherit; cursor: pointer; font: inherit; }

	.kicker { padding-top: 8px; font-size: 0.875rem; color: var(--text-secondary); }
	h1 {
		max-width: 11em;
		margin-top: clamp(0px, 1vh, 12px);
		font-size: clamp(2.5rem, 5vw, 4.6rem);
		font-weight: 700;
		line-height: 0.97;
		letter-spacing: -0.045em;
		text-wrap: balance;
	}
	h1 span { color: var(--color-primary); }
	.sub-lead { max-width: 36em; margin-top: 12px; line-height: 1.45; color: var(--text-secondary); }

	.cols {
		display: grid;
		grid-template-columns: minmax(0, 2fr) minmax(280px, 1fr);
		gap: clamp(28px, 4vw, 64px);
		margin-top: 28px;
		align-items: start;
	}

	.pill {
		min-width: 44px;
		height: 40px;
		padding: 0 14px;
		display: inline-flex;
		align-items: center;
		justify-content: center;
		gap: 6px;
		border: 1px solid var(--border-strong);
		border-radius: 999px;
		background: var(--surface);
		color: var(--text-primary);
		font-size: 0.85rem;
		font-weight: 500;
		white-space: nowrap;
		text-decoration: none;
		box-sizing: border-box;
	}
	.pill:hover { background: var(--surface-hover); }
	.pill:disabled { opacity: 0.4; cursor: default; }
	.pill.primary { background: var(--color-primary); border-color: var(--color-primary); color: var(--on-primary); }
	.pill.primary:hover { background: var(--color-primary-2); }
	.pill.warn { border-color: var(--warning); color: var(--warning); }
	.pill.icon { padding: 0; width: 40px; min-width: 40px; color: var(--text-secondary); }
	.pill.icon:hover { color: var(--text-primary); }
	.pill.sm { height: 32px; padding: 0 12px; font-size: 0.8rem; }

	.head { display: flex; align-items: center; justify-content: space-between; gap: 12px; }
	.head :global(.seg) { flex: 0 1 auto; min-width: 0; }

	.add { display: grid; grid-template-columns: 1fr 1fr 1.4fr auto; gap: 8px; margin-top: 12px; }
	input {
		width: 100%;
		box-sizing: border-box;
		height: 40px;
		padding: 0 12px;
		border: 1px solid var(--border-strong);
		border-radius: 10px;
		background: var(--input-bg);
		color: var(--text-primary);
		font: inherit;
		font-size: 0.9rem;
	}
	input:focus { outline: none; border-color: var(--color-primary); }

	.empty { padding: 24px 0; color: var(--text-secondary); }
	.main-col { min-width: 0; display: flex; flex-direction: column; gap: 44px; }

	/* Morning applications: one card per role, read top to bottom, then tap */
	.cards { list-style: none; margin: 14px 0 0; padding: 0; display: grid; grid-template-columns: repeat(auto-fill, minmax(340px, 1fr)); gap: 14px; }
	.card { display: flex; flex-direction: column; gap: 12px; padding: 18px 20px; border: 1px solid var(--card-border); border-radius: var(--radius-lg); background: var(--surface); }
	.card-head { display: flex; align-items: flex-start; gap: 12px; }
	.num { flex-shrink: 0; width: 28px; height: 28px; display: grid; place-items: center; border-radius: 50%; background: var(--nav-active-bg); font-size: 0.8rem; font-weight: 700; color: var(--text-secondary); }
	.title { flex: 1; min-width: 0; }
	.title h3 { font-size: 1.15rem; font-weight: 700; letter-spacing: -0.02em; line-height: 1.25; }
	.title p { margin-top: 2px; font-size: 0.875rem; color: var(--text-secondary); line-height: 1.35; }
	.badge { flex-shrink: 0; padding: 3px 9px; border-radius: 999px; border: 1px solid var(--info); color: var(--info); font-size: 0.75rem; font-weight: 600; white-space: nowrap; }
	.badge.hot { border-color: var(--warning); color: var(--warning); }
	.fit { font-size: 0.9rem; line-height: 1.5; }
	.fit b, .say b { font-weight: 650; }
	.say { font-size: 0.875rem; line-height: 1.45; }
	.say ul { margin: 6px 0 0; padding-left: 18px; color: var(--text-secondary); }
	.say li + li { margin-top: 4px; }
	.visa { font-size: 0.8rem; line-height: 1.4; color: var(--text-muted); }
	.visa b { font-weight: 600; color: var(--text-secondary); }
	.cta { display: flex; flex-wrap: wrap; gap: 8px; margin-top: auto; padding-top: 4px; }
	.pill.ghost { border-color: transparent; background: none; color: var(--text-secondary); }
	.pill.ghost:hover { color: var(--text-primary); background: var(--surface-hover); }
	.done-list { list-style: none; margin: 14px 0 0; padding: 0; display: flex; flex-direction: column; gap: 6px; font-size: 0.875rem; }
	.done-list li { display: flex; align-items: center; gap: 8px; color: var(--success); }
	.done-list li span { color: var(--text-primary); }
	.done-list li.skip span { color: var(--text-muted); }
	.done-list b { font-weight: 600; }
	.log-h { margin-bottom: 12px; }
	.group { margin: 22px 0 4px; font-size: 0.8rem; font-weight: 600; text-transform: uppercase; letter-spacing: 0.06em; color: var(--text-muted); }
	.group small { margin-left: 4px; font-size: inherit; font-weight: 500; color: var(--text-faint); }
	.apps { list-style: none; margin: 0; padding: 0; }
	.apps.flat { margin-top: 12px; }
	.apps li { border-bottom: 1px solid var(--border); }
	.apps li:first-child { border-top: 1px solid var(--border); }
	.row { display: flex; align-items: center; gap: 12px; padding: 10px 0; }
	.main {
		flex: 1;
		min-width: 0;
		display: flex;
		flex-direction: column;
		gap: 3px;
		padding: 2px 0;
		border: 0;
		background: none;
		text-align: left;
	}
	.who { font-size: 0.95rem; line-height: 1.3; overflow-wrap: anywhere; }
	.who b { font-weight: 650; }
	.meta { font-size: 0.8rem; color: var(--text-secondary); white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
	.due .meta { color: var(--warning); }
	.main:hover .who b { text-decoration: underline 1px var(--text-muted); text-underline-offset: 3px; }
	.acts { display: flex; align-items: center; gap: 8px; flex-shrink: 0; }
	.tag {
		height: 32px;
		padding: 0 12px;
		border: 1px solid var(--border-strong);
		border-radius: 999px;
		background: none;
		font-size: 0.8rem;
		font-weight: 600;
		color: var(--text-secondary);
	}
	.tag.s-oa, .tag.s-interview { border-color: var(--info); color: var(--info); }
	.tag.s-offer { border-color: var(--success); color: var(--success); background: color-mix(in srgb, var(--success) 12%, transparent); }
	.tag.s-rejected { color: var(--text-faint); }

	.detail {
		display: grid;
		grid-template-columns: repeat(2, minmax(0, 1fr));
		gap: 12px 16px;
		padding: 4px 0 16px;
	}
	.field { display: flex; flex-direction: column; align-items: flex-start; gap: 6px; font-size: 0.8rem; color: var(--text-secondary); min-width: 0; }
	.field.wide { grid-column: 1 / -1; }
	.field > :global(.df) { width: 100%; }
	.field :global(.seg) { max-width: 100%; }

	.side { display: flex; flex-direction: column; gap: 28px; position: sticky; top: calc(var(--nav-h) + 16px); }
	.side section { padding: 18px 20px; border: 1px solid var(--card-border); border-radius: var(--radius-lg); background: var(--surface); }
	.big { margin-top: 6px; font-size: 2.4rem; font-weight: 700; letter-spacing: -0.04em; font-variant-numeric: tabular-nums; }
	.big small { font-size: 1.1rem; font-weight: 500; letter-spacing: 0; color: var(--text-secondary); }
	.track { height: 9px; margin-top: 6px; border-radius: 5px; overflow: hidden; background: var(--track); }
	.track.thin { height: 5px; }
	.track i { display: block; height: 100%; background: var(--color-primary); transition: width 0.3s; }
	.sub { margin-top: 6px; font-size: 0.875rem; line-height: 1.45; color: var(--text-secondary); }
	.sub.week { margin-top: 14px; }
	.sub.next { margin-top: 14px; }
	.link-btn { padding: 0; border: 0; background: none; color: var(--color-primary); text-decoration: underline; text-underline-offset: 2px; }
	.link-btn.plain { color: var(--text-primary); text-decoration: none; text-align: left; }
	.link-btn.plain:hover b { text-decoration: underline; }

	.due-list { list-style: none; margin: 10px 0 0; padding: 0; display: flex; flex-direction: column; gap: 8px; }
	.due-list li { display: flex; align-items: center; justify-content: space-between; gap: 10px; }
	.due-list span { font-size: 0.8rem; color: var(--text-secondary); }

	.funnel { list-style: none; margin: 10px 0 0; padding: 0; }
	.funnel li + li { border-top: 1px solid var(--border); }
	.funnel button { width: 100%; display: flex; justify-content: space-between; padding: 8px 0; font-size: 0.9rem; }
	.funnel b { font-variant-numeric: tabular-nums; }

	.center-msg { padding: 60px 24px; display: flex; flex-direction: column; align-items: center; gap: 12px; text-align: center; color: var(--text-secondary); }
	code { padding: 2px 6px; border-radius: 4px; background: var(--input-bg); }

	@media (max-width: 1000px) {
		/* one column: today's cards, then the side panel, then the log */
		.cols { grid-template-columns: minmax(0, 1fr); }
		.main-col { display: contents; }
		.morning { order: 1; }
		.side { order: 2; position: static; display: grid; grid-template-columns: repeat(3, minmax(0, 1fr)); gap: 14px; }
		.log { order: 3; }
	}
	@media (max-width: 680px) {
		.career { padding: 0 16px 24px; }
		h1 { font-size: 2.4rem; }
		.side { grid-template-columns: minmax(0, 1fr); }
		.head { flex-direction: column; align-items: stretch; }
		.head .pill { align-self: flex-start; }
		.add { grid-template-columns: minmax(0, 1fr); }
		.cards { grid-template-columns: minmax(0, 1fr); }
		.row { flex-wrap: wrap; }
		.acts { margin-left: auto; }
		.detail { grid-template-columns: minmax(0, 1fr); }
		.meta { white-space: normal; }
	}
	@media (prefers-reduced-motion: reduce) {
		.track i { transition: none; }
	}
</style>
