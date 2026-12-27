<script>
	import RichText from '$lib/math/RichText.svelte';
	// A session's route as a 3D flyover, with live distance, pace, heart rate and elevation.
	// The canvas fills the nearest positioned ancestor, so the page's text sits on the scene.
	// Without a track (no GPS, or Strava can't answer) it shows the session's averages instead.
	import { onMount } from 'svelte';
	import { settings } from '$lib/stores/settings';
	import { MILE, fmtDay, fmtMins, fmtDistance, fmtPace, DAYS } from '$lib/trainingWeek';

	/** A row from sessions() in $lib/trainingWeek. */
	export let session;
	/** { x, y, a, v, d, h } from loadTrack(), or null. */
	export let track = null;
	/** Shown under the title instead of the route note, e.g. while loading. */
	export let note = '';

	const FEET = 3.28084;
	const LAP = 26000; // one flyover, in ms

	let canvas, flyEl;
	let W = 0, H = 0, dpr = 1;
	let pos = 0; // 0..1 along the route
	let playing = false;
	let yaw = -0.5;
	let drag = null;
	let visible = true;
	let dirty = true;
	let calm = false;
	let points = null; // [x, y, z], scaled to a unit circle
	let color = {};
	let profW = 600;

	$: load(track);
	$: ($settings.theme, readColors());

	function load(t) {
		dirty = true;
		if (!t) {
			points = null;
			playing = false;
			return;
		}
		const min = (a) => Math.min(...a), max = (a) => Math.max(...a);
		const cx = (min(t.x) + max(t.x)) / 2, cy = (min(t.y) + max(t.y)) / 2;
		const r = Math.max(...t.x.map((x, i) => Math.hypot(x - cx, t.y[i] - cy))) || 1;
		const low = min(t.a), climb = max(t.a) - low;
		// Hills are exaggerated so they can be seen, but a flat route stays nearly flat.
		const k = climb ? Math.min(0.42 / climb, 60 / r) : 0;
		points = t.x.map((x, i) => [(x - cx) / r, (t.y[i] - cy) / r, (t.a[i] - low) * k + 0.02]);
		pos = calm ? 1 : 0;
		playing = !calm;
	}

	// The scene is drawn in the theme's own colors. The layout sets them just after this runs.
	function readColors() {
		if (typeof window === 'undefined') return;
		setTimeout(() => {
			const s = getComputedStyle(document.documentElement);
			const v = (n) => s.getPropertyValue(n).trim();
			color = { text: v('--text-primary'), hot: v('--color-primary'), warm: v('--color-primary-2'), max: v('--danger'), grid: v('--border'), line: v('--text-faint') };
			dirty = true;
		}, 0);
	}
	const heat = (bpm) => (bpm > 174 ? color.max : bpm > 159 ? color.hot : bpm > 145 ? color.warm : color.text);

	function draw() {
		const c = canvas.getContext('2d');
		c.setTransform(dpr, 0, 0, dpr, 0, 0);
		c.clearRect(0, 0, W, H);
		if (!points || !color.text) return;
		const n = points.length, h = flyEl.clientHeight;
		const phone = W < 620, mid = W < 1000;
		const size = phone ? W * 0.42 : Math.min(W * (mid ? 0.27 : 0.3), h * 0.86);
		const ox = W * (phone ? 0.5 : mid ? 0.69 : 0.67), oy = h * (W < 720 ? 0.56 : 0.47);
		const cos = Math.cos(yaw), sin = Math.sin(yaw);
		const at = (x, y, z) => {
			const X = x * cos - y * sin, Y = x * sin + y * cos, f = 1 / (1 + Y * 0.22);
			return [ox + X * size * f, oy - Y * size * 0.5 * f - z * size * f + size * 0.1];
		};
		const path = (pts) => {
			c.beginPath();
			pts.forEach((p, i) => (i ? c.lineTo(...p) : c.moveTo(...p)));
		};

		// ground rings
		c.lineWidth = 1;
		c.strokeStyle = color.grid;
		for (const r of [0.4, 0.8, 1.2, 1.6, 2, 2.4]) {
			path(Array.from({ length: 73 }, (_, k) => at(Math.cos((k * Math.PI) / 36) * r, Math.sin((k * Math.PI) / 36) * r, 0)));
			c.stroke();
		}

		const top = points.map((p) => at(...p)), foot = points.map((p) => at(p[0], p[1], 0));
		const exact = pos * (n - 1), end = Math.floor(exact);
		// curtain from the route down to the ground
		for (let i = 1; i < n; i++) {
			c.globalAlpha = i <= end ? 0.17 : 0.07;
			c.fillStyle = i <= end ? color.hot : color.line;
			path([top[i - 1], top[i], foot[i], foot[i - 1]]);
			c.fill();
		}
		c.globalAlpha = 1;
		c.lineCap = c.lineJoin = 'round';
		c.strokeStyle = color.line;
		c.lineWidth = 1.6;
		path(top);
		c.stroke();
		// the part already covered, colored by heart rate
		c.lineWidth = phone ? 3 : 4;
		const shade = (i) => (track.h ? heat(track.h[i]) : color.text);
		for (let i = 1; i <= end; ) {
			const s = shade(i), from = i - 1;
			while (i <= end && shade(i) === s) i++;
			c.strokeStyle = s;
			path(top.slice(from, i));
			c.stroke();
		}
		// the marker
		const a = top[end], b = top[Math.min(n - 1, end + 1)], f = exact - end;
		const m = [a[0] + (b[0] - a[0]) * f, a[1] + (b[1] - a[1]) * f];
		const dot = (r, fill, alpha = 1) => {
			c.globalAlpha = alpha;
			c.fillStyle = fill;
			c.beginPath();
			c.arc(m[0], m[1], r, 0, 7);
			c.fill();
		};
		dot(17, color.hot, 0.28);
		dot(8, color.hot);
		dot(3, color.text);
	}

	onMount(() => {
		calm = matchMedia('(prefers-reduced-motion: reduce)').matches;
		if (calm) {
			playing = false;
			pos = 1;
		}
		const size = new ResizeObserver(() => {
			W = canvas.clientWidth;
			H = canvas.clientHeight;
			dpr = Math.min(2, devicePixelRatio || 1);
			canvas.width = W * dpr;
			canvas.height = H * dpr;
			dirty = true;
		});
		size.observe(canvas);
		const seen = new IntersectionObserver((e) => (visible = e[0].isIntersecting));
		seen.observe(canvas);
		let last = 0, frame;
		const loop = (t) => {
			const dt = Math.min(50, t - last);
			last = t;
			if (visible && W) {
				if (playing && points) {
					pos = Math.min(1, pos + dt / LAP);
					if (!drag) yaw += dt * 0.00009;
					if (pos >= 1) playing = false;
					dirty = true;
				}
				if (dirty) {
					dirty = false;
					draw();
				}
			}
			frame = requestAnimationFrame(loop);
		};
		frame = requestAnimationFrame(loop);
		return () => {
			cancelAnimationFrame(frame);
			size.disconnect();
			seen.disconnect();
		};
	});

	function toggle() {
		if (!playing && pos >= 1) pos = 0;
		playing = !playing;
		dirty = true;
	}
	function scrub(e) {
		playing = false;
		pos = e.target.value / 1000;
		dirty = true;
	}
	function grab(e) {
		drag = [e.clientX, yaw];
		canvas.setPointerCapture(e.pointerId);
	}
	function turn(e) {
		if (!drag) return;
		yaw = drag[1] + (e.clientX - drag[0]) * 0.006;
		dirty = true;
	}

	$: i = track ? Math.min(track.x.length - 1, Math.round(pos * (track.x.length - 1))) : 0;
	$: speed = track ? track.v[i] : session.min ? session.distance_m / (session.min * 60) : 0;
	$: byPace = session.sport === 'run';
	$: hud = [
		['Distance', ...(track ? [(track.d[i] / MILE).toFixed(1), 'mi'] : (fmtDistance(session) || '–').split(' '))],
		byPace ? ['Pace', fmtPace(speed), track ? '/mi' : '/mi avg'] : ['Speed', speed ? (speed * 2.23694).toFixed(1) : '–', track ? 'mph' : 'mph avg'],
		['Heart rate', (track ? track.h?.[i] : session.avg_hr && Math.round(session.avg_hr)) || '–', track ? 'bpm' : 'bpm avg'],
		track ? ['Elevation', Math.round(track.a[i] * FEET), 'ft'] : ['Climbed', Math.round(session.elevation_m * FEET).toLocaleString('en-US'), 'ft']
	];
	$: when = `${DAYS[(((session.day + 3) % 7) + 7) % 7]} ${fmtDay(session.day)}, ${fmtMins(session.min)}`;
	$: climbed = track && session.elevation_m ? `, ${Math.round(session.elevation_m * FEET).toLocaleString('en-US')} ft climbed` : '';

	$: outline = points ? profile(points, profW) : '';
	function profile(p, w) {
		const max = Math.max(...p.map((q) => q[2])) || 1;
		return 'M0,30L' + p.map((q, k) => `${((k * w) / (p.length - 1)).toFixed(1)},${(27 - (q[2] / max) * 16).toFixed(1)}`).join('L') + `L${w},30Z`;
	}
</script>

<canvas
	bind:this={canvas}
	class:still={!track}
	role="img"
	aria-label="3D view of the route. Drag sideways to rotate."
	on:pointerdown={grab}
	on:pointermove={turn}
	on:pointerup={() => (drag = null)}
	on:pointercancel={() => (drag = null)}
></canvas>
<div class="fly" class:flat={!track && !note} bind:this={flyEl}>
	<slot />
	<div class="dash">
		<div class="who">
			<slot name="back" />
			<h2><RichText text={session.name || 'Session'} /></h2>
			<p>{when}{climbed}{#if note}. {note}{:else if track?.h}<span>. Bright line is above 159 bpm</span>{/if}</p>
		</div>
		<div class="live">
			<div class="hud">
				{#each hud as [label, value, unit]}
					<div><span>{label}</span><b>{value}<small>{value === '–' ? '' : (unit ?? '')}</small></b></div>
				{/each}
				{#if track}
					<button class="play" on:click={toggle} aria-label={playing ? 'Pause the flyover' : 'Play the flyover'}>
						<svg viewBox="0 0 24 24" aria-hidden="true"><path d={playing ? 'M6 4h4v16H6zM14 4h4v16h-4z' : 'M7 4l13 8-13 8z'} /></svg>
					</button>
				{/if}
			</div>
			{#if track}
				<div class="scrub" bind:clientWidth={profW}>
					<svg viewBox="0 0 {profW} 30" preserveAspectRatio="none" aria-hidden="true">
						<clipPath id="fly-done"><rect width={profW * pos} height="30" /></clipPath>
						<path d={outline} class="todo" />
						<path d={outline} class="done" clip-path="url(#fly-done)" />
						<path d="M{Math.max(1, profW * pos - 1)},0V30" class="now" />
					</svg>
					<input type="range" min="0" max="1000" value={pos * 1000} on:input={scrub} aria-label="Position along the route" />
				</div>
			{/if}
		</div>
	</div>
</div>

<style>
	canvas {
		position: absolute;
		inset: 0;
		width: 100%;
		height: 100%;
		touch-action: pan-y;
		cursor: grab;
	}
	canvas:active { cursor: grabbing; }
	canvas.still { pointer-events: none; }

	/* Text lies over the scene; only the controls take the pointer, so the scene can be dragged. */
	.fly {
		position: relative;
		flex: 1 1 40%;
		min-height: 324px;
		display: flex;
		flex-direction: column;
		pointer-events: none;
	}
	.fly.flat { flex: none; min-height: 0; gap: 20px; }
	.fly :global(button), .fly :global(a), .fly input { pointer-events: auto; }

	.dash {
		margin-top: auto;
		display: flex;
		align-items: flex-end;
		justify-content: space-between;
		gap: 16px 40px;
		padding: 14px 0;
	}
	h2 { margin: 0; font-size: 1.35rem; font-weight: 700; letter-spacing: -0.02em; line-height: 1.15; }
	.who p { margin: 4px 0 0; font-size: 0.875rem; color: var(--text-secondary); }
	.hud { display: flex; align-items: flex-end; gap: clamp(16px, 2.4vw, 40px); }
	.hud span { display: block; font-size: 0.8rem; color: var(--text-secondary); }
	.hud b {
		font-size: clamp(1.45rem, 2.5vw, 2.3rem);
		font-weight: 700;
		letter-spacing: -0.04em;
		line-height: 1.1;
		white-space: nowrap;
		font-variant-numeric: tabular-nums;
	}
	.hud small { margin-left: 4px; font-size: 0.8rem; font-weight: 500; letter-spacing: 0; color: var(--text-secondary); }
	.play {
		flex: none;
		width: 52px;
		height: 52px;
		margin-left: auto;
		border: 0;
		border-radius: 50%;
		background: var(--color-primary);
		color: var(--on-primary);
		display: grid;
		place-items: center;
		cursor: pointer;
	}
	.play:hover { background: var(--color-primary-2); }
	.play svg { width: 22px; height: 22px; fill: currentColor; }
	.scrub { position: relative; height: 30px; margin-top: 8px; }
	.scrub svg { position: absolute; inset: 0; width: 100%; height: 100%; }
	.scrub .todo { fill: var(--border-strong); }
	.scrub .done { fill: var(--color-primary); }
	.scrub .now { stroke: var(--text-primary); stroke-width: 2; }
	.scrub input { position: absolute; inset: 0; width: 100%; height: 100%; margin: 0; opacity: 0; cursor: ew-resize; }
	.scrub:focus-within { outline: 2px solid var(--color-primary); outline-offset: 2px; }

	@media (max-width: 1000px) {
		.dash { flex-direction: column; align-items: stretch; gap: 8px; }
	}
	@media (max-width: 620px) {
		.fly:not(.flat) { flex: none; min-height: 372px; }
		.dash { gap: 6px; padding-bottom: 8px; }
		h2 { font-size: 1.1rem; }
		.who p span { display: none; }
		.hud { gap: 14px; }
		.hud b { font-size: 1.2rem; }
		.play { width: 44px; height: 44px; }
		.scrub { height: 20px; margin-top: 4px; }
	}
</style>
