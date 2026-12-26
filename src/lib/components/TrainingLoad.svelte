<script>
	// Fitness / fatigue / form card for /training (model in $lib/training: trainingLoad).
	import * as tr from '$lib/training';

	export let activities = [];

	// wider drawing on a wide card, so the labels keep their size instead of growing with it
	let cardW = 0;
	const uiScale = () => parseFloat(getComputedStyle(document.documentElement).fontSize) / 16;
	$: W = Math.max(560, cardW ? Math.round(cardW / (1.5 * uiScale())) : 0);
	const H = 150;
	const PAD = 26;

	$: rows = tr.trainingLoad(activities, 84);
	$: now = tr.loadAdvice(rows);
	$: hasData = rows.some((r) => r.tss > 0);

	$: maxY = Math.max(20, ...rows.map((r) => Math.max(r.ctl, r.atl)));
	$: minY = Math.min(-10, ...rows.map((r) => r.tsb));
	$: x = (i) => PAD + (i / Math.max(1, rows.length - 1)) * (W - PAD - 4);
	$: y = (v) => 6 + ((maxY - v) / (maxY - minY)) * (H - 12);
	$: line = (key) => rows.map((r, i) => `${i ? 'L' : 'M'}${x(i).toFixed(1)},${y(r[key]).toFixed(1)}`).join('');
	$: formArea =
		rows.length > 1
			? `M${x(0)},${y(0)}` +
				rows.map((r, i) => `L${x(i).toFixed(1)},${y(r.tsb).toFixed(1)}`).join('') +
				`L${x(rows.length - 1)},${y(0)}Z`
			: '';
	$: ticks = [maxY, maxY / 2, 0, minY].map((v) => Math.round(v));
	$: months = rows
		.map((r, i) => ({ i, d: tr.parseDay(r.date) }))
		.filter(({ d, i }) => d.getDate() === 1 || i === 0)
		.map(({ i, d }) => ({ i, label: d.toLocaleDateString([], { month: 'short', day: 'numeric' }) }))
		.filter((m, k, all) => k === all.length - 1 || all[k + 1].i - m.i > 10); // no overlapping labels
</script>

<section class="card load-card" bind:clientWidth={cardW}>
	<h3>Fitness, fatigue and form</h3>
	{#if !hasData}
		<p class="muted small">Log a few workouts and this shows how fit, tired and fresh you are.</p>
	{:else}
		<div class="nums">
			<div>
				<span class="k">Fitness</span>
				<b style="color: var(--ctl)">{Math.round(now.ctl)}</b>
				<span class="muted small">{now.ramp >= 0 ? '+' : ''}{now.ramp.toFixed(1)} this week</span>
			</div>
			<div>
				<span class="k">Fatigue</span>
				<b style="color: var(--atl)">{Math.round(now.atl)}</b>
				<span class="muted small">last 7 days</span>
			</div>
			<div>
				<span class="k">Form</span>
				<b class="tone-{now.form.tone}">{now.tsb > 0 ? '+' : ''}{Math.round(now.tsb)}</b>
				<span class="muted small">fitness − fatigue</span>
			</div>
		</div>
		<p class="advice"><span class="tone-{now.form.tone}">{now.form.text}</span> {now.rampNote}</p>

		<svg viewBox="0 0 {W} {H + 16}" role="img" aria-label="Fitness, fatigue and form over the last 12 weeks">
			{#each ticks as t}
				<line x1={PAD} x2={W} y1={y(t)} y2={y(t)} class="grid" class:zero={t === 0} />
				<text x={PAD - 4} y={y(t) + 3} class="tick" text-anchor="end">{t}</text>
			{/each}
			<path d={formArea} class="form" />
			<path d={line('atl')} class="atl" />
			<path d={line('ctl')} class="ctl" />
			{#each months as m}
				<text x={x(m.i)} y={H + 12} class="tick" text-anchor="start">{m.label}</text>
			{/each}
		</svg>
		<div class="legend small">
			<span><i style="background: var(--ctl)"></i>fitness (42-day)</span>
			<span><i style="background: var(--atl)"></i>fatigue (7-day)</span>
			<span><i class="form-key"></i>form</span>
		</div>
		<p class="muted small note">
			Load is TSS: from power where Strava has it, from effort (RPE) when logged by hand, otherwise about 50 an
			hour.
		</p>
	{/if}
</section>

<style>
	.load-card {
		--ctl: #60a5fa;
		--atl: #f472b6;
		background: var(--surface);
		border: 1px solid var(--border);
		border-radius: 16px;
		padding: 20px;
		backdrop-filter: blur(10px);
	}
	h3 {
		margin: 0 0 14px;
		font-size: 0.95rem;
		font-weight: 600;
		opacity: 0.85;
	}
	.nums {
		display: grid;
		grid-template-columns: repeat(3, minmax(0, 1fr));
		gap: 12px;
	}
	.nums div {
		display: flex;
		flex-direction: column;
	}
	.k {
		font-size: 0.75rem;
		opacity: 0.7;
	}
	.nums b {
		font-size: 1.8rem;
		line-height: 1.1;
	}
	.advice {
		margin: 10px 0 6px;
		font-size: 0.85rem;
	}
	.tone-fresh {
		color: #34d399;
	}
	.tone-ok {
		color: var(--text-primary);
	}
	.tone-build {
		color: #fbbf24;
	}
	.tone-risk {
		color: #f87171;
	}
	.advice span {
		font-weight: 600;
	}
	svg {
		width: 100%;
		height: auto;
		display: block;
	}
	.grid {
		stroke: var(--border);
		stroke-width: 1;
	}
	.grid.zero {
		stroke: var(--border-strong);
	}
	.tick {
		fill: currentColor;
		opacity: 0.55;
		font-size: 10px;
	}
	.ctl,
	.atl {
		fill: none;
		stroke-width: 2.2;
		stroke-linejoin: round;
	}
	.ctl {
		stroke: var(--ctl);
	}
	.atl {
		stroke: var(--atl);
		stroke-width: 1.6;
	}
	.form {
		fill: rgba(251, 191, 36, 0.28);
		stroke: none;
	}
	.legend {
		display: flex;
		flex-wrap: wrap;
		gap: 14px;
		margin-top: 6px;
		opacity: 0.85;
	}
	.legend span {
		display: inline-flex;
		align-items: center;
		gap: 5px;
	}
	.legend i {
		width: 12px;
		height: 3px;
		border-radius: 2px;
		display: inline-block;
	}
	.legend i.form-key {
		height: 10px;
		background: rgba(251, 191, 36, 0.45);
	}
	.note {
		margin: 8px 0 0;
	}
	.muted {
		opacity: 0.65;
	}
	.small {
		font-size: 0.75rem;
	}
</style>
