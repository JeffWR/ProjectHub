<script>
	import RichText from '$lib/math/RichText.svelte';
	import { onMount } from 'svelte';
	import { user } from '$lib/stores/auth';
	import { addToast } from '$lib/stores/toast';
	import * as tr from '$lib/training';
	import TrainingLoad from '$lib/components/TrainingLoad.svelte';
	import Stepper from '$lib/components/ui/Stepper.svelte';
	import DateField from '$lib/components/ui/DateField.svelte';
	import { Activity, Shield, Settings2, Trash2, Check } from 'lucide-svelte';

	let data = null;
	let loading = false;
	let loadError = '';
	let showSettings = false;

	// Settings form state (mirrors training_settings row)
	let sf = {
		race_name: 'Ironman',
		race_date: '',
		ftp: 200,
		threshold_pace: '4:30',
		css_pace: '1:35',
		max_hr: 185
	};

	function todayStr() {
		return tr.localDate();
	}

	// Activities come from Strava only (Jeff's rule: no typing in what a tool already has).
	let syncing = false;
	let lastSync = 0;
	async function sync(force = false) {
		if (syncing || (!force && Date.now() - lastSync < 15 * 60 * 1000)) return;
		syncing = true;
		lastSync = Date.now();
		const ok = await tr.syncStrava();
		syncing = false;
		if (ok) data = await tr.loadAll().catch(() => data);
		else if (force) addToast('Strava is not connected yet', 'error');
	}
	async function connectStrava() {
		try {
			window.location.href = await tr.connectStravaUrl();
		} catch (e) {
			addToast(e.message, 'error');
		}
	}
	$: hasStrava = (data?.activities ?? []).some((a) => a.strava_id);

	async function refresh() {
		if (!$user) return;
		loading = true;
		try {
			data = await tr.loadAll();
			if (data.settings?.race_name) {
				sf = {
					race_name: data.settings.race_name ?? 'Ironman',
					race_date: data.settings.race_date ?? '',
					ftp: data.settings.ftp ?? 200,
					threshold_pace: data.settings.threshold_pace ?? '4:30',
					css_pace: data.settings.css_pace ?? '1:35',
					max_hr: data.settings.max_hr ?? 185
				};
			}
			loadError = '';
		} catch (e) {
			loadError = e.message;
		} finally {
			loading = false;
		}
	}

	onMount(() => {
		const t = setInterval(() => document.visibilityState === 'visible' && refresh(), 60000);
		return () => clearInterval(t);
	});

	$: if ($user && !data && !loading && !loadError) refresh().then(() => sync());

	async function act(fn, ok) {
		try {
			await fn();
			if (ok) addToast(ok, 'success');
			await refresh();
		} catch (e) {
			addToast(e.message, 'error');
		}
	}

	async function submitSettings() {
		await act(async () => tr.saveSettings({ ...sf }), 'Settings saved');
		showSettings = false;
	}

	// ── Derived: race countdown ──────────────────────────────────────────────
	$: daysLeft = data?.settings?.race_date ? tr.daysUntil(data.settings.race_date) : null;
	$: weeksLeft = daysLeft != null ? Math.round(daysLeft / 7) : null;

	// ── Derived: this week's actuals by sport ────────────────────────────────
	$: weekStart = tr.startOfWeek(new Date());
	$: weekActs = (data?.activities ?? []).filter((a) => new Date(a.start) >= weekStart);

	function sumBySport(acts) {
		const out = { swim: { secs: 0, m: 0 }, bike: { secs: 0, m: 0 }, run: { secs: 0, m: 0 } };
		for (const a of acts) {
			if (out[a.sport]) {
				out[a.sport].secs += a.moving_time_s;
				out[a.sport].m += a.distance_m;
			}
		}
		return out;
	}
	$: actual = sumBySport(weekActs);

	function planMinsBySport(plan) {
		const out = { swim: 0, bike: 0, run: 0, strength: 0, other: 0 };
		for (const r of plan) {
			if (out[r.sport] !== undefined) out[r.sport] += r.target_minutes;
		}
		return out;
	}
	$: planned = planMinsBySport(data?.plan ?? []);

	// ── Derived: 12-week volume bars ─────────────────────────────────────────
	$: weeklyVol = buildWeeklyVol(data?.activities ?? []);

	function buildWeeklyVol(acts) {
		const now = new Date();
		return Array.from({ length: 12 }, (_, i) => {
			const ws = tr.startOfWeek(new Date(now));
			ws.setDate(ws.getDate() - (11 - i) * 7);
			const we = new Date(ws);
			we.setDate(ws.getDate() + 7);
			const wa = acts.filter((a) => {
				const d = new Date(a.start);
				return d >= ws && d < we;
			});
			const hrs = (s) => wa.filter((a) => a.sport === s).reduce((acc, a) => acc + a.moving_time_s, 0) / 3600;
			return {
				label: ws.toLocaleDateString([], { month: 'short', day: 'numeric' }),
				swim: hrs('swim'),
				bike: hrs('bike'),
				run: hrs('run')
			};
		});
	}

	$: chartMax = Math.max(1, ...weeklyVol.map((w) => w.swim + w.bike + w.run));

	// SVG chart constants
	const CH = 140;  // chart area height
	// chart area width: grows with the card on a wide screen, so the bars fill it
	let volW = 0; // card width, bound below
	const uiScale = () => parseFloat(getComputedStyle(document.documentElement).fontSize) / 16;
	$: CW = Math.max(540, volW ? Math.floor((volW / (280 * uiScale())) * (CH + PAD_B + 8)) - PAD_L - 8 : 0);
	const PAD_L = 32;
	const PAD_B = 36;
	const BAR_GAP = 4;
	$: barW = Math.max(4, (CW - PAD_L) / 12 - BAR_GAP);

	function barY(val) {
		return CH - (val / chartMax) * CH;
	}
	function barH(val) {
		return (val / chartMax) * CH;
	}

	const SPORT_COLOR = { swim: '#38bdf8', bike: '#f59e0b', run: '#34d399' };

	// ── Recent activities ────────────────────────────────────────────────────
	$: recent = (data?.activities ?? []).slice(0, 8);

	const SPORT_ICON = { swim: '🏊', bike: '🚴', run: '🏃', strength: '🏋️', other: '⚡' };

	function fmtDate(ts) {
		return new Date(ts).toLocaleDateString([], { weekday: 'short', month: 'short', day: 'numeric' });
	}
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
			<p class="muted">Run <code>supabase-training.sql</code> in the Supabase SQL editor, then reload.</p>
		{:else}
			<p>Loading training data…</p>
		{/if}
	</div>
{:else}
	<div class="training">

		<!-- ── HEADER ──────────────────────────────────────────────────────── -->
		<header class="topbar">
			<div class="topbar-left">
				<Activity size={20} />
				<h2>
					{data.settings.race_name ?? 'Ironman'}
					{#if daysLeft != null}
						<span class="countdown">{daysLeft}d / {weeksLeft}w to go</span>
					{:else}
						<span class="countdown muted">no race date set</span>
					{/if}
				</h2>
			</div>
			<button class="icon-btn" on:click={() => (showSettings = !showSettings)} title="Race settings">
				<Settings2 size={18} />
			</button>
		</header>

		<!-- ── SETTINGS PANEL ───────────────────────────────────────────────── -->
		{#if showSettings}
			<section class="card settings-card">
				<h3>Race &amp; athlete settings</h3>
				<form on:submit|preventDefault={submitSettings} class="sf-grid">
					<label>
						Race name
						<input bind:value={sf.race_name} placeholder="Ironman Lake Placid" />
					</label>
					<div class="sf-field">
						<span>Race date</span>
						<DateField label="Race date" bind:value={sf.race_date} />
					</div>
					<div class="sf-field">
						<span>FTP (watts)</span>
						<Stepper label="FTP" min={50} max={600} step={5} suffix="W" bind:value={sf.ftp} />
					</div>
					<div class="sf-field">
						<span>Max HR (bpm)</span>
						<Stepper label="Max heart rate" min={100} max={250} suffix="bpm" bind:value={sf.max_hr} />
					</div>
					<label>
						Run threshold pace (min:ss /km)
						<input bind:value={sf.threshold_pace} placeholder="4:30" />
					</label>
					<label>
						CSS pace (min:ss /100m)
						<input bind:value={sf.css_pace} placeholder="1:35" />
					</label>
					<div class="sf-actions">
						<button class="primary" type="submit">Save</button>
						<button type="button" on:click={() => (showSettings = false)}>Cancel</button>
					</div>
				</form>
			</section>
		{/if}

		<!-- ── WEEKLY SUMMARY CARDS ─────────────────────────────────────────── -->
		<div class="sport-row">
			{#each [['swim', '🏊 Swim'], ['bike', '🚴 Bike'], ['run', '🏃 Run']] as [sport, label]}
				<div class="sport-card">
					<div class="sc-label">{label}</div>
					<div class="sc-actual">{tr.fmtDuration(actual[sport].secs)}</div>
					{#if actual[sport].m > 0}
						<div class="sc-dist">{tr.fmtDist(actual[sport].m)}</div>
					{/if}
					{#if planned[sport] > 0}
						<div class="sc-plan">
							Plan: {planned[sport]}m · {Math.round((actual[sport].secs / 60 / planned[sport]) * 100)}% done
							<div class="progress-bar">
								<div
									class="progress-fill"
									style="width: {Math.min(100, (actual[sport].secs / 60 / planned[sport]) * 100)}%; background: {SPORT_COLOR[sport]}"
								></div>
							</div>
						</div>
					{/if}
				</div>
			{/each}
		</div>

		<!-- ── MAIN GRID ──────────────────────────────────────────────────────── -->
		<div class="main-grid">

			<!-- ── 12-WEEK VOLUME CHART ──────────────────────────────────── -->
			<div class="left-col">
			<section class="card chart-card">
				<h3>12-week volume</h3>
				<div class="chart-scroll" bind:clientWidth={volW}>
					<svg
						viewBox="0 0 {CW + PAD_L + 8} {CH + PAD_B + 8}"
						width="100%"
						preserveAspectRatio="xMidYMid meet"
						role="img"
						aria-label="12-week training volume by sport"
					>
						<!-- Y-axis gridlines -->
						{#each [0.25, 0.5, 0.75, 1.0] as frac}
							{@const y = PAD_B / 2 + 4 + barY(frac * chartMax)}
							<line
								x1={PAD_L}
								y1={y}
								x2={CW + PAD_L}
								y2={y}
								stroke="rgba(255,255,255,0.08)"
								stroke-width="1"
							/>
							<text x={PAD_L - 4} y={y + 4} text-anchor="end" font-size="9" fill="rgba(255,255,255,0.4)">
								{(frac * chartMax).toFixed(1)}h
							</text>
						{/each}

						<!-- Bars -->
						{#each weeklyVol as w, i}
							{@const x = PAD_L + i * ((CW - PAD_L) / 12) + BAR_GAP / 2}
							{@const bY = PAD_B / 2 + 4}
							<!-- swim (bottom) -->
							{#if w.swim > 0}
								<rect
									x={x}
									y={bY + barY(w.swim + w.bike + w.run)}
									width={barW}
									height={barH(w.swim)}
									fill={SPORT_COLOR.swim}
									rx="2"
								/>
							{/if}
							<!-- bike (middle) -->
							{#if w.bike > 0}
								<rect
									x={x}
									y={bY + barY(w.bike + w.run)}
									width={barW}
									height={barH(w.bike)}
									fill={SPORT_COLOR.bike}
									rx="2"
								/>
							{/if}
							<!-- run (top) -->
							{#if w.run > 0}
								<rect
									x={x}
									y={bY + barY(w.run)}
									width={barW}
									height={barH(w.run)}
									fill={SPORT_COLOR.run}
									rx="2"
								/>
							{/if}
							<!-- x label -->
							<text
								x={x + barW / 2}
								y={bY + CH + 14}
								text-anchor="middle"
								font-size="8"
								fill="rgba(255,255,255,0.4)"
								transform="rotate(-35, {x + barW / 2}, {bY + CH + 14})"
							>
								{w.label}
							</text>
						{/each}
					</svg>
				</div>
				<div class="legend">
					{#each Object.entries(SPORT_COLOR) as [sport, color]}
						<span class="legend-item"><span class="dot" style="background:{color}"></span>{sport}</span>
					{/each}
				</div>
			</section>

			<TrainingLoad activities={data.activities} />

			</div><!-- .left-col -->

			<!-- ── PLAN + ACTIVITIES ─────────────────────────────────────── -->
			<div class="right-col">

				<!-- This week's plan -->
				<section class="card">
					<h3>This week's plan</h3>

					<p class="muted small">Written by your coach agent. Tick a session when it's done.</p>

					<!-- Plan rows -->
					{#if data.plan.length === 0}
						<p class="muted small">No sessions this week yet. The coach agent fills this in.</p>
					{:else}
						<ul class="plan-list">
							{#each data.plan as row (row.id)}
								<li class="plan-row" class:done={row.done}>
									<button
										class="done-btn"
										on:click={() => act(() => tr.toggleDone(row.id, !row.done))}
										title={row.done ? 'Mark undone' : 'Mark done'}
									>
										{#if row.done}<Check size={14} />{:else}<span class="circle"></span>{/if}
									</button>
									<span class="pr-sport" style="color: {SPORT_COLOR[row.sport] ?? 'currentColor'}">{row.sport}</span>
									<span class="pr-date">{tr.parseDay(row.date).toLocaleDateString([], { weekday: 'short', month: 'short', day: 'numeric' })}</span>
									<span class="pr-title"><RichText text={row.title} /></span>
									<span class="pr-time muted">{row.target_minutes}m</span>
									<button
										class="del-btn"
										on:click={() => act(() => tr.deletePlan(row.id), 'Removed')}
										title="Delete"
									>
										<Trash2 size={14} />
									</button>
								</li>
							{/each}
						</ul>
					{/if}
				</section>


				<!-- Recent activities -->
				<section class="card">
					<h3>Recent activities</h3>

					<p class="muted small log-hint">
						{#if hasStrava}
							Synced from Strava{syncing ? ' (checking for new activities…)' : ''}.
							<button class="link-btn" on:click={() => sync(true)} disabled={syncing}>Sync now</button>
						{:else}
							Activities come from Strava automatically, nothing to type in.
							<button class="link-btn" on:click={connectStrava}>Connect Strava</button>
						{/if}
					</p>

					{#if recent.length === 0}
						<p class="muted small">No activities yet. They appear here once Strava is connected.</p>
					{:else}
						<ul class="activity-list">
							{#each recent as a (a.id)}
								<li class="act-row">
									<span class="act-icon">{SPORT_ICON[a.sport] ?? '⚡'}</span>
									<div class="act-main">
										<span class="act-name">{a.name || a.sport}</span>
										<span class="act-meta muted">
											{fmtDate(a.start)} ·
											{tr.fmtDuration(a.moving_time_s)}
											{#if a.distance_m > 0} · {tr.fmtDist(a.distance_m)}{/if}
											{#if a.avg_hr} · {Math.round(a.avg_hr)} bpm{/if}
											{#if a.tss_est} · TSS {Math.round(a.tss_est)}{/if}
										</span>
									</div>
									{#if !a.strava_id}
										<button class="del-btn" on:click={() => act(() => tr.deleteActivity(a.id), 'Removed')} title="Delete">
											<Trash2 size={14} />
										</button>
									{/if}
								</li>
							{/each}
						</ul>
					{/if}
				</section>
			</div><!-- .right-col -->
		</div><!-- .main-grid -->
	</div><!-- .training -->
{/if}

<style>
	.training {
		width: 100%;
		max-width: var(--page-max);
		/* The layout's <main> scrolls on desktop, so the page just grows. */
		box-sizing: border-box;
		margin: 0 auto;
		padding: 24px 24px 48px;
		display: flex;
		flex-direction: column;
		gap: 20px;
	}

	/* ── HEADER ── */
	.topbar {
		display: flex;
		align-items: center;
		justify-content: space-between;
	}
	.topbar-left {
		display: flex;
		align-items: center;
		gap: 10px;
	}
	.topbar-left h2 {
		margin: 0;
		font-size: 1.3rem;
		font-weight: 700;
		display: flex;
		align-items: baseline;
		gap: 10px;
	}
	.countdown {
		font-size: 0.9rem;
		font-weight: 500;
		opacity: 0.7;
	}

	/* ── LOG FORM ── */
	.log-form {
		display: flex;
		flex-wrap: wrap;
		gap: 6px;
		align-items: center;
	}
	.log-form .mini {
		display: flex;
		align-items: center;
		gap: 4px;
		font-size: 0.75rem;
		opacity: 0.8;
	}
	.log-form .mini input { width: 72px; padding: 8px; }
	.log-hint { margin: 6px 0 12px; }

	/* ── CARDS ── */
	.card {
		background: var(--surface);
		border: 1px solid var(--border);
		border-radius: 16px;
		padding: 20px;
		backdrop-filter: blur(10px);
	}
	.card h3 {
		margin: 0 0 14px;
		font-size: 0.95rem;
		font-weight: 600;
		opacity: 0.85;
	}

	/* ── SETTINGS FORM ── */
	.settings-card { margin-bottom: 0; }
	.sf-grid {
		display: grid;
		grid-template-columns: 1fr 1fr 1fr;
		gap: 12px;
	}
	.sf-grid label {
		display: flex;
		flex-direction: column;
		gap: 4px;
		font-size: 0.8rem;
		opacity: 0.7;
	}
	.sf-grid label input {
		margin-top: 2px;
	}
	.sf-field {
		display: flex;
		flex-direction: column;
		align-items: flex-start;
		gap: 6px;
		font-size: 0.8rem;
	}
	.sf-field > span {
		opacity: 0.7;
	}
	.sf-field > :global(.df) {
		width: 100%;
	}
	.sf-actions {
		grid-column: 1 / -1;
		display: flex;
		gap: 10px;
		margin-top: 4px;
	}

	/* ── SPORT SUMMARY ROW ── */
	.sport-row {
		display: grid;
		grid-template-columns: repeat(3, 1fr);
		gap: 16px;
	}
	.sport-card {
		background: var(--surface);
		border: 1px solid var(--border);
		border-radius: 14px;
		padding: 16px;
	}
	.sc-label {
		font-size: 0.85rem;
		font-weight: 600;
		margin-bottom: 6px;
	}
	.sc-actual {
		font-size: 1.5rem;
		font-weight: 700;
		line-height: 1;
	}
	.sc-dist {
		font-size: 0.85rem;
		opacity: 0.7;
		margin-top: 2px;
	}
	.sc-plan {
		margin-top: 8px;
		font-size: 0.75rem;
		opacity: 0.6;
	}
	.progress-bar {
		height: 4px;
		background: var(--border-strong);
		border-radius: 4px;
		margin-top: 4px;
		overflow: hidden;
	}
	.progress-fill {
		height: 100%;
		background: var(--color-primary);
		border-radius: 4px;
		transition: width 0.4s ease;
	}

	/* ── MAIN GRID ── */
	.left-col {
		display: flex;
		flex-direction: column;
		gap: 20px;
		min-width: 0;
	}
	.main-grid {
		display: grid;
		grid-template-columns: minmax(0, 1fr) minmax(360px, 440px);
		gap: 20px;
		align-items: start;
	}
	/* Wide screens: charts get the room, plan + activities stay a readable width */
	@media (min-width: 1600px) {
		.main-grid { grid-template-columns: minmax(0, 1fr) 480px; }
	}
	/* Narrow laptop windows: plan and activities sit side by side under the charts */
	@media (max-width: 1100px) and (min-width: 769px) {
		.main-grid { grid-template-columns: minmax(0, 1fr); }
		.right-col { display: grid; grid-template-columns: 1fr 1fr; align-items: start; }
	}
	.right-col {
		display: flex;
		flex-direction: column;
		gap: 20px;
	}

	/* ── CHART ── */
	.chart-card { overflow: hidden; }
	.chart-scroll { overflow-x: auto; }
	.chart-scroll svg { display: block; max-height: 280px; }
	.legend {
		display: flex;
		gap: 16px;
		margin-top: 8px;
		font-size: 0.8rem;
		opacity: 0.7;
	}
	.legend-item { display: flex; align-items: center; gap: 5px; }
	.dot { width: 10px; height: 10px; border-radius: 50%; display: inline-block; }

	/* ── PLAN FORM ── */
	.add-plan-form {
		display: flex;
		gap: 6px;
		margin-bottom: 12px;
		flex-wrap: wrap;
	}
	.grow { flex: 1; min-width: 120px; }

	/* ── PLAN LIST ── */
	.plan-list {
		list-style: none;
		margin: 0;
		padding: 0;
		display: flex;
		flex-direction: column;
		gap: 6px;
	}
	.plan-row {
		display: flex;
		align-items: center;
		gap: 8px;
		padding: 8px 10px;
		background: var(--input-bg);
		border-radius: 8px;
		font-size: 0.85rem;
	}
	.plan-row.done {
		opacity: 0.5;
	}
	.pr-sport {
		font-weight: 600;
		font-size: 0.75rem;
		min-width: 50px;
		text-transform: capitalize;
	}
	.pr-date { font-size: 0.75rem; opacity: 0.6; min-width: 80px; }
	.pr-title { flex: 1; }
	.pr-time { font-size: 0.8rem; }
	.done-btn {
		background: none;
		border: 1px solid var(--border-strong);
		border-radius: 50%;
		width: 22px;
		height: 22px;
		cursor: pointer;
		display: flex;
		align-items: center;
		justify-content: center;
		color: var(--text-primary);
		padding: 0;
		flex-shrink: 0;
		transition: background 0.15s;
	}
	.done-btn:hover { background: var(--surface-hover); }
	.circle { width: 8px; height: 8px; border-radius: 50%; background: var(--border-strong); }
	.del-btn {
		background: none;
		border: none;
		cursor: pointer;
		color: var(--text-muted);
		padding: 2px;
		display: flex;
		align-items: center;
		opacity: 0;
		transition: opacity 0.15s;
	}
	.plan-row:hover .del-btn { opacity: 1; }

	/* ── ACTIVITY LIST ── */
	.activity-list {
		list-style: none;
		margin: 0;
		padding: 0;
		display: flex;
		flex-direction: column;
		gap: 4px;
	}
	.act-row {
		display: flex;
		align-items: flex-start;
		gap: 10px;
		padding: 8px 10px;
		border-radius: 8px;
		transition: background 0.15s;
	}
	.act-row:hover { background: var(--surface-hover); }
	.act-icon { font-size: 1.1rem; line-height: 1.4; flex-shrink: 0; }
	.act-main { display: flex; flex-direction: column; gap: 2px; }
	.act-name { font-size: 0.85rem; font-weight: 500; }
	.act-meta { font-size: 0.75rem; }

	/* ── SHARED ── */
	.muted { opacity: 0.5; }
	.small { font-size: 0.85rem; }

	input, select {
		background: var(--input-bg);
		border: 1px solid var(--border);
		border-radius: 8px;
		color: var(--text-primary);
		font-family: 'Poppins', sans-serif;
		font-size: 0.9rem;
		padding: 8px 12px;
		width: 100%;
		box-sizing: border-box;
		transition: border-color 0.2s;
	}
	input:focus, select:focus {
		outline: none;
		border-color: var(--border-strong);
	}
	input.narrow, select.narrow {
		width: auto;
		flex-shrink: 0;
	}

	button {
		background: var(--surface);
		border: 1px solid var(--border-strong);
		color: var(--text-primary);
		padding: 8px 16px;
		border-radius: 8px;
		cursor: pointer;
		font-family: 'Poppins', sans-serif;
		font-size: 0.9rem;
		font-weight: 500;
		transition: background 0.2s;
	}
	button:hover { background: var(--surface-hover); }
	button:disabled { opacity: 0.4; cursor: default; }
	button.primary {
		background: var(--color-primary);
		border-color: var(--color-primary);
		color: #fff;
	}
	button.primary:hover { background: var(--color-primary-2); }

	.icon-btn {
		background: var(--surface);
		border: 1px solid var(--border);
		border-radius: 8px;
		color: var(--text-secondary);
		padding: 8px;
		cursor: pointer;
		display: flex;
		align-items: center;
		justify-content: center;
		transition: background 0.2s, color 0.2s;
	}
	.icon-btn:hover { background: var(--surface-hover); color: var(--text-primary); }
	.primary-icon {
		background: var(--color-primary);
		border-color: var(--color-primary);
		color: #fff;
	}
	.primary-icon:hover { background: var(--color-primary-2); }
	.primary-icon:disabled { opacity: 0.4; cursor: default; }

	.center-msg {
		display: flex;
		flex-direction: column;
		align-items: center;
		justify-content: center;
		gap: 12px;
		text-align: center;
		padding: 60px 24px;
		opacity: 0.7;
	}
	.center-msg h2 { margin: 0; }
	.center-msg p { margin: 0; font-size: 0.9rem; }
	code {
		background: var(--input-bg);
		border-radius: 4px;
		padding: 2px 6px;
		font-size: 0.85rem;
	}

	/* ── MOBILE ── */
	@media (max-width: 768px) {
		.training { padding: 16px 16px 80px; gap: 16px; }
		.right-col { display: flex; }
		.chart-scroll svg { width: 580px; max-height: none; }
		.sport-row { grid-template-columns: 1fr; }
		.main-grid { grid-template-columns: 1fr; }
		.sf-grid { grid-template-columns: 1fr 1fr; }
		.add-plan-form { flex-direction: column; }
		.add-plan-form .grow { width: 100%; }
	}
	.link-btn {
		background: none;
		border: none;
		padding: 0;
		margin-left: 6px;
		color: var(--color-primary);
		font: inherit;
		cursor: pointer;
		text-decoration: underline;
	}
	.link-btn:disabled {
		opacity: 0.5;
		cursor: default;
	}
</style>
