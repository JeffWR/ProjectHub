<script>
	// The company as a circuit board. Jeff is the core chip in the middle; each
	// branch (Ironman, Academics...) is a chip on the first ring, wired to the core;
	// the managers he talks to sit just outside their branch. Click a branch and the
	// board zooms in on it and shows every worker under its managers.
	import { createEventDispatcher } from 'svelte';
	export let tree = [];
	export let orders = [];
	export let pitches = [];
	export let selected = null; // branch slug
	const dispatch = createEventDispatcher();

	const W = 1000,
		H = 820,
		CX = W / 2,
		CY = H / 2;
	const R_BRANCH = 205,
		R_MGR = 315,
		R_WORK = 385;
	const rad = (deg) => (deg * Math.PI) / 180;
	const pt = (r, deg) => [CX + r * Math.cos(rad(deg)), CY + r * Math.sin(rad(deg))];
	const f = (n) => Math.round(n * 10) / 10;

	const ACTIVE = ['queued', 'claimed', 'running'];
	const recent = (o) => ACTIVE.includes(o.status) || Date.now() - new Date(o.created_at).getTime() < 3 * 864e5;

	$: n = Math.max(tree.length, 1);
	$: layout = tree.map((b, i) => {
		const ang = -90 + (i * 360) / n;
		const [bx, by] = pt(R_BRANCH, ang);
		const k = b.managers.length;
		const step = Math.min(20, 300 / n / Math.max(k, 1));
		const managers = b.managers.map((m, j) => {
			const a = ang + (j - (k - 1) / 2) * step;
			const [mx, my] = pt(R_MGR, a);
			const work = orders.filter((o) => o.agent_id === m.id && recent(o)).slice(0, 6);
			return {
				m,
				a,
				x: mx,
				y: my,
				busy: work.some((o) => ACTIVE.includes(o.status)),
				pending: pitches.filter((p) => p.manager_slug === m.slug && p.decision === 'pending').length,
				work: work.map((o, w) => {
					const [wx, wy] = pt(R_WORK + w * 30, a);
					return { o, x: wx, y: wy };
				})
			};
		});
		return { b, ang, x: bx, y: by, managers };
	});

	// core -> branch: out of the core, a jog, then into the branch chip (PCB style)
	function coreTrace(ang) {
		const [x1, y1] = pt(62, ang);
		const [x2, y2] = pt(118, ang);
		const [x3, y3] = pt(150, ang + 7);
		const [x4, y4] = pt(R_BRANCH - 40, ang + 7);
		const [x5, y5] = pt(R_BRANCH - 30, ang);
		return `M${f(x1)},${f(y1)} L${f(x2)},${f(y2)} L${f(x3)},${f(y3)} L${f(x4)},${f(y4)} L${f(x5)},${f(y5)}`;
	}
	function mgrTrace(bAng, mAng) {
		const [x1, y1] = pt(R_BRANCH + 34, bAng);
		const [x2, y2] = pt(R_BRANCH + 62, bAng);
		const [x3, y3] = pt(R_MGR - 42, mAng);
		const [x4, y4] = pt(R_MGR - 20, mAng);
		return `M${f(x1)},${f(y1)} L${f(x2)},${f(y2)} L${f(x3)},${f(y3)} L${f(x4)},${f(y4)}`;
	}
	// connection points between branches: arcs across the inner ring
	$: links = tree.flatMap((b) =>
		(b.connections ?? [])
			.map((c) => {
				const from = layout.find((l) => l.b.slug === b.slug);
				const to = layout.find((l) => l.b.slug === c.to);
				return from && to ? { from, to, gives: c.gives } : null;
			})
			.filter(Boolean)
	);
	const arc = (a, b) => {
		const [x1, y1] = pt(R_BRANCH - 36, a.ang);
		const [x2, y2] = pt(R_BRANCH - 36, b.ang);
		return `M${f(x1)},${f(y1)} Q${CX},${CY} ${f(x2)},${f(y2)}`;
	};

	// zoom onto the selected branch
	$: sel = layout.find((l) => l.b.slug === selected);
	$: zoom = sel
		? `translate(${f(W * 0.36 - sel.x * 1.55)}px, ${f(H * 0.5 - sel.y * 1.55)}px) scale(1.55)`
		: 'translate(0px, 0px) scale(1)';
	const anchor = (deg) => (Math.cos(rad(deg)) > 0.25 ? 'start' : Math.cos(rad(deg)) < -0.25 ? 'end' : 'middle');
	const dx = (deg) => (Math.cos(rad(deg)) > 0.25 ? 26 : Math.cos(rad(deg)) < -0.25 ? -26 : 0);
	const dy = (deg) => (Math.abs(Math.cos(rad(deg))) <= 0.25 ? (Math.sin(rad(deg)) > 0 ? 40 : -46) : 3);
	const initials = (s) => (s ?? '?').slice(0, 2);
	const STATUS = { queued: '#94a3b8', claimed: '#fcd34d', running: '#38bdf8', done: '#6ee7a0', partial: '#fbbf24', failed: '#fca5a5', cancelled: '#64748b' };
</script>

<div class="board" class:zoomed={!!sel}>
	<svg viewBox="0 0 {W} {H}" role="img" aria-label="Company tree: you at the core, branches around you">
		<defs>
			<radialGradient id="coreGlow">
				<stop offset="0%" stop-color="#a78bfa" stop-opacity="0.85" />
				<stop offset="60%" stop-color="#7c6cfc" stop-opacity="0.25" />
				<stop offset="100%" stop-color="#7c6cfc" stop-opacity="0" />
			</radialGradient>
			<pattern id="grid" width="40" height="40" patternUnits="userSpaceOnUse">
				<path d="M40 0H0V40" fill="none" stroke="currentColor" stroke-opacity="0.05" />
				<circle cx="0" cy="0" r="1.2" fill="currentColor" fill-opacity="0.12" />
			</pattern>
			<filter id="glow" x="-50%" y="-50%" width="200%" height="200%">
				<feGaussianBlur stdDeviation="3.5" result="b" />
				<feMerge><feMergeNode in="b" /><feMergeNode in="SourceGraphic" /></feMerge>
			</filter>
		</defs>
		<rect width={W} height={H} fill="url(#grid)" />

		<g class="world" style="transform:{zoom}">
			<!-- rings -->
			<circle cx={CX} cy={CY} r={R_BRANCH} class="ring" />
			<circle cx={CX} cy={CY} r={R_MGR} class="ring faint" />

			<!-- connection points between branches -->
			{#each links as l}
				<path d={arc(l.from, l.to)} class="link" style="--c:{l.from.b.color}"><title>{l.from.b.name} gives {l.to.b.name}: {l.gives}</title></path>
			{/each}

			{#each layout as L (L.b.id)}
				{@const dim = sel && sel.b.slug !== L.b.slug}
				<g class="branch" class:dim class:paused={L.b.status === 'paused'} style="--c:{L.b.color}">
					<path d={coreTrace(L.ang)} class="trace" />
					<path d={coreTrace(L.ang)} class="pulse" />
					{#each L.managers as M (M.m.id)}
						<path d={mgrTrace(L.ang, M.a)} class="trace thin" />
						{#if M.busy}<path d={mgrTrace(L.ang, M.a)} class="pulse fast" />{/if}
					{/each}

					<!-- branch chip -->
					<g
						class="chip"
						role="button"
						tabindex="0"
						transform="translate({f(L.x)},{f(L.y)})"
						on:click={() => dispatch('select', selected === L.b.slug ? null : L.b.slug)}
						on:keydown={(e) => e.key === 'Enter' && dispatch('select', L.b.slug)}
					>
						{#each [-18, -6, 6, 18] as p}
							<line x1={p} y1="-30" x2={p} y2="-36" class="pin" />
							<line x1={p} y1="30" x2={p} y2="36" class="pin" />
							<line x1="-46" y1={p * 0.8} x2="-52" y2={p * 0.8} class="pin" />
							<line x1="46" y1={p * 0.8} x2="52" y2={p * 0.8} class="pin" />
						{/each}
						<rect x="-46" y="-30" width="92" height="60" rx="9" class="chipbody" />
						<rect x="-40" y="-24" width="80" height="48" rx="6" class="chipface" />
						<text y="-2" class="bname">{L.b.name}</text>
						<text y="15" class="bsub">{Math.round(L.b.pay_share ?? 0)}% pay</text>
					</g>

					<!-- managers on the first ring -->
					{#each L.managers as M (M.m.id)}
						<g class="mgr" class:busy={M.busy} transform="translate({f(M.x)},{f(M.y)})" role="button" tabindex="0"
							on:click={() => dispatch('manager', { branch: L.b.slug, manager: M.m.slug })}
							on:keydown={(e) => e.key === 'Enter' && dispatch('manager', { branch: L.b.slug, manager: M.m.slug })}>
							<circle r="21" class="mring" />
							<circle r="16" class="mface" />
							<text y="5" class="minit">{initials(M.m.name)}</text>
							{#if M.pending}<g transform="translate(15,-15)"><circle r="8" class="badge" /><text y="3.5" class="btxt">{M.pending}</text></g>{/if}
							<text x={dx(M.a)} y={dy(M.a)} text-anchor={anchor(M.a)} class="mname">{M.m.name}</text>
							<text x={dx(M.a)} y={dy(M.a) + 14} text-anchor={anchor(M.a)} class="mtitle">{M.m.title}</text>
						</g>
						<!-- workers: only when this branch is open -->
						{#if sel?.b.slug === L.b.slug}
							{#each M.work as w (w.o.id)}
								<g class="worker" transform="translate({f(w.x)},{f(w.y)})">
									<circle r="6" fill={STATUS[w.o.status] ?? '#94a3b8'} class:spin={w.o.status === 'running'}><title>{w.o.title} · {w.o.status}</title></circle>
									<text x={Math.cos(rad(M.a)) >= 0 ? 10 : -10} y="3" text-anchor={Math.cos(rad(M.a)) >= 0 ? 'start' : 'end'} class="wtxt">{w.o.title.length > 30 ? w.o.title.slice(0, 29) + '…' : w.o.title}</text>
								</g>
							{/each}
						{/if}
					{/each}
				</g>
			{/each}

			<!-- Jeff: the core -->
			<g class="core" transform="translate({CX},{CY})" role="button" tabindex="0" on:click={() => dispatch('select', null)} on:keydown={() => dispatch('select', null)}>
				<circle r="110" fill="url(#coreGlow)" />
				<circle r="74" class="orbit" />
				<polygon points="0,-58 50,-29 50,29 0,58 -50,29 -50,-29" class="hex" filter="url(#glow)" />
				<polygon points="0,-44 38,-22 38,22 0,44 -38,22 -38,-22" class="hex2" />
				<!-- crown: the CEO mark -->
				<path d="M-17,6 L-20,-14 L-8,-4 L0,-18 L8,-4 L20,-14 L17,6 Z" class="crown" />
				<text y="26" class="ceo">JEFF · CEO</text>
			</g>
		</g>
	</svg>
</div>

<style>
	.board {
		width: 100%;
		height: 100%;
		perspective: 1600px;
		color: var(--text-primary);
	}
	svg {
		width: 100%;
		height: 100%;
		transform: rotateX(12deg);
		transform-origin: 50% 60%;
		transition: transform 0.7s ease;
		filter: drop-shadow(0 30px 40px rgba(0, 0, 0, 0.45));
	}
	.zoomed svg {
		transform: rotateX(6deg);
	}
	.world {
		transition: transform 0.7s cubic-bezier(0.2, 0.8, 0.2, 1);
	}
	.ring {
		fill: none;
		stroke: currentColor;
		stroke-opacity: 0.12;
		stroke-dasharray: 2 8;
	}
	.ring.faint {
		stroke-opacity: 0.07;
	}
	.trace {
		fill: none;
		stroke: var(--c);
		stroke-width: 3;
		stroke-opacity: 0.55;
		stroke-linejoin: round;
	}
	.trace.thin {
		stroke-width: 1.8;
		stroke-opacity: 0.45;
	}
	.pulse {
		fill: none;
		stroke: var(--c);
		stroke-width: 3.5;
		stroke-dasharray: 10 190;
		stroke-linecap: round;
		filter: url(#glow);
		animation: flow 3.2s linear infinite;
	}
	.pulse.fast {
		stroke-width: 2.4;
		animation-duration: 1.4s;
	}
	@keyframes flow {
		to {
			stroke-dashoffset: -200;
		}
	}
	.link {
		fill: none;
		stroke: var(--c);
		stroke-width: 1.5;
		stroke-dasharray: 4 6;
		stroke-opacity: 0.5;
	}
	.branch {
		transition: opacity 0.5s;
	}
	.branch.dim {
		opacity: 0.18;
	}
	.branch.paused {
		filter: grayscale(1);
		opacity: 0.45;
	}
	.chip,
	.mgr,
	.core {
		cursor: pointer;
		outline: none;
	}
	.chipbody {
		fill: #0b0f1a;
		stroke: var(--c);
		stroke-width: 2.5;
		filter: url(#glow);
	}
	.chipface {
		fill: color-mix(in srgb, var(--c) 16%, #0b0f1a);
		stroke: var(--c);
		stroke-opacity: 0.3;
	}
	.chip:hover .chipbody,
	.chip:focus .chipbody {
		stroke-width: 4;
	}
	.pin {
		stroke: var(--c);
		stroke-width: 2.5;
		stroke-opacity: 0.8;
	}
	.bname {
		fill: #fff;
		font-size: 15px;
		font-weight: 800;
		text-anchor: middle;
		letter-spacing: 0.02em;
	}
	.bsub {
		fill: var(--c);
		font-size: 10.5px;
		text-anchor: middle;
		font-weight: 600;
	}
	.mring {
		fill: none;
		stroke: var(--c);
		stroke-width: 2;
	}
	.mface {
		fill: var(--c);
	}
	.mgr.busy .mring {
		animation: ping 1.4s ease-out infinite;
		transform-origin: center;
		transform-box: fill-box;
	}
	@keyframes ping {
		0% {
			stroke-opacity: 1;
			transform: scale(1);
		}
		100% {
			stroke-opacity: 0;
			transform: scale(1.7);
		}
	}
	.minit {
		fill: #111;
		font-size: 13px;
		font-weight: 800;
		text-anchor: middle;
	}
	.mname {
		fill: currentColor;
		font-size: 15px;
		font-weight: 700;
	}
	.mtitle {
		fill: currentColor;
		fill-opacity: 0.65;
		font-size: 12px;
	}
	.badge {
		fill: #f43f5e;
	}
	.btxt {
		fill: #fff;
		font-size: 10px;
		font-weight: 800;
		text-anchor: middle;
	}
	.worker circle {
		stroke: #0b0f1a;
		stroke-width: 2;
	}
	.wtxt {
		fill: currentColor;
		fill-opacity: 0.75;
		font-size: 8px;
	}
	.worker .spin {
		animation: blink 1s ease-in-out infinite alternate;
	}
	@keyframes blink {
		to {
			opacity: 0.35;
		}
	}
	.orbit {
		fill: none;
		stroke: #a78bfa;
		stroke-opacity: 0.5;
		stroke-dasharray: 3 9;
		animation: turn 30s linear infinite;
		transform-origin: center;
		transform-box: fill-box;
	}
	@keyframes turn {
		to {
			transform: rotate(360deg);
		}
	}
	.hex {
		fill: #0b0f1a;
		stroke: #a78bfa;
		stroke-width: 3;
	}
	.hex2 {
		fill: url(#coreGlow);
		stroke: #c4b5fd;
		stroke-opacity: 0.5;
	}
	.crown {
		fill: #fde68a;
		stroke: #f59e0b;
		stroke-width: 1.5;
		stroke-linejoin: round;
	}
	.ceo {
		fill: #fff;
		font-size: 10px;
		font-weight: 800;
		letter-spacing: 0.14em;
		text-anchor: middle;
	}
	@media (prefers-reduced-motion: reduce) {
		.pulse,
		.orbit,
		.mgr.busy .mring {
			animation: none;
		}
	}
</style>
