<script>
	// The company as a clean circuit: Jeff at the core, each branch on the first ring,
	// the managers he talks to just outside it. Thin traces, one accent colour per
	// branch, motion only where work is running. Clicking a branch opens its own page
	// (the parent handles 'open'); clicking a manager opens that branch at the manager.
	import { createEventDispatcher } from 'svelte';
	export let tree = [];
	export let orders = [];
	export let pitches = [];
	const dispatch = createEventDispatcher();

	const W = 1000,
		H = 760,
		CX = W / 2,
		CY = H / 2;
	const R_CORE = 46,
		R_BRANCH = 185,
		R_MGR = 292;
	const rad = (deg) => (deg * Math.PI) / 180;
	const pt = (r, deg) => [CX + r * Math.cos(rad(deg)), CY + r * Math.sin(rad(deg))];
	const f = (n) => Math.round(n * 10) / 10;

	const ACTIVE = ['queued', 'claimed', 'running'];

	$: n = Math.max(tree.length, 1);
	$: layout = tree.map((b, i) => {
		const ang = -90 + (i * 360) / n;
		const [bx, by] = pt(R_BRANCH, ang);
		const k = b.managers.length;
		const step = Math.min(17, 260 / n / Math.max(k, 1));
		const managers = b.managers.map((m, j) => {
			const a = ang + (j - (k - 1) / 2) * step;
			const [mx, my] = pt(R_MGR, a);
			return {
				m,
				a,
				x: mx,
				y: my,
				busy: orders.some((o) => o.agent_id === m.id && ACTIVE.includes(o.status)),
				pending: pitches.filter((p) => p.manager_slug === m.slug && p.decision === 'pending').length
			};
		});
		return { b, ang, x: bx, y: by, managers, busy: managers.some((M) => M.busy) };
	});

	const line = (r1, a1, r2, a2) => {
		const [x1, y1] = pt(r1, a1);
		const [x2, y2] = pt(r2, a2);
		return `M${f(x1)},${f(y1)} L${f(x2)},${f(y2)}`;
	};
	// core -> branch: straight out, one 45° jog near the branch (a quiet PCB hint)
	function coreTrace(ang) {
		const [x1, y1] = pt(R_CORE + 8, ang);
		const [x2, y2] = pt(R_BRANCH - 62, ang);
		const [x3, y3] = pt(R_BRANCH - 36, ang);
		return `M${f(x1)},${f(y1)} L${f(x2)},${f(y2)} L${f(x3)},${f(y3)}`;
	}

	// connection points between branches: faint arcs through the middle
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
		const [qx, qy] = pt(70, (a.ang + b.ang) / 2 + (Math.abs(a.ang - b.ang) > 180 ? 180 : 0));
		return `M${f(x1)},${f(y1)} Q${f(qx)},${f(qy)} ${f(x2)},${f(y2)}`;
	};

	const anchor = (deg) => (Math.cos(rad(deg)) > 0.3 ? 'start' : Math.cos(rad(deg)) < -0.3 ? 'end' : 'middle');
	const dx = (deg) => (Math.cos(rad(deg)) > 0.3 ? 16 : Math.cos(rad(deg)) < -0.3 ? -16 : 0);
	const dy = (deg) => (Math.abs(Math.cos(rad(deg))) <= 0.3 ? (Math.sin(rad(deg)) > 0 ? 26 : -32) : 1);
	const open = (slug, manager = null) => dispatch('open', { branch: slug, manager });
</script>

<div class="board">
	<svg viewBox="0 0 {W} {H}" role="img" aria-label="Company: you at the core, branches around you">
		<circle cx={CX} cy={CY} r={R_BRANCH} class="ring" />

		{#each links as l}
			<path d={arc(l.from, l.to)} class="link"><title>{l.from.b.name} gives {l.to.b.name}: {l.gives}</title></path>
		{/each}

		{#each layout as L (L.b.id)}
			<g class="branch" class:paused={L.b.status === 'paused'} style="--c:{L.b.color}">
				<path d={coreTrace(L.ang)} class="trace" />
				{#if L.busy}<path d={coreTrace(L.ang)} class="pulse" />{/if}
				{#each L.managers as M (M.m.id)}
					<path d={line(R_BRANCH + 36, L.ang, R_MGR - 12, M.a)} class="trace thin" />
				{/each}

				<g
					class="node"
					role="link"
					tabindex="0"
					aria-label="Open {L.b.name}"
					transform="translate({f(L.x)},{f(L.y)})"
					on:click={() => open(L.b.slug)}
					on:keydown={(e) => e.key === 'Enter' && open(L.b.slug)}
				>
					<circle r="36" class="bdisc" />
					<circle r="36" class="bring" />
					<text y="-1" class="bname">{L.b.name}</text>
					<text y="13" class="bsub">{Math.round(L.b.pay_share ?? 0)}%</text>
				</g>

				{#each L.managers as M (M.m.id)}
					<g
						class="mgr"
						class:busy={M.busy}
						role="link"
						tabindex="0"
						aria-label="Open {M.m.name}, {M.m.title}"
						transform="translate({f(M.x)},{f(M.y)})"
						on:click={() => open(L.b.slug, M.m.slug)}
						on:keydown={(e) => e.key === 'Enter' && open(L.b.slug, M.m.slug)}
					>
						<circle r="18" class="hit" />
						<circle r="9" class="mdot" />
						{#if M.pending}<circle r="3.5" cx="8" cy="-8" class="badge"><title>{M.pending} to pitch</title></circle>{/if}
						<text x={dx(M.a)} y={dy(M.a)} text-anchor={anchor(M.a)} class="mname">{M.m.name}</text>
						<text x={dx(M.a)} y={dy(M.a) + 13} text-anchor={anchor(M.a)} class="mtitle">{M.m.title}</text>
					</g>
				{/each}
			</g>
		{/each}

		<!-- Jeff: the core -->
		<g class="core" transform="translate({CX},{CY})">
			<circle r={R_CORE + 14} class="halo" />
			<polygon points="0,-46 40,-23 40,23 0,46 -40,23 -40,-23" class="hex" />
			<path d="M-13,1 L-15,-14 L-6,-6 L0,-17 L6,-6 L15,-14 L13,1 Z" class="crown" />
			<text y="20" class="ceo">JEFF</text>
		</g>
	</svg>
</div>

<style>
	.board {
		width: 100%;
		height: 100%;
		color: var(--text-primary);
	}
	svg {
		width: 100%;
		height: 100%;
		display: block;
	}
	.ring {
		fill: none;
		stroke: currentColor;
		stroke-opacity: 0.06;
	}
	.link {
		fill: none;
		stroke: currentColor;
		stroke-opacity: 0.14;
		stroke-width: 1;
		stroke-dasharray: 3 5;
	}
	.trace {
		fill: none;
		stroke: var(--c);
		stroke-width: 1.5;
		stroke-opacity: 0.45;
		stroke-linejoin: round;
	}
	.trace.thin {
		stroke-width: 1;
		stroke-opacity: 0.3;
	}
	.pulse {
		fill: none;
		stroke: var(--c);
		stroke-width: 2.5;
		stroke-linecap: round;
		stroke-dasharray: 6 200;
		animation: flow 2.4s linear infinite;
	}
	@keyframes flow {
		from {
			stroke-dashoffset: 206;
		}
		to {
			stroke-dashoffset: 0;
		}
	}
	.node,
	.mgr {
		cursor: pointer;
		outline: none;
	}
	.bdisc {
		fill: var(--surface-modal, #15151b);
	}
	.bring {
		fill: var(--c);
		fill-opacity: 0.08;
		stroke: var(--c);
		stroke-width: 1.5;
		transition: fill-opacity 0.2s, stroke-width 0.2s;
	}
	.node:hover .bring,
	.node:focus-visible .bring {
		fill-opacity: 0.2;
		stroke-width: 2.5;
	}
	.bname {
		text-anchor: middle;
		font-size: 11.5px;
		font-weight: 600;
		fill: currentColor;
	}
	.bsub {
		text-anchor: middle;
		font-size: 10px;
		fill: currentColor;
		fill-opacity: 0.5;
	}
	.paused {
		opacity: 0.35;
	}
	.hit {
		fill: transparent;
	}
	.mdot {
		fill: var(--surface-modal, #15151b);
		stroke: var(--c);
		stroke-width: 1.5;
		transition: fill 0.2s;
	}
	.mgr:hover .mdot,
	.mgr:focus-visible .mdot {
		fill: var(--c);
	}
	.mgr.busy .mdot {
		fill: var(--c);
		animation: breathe 1.6s ease-in-out infinite;
	}
	@keyframes breathe {
		50% {
			fill-opacity: 0.35;
		}
	}
	.badge {
		fill: #f8fafc;
	}
	.mname {
		font-size: 11px;
		font-weight: 500;
		fill: currentColor;
	}
	.mtitle {
		font-size: 9.5px;
		fill: currentColor;
		fill-opacity: 0.45;
	}
	.halo {
		fill: none;
		stroke: currentColor;
		stroke-opacity: 0.08;
	}
	.hex {
		fill: var(--surface-modal, #15151b);
		stroke: currentColor;
		stroke-opacity: 0.55;
		stroke-width: 1.5;
	}
	.crown {
		fill: currentColor;
		fill-opacity: 0.9;
	}
	.ceo {
		text-anchor: middle;
		font-size: 10px;
		font-weight: 700;
		letter-spacing: 0.22em;
		fill: currentColor;
		fill-opacity: 0.7;
	}
	@media (prefers-reduced-motion: reduce) {
		.pulse,
		.mgr.busy .mdot {
			animation: none;
		}
	}
</style>
