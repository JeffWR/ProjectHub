<script>
	// Career: Morning applications first. Each day the page picks the roles to send (anything
	// closing within a week, new postings, then plan roles up to the day's target; no fixed
	// count), with why each fits and what to mention. One tap marks it applied or skips it.
	// Under it: follow-ups that are due and the full log. The plan doc's roles fill in by
	// themselves, dates follow on their own, and only a role found elsewhere is typed in.
	import RichText from '$lib/math/RichText.svelte';
	import { onMount, tick } from 'svelte';
	import { user } from '$lib/stores/auth';
	import { addToast } from '$lib/stores/toast';
	import * as career from '$lib/career';
	import Segmented from '$lib/components/ui/Segmented.svelte';
	import DateField from '$lib/components/ui/DateField.svelte';
	import { Shield, ExternalLink, Plus, X, Check, ChevronDown, ChevronLeft, ChevronRight } from 'lucide-svelte';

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
				rows = await career.syncPlanRoles(rows);
			} catch (e) {
				addToast('Could not update the plan’s roles: ' + e.message, 'error');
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
			showLog = true;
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
		const rank = (x) => (x.name === 'New on Simplify' ? 0 : x.name.startsWith('Held') ? 2 : 1);
		return g.sort((a, b) => rank(a) - rank(b));
	}

	let openId = null;
	let cardRow;
	function scrollCards(dir) {
		const card = cardRow?.querySelector('.card');
		const step = card ? card.getBoundingClientRect().width + 12 : 300;
		cardRow?.scrollBy({ left: dir * step, behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' });
	}
	let showLog = false; // the log folds away so the cards are the page
	async function openRow(a) {
		showLog = true;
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
		<!-- One screen: everything for today, with the cards scrolling sideways. More sits below. -->
		<div class="screen">
		<header class="lead">
			<div>
				<p class="kicker">Summer 2027 internships</p>
				<h1>{#if headline.big !== ''}<span>{headline.big}</span> {/if}{headline.rest}</h1>
				<p class="sub-lead">{subline}</p>
			</div>
			{#if p.week.target}
				<!-- One row of numbers beside the title: it grows to the left, never down. -->
				<aside class="week" aria-label="This week">
					<dl>
						<div class="main">
							<dt>This week</dt>
							<dd><b>{p.week.done}</b> / {p.week.target} sent</dd>
							<div class="track"><i style="width:{Math.min(100, (100 * p.week.done) / p.week.target)}%"></i></div>
							<span>{p.week.done >= p.week.target ? 'Week done' : `${p.week.target - p.week.done} to go by Sunday`}</span>
						</div>
						<div><dt>Today</dt><dd><b>{m.sent.length}</b> / {total}</dd><span>sent</span></div>
						<div><dt>Since {fmtShort(career.FIRST_DAY)}</dt><dd><b>{p.pace ? p.pace.done : 0}</b></dd><span>{p.pace ? (p.pace.behind ? `${p.pace.behind} behind` : 'on pace') : 'starts Sun'}</span></div>
						<div><dt>Waiting</dt><dd><b>{count.applied + count.oa}</b></dd><span>to hear back</span></div>
						<div><dt>Interviews</dt><dd><b>{count.interview}</b></dd><span>&nbsp;</span></div>
						<div class:warn={due.length}><dt>Follow-ups</dt><dd><b>{due.length}</b></dd><span>due</span></div>
					</dl>
				</aside>
			{/if}
		</header>

		<div class="cols">
			<div class="main-col">
				{#if due.length}
					<section class="due" aria-labelledby="due-h">
						<h2 id="due-h">{due.length} follow-up{due.length === 1 ? '' : 's'} due</h2>
						<ul>
							{#each due.slice(0, 6) as a (a.id)}
								<li>
									<button class="link-btn plain" on:click={() => openRow(a)}><b><RichText text={a.company} /></b> <span>applied {a.applied_on ? fmtShort(a.applied_on) : ''}</span></button>
									<button class="pill sm" on:click={() => followedUp(a)}>Followed up</button>
								</li>
							{/each}
						</ul>
					</section>
				{/if}
				<section class="morning" aria-labelledby="morning-h">
					<div class="morning-head">
						<h2 id="morning-h">Morning applications</h2>
						{#if m.todo.length > 1}
							<div class="scroll-btns">
								<button class="pill icon" aria-label="Scroll the cards left" on:click={() => scrollCards(-1)}><ChevronLeft size={18} /></button>
								<button class="pill icon" aria-label="Scroll the cards right" on:click={() => scrollCards(1)}><ChevronRight size={18} /></button>
							</div>
						{/if}
					</div>
					{#if m.todo.length}
						<ol class="cards" bind:this={cardRow}>
							{#each m.todo as a, i (a.id)}
								<li class="card">
									<div class="card-head">
										<span class="num">{i + 1}</span>
										<div class="title">
											<h3><RichText text={a.company} /></h3>
											<p><RichText text={a.role} />{a.location ? ` · ${a.location}` : ''}</p>
										</div>
										{#if a.why === 'closing'}<span class="badge hot">Closes {fmtShort(a.closes_on)}</span>
										{:else if a.why === 'new'}<span class="badge">New posting</span>{/if}
									</div>
									{#if a.fit}<p class="fit"><RichText text={a.fit} /></p>{/if}
									{#if a.talking_points?.length}
										<div class="extra">
											<b class="say-h">What to mention</b>
											<ul class="say">{#each a.talking_points as t}<li><RichText text={t} /></li>{/each}</ul>
										</div>
									{/if}
									{#if a.cpt_note}<p class="visa"><b>Visa:</b> <RichText text={a.cpt_note} /></p>{/if}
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
								<li><Check size={15} /> <span><b><RichText text={a.company} /></b> <RichText text={a.role} /></span> <button class="link-btn" on:click={() => setStatus(a, 'to_apply')}>Undo</button></li>
							{/each}
							{#each m.skipped as a (a.id)}
								<li class="skip"><span>Skipped <b><RichText text={a.company} /></b> <RichText text={a.role} /></span> <button class="link-btn" on:click={() => setStatus(a, 'to_apply')}>Undo</button></li>
							{/each}
						</ul>
					{/if}
				</section>

			</div>
		</div>
		</div>

			<section class="log">
				<button class="log-toggle" aria-expanded={showLog} on:click={() => (showLog = !showLog)}>
					<ChevronDown size={18} />
					<span>Application log</span>
					<small>{count.to_apply} to apply · {list.length - count.to_apply} sent, skipped or held</small>
				</button>
				{#if showLog}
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
										<span class="who"><b><RichText text={a.company} /></b> <RichText text={a.role} /></span>
										<span class="meta"><RichText text={metaLine(a, today)} /></span>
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
				{/if}
			</section>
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

	.lead { display: flex; align-items: flex-start; justify-content: space-between; gap: 24px; }
	.lead > div:first-child { flex: 1 1 auto; min-width: 0; }
	.week { flex: 0 1 auto; align-self: flex-end; min-width: 0; overflow-x: auto; scrollbar-width: thin; padding: 12px 18px; border: 1px solid var(--card-border); border-radius: var(--radius-lg); background: var(--surface); }
	.week dl { margin: 0; display: flex; gap: 0; }
	.week dl > div { display: flex; flex-direction: column; gap: 2px; padding: 0 16px; border-left: 1px solid var(--border); white-space: nowrap; }
	.week dl > div:first-child { padding-left: 0; border-left: 0; }
	.week dl > div:last-child { padding-right: 0; }
	.week dl > div.main { min-width: 150px; }
	.week dt { font-size: 0.75rem; color: var(--text-secondary); }
	.week dd { margin: 0; font-size: 0.85rem; color: var(--text-secondary); font-variant-numeric: tabular-nums; }
	.week dd b { font-size: 1.5rem; font-weight: 700; letter-spacing: -0.03em; color: var(--text-primary); }
	.week span { font-size: 0.75rem; color: var(--text-muted); }
	.week .warn b, .week .warn span { color: var(--warning); }
	.week .track { height: 5px; margin: 3px 0 1px; border-radius: 3px; overflow: hidden; background: var(--track); }
	.week .track i { display: block; height: 100%; background: var(--color-primary); }
	.kicker { padding-top: 8px; font-size: 0.875rem; color: var(--text-secondary); }
	h1 {
		max-width: 11em;
		margin-top: clamp(0px, 1vh, 12px);
		font-size: clamp(2.2rem, 4vw, 3.6rem);
		font-weight: 700;
		line-height: 0.97;
		letter-spacing: -0.045em;
		text-wrap: balance;
	}
	h1 span { color: var(--color-primary); }
	.sub-lead { max-width: 36em; margin-top: 12px; line-height: 1.45; color: var(--text-secondary); }

	.cols { margin-top: 22px; }
	/* the first screen holds today; the log and anything later sit below it */
	.screen { min-height: calc(100vh - var(--nav-h) - 24px); box-sizing: border-box; padding-bottom: 24px; }
	.log { margin-top: 8px; }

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
	.main-col { min-width: 0; display: flex; flex-direction: column; gap: 28px; }

	/* Morning applications: one card per role, read top to bottom, then tap */
	/* one row: cards share the width and scroll sideways once they don't fit */
	.morning-head { display: flex; align-items: center; justify-content: space-between; gap: 12px; }
	.scroll-btns { display: flex; gap: 6px; }
	.cards {
		list-style: none;
		margin: 12px 0 0;
		padding: 0 0 6px;
		display: flex;
		align-items: flex-start;
		gap: 12px;
		overflow-x: auto;
		scroll-snap-type: x mandatory;
		scrollbar-width: thin;
	}
	.card { flex: 0 0 min(360px, 86%); align-self: stretch; scroll-snap-align: start; box-sizing: border-box; display: flex; flex-direction: column; gap: 8px; padding: 14px 16px; border: 1px solid var(--card-border); border-radius: var(--radius-lg); background: var(--surface); }
	.card-head { display: flex; align-items: flex-start; gap: 12px; }
	.num { flex-shrink: 0; width: 28px; height: 28px; display: grid; place-items: center; border-radius: 50%; background: var(--nav-active-bg); font-size: 0.8rem; font-weight: 700; color: var(--text-secondary); }
	.title { flex: 1; min-width: 0; }
	.title h3 { font-size: 1.15rem; font-weight: 700; letter-spacing: -0.02em; line-height: 1.25; }
	.title p { margin-top: 2px; font-size: 0.875rem; color: var(--text-secondary); line-height: 1.35; }
	.badge { flex-shrink: 0; padding: 3px 9px; border-radius: 999px; border: 1px solid var(--info); color: var(--info); font-size: 0.75rem; font-weight: 600; white-space: nowrap; }
	.badge.hot { border-color: var(--warning); color: var(--warning); }
	.fit { font-size: 0.9rem; line-height: 1.5; }
	.extra { display: flex; flex-direction: column; gap: 4px; }
	.say-h { font-size: 0.8rem; font-weight: 650; }
	.say { margin: 0; padding-left: 18px; font-size: 0.85rem; line-height: 1.45; color: var(--text-secondary); }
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
	.log-toggle { display: flex; align-items: baseline; gap: 10px; width: 100%; padding: 12px 0; border: 0; border-top: 1px solid var(--border); background: none; text-align: left; }
	.log-toggle span { font-size: 1.1rem; font-weight: 700; letter-spacing: -0.02em; }
	.log-toggle small { font-size: 0.85rem; color: var(--text-secondary); }
	.log-toggle :global(svg) { align-self: center; color: var(--text-secondary); transition: transform 0.15s; transform: rotate(-90deg); }
	.log-toggle[aria-expanded='true'] :global(svg) { transform: none; }
	.log .head { margin: 4px 0 0; }
	.due { padding: 12px 16px; border: 1px solid var(--warning); border-radius: var(--radius-lg); }
	.due h2 { font-size: 0.95rem; color: var(--warning); }
	.due ul { list-style: none; margin: 8px 0 0; padding: 0; display: flex; flex-wrap: wrap; gap: 8px 20px; }
	.due li { display: flex; align-items: center; gap: 10px; }
	.due span { font-size: 0.8rem; color: var(--text-secondary); }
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

	.link-btn { padding: 0; border: 0; background: none; color: var(--color-primary); text-decoration: underline; text-underline-offset: 2px; }
	.link-btn.plain { color: var(--text-primary); text-decoration: none; text-align: left; }
	.link-btn.plain:hover b { text-decoration: underline; }



	.center-msg { padding: 60px 24px; display: flex; flex-direction: column; align-items: center; gap: 12px; text-align: center; color: var(--text-secondary); }
	code { padding: 2px 6px; border-radius: 4px; background: var(--input-bg); }

	@media (max-width: 1000px) {

	}
	@media (max-width: 680px) {
		.career { padding: 0 16px 24px; }
		h1 { font-size: 2.4rem; }
		.head { flex-direction: column; align-items: stretch; }
		.head .pill { align-self: flex-start; }
		.add { grid-template-columns: minmax(0, 1fr); }
		.lead { flex-direction: column; gap: 12px; }
		.week { flex: none; align-self: stretch; overflow-x: auto; }
		.scroll-btns { display: none; }
		.row { flex-wrap: wrap; }
		.acts { margin-left: auto; }
		.detail { grid-template-columns: minmax(0, 1fr); }
		.meta { white-space: normal; }
	}
	@media (prefers-reduced-motion: reduce) {
		.log-toggle :global(svg) { transition: none; }
	}
</style>
