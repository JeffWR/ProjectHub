<script>
	// Training on one screen: the race countdown and today, the latest session as a flyover,
	// the week (done bars, the plan under each day) and how it compares with other weeks.
	// Workouts come from Strava and the plan from the coach: nothing is typed in here.
	import { onMount } from 'svelte';
	import RichText from '$lib/math/RichText.svelte';
	import { user } from '$lib/stores/auth';
	import { addToast } from '$lib/stores/toast';
	import * as tr from '$lib/training';
	import * as tw from '$lib/trainingWeek';
	import Flyover from '$lib/components/training/Flyover.svelte';
	import Stepper from '$lib/components/ui/Stepper.svelte';
	import DateField from '$lib/components/ui/DateField.svelte';
	import { Shield, Settings2, ChevronLeft, ChevronRight } from 'lucide-svelte';

	let data = null;
	let loading = false;
	let loadError = '';
	let showSettings = false;
	let today = tw.dayNo(new Date());

	// Settings form (mirrors the training_settings row)
	let sf = { race_name: 'Ironman', race_date: '', ftp: 200, threshold_pace: '4:30', css_pace: '1:35', max_hr: 185 };

	async function refresh() {
		if (!$user) return;
		loading = true;
		try {
			data = await tr.loadAll();
			today = tw.dayNo(new Date());
			if (!showSettings) for (const k in sf) sf[k] = data.settings[k] ?? sf[k];
			loadError = '';
		} catch (e) {
			loadError = e.message;
		} finally {
			loading = false;
		}
	}

	let syncing = false;
	let lastSync = 0;
	async function sync(force = false) {
		if (syncing || (!force && Date.now() - lastSync < 15 * 60 * 1000)) return;
		syncing = true;
		lastSync = Date.now();
		const ok = await tr.syncStrava();
		syncing = false;
		if (ok) await refresh();
		else if (force) addToast('Strava could not be reached', 'error');
	}
	async function connectStrava() {
		try {
			window.location.href = await tr.connectStravaUrl();
		} catch (e) {
			addToast(e.message, 'error');
		}
	}

	onMount(() => {
		const t = setInterval(() => document.visibilityState === 'visible' && refresh(), 60000);
		return () => clearInterval(t);
	});
	$: if ($user && !data && !loading && !loadError) refresh().then(() => sync());

	async function submitSettings() {
		try {
			await tr.saveSettings({ ...sf, race_date: sf.race_date || null });
			addToast('Settings saved', 'success');
			showSettings = false;
			await refresh();
		} catch (e) {
			addToast(e.message, 'error');
		}
	}

	// ── What the page shows ──────────────────────────────────────────────────
	$: list = tw.sessions(data?.activities ?? []);
	$: plan = data?.plan ?? [];
	$: hasStrava = list.some((a) => a.strava_id);
	$: daysLeft = data?.settings?.race_date ? tw.dayNo(data.settings.race_date) - today : null;
	$: season = tw.season(plan, today);
	// Written by the coach into training_settings.goals: [{ label, time, bike, run, swim }], first is the target.
	$: goals = Array.isArray(data?.settings?.goals) ? data.settings.goals : [];
	const GOAL_LEGS = [['bike', 'bike'], ['run', 'run'], ['swim', 'swim']];

	$: thisMon = tw.mondayOf(today);
	let picked = null; // Monday of the week being looked at; null follows the current week
	$: mon = picked ?? thisMon;
	$: week = tw.buildWeek(list, plan, mon, today);
	$: compare = tw.compareWeeks(list, thisMon);
	$: firstMon = thisMon - 7 * 12;
	$: lastMon = Math.max(thisMon, season?.lastMonday ?? thisMon);

	let openDay = null;
	const canTell = (d) => d.plan?.notes && !d.covered && d.day >= today;
	$: told = week.days.find((d) => d.day === openDay && canTell(d)) ?? week.days.find(canTell);

	function showWeek(m) {
		m = Math.max(firstMon, Math.min(lastMon, m));
		picked = m === thisMon ? null : m;
		openDay = null;
	}

	$: weekTitle =
		(mon === thisMon ? 'This week' : `Week of ${tw.fmtDay(mon)}`) +
		': ' +
		(mon > today ? `${week.plannedHours.toFixed(1)} hours planned` : `${week.hours.toFixed(1)} hours`);
	$: weekNote =
		mon > today
			? season ? `Week ${season.week + (mon - thisMon) / 7} of ${season.total}.` : ''
			: mon === thisMon
				? week.hasPlan ? `${week.plannedHours.toFixed(1)} hours planned. Dashed is still to come.` : 'No plan for this week yet. Your coach writes it.'
				: week.hardest
					? `Hardest: ${week.hardest.name}, ${tw.fmtDistance(week.hardest) || tw.fmtMins(week.hardest.min)}.`
					: 'No sessions.';

	$: todayLine = dayLine(today, list, plan);
	$: tomorrowLine = dayLine(today + 1, list, plan);
	function dayLine(day, l, p) {
		const entry = tw.planDay(p, day);
		const did = l.filter((a) => a.day === day);
		const covered = did.length ? null : tw.coveredBy(l, day, entry);
		return {
			title: entry ? entry.title : p.length ? 'Rest day' : 'Nothing planned',
			done: did.length > 1 ? `, ${did.length} sessions done` : did.length ? `, ${did[0].name} done` : '',
			notes: covered ? `Covered by ${tw.DAYS[covered.day - tw.mondayOf(covered.day)]}’s ${tw.fmtDistance(covered)}.` : did.length ? '' : (entry?.notes ?? '')
		};
	}

	$: ironWeek = mon > today ? tw.buildWeek(list, plan, thisMon, today) : week;
	$: iron = Object.entries(tw.IRONMAN).map(([sport, goal]) => ({
		sport,
		goal,
		miles: ironWeek.acts.filter((a) => a.sport === sport).reduce((s, a) => s + a.distance_m, 0) / tw.MILE
	}));

	// ── The flyover ──────────────────────────────────────────────────────────
	// It opens on the newest session with a route. Tapping a bar flies that session instead.
	let shown = null;
	let track = null;
	let note = '';
	let chosen = false;
	let page;
	let ticket = 0;
	// Virtual rides have GPS too; pool swims and strength never do.
	const mayHaveRoute = (a) => a.strava_id && a.distance_m > 0 && a.sport !== 'swim' && a.sport !== 'strength';
	$: newestId = list[0]?.id;
	$: if (newestId && !chosen) flyLatest();

	async function flyLatest() {
		const mine = ++ticket;
		const tries = list.filter(mayHaveRoute).slice(0, 4);
		if (!shown || !tries.length) shown = tries[0] ?? list[0];
		note = track || !tries.length ? '' : 'Loading the route';
		for (const a of tries) {
			let t;
			try {
				t = await tr.loadTrack(a.strava_id);
			} catch {
				break; // Strava or the function can't answer: show the averages
			}
			if (mine !== ticket) return;
			if (t) return show(a, t);
		}
		if (mine === ticket) show(tries[0] ?? list[0], null);
	}
	async function fly(a) {
		const mine = ++ticket;
		chosen = true;
		show(a, null, 'Loading the route');
		page.scrollIntoView({ block: 'start', behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' });
		const t = await tr.loadTrack(a.strava_id).catch(() => null);
		if (mine === ticket) show(a, t, t ? '' : 'No route for this one');
	}
	function show(a, t, n = '') {
		shown = a;
		track = t;
		note = n;
	}

	const barLabel = (a) => `${a.name || tw.SPORTS[a.sport]}, ${tw.fmtMins(a.min)}`;
	const pct = (min) => `--p:${((min / week.scale) * 100).toFixed(1)}%`;
</script>

<svelte:head><title>Training · ProjectHub</title></svelte:head>

{#if !$user}
	<div class="center-msg">
		<Shield size={40} />
		<h2>Training is for you only</h2>
		<p>Sign in from the profile button to view your Ironman dashboard.</p>
	</div>
{:else if !data}
	<div class="center-msg">
		{#if loadError}
			<h2>Training isn't set up yet</h2>
			<p>{loadError}</p>
			<p>Run <code>supabase-training.sql</code> in the Supabase SQL editor, then reload.</p>
		{:else}
			<p>Loading training data…</p>
		{/if}
	</div>
{:else}
	<div class="training" bind:this={page}>
		<div class="scene">
			<svelte:component this={shown ? Flyover : null} session={shown} {track} {note}>
				<div class="lead">
					<p class="season">
						{#if season}Week {season.week} of {season.total}{#if season.race}, <RichText text={season.race.name} /> in {season.race.days}d{/if}{/if}
					</p>
					<h1>
						{#if daysLeft == null}<button class="set-race" on:click={() => (showSettings = true)}>Set your race</button>
						{:else if daysLeft > 0}<span>{daysLeft}</span> {daysLeft === 1 ? 'day' : 'days'} to <RichText text={data.settings.race_name} />
						{:else if daysLeft === 0}Race day
						{:else}<RichText text={data.settings.race_name} />, done{/if}
					</h1>
					{#if goals.length}
						<table class="goals" aria-label="Race goals and the speeds they take">
							{#each goals as g}
								<tr>
									<th><RichText text={g.label} /> <b><RichText text={g.time} /></b></th>
									{#each GOAL_LEGS as [leg, name]}<td>{#if g[leg]}<RichText text={g[leg]} /> <small>{name}</small>{/if}</td>{/each}
								</tr>
							{/each}
						</table>
					{/if}
					<p class="today">
						<b>Today: <RichText text={todayLine.title + todayLine.done} />.</b>
						<RichText text={todayLine.notes} /><br /><span>Tomorrow: <RichText text={tomorrowLine.title} />.</span>
					</p>
				</div>
				<svelte:fragment slot="back">
					{#if chosen}<button class="pill back" on:click={() => (chosen = false)}>Latest session</button>{/if}
				</svelte:fragment>
			</svelte:component>
			{#if !shown}
				<p class="empty">No workouts yet. They appear here once Strava is connected.</p>
			{/if}

			<div class="nums">
				<section>
					<div class="head">
						<div>
							<h2>{weekTitle}</h2>
							<p class="sub"><RichText text={weekNote} /></p>
						</div>
						<div class="nav">
							{#if mon !== thisMon}<button class="pill" on:click={() => showWeek(thisMon)}>This week</button>{/if}
							<button class="pill" aria-label="Earlier week" disabled={mon <= firstMon} on:click={() => showWeek(mon - 7)}><ChevronLeft size={18} /></button>
							<button class="pill" aria-label="Later week" disabled={mon >= lastMon} on:click={() => showWeek(mon + 7)}><ChevronRight size={18} /></button>
						</div>
					</div>
					<ol class="days">
						{#each week.days as d (d.day)}
							{@const text = d.plan?.title ?? (week.hasPlan ? 'Rest day' : '')}
							<li class:now={d.day === today} class:old={d.day < today}>
								<div class="col">
									{#if d.left}<div class="bar plan" style={pct(d.left)}>{d.left / week.scale > 0.14 ? tw.planTag(d.plan) : ''}</div>{/if}
									{#each d.did as a (a.id)}
										<button
											class="bar"
											class:fly={shown?.id === a.id}
											style="--c:var(--{a.sport});{pct(a.min)}"
											disabled={!mayHaveRoute(a)}
											title={barLabel(a)}
											aria-label={barLabel(a)}
											on:click={() => fly(a)}
										>
											{#if a.min / week.scale > 0.14}{tw.fmtDistance(a) || 'Gym'}{/if}
											{#if a.min / week.scale > 0.3}<span>{tw.fmtMins(a.min)}</span>{/if}
										</button>
									{/each}
								</div>
								<h3>{d.day === today ? 'Today' : d.name}</h3>
								{#if canTell(d)}
									<button class="what" class:on={told === d} on:click={() => (openDay = d.day)}>{#if d.plan.key}<b>Key:</b>{' '}{/if}<RichText text={text} /></button>
								{:else}
									<p class="what" class:off={!d.plan}>
										{#if d.plan?.key}<b>Key:</b>{' '}{/if}<RichText text={text} />
										{#if d.covered}<i>Covered by {tw.DAYS[d.covered.day - mon]}</i>{/if}
									</p>
								{/if}
							</li>
						{/each}
					</ol>
					{#if told}
						<p class="tell"><b>{told.day === today ? 'Today' : told.name}:</b> <RichText text={told.plan.notes} /></p>
					{/if}
				</section>

				<div class="side">
					<section>
						<h2><RichText text={compare.text} /></h2>
						<p class="sub">Average was {compare.average.toFixed(1)} h. Tap a week to open it.</p>
						<div class="weeks" role="group" aria-label="Choose a week">
							{#each compare.weeks as w (w.mon)}
								<button aria-pressed={w.mon === mon} aria-label="Week of {tw.fmtDay(w.mon)}, {w.hours.toFixed(1)} hours" on:click={() => showWeek(w.mon)}>
									<div class="stack">
										<b>{Math.round(w.hours)}</b>
										{#each w.bySport as s (s.sport)}<i style="--c:var(--{s.sport});height:{((s.hours / compare.top) * 82).toFixed(1)}%"></i>{/each}
									</div>
									<em>{tw.fmtDay(w.mon)}</em>
								</button>
							{/each}
						</div>
					</section>
					<section>
						<h2>Toward a full Ironman</h2>
						<p class="sub">{mon >= thisMon ? 'Swim, bike and run miles since Monday.' : `Miles in the week of ${tw.fmtDay(mon)}.`}</p>
						<div class="iron">
							{#each iron as x (x.sport)}
								<div style="--c:var(--{x.sport})">
									<p>{tw.SPORTS[x.sport]}<b>{x.miles ? x.miles.toFixed(1) : 0} <small>/ {x.goal} mi</small></b></p>
									<div class="track"><i style="width:{Math.min(100, (100 * x.miles) / x.goal)}%"></i></div>
								</div>
							{/each}
						</div>
					</section>
				</div>
			</div>
		</div>

		<footer>
			<p>
				{#if hasStrava}
					Synced from Strava{syncing ? ' (checking for new activities…)' : '.'}
					<button class="link-btn" on:click={() => sync(true)} disabled={syncing}>Sync now</button>
				{:else}
					Activities come from Strava automatically, nothing to type in.
					<button class="link-btn" on:click={connectStrava}>Connect Strava</button>
				{/if}
			</p>
			<button class="link-btn gear" on:click={() => (showSettings = !showSettings)} aria-expanded={showSettings}><Settings2 size={15} /> Race settings</button>
		</footer>

		{#if showSettings}
			<form class="settings" on:submit|preventDefault={submitSettings}>
				<label>Race name <input bind:value={sf.race_name} placeholder="Santa Cruz" /></label>
				<div class="field"><span>Race date</span><DateField label="Race date" bind:value={sf.race_date} /></div>
				<div class="field"><span>FTP (watts)</span><Stepper label="FTP" min={50} max={600} step={5} suffix="W" bind:value={sf.ftp} /></div>
				<div class="field"><span>Max HR (bpm)</span><Stepper label="Max heart rate" min={100} max={250} suffix="bpm" bind:value={sf.max_hr} /></div>
				<label>Run threshold pace (min:ss /km) <input bind:value={sf.threshold_pace} placeholder="4:30" /></label>
				<label>CSS pace (min:ss /100m) <input bind:value={sf.css_pace} placeholder="1:35" /></label>
				<div class="actions">
					<button class="pill primary" type="submit">Save</button>
					<button class="pill" type="button" on:click={() => (showSettings = false)}>Cancel</button>
				</div>
			</form>
		{/if}
	</div>
{/if}

<style>
	.training {
		/* sport colors; runs take the text color so the page keeps one accent */
		--run: var(--text-primary);
		--bike: #2ec4b6;
		--swim: #4aa3ff;
		--other: #a78bfa;
		--strength: #7b8794;
		width: 100%;
		max-width: var(--page-max);
		box-sizing: border-box;
		margin: 0 auto;
		padding: 0 24px 24px;
	}
	/* One scene: the flyover above, the graphs standing on the same ground. */
	.scene {
		position: relative;
		min-height: calc(100vh - var(--nav-h) - 60px);
		display: flex;
		flex-direction: column;
	}
	h1, h2, h3, p { margin: 0; }
	h2 { font-size: 1.25rem; font-weight: 700; line-height: 1.2; letter-spacing: -0.02em; }
	button { color: inherit; cursor: pointer; }

	.season { min-height: 1.3em; padding-top: 8px; font-size: 0.875rem; color: var(--text-secondary); }
	h1 {
		max-width: 7.2em;
		margin-top: clamp(0px, 1vh, 12px);
		font-size: clamp(2.7rem, 6vw, 5.6rem);
		font-weight: 700;
		line-height: 0.97;
		letter-spacing: -0.045em;
		text-wrap: balance;
	}
	h1 span { color: var(--color-primary); }
	.set-race { padding: 0; border: 0; background: none; font: inherit; letter-spacing: inherit; color: var(--color-primary); text-align: left; }
	.goals { margin-top: 12px; border-spacing: 0; font-size: 0.875rem; line-height: 1.5; font-variant-numeric: tabular-nums; }
	.goals th { padding: 0 20px 0 0; font-weight: 500; text-align: left; white-space: nowrap; color: var(--text-secondary); }
	.goals td { padding: 0 16px 0 0; white-space: nowrap; }
	.goals b { font-weight: 600; color: var(--text-primary); }
	.goals tr:first-child b { color: var(--color-primary); }
	.goals small { font-size: inherit; color: var(--text-secondary); }
	.today { max-width: 27em; margin-top: 14px; line-height: 1.45; }
	.today b { font-weight: 600; }
	.today span { color: var(--text-secondary); }
	.empty { padding: 60px 0; color: var(--text-secondary); }

	.pill {
		min-width: 44px;
		height: 44px;
		padding: 0 14px;
		display: inline-flex;
		align-items: center;
		justify-content: center;
		border: 1px solid var(--border-strong);
		border-radius: 999px;
		background: var(--surface);
		font-size: 0.875rem;
		font-weight: 500;
		white-space: nowrap;
	}
	.pill:hover { background: var(--surface-hover); }
	.pill:disabled { opacity: 0.35; cursor: default; }
	.pill.primary { background: var(--color-primary); border-color: var(--color-primary); color: var(--on-primary); }
	.back { margin-bottom: 10px; }

	.nums {
		position: relative;
		pointer-events: none; /* the scene behind can still be dragged */
		display: grid;
		grid-template-columns: minmax(0, 1.9fr) minmax(0, 1fr);
		gap: clamp(28px, 4.5vw, 72px);
		padding: 14px 0;
	}
	.nums button { pointer-events: auto; }
	.head { display: flex; align-items: center; justify-content: space-between; gap: 16px; }
	.nav { display: flex; gap: 8px; }
	.sub { min-height: 19px; margin-top: 3px; font-size: 0.875rem; line-height: 1.35; color: var(--text-secondary); }

	/* The week: training above each day's name, the plan under it. */
	.days {
		list-style: none;
		margin: 8px 0 0;
		padding: 0;
		display: grid;
		grid-template-columns: repeat(7, minmax(0, 1fr));
		gap: 10px;
	}
	.col {
		height: clamp(120px, 20vh, 260px);
		display: flex;
		flex-direction: column;
		justify-content: flex-end;
		gap: 2px;
		border-bottom: 1px solid var(--text-faint);
	}
	.bar {
		box-sizing: border-box;
		width: 100%;
		height: var(--p);
		padding: 4px 8px;
		display: flex;
		flex-direction: column;
		align-items: flex-start;
		overflow: hidden;
		border: 0;
		border-radius: 4px 4px 2px 2px;
		background: var(--c);
		color: #0e1116;
		font-size: 0.8rem;
		line-height: 1.2;
		text-align: left;
		white-space: nowrap;
	}
	.bar[style*='--run'] { color: var(--surface-modal); }
	.bar:disabled { cursor: default; }
	.bar.plan { padding: 3px 6px; border: 2px dashed var(--text-faint); background: none; color: var(--text-secondary); }
	.bar:not(.plan):not(:disabled):hover, .bar.fly { box-shadow: inset 0 0 0 2px var(--color-primary); }
	h3 { padding-top: 8px; font-size: 0.875rem; font-weight: 600; }
	.now h3 { color: var(--color-primary); }
	.old h3 { color: var(--text-secondary); font-weight: 500; }
	.what {
		display: block;
		width: 100%;
		padding: 3px 0 0;
		border: 0;
		background: none;
		font-size: 0.875rem;
		line-height: 1.35;
		text-align: left;
		overflow-wrap: break-word;
	}
	.what b { color: var(--color-primary); font-weight: 600; }
	.what i { display: block; font-style: normal; color: var(--text-secondary); }
	.old .what, .what.off { color: var(--text-secondary); }
	.old .what b { color: inherit; font-weight: 500; }
	button.what:hover, button.what.on {
		text-decoration: underline 1px var(--text-muted);
		text-underline-offset: 3px;
	}
	.tell { max-width: 90ch; margin-top: 10px; font-size: 0.875rem; line-height: 1.45; color: var(--text-secondary); }
	.tell b { color: var(--text-primary); font-weight: 600; }

	.side { display: flex; flex-direction: column; justify-content: space-between; gap: 18px; min-width: 0; }
	.weeks { display: flex; align-items: flex-end; gap: 4px; margin-top: 8px; }
	.weeks button { flex: 1; min-width: 0; padding: 0; border: 0; background: none; font-size: 0.8rem; color: var(--text-secondary); }
	.stack {
		height: clamp(84px, 13vh, 180px);
		display: flex;
		flex-direction: column;
		justify-content: flex-end;
		gap: 1px;
		border-bottom: 1px solid var(--text-faint);
	}
	.stack b { font-weight: 500; line-height: 1.3; }
	.stack i { background: var(--c); opacity: 0.5; border-radius: 1px; transition: opacity 0.15s; }
	.weeks button:hover i { opacity: 0.7; }
	.weeks [aria-pressed='true'] i { opacity: 1; }
	.weeks [aria-pressed='true'] { color: var(--text-primary); font-weight: 600; }
	.weeks em { display: block; height: 25px; padding-top: 5px; font-style: normal; white-space: nowrap; text-align: left; }
	.weeks button:not(:nth-child(3n + 1)) em { visibility: hidden; }
	.weeks button:last-child em { display: flex; justify-content: flex-end; }

	.iron { display: flex; gap: 20px; margin-top: 10px; }
	.iron > div { flex: 1; min-width: 0; }
	.iron p { font-size: 0.875rem; line-height: 1.2; }
	.iron b { display: block; margin-top: 2px; font-size: 1.3rem; letter-spacing: -0.03em; white-space: nowrap; font-variant-numeric: tabular-nums; }
	.iron small { font-size: 0.8rem; font-weight: 500; letter-spacing: 0; color: var(--text-secondary); }
	.track { height: 9px; margin-top: 5px; border-radius: 5px; overflow: hidden; background: var(--track); }
	.track i { display: block; height: 100%; background: var(--c); }

	footer { display: flex; justify-content: space-between; gap: 16px; font-size: 0.8rem; color: var(--text-secondary); }
	.link-btn { padding: 0; border: 0; background: none; font: inherit; color: var(--color-primary); text-decoration: underline; }
	.link-btn:disabled { opacity: 0.5; cursor: default; }
	.gear { display: inline-flex; align-items: center; gap: 5px; white-space: nowrap; }

	.settings { display: grid; grid-template-columns: repeat(3, minmax(0, 1fr)); gap: 14px 16px; margin-top: 20px; }
	.settings label, .field { display: flex; flex-direction: column; align-items: flex-start; gap: 6px; font-size: 0.8rem; color: var(--text-secondary); }
	.field > :global(.df) { width: 100%; }
	.settings input {
		width: 100%;
		box-sizing: border-box;
		padding: 8px 12px;
		border: 1px solid var(--border-strong);
		border-radius: 8px;
		background: var(--input-bg);
		color: var(--text-primary);
		font-size: 0.9rem;
	}
	.actions { grid-column: 1 / -1; display: flex; gap: 10px; }

	.center-msg { padding: 60px 24px; display: flex; flex-direction: column; align-items: center; gap: 12px; text-align: center; color: var(--text-secondary); }
	code { padding: 2px 6px; border-radius: 4px; background: var(--input-bg); }

	@media (max-width: 1000px) {
		.nums { grid-template-columns: minmax(0, 1fr); }
		.side { flex-direction: row; gap: 32px; }
		.side > section { flex: 1; min-width: 0; }
		.iron { flex-direction: column; gap: 12px; }
		.iron p { display: flex; justify-content: space-between; align-items: baseline; }
		.iron b { font-size: 1.1rem; }
		.today { max-width: 17em; font-size: 0.95rem; }
	}
	/* On a phone the week turns on its side: a row per day, bars running left to right. */
	@media (max-width: 620px) {
		.training { padding: 0 16px 24px; }
		.scene { min-height: 0; }
		h1 { font-size: 2.6rem; }
		.goals { font-size: 0.75rem; }
		.goals th { padding-right: 8px; }
		.goals td { padding-right: 6px; }
		.goals td:last-child small { display: none; }
		.today { max-width: none; margin-top: 8px; font-size: 0.875rem; }
		.nums { gap: 26px; }
		.days { grid-template-columns: minmax(0, 1fr); gap: 0; }
		.days li { display: grid; grid-template-columns: 54px minmax(0, 1fr); padding: 9px 0; border-top: 1px solid var(--border); }
		.days li > * { grid-column: 2; }
		.days h3 { grid-column: 1; grid-row: 1 / span 2; padding: 0; line-height: 28px; }
		.col { height: auto; flex-direction: row; justify-content: flex-start; border: 0; }
		.bar { width: var(--p); height: 28px; padding: 0 6px; justify-content: center; border-radius: 4px; }
		.bar.plan { padding: 0 5px; }
		.bar span { display: none; }
		button.what { min-height: 32px; }
		.side { flex-direction: column; gap: 26px; }
		footer { flex-direction: column; align-items: flex-start; gap: 10px; }
		.settings { grid-template-columns: minmax(0, 1fr); }
	}
	@media (prefers-reduced-motion: reduce) {
		.stack i { transition: none; }
	}
</style>
