<script>
	// Morning meeting: call in the managers you want. Each one speaks its pitches,
	// beat by beat, with a picture per beat. You vote Keep / Park / Drop (star the
	// standouts). At the end, pay is recomputed from your votes and the meeting saved.
	import { onMount, onDestroy } from 'svelte';
	import { user } from '$lib/stores/auth';
	import { addToast } from '$lib/stores/toast';
	import * as hq from '$lib/hq';
	import { beatsFor, opener, closer, payroll } from '$lib/company';
	import { say, stop, loadVoices, canSpeak, prepare, cloudState } from '$lib/speech';
	import ManagerAvatar from '$lib/components/ManagerAvatar.svelte';
	import BeatVisual from '$lib/components/BeatVisual.svelte';
	import {
		Check,
		Clock,
		X,
		Star,
		Volume2,
		VolumeX,
		SkipForward,
		RotateCcw,
		Mic,
		ExternalLink,
		Users,
		ArrowLeft,
		Shield
	} from 'lucide-svelte';

	let company = undefined; // undefined loading, null = SQL not run
	let loadError = '';
	let phase = 'lobby'; // lobby | stage | wrap
	let called = {};
	let muted = false;
	let speed = 1;
	let voiceMode = 'unknown'; // natural voices: 'on' | 'off' (browser voices) | 'unknown'
	let probed = false;
	// One short cached line tells us whether natural voices are set up.
	$: if (!probed && depts?.length) {
		probed = true;
		prepare('Morning Jeff.', depts[0].voice ?? {}).then(() => (voiceMode = cloudState()));
	}
	let voiceVote = false;

	// stage state
	let agenda = []; // [{dept, pitches}]
	let di = 0; // index of the manager speaking
	let pi = -1; // pitch index (-1 = opener)
	let bi = 0; // beat index
	let speaking = false;
	let caption = '';
	let show = null;
	let voting = false;
	let note = '';
	let standout = false;
	let busy = false;
	let decided = [];
	let payBefore = {};
	let payAfter = {};
	let payNotes = {};
	let run = 0; // bumps to cancel a running sequence

	onMount(async () => {
		loadVoices();
	});
	onDestroy(() => {
		run++;
		stop();
		recog?.abort?.();
	});

	$: if ($user && company === undefined && !loadError) load();

	async function load() {
		try {
			const owner = await hq.loadAll();
			if (owner.private) {
				company = { private: true };
				return;
			}
			company = await hq.loadCompany();
			if (company) {
				for (const d of managersOf(company.tree))
					called[d.slug] = d.status !== 'paused' && pendingOf(d).length > 0;
			}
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
			addToast('Your four managers are hired.', 'success');
		} catch (e) {
			addToast(e.message, 'error');
		} finally {
			busy = false;
		}
	}

	// Managers you can call in, each carrying its branch (b) for colour and name.
	const managersOf = (tree) =>
		(tree ?? []).flatMap((b) =>
			b.managers.map((m) => ({ ...m, b, color: m.color ?? b.color, icon: m.icon ?? b.icon, status: b.status === 'paused' ? 'paused' : m.status }))
		);
	const pendingOf = (d) =>
		(company?.pitches ?? []).filter((p) => p.manager_slug === d.slug && p.decision === 'pending');
	$: depts = managersOf(company?.tree);
	$: unassigned = (company?.pitches ?? []).filter(
		(p) => p.decision === 'pending' && !depts.some((d) => d.slug === p.manager_slug)
	);
	$: dept = agenda[di]?.dept;
	$: pitch = pi >= 0 ? agenda[di]?.pitches[pi] : null;
	$: beats = pitch ? beatsFor(pitch) : [];
	$: progress = agenda.length
		? agenda.slice(0, di).reduce((s, a) => s + a.pitches.length, 0) + Math.max(0, pi)
		: 0;
	$: totalPitches = agenda.reduce((s, a) => s + a.pitches.length, 0);

	async function speak(text, d) {
		caption = text;
		speaking = true;
		const mine = run;
		await say(text, d.voice ?? {}, { muted, speed });
		if (mine === run) speaking = false;
		return mine === run;
	}

	async function start() {
		agenda = depts
			.filter((d) => called[d.slug])
			.map((d) => ({ dept: d, pitches: pendingOf(d) }));
		// Pitches with no (known) manager go to whoever is first, so nothing is lost.
		if (unassigned.length && agenda.length) agenda[0].pitches.push(...unassigned);
		if (!agenda.length) return addToast('Call in at least one manager.', 'error');
		payBefore = Object.fromEntries(
			company.nodes.map((n) => [n.slug, Number(n.pay_share ?? 0)])
		);
		decided = [];
		phase = 'stage';
		di = 0;
		await deptIntro();
	}

	async function deptIntro() {
		pi = -1;
		voting = false;
		const a = agenda[di];
		show = { kind: 'title', text: `${a.dept.name} · ${a.dept.title}`, sub: a.dept.b?.name };
		const mine = ++run;
		if (!(await speak(opener(a.dept, a.pitches, a.dept.b?.name), a.dept)) || mine !== run) return;
		await nextPitch();
	}

	async function nextPitch() {
		const a = agenda[di];
		if (pi + 1 < a.pitches.length) {
			pi += 1;
			await playBeats();
		} else if (di + 1 < agenda.length) {
			di += 1;
			await deptIntro();
		} else {
			await wrap();
		}
	}

	async function playBeats(from = 0) {
		// Read the current pitch straight from the agenda: reactive values ($:) only
		// refresh on the next tick, which is too late inside this async sequence.
		const a = agenda[di];
		const cur = a.pitches[pi];
		const bs = beatsFor(cur);
		voting = false;
		note = cur?.note ?? '';
		standout = false;
		const mine = ++run;
		for (bi = from; bi < bs.length; bi++) {
			show = bs[bi].show;
			if (!muted && bs[bi + 1]) prepare(bs[bi + 1].say, a.dept.voice ?? {}); // fetch the next line while this one plays
			if (!(await speak(bs[bi].say, a.dept)) || mine !== run) return;
		}
		openVote();
	}

	function skipToVote() {
		run++;
		stop();
		speaking = false;
		openVote();
	}

	function replay() {
		stop();
		playBeats(0);
	}

	function openVote() {
		voting = true;
		caption = 'Keep, park or drop?';
		if (voiceVote) listen();
	}

	async function vote(decision) {
		if (busy || !pitch) return;
		busy = true;
		voting = false;
		recog?.abort?.();
		try {
			const row = await hq.decidePitch(pitch, decision, note.trim(), company.settings?.night_at, {
				standout,
				meeting_id: null,
				agent_id: dept.id
			});
			decided = [...decided, row];
			company.pitches = company.pitches.map((p) => (p.id === row.id ? row : p));
			agenda[di].pitches[pi] = row;
			const thanks = { keep: 'Kept. Thank you.', park: 'Parked. I will bring it back later.', drop: 'Dropped. Noted.' };
			await speak(standout && decision === 'keep' ? 'A standout. Thank you, Jeff!' : thanks[decision], dept);
			await nextPitch();
		} catch (e) {
			addToast(e.message, 'error');
		} finally {
			busy = false;
		}
	}

	async function wrap() {
		phase = 'wrap';
		voting = false;
		show = null;
		try {
			const pay = await hq.applyPayroll(company.tree, company.pitches);
			payAfter = Object.fromEntries(Object.entries(pay).map(([k, v]) => [k, v.share]));
			for (const d of depts) {
				d.pay_share = pay[d.slug]?.share;
				d.pay_note = pay[d.slug]?.note;
			}
			payNotes = Object.fromEntries(Object.entries(pay).map(([k, v]) => [k, v.note]));
			await hq.saveMeeting(
				agenda.map((a) => a.dept.slug),
				decided,
				payBefore,
				payAfter
			);
		} catch (e) {
			addToast(e.message, 'error');
		}
		const mine = ++run;
		for (const a of agenda) {
			if (mine !== run) return;
			di = agenda.indexOf(a);
			await speak(closer(a.dept, payBefore[a.dept.slug], payAfter[a.dept.slug]), a.dept);
		}
		caption = 'Meeting over.';
	}

	// Optional: vote out loud ("keep", "park", "drop", "star"), where the browser supports it.
	let recog = null;
	const SR = typeof window !== 'undefined' && (window.SpeechRecognition || window.webkitSpeechRecognition);
	function listen() {
		if (!SR) return;
		recog = new SR();
		recog.lang = 'en-US';
		recog.interimResults = false;
		recog.onresult = (e) => {
			const t = e.results[0][0].transcript.toLowerCase();
			if (/star|standout|love/.test(t)) standout = true;
			if (/keep|yes/.test(t)) vote('keep');
			else if (/park|later/.test(t)) vote('park');
			else if (/drop|no\b|kill/.test(t)) vote('drop');
			else note = t;
		};
		recog.start();
	}

	$: preview = company?.tree ? payroll(company.tree, company.pitches) : {};
</script>

<svelte:head><title>Morning meeting · HQ</title></svelte:head>

{#if !$user}
	<div class="center-msg">
		<Shield size={40} />
		<h2>Sign in for the meeting</h2>
	</div>
{:else if company?.private}
	<div class="center-msg">
		<Shield size={40} />
		<h2>HQ is private</h2>
	</div>
{:else if loadError}
	<div class="center-msg"><p>{loadError}</p></div>
{:else if company === undefined}
	<div class="center-msg"><p>Gathering the managers…</p></div>
{:else if company === null}
	<div class="center-msg">
		<h2>The company isn't set up yet</h2>
		<p class="muted">Run <code>supabase-hq-company.sql</code> in the Supabase SQL editor, then reload.</p>
	</div>
{:else if !depts.length}
	<div class="center-msg">
		<Users size={40} />
		<h2>Hire your managers</h2>
		<p class="muted">Six branches (Ironman, Academics, Career, Content, Finances, Workshop) with ten managers: Kona the coach, Vector the data analyst, Echo for ideas and more. Rename, re-voice or send any of them on leave later.</p>
		<button class="primary" disabled={busy} on:click={setup}>Hire the team</button>
	</div>
{:else if phase === 'lobby'}
	<div class="page">
		<header class="top">
			<a href="/hq" class="back"><ArrowLeft size={16} /> HQ</a>
			<h1>Morning meeting</h1>
			<a href="/hq/company" class="back">Company</a>
		</header>
		<p class="muted lead">Who do you want to hear from?</p>
		<div class="lobby">
			{#each company.tree as br (br.id)}
				<div class="branch" style="--c:{br.color}; --n:{Math.max(1, Math.min(3, depts.filter((d) => d.b.id === br.id).length))}">
					<h4>{br.name}</h4>
					<div class="seats">
						{#each depts.filter((d) => d.b.id === br.id) as d (d.id)}
							{@const n = pendingOf(d).length}
							<label class="seat" class:on={called[d.slug]} class:paused={d.status === 'paused'}>
								<input type="checkbox" bind:checked={called[d.slug]} disabled={d.status === 'paused'} />
								<ManagerAvatar dept={d} size={64} />
								<strong>{d.name}</strong>
								<span class="muted small">{d.title}</span>
								<span class="chip">{n ? `${n} to pitch` : 'nothing new'}</span>
							</label>
						{/each}
					</div>
					<span class="muted small">pay {Math.round(br.pay_share ?? preview[br.slug]?.share ?? 0)}% of tonight</span>
				</div>
			{/each}
		</div>
		{#if unassigned.length}
			<p class="muted small">{unassigned.length} older pitch{unassigned.length > 1 ? 'es have' : ' has'} no manager yet; the first manager you call in will present {unassigned.length > 1 ? 'them' : 'it'}.</p>
		{/if}
		<div class="controls">
			<button class="toggle" on:click={() => (muted = !muted)}>
				{#if muted}<VolumeX size={16} /> Captions only{:else}<Volume2 size={16} /> Voices on{/if}
			</button>
			<div class="seg" role="group" aria-label="Speed">
				{#each [0.9, 1, 1.15, 1.3] as v}
					<button class:on={speed === v} on:click={() => (speed = v)}>{v}×</button>
				{/each}
			</div>
			{#if SR}
				<label class="toggle"><input type="checkbox" bind:checked={voiceVote} /><Mic size={16} /> Vote by voice</label>
			{/if}
			<button class="primary big" on:click={start}>Start meeting</button>
		</div>
		{#if voiceMode === 'on'}<p class="muted small">Natural voices on: each manager speaks in their own voice.</p>
		{:else if voiceMode === 'off'}<p class="muted small">Browser voices: natural voices need a voice key on Supabase (see docs/company-model.md).</p>{/if}
		{#if !canSpeak()}<p class="muted small">This browser has no built-in voices; the meeting runs with captions.</p>{/if}
	</div>
{:else}
	<div class="stage" style="--c:{dept?.color ?? '#7c6cfc'}">
		<header class="top">
			<button class="back" on:click={() => { run++; stop(); phase = 'lobby'; }}><ArrowLeft size={16} /> Leave</button>
			<div class="dots">
				{#each agenda as a, i}
					<span class="dot" class:now={i === di} style="--c:{a.dept.color}">{a.dept.name}</span>
				{/each}
			</div>
			<span class="muted small">{Math.min(progress + (pi >= 0 ? 1 : 0), totalPitches)} / {totalPitches}</span>
		</header>

		{#if phase === 'stage'}
			<div class="screen">
				<BeatVisual {show} color={dept?.color} fallback={pitch?.title ?? dept?.title} />
			</div>
			<div class="speaker">
				<ManagerAvatar dept={dept} {speaking} size={88} />
				<div class="bubble">
					<div class="who">{dept?.name} <span class="muted">· {dept?.title}, {dept?.b?.name}</span></div>
					<p class="caption">{caption}</p>
					{#if pitch}
						<div class="meta small muted">
							{pitch.title}
							{#if pitch.pr_url}· <a href={pitch.pr_url} target="_blank" rel="noopener">PR <ExternalLink size={12} /></a>{/if}
							{#if pitch.evidence_url}· <a href={pitch.evidence_url} target="_blank" rel="noopener">evidence <ExternalLink size={12} /></a>{/if}
							{#if pitch.spent != null}· cost {pitch.spent}% of a window{/if}
						</div>
					{/if}
				</div>
				<div class="side">
					<button class="icon" title={muted ? 'Voices on' : 'Captions only'} on:click={() => (muted = !muted)}>
						{#if muted}<VolumeX size={18} />{:else}<Volume2 size={18} />{/if}
					</button>
					{#if pitch && !voting}
						<button class="icon" title="Skip to the vote" on:click={skipToVote}><SkipForward size={18} /></button>
					{/if}
					{#if pitch && voting}
						<button class="icon" title="Hear it again" on:click={replay}><RotateCcw size={18} /></button>
					{/if}
				</div>
			</div>
			{#if voting && pitch}
				<div class="vote">
					<input placeholder="Why? (optional, the manager learns from it)" bind:value={note} maxlength="500" />
					<button class="star" class:on={standout} on:click={() => (standout = !standout)} title="Standout: creative or high impact (raises pay)">
						<Star size={16} /> Standout
					</button>
					<button class="keep" disabled={busy} on:click={() => vote('keep')}><Check size={16} /> Keep</button>
					<button class="park" disabled={busy} on:click={() => vote('park')}><Clock size={16} /> Park</button>
					<button class="drop" disabled={busy} on:click={() => vote('drop')}><X size={16} /> Drop</button>
				</div>
			{/if}
		{:else}
			<div class="wrap">
				<h2>Pay for tonight</h2>
				<div class="payroll">
					{#each company.tree as br (br.id)}
						{@const b = payBefore[br.slug] ?? 0}
						{@const a = payAfter[br.slug] ?? b}
						<div class="row" style="--c:{br.color}">
							<div class="grow">
								<div class="name"><strong>{br.name}</strong> <span class="muted small">{payNotes[br.slug] ?? ''}</span></div>
								<div class="track"><div class="fill" style="width:{a}%"></div></div>
								<div class="mgrs">
									{#each br.managers as m (m.id)}
										{@const mb = payBefore[m.slug] ?? 0}
										{@const ma = payAfter[m.slug] ?? mb}
										<span class="mgr" class:talking={speaking && agenda[di]?.dept.slug === m.slug}>
											<ManagerAvatar dept={{ ...m, color: br.color, icon: br.icon }} size={26} speaking={speaking && agenda[di]?.dept.slug === m.slug} />
											{m.name} {Math.round(ma)}%{#if Math.abs(ma - mb) >= 0.5}<span class:up={ma > mb} class="delta">{ma > mb ? '+' : ''}{Math.round(ma - mb)}</span>{/if}
										</span>
									{/each}
								</div>
							</div>
							<div class="num">
								{Math.round(a)}%
								{#if Math.abs(a - b) >= 0.5}<span class:up={a > b} class="delta">{a > b ? '+' : ''}{Math.round(a - b)}</span>{/if}
							</div>
						</div>
					{/each}
				</div>
				<p class="muted small">
					{decided.filter((p) => p.decision === 'keep').length} kept ·
					{decided.filter((p) => p.decision === 'park').length} parked ·
					{decided.filter((p) => p.decision === 'drop').length} dropped. Kept code goes to tonight's merge-prep orders; managers read every vote and note before their next shift.
				</p>
				<p class="caption">{caption}</p>
				<a class="primary" href="/hq">Back to HQ</a>
			</div>
		{/if}
	</div>
{/if}

<style>
	.page,
	.stage {
		width: 100%;
		max-width: var(--page-max, 1360px);
		margin: 0 auto;
		min-height: 100%;
		box-sizing: border-box;
		padding: 0 40px 24px;
		display: flex;
		flex-direction: column;
		gap: 16px;
	}
	.top {
		display: flex;
		align-items: center;
		gap: 16px;
	}
	.top h1 {
		margin: 0;
		font-size: 1.4rem;
		flex: 1;
	}
	.back {
		display: inline-flex;
		align-items: center;
		gap: 6px;
		color: var(--text-secondary);
		text-decoration: none;
		background: none;
		border: none;
		font: inherit;
		cursor: pointer;
	}
	.lead {
		margin: 0;
	}
	/* Branches sit side by side, each as wide as its managers, centered on the screen */
	.lobby {
		display: flex;
		flex-wrap: wrap;
		justify-content: center;
		align-content: flex-start;
		gap: 16px;
		margin-top: 8px;
	}
	.page .lead {
		text-align: center;
		font-size: 1rem;
		margin-top: 12px;
	}
	.branch {
		flex: 0 1 auto;
		border-top: 3px solid var(--c);
		background: var(--surface);
		border-radius: 18px;
		padding: 12px;
		display: flex;
		flex-direction: column;
		gap: 8px;
	}
	.branch h4 {
		margin: 0;
	}
	.seats {
		display: grid;
		grid-template-columns: repeat(var(--n, 2), 150px);
		gap: 8px;
	}
	.seat {
		position: relative;
		display: flex;
		flex-direction: column;
		align-items: center;
		gap: 6px;
		padding: 14px 8px;
		border-radius: 14px;
		background: var(--surface);
		text-align: center;
		border: 2px solid var(--border);
		cursor: pointer;
		transition: border-color 0.15s, transform 0.15s;
	}
	.seat.on {
		border-color: var(--c);
		transform: translateY(-2px);
	}
	.seat.paused {
		opacity: 0.5;
	}
	/* round in-page check instead of the browser's checkbox */
	.seat input {
		position: absolute;
		top: 10px;
		right: 10px;
		appearance: none;
		-webkit-appearance: none;
		width: 20px;
		height: 20px;
		margin: 0;
		border-radius: 50%;
		border: 2px solid var(--border-strong);
		background: transparent;
		cursor: pointer;
	}
	.seat input:checked {
		background: var(--c) url("data:image/svg+xml,%3csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 24 24' fill='none' stroke='white' stroke-width='3.5' stroke-linecap='round' stroke-linejoin='round'%3e%3cpolyline points='20 6 9 17 4 12'/%3e%3c/svg%3e") center / 12px no-repeat;
		border-color: var(--c);
	}
	.chip {
		background: var(--surface-hover);
		border-radius: 20px;
		padding: 3px 10px;
		font-size: 0.8rem;
	}
	.controls {
		display: flex;
		gap: 10px;
		align-items: center;
		justify-content: center;
		flex-wrap: wrap;
		margin-top: 8px;
	}
	.toggle {
		display: inline-flex;
		align-items: center;
		gap: 6px;
		background: var(--surface);
		border: 1px solid var(--border);
		border-radius: 30px;
		padding: 8px 14px;
		color: var(--text-primary);
		font: inherit;
		font-size: 0.85rem;
		cursor: pointer;
	}
	.seg {
		display: inline-flex;
		background: var(--surface);
		border: 1px solid var(--border);
		border-radius: 30px;
		padding: 3px;
	}
	.seg button {
		background: none;
		border: none;
		color: var(--text-secondary);
		font: inherit;
		font-size: 0.82rem;
		padding: 5px 11px;
		border-radius: 30px;
		cursor: pointer;
	}
	.seg button.on {
		background: var(--color-primary);
		color: #fff;
	}
	.primary {
		background: var(--color-primary);
		color: #fff;
		border: none;
		border-radius: 30px;
		padding: 10px 22px;
		font: inherit;
		font-weight: 600;
		cursor: pointer;
		text-decoration: none;
	}
	.primary.big {
		margin-left: 16px;
		padding: 12px 28px;
		font-size: 1rem;
	}
	.dots {
		flex: 1;
		display: flex;
		gap: 8px;
		justify-content: center;
	}
	.dot {
		font-size: 0.8rem;
		padding: 4px 12px;
		border-radius: 20px;
		border: 1px solid var(--border);
		color: var(--text-secondary);
	}
	.dot.now {
		border-color: var(--c);
		color: var(--text-primary);
		background: color-mix(in srgb, var(--c) 25%, transparent);
	}
	.screen {
		flex: 1;
		min-height: 220px;
		border-radius: 24px;
		background: radial-gradient(circle at 30% 20%, color-mix(in srgb, var(--c) 22%, transparent), transparent 60%),
			var(--surface);
		border: 1px solid var(--border);
		padding: 28px;
		box-sizing: border-box;
		overflow: hidden;
	}
	.speaker {
		display: flex;
		gap: 18px;
		align-items: center;
	}
	.bubble {
		flex: 1;
		background: var(--surface);
		border: 1px solid var(--border);
		border-radius: 18px;
		padding: 14px 18px;
		min-height: 84px;
		box-sizing: border-box;
	}
	.who {
		font-weight: 700;
		font-size: 0.9rem;
	}
	.caption {
		margin: 6px 0 4px;
		font-size: 1.1rem;
		line-height: 1.4;
	}
	.meta a {
		color: inherit;
	}
	.side {
		display: flex;
		flex-direction: column;
		gap: 8px;
	}
	.icon {
		background: var(--surface);
		border: 1px solid var(--border);
		color: var(--text-primary);
		border-radius: 50%;
		width: 40px;
		height: 40px;
		display: grid;
		place-items: center;
		cursor: pointer;
	}
	.vote {
		display: flex;
		gap: 10px;
		align-items: center;
		animation: rise 0.25s ease-out;
	}
	@keyframes rise {
		from {
			opacity: 0;
			transform: translateY(8px);
		}
	}
	.vote input {
		flex: 1;
		background: var(--input-bg);
		border: 1px solid var(--border);
		border-radius: 12px;
		padding: 12px 14px;
		color: var(--text-primary);
		font: inherit;
	}
	.vote button {
		display: inline-flex;
		align-items: center;
		gap: 6px;
		border: none;
		border-radius: 12px;
		padding: 12px 18px;
		font: inherit;
		font-weight: 700;
		cursor: pointer;
		color: #111;
	}
	.keep {
		background: #6ee7a0;
	}
	.park {
		background: #fcd34d;
	}
	.drop {
		background: #fca5a5;
	}
	.star {
		background: var(--surface) !important;
		color: var(--text-secondary) !important;
		border: 1px solid var(--border) !important;
	}
	.star.on {
		background: #c4b5fd !important;
		color: #111 !important;
	}
	.wrap {
		flex: 1;
		display: flex;
		flex-direction: column;
		gap: 14px;
		max-width: 720px;
		margin: 0 auto;
		width: 100%;
	}
	.wrap h2 {
		margin: 0;
	}
	.payroll {
		display: flex;
		flex-direction: column;
		gap: 12px;
	}
	.row {
		display: flex;
		gap: 14px;
		align-items: center;
	}
	.grow {
		flex: 1;
	}
	.mgrs {
		display: flex;
		flex-wrap: wrap;
		gap: 10px;
		font-size: 0.8rem;
		color: var(--text-secondary);
	}
	.mgr {
		display: inline-flex;
		align-items: center;
		gap: 5px;
	}
	.mgr.talking {
		color: var(--text-primary);
	}
	.track {
		height: 10px;
		background: var(--surface);
		border-radius: 10px;
		overflow: hidden;
		margin: 4px 0;
	}
	.track .fill {
		height: 100%;
		background: var(--c);
		border-radius: 10px;
		transition: width 0.8s ease;
	}
	.num {
		font-weight: 800;
		font-size: 1.2rem;
		min-width: 70px;
		text-align: right;
	}
	.delta {
		font-size: 0.8rem;
		color: #fca5a5;
		margin-left: 4px;
	}
	.delta.up {
		color: #6ee7a0;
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
	@media (max-width: 700px) {
		.page,
		.stage {
			padding: 0 14px 14px;
		}
		.branch {
			flex: 1 1 100%;
		}
		.seats {
			grid-template-columns: repeat(auto-fill, minmax(120px, 1fr));
		}
		.vote {
			flex-wrap: wrap;
		}
		.vote input {
			flex-basis: 100%;
		}
	}
</style>
