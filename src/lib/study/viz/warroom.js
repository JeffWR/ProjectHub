// The Study war table from the Sci-fi interfaces prototype, on your full course graph.
// Three decks (Stats 120B, CS 171, CS 161), weeks left to right, each final on the right.
// Every topic is a dome of light sized by exam weight; arcs are what each topic is needed for.
// Click a topic: what it rests on lights white, what it unlocks blue, its longest chain orange,
// and its notes open in the panel. Click it again to log a review. The table lies flat, top down.
//
// createWarRoom({ graph, exams, related, week, style, onSelect }):
//   graph: COURSE_GRAPH ({ courses, topics, ideas, links })   links: [from, 'needed_for', to, why]
/* eslint-disable */

export function createWarRoom({
	graph,
	exams = {},
	related = [],
	week = 4,
	style = 'ender',
	onSelect
}) {
	let reduce = false;
	const TAU = Math.PI * 2;
	function rnd(s) {
		return () => (s = (s * 16807) % 2147483647) / 2147483647;
	}
	function view(w, h, ay, ax, S, cx = w / 2, cy = h / 2) {
		const ca = Math.cos(ay),
			sa = Math.sin(ay),
			cb = Math.cos(ax),
			sb = Math.sin(ax);
		return (x, y, z) => {
			const x1 = x * ca - z * sa,
				z1 = x * sa + z * ca,
				y1 = y * cb - z1 * sb,
				z2 = y * sb + z1 * cb,
				f = 1 / (1 + z2 * 0.35);
			return [cx + x1 * S * f, cy + y1 * S * f, -z2, f];
		};
	}
	function line(g, V, a, b) {
		const p = V(...a),
			q = V(...b);
		g.beginPath();
		g.moveTo(p[0], p[1]);
		g.lineTo(q[0], q[1]);
		g.stroke();
	}
	const PAL = {
		ender: ['#ff8a3a', '#5fd0ff', 0],
		ultron: ['#ff4a3a', '#6fd5ff', 0],
		prometheus: ['#59e3a6', '#d9fff0', 0],
		matrix: ['#3dff6e', '#b8ffc8', 0],
		dune: ['#ffb36b', '#ead6ad', 1]
	};
	let pal = PAL[style] ? style : 'ender';
	const C = () => PAL[pal];
	const THIRD = {
			ender: '#c9a6ff',
			ultron: '#ffd166',
			prometheus: '#ffd166',
			matrix: '#ffe27a',
			dune: '#ff8f6b'
		},
		courseCol = (ci) => {
			const [a, b] = C();
			return [a, b, THIRD[pal]][ci % 3];
		};
	const ease = (x) => (x < 0 ? 0 : x > 1 ? 1 : x * x * (3 - 2 * x));
	const clamp = (x, a, b) => (x < a ? a : x > b ? b : x);
	const lerp = (a, b, u) => a + (b - a) * u;
	function hashSeed(str) {
		let s = 7;
		for (const ch of str) s = ((s * 31 + ch.charCodeAt(0)) % 2147483646) + 1;
		return s;
	}
	function txt(g, s, x, y, col, size, bold, align) {
		g.font = (bold ? '600 ' : '') + size + "px 'IBM Plex Sans',system-ui,sans-serif";
		g.fillStyle = col;
		g.textAlign = align || 'start';
		g.fillText(s, x, y);
		g.textAlign = 'start';
	}
	function hexA(c, a) {
		return (
			c +
			Math.round(clamp(a, 0, 1) * 255)
				.toString(16)
				.padStart(2, '0')
		);
	}
	const now = () => performance.now() / 1000;
	const playBtn = () => {};
	const RELATED = related,
		EXAMS = exams;
	// the course graph as the war table reads it: Stats 120B, CS 161, CS 171, topics with week and weight
	const ORDER = ['STATS120B', 'CS161', 'CS171'],
		LETTER = { STATS120B: 'S', CS161: 'G', CS171: 'A' };
	const TREE = ORDER.map((cid) => {
		const c = graph.courses.find((x) => x.id === cid) || { id: cid, name: cid };
		return {
			n: c.name,
			cid,
			k: graph.topics
				.filter((t) => t.id.startsWith(cid + '-T'))
				.map((t) => ({
					n: t.name,
					f: t.full,
					gid: t.id,
					id: 'T' + t.id.split('-T')[1],
					w: t.week,
					x: t.weight,
					q: (t.practice || []).join(' '),
					k: graph.ideas.filter((d) => d.id.startsWith(t.id + '.')).map((d) => ({ n: d.name }))
				}))
		};
	});
	const code = (id) => {
		const [cid, t] = String(id).split('-T');
		return LETTER[cid] && t && !t.includes('.') ? LETTER[cid] + t : null;
	};
	const PRE_EDGES = graph.links
		.filter((l) => l[1] === 'needed_for')
		.map((l) => [code(l[0]), code(l[2])])
		.filter((e) => e[0] && e[1])
		.map((e) => e[0] + '>' + e[1])
		.join(' ');
	const table = {
		id: 'table',
		show: null,
		course: -1,
		sel: null,
		hover: null,
		cam: { z: 1, zc: 0 },
		lastT: null,
		week: 4,
		boost: {},
		fx: [],
		hits: [],
		target: null,
		units() {
			return this.unitsFor(this.course);
		},
		unitsFor(ci) {
			const c = TREE[ci],
				m = c.k.length,
				r = rnd(hashSeed(c.n + 'r')),
				perW = {},
				seen = {};
			c.k.forEach((tp) => {
				const wk = Math.max(1, tp.w ?? 1);
				perW[wk] = (perW[wk] || 0) + 1;
			});
			return c.k.map((tp, j) => {
				const taught = tp.w != null ? Math.max(1, tp.w) : 1 + Math.floor((j / m) * 10),
					lane = (seen[taught] = (seen[taught] ?? -1) + 1),
					nw = perW[taught] || 1,
					wt = tp.x || 2,
					base = 0.45 + r() * 0.45,
					key = c.n + '|' + tp.n,
					bo = this.boost[key] || { w: -1, v: 0 };
				let ready;
				if (this.week < taught) ready = 0;
				else {
					const rv = bo.w >= taught && bo.w <= this.week,
						since = this.week - (rv ? bo.w : taught);
					ready = clamp((rv ? Math.min(1, base + bo.v) : base) * Math.exp(-since * 0.11), 0, 1);
				}
				return { tp, j, taught, lane, nw, wt, ready, key, subs: (tp.k || []).length || 3 };
			});
		},
		topo() {
			if (this.L) return this.L;
			const PRE = PRE_EDGES;
			const CI = { S: 0, G: 1, A: 2 },
				key = (c) => {
					const ci = CI[c[0]],
						tp = TREE[ci].k.find((x) => x.id === 'T' + c.slice(1));
					return tp ? TREE[ci].n + '|' + tp.n : null;
				};
			const UP = {},
				DN = {},
				E = [];
			PRE.split(' ').forEach((e) => {
				const [x, y] = e.split('>').map(key);
				if (!x || !y) return;
				E.push([x, y]);
				(UP[y] ??= []).push(x);
				(DN[x] ??= []).push(y);
			});
			const nameKey = {};
			TREE.forEach((c) => c.k.forEach((tp) => (nameKey[tp.n] = c.n + '|' + tp.n)));
			const REL = RELATED.map(([a, b]) => [nameKey[a], nameKey[b]]).filter(
				(q) => q[0] && q[1] && q[0].split('|')[0] !== q[1].split('|')[0]
			);
			const CW = 0.17,
				RH = 0.105,
				GAP = 0.16,
				X = (w) => (w - 5) * CW,
				P = {},
				D = [];
			let z = 0;
			[0, 2, 1].forEach((ci) => {
				const c = TREE[ci],
					by = {};
				c.k.forEach((tp) => (by[tp.w ?? 0] ??= []).push(tp));
				const n = Math.max(...Object.values(by).map((a) => a.length));
				D.push({ ci, z0: z, z1: z + n * RH });
				for (const wk in by)
					by[wk].forEach((tp, i) => {
						P[c.n + '|' + tp.n] = {
							x: X(+wk),
							z: z + RH * (i + 0.5) + ((n - by[wk].length) * RH) / 2,
							ci,
							tp,
							wk: +wk,
							lab: wrapLab(tp.n)
						};
					});
				z += n * RH + GAP;
			});
			const m = (z - GAP) / 2;
			D.forEach((d) => {
				d.z0 -= m;
				d.z1 -= m;
			});
			for (const k in P) P[k].z -= m;
			function wrapLab(s) {
				if (s.length <= 13) return [s];
				const w = s.split(' ');
				let best = [s],
					d = 99;
				for (let i = 1; i < w.length; i++) {
					const q = [w.slice(0, i).join(' '), w.slice(i).join(' ')],
						l = Math.max(...q.map((x) => x.length));
					if (l < d) {
						d = l;
						best = q;
					}
				}
				return best;
			}
			return (this.L = { UP, DN, E, REL, P, D, X, CW, RH });
		},
		trace(k) {
			const L = this.topo(),
				up = new Set([k]),
				dn = new Set(),
				go = (i, M, S) =>
					(M[i] || []).forEach((j) => {
						if (!S.has(j)) {
							S.add(j);
							go(j, M, S);
						}
					});
			go(k, L.UP, up);
			go(k, L.DN, dn);
			return { up, dn };
		},
		chain(k) {
			const L = this.topo(),
				memo = {},
				f = (i) =>
					(memo[i] ??= (() => {
						let b = [];
						for (const j of L.UP[i] || []) {
							const c = f(j);
							if (c.length > b.length) b = c;
						}
						return [...b, i];
					})());
			return f(k);
		},
		draw(g, w, h, t, dt) {
			const [c1, c2] = C(),
				red = '#ff4a3a',
				L = this.topo(),
				UA = TREE.map((c, ci) => this.unitsFor(ci)),
				UK = {};
			UA.forEach((us) => us.forEach((u) => (UK[u.key] = u)));
			if (table.target !== this.lastT) {
				this.lastT = table.target;
				if (table.target && L.P[table.target]) this.sel = table.target;
			}
			const dk = this.course >= 0 ? L.D.find((d) => d.ci === this.course) : null,
				tz = dk ? 1.55 : 1,
				tc = dk ? (dk.z0 + dk.z1) / 2 : 0,
				k = 1 - Math.exp(-dt * 3);
			this.cam.z = Math.exp(lerp(Math.log(this.cam.z), Math.log(tz), k));
			this.cam.zc = lerp(this.cam.zc, tc, k);
			const pitch = Math.PI / 2,
				yaw = 0;
			if (this.fitK !== w + 'x' + h) {
				const V0 = view(w, h, 0, pitch, 1, 0, 0);
				let x0 = 1e9,
					x1 = -1e9,
					y0 = 1e9,
					y1 = -1e9;
				L.D.forEach((d) =>
					[
						[L.X(0) - L.CW * 0.8, d.z0 - 0.06],
						[L.X(10) + L.CW * 0.7 + 0.46, d.z0],
						[L.X(10) + L.CW * 0.7 + 0.46, d.z1],
						[L.X(0) - L.CW * 0.8, d.z1]
					].forEach(([x, z]) => {
						const p = V0(x, 0, z);
						x0 = Math.min(x0, p[0]);
						x1 = Math.max(x1, p[0]);
						y0 = Math.min(y0, p[1]);
						y1 = Math.max(y1, p[1]);
					})
				);
				const top = h > 420 ? 118 : 30;
				this.fit = {
					S: Math.min((w - 20) / (x1 - x0), (h - top - 12) / (y1 - y0)),
					mx: (x0 + x1) / 2,
					my: (y0 + y1) / 2,
					top
				};
				this.fitK = w + 'x' + h;
			}
			const S = this.fit.S * this.cam.z,
				V = view(
					w,
					h,
					yaw,
					pitch,
					S,
					w / 2 - this.fit.mx * S,
					(this.fit.top + h - 12) / 2 - this.fit.my * S
				),
				Q = (x, y, z) => V(x, y, z - this.cam.zc);
			const colC = courseCol,
				f = this.hover || this.sel,
				tr = f ? this.trace(f) : null,
				lit = (kk) => (!tr || tr.up.has(kk) || tr.dn.has(kk) ? 1 : 0.2);
			this.hits = [];
			// decks, week columns, exam fortresses
			L.D.forEach((d) => {
				const x0 = L.X(0) - L.CW * 0.7,
					x1 = L.X(10) + L.CW * 0.7,
					col = colC(d.ci),
					q = [
						[x0, 0, d.z0],
						[x1, 0, d.z0],
						[x1, 0, d.z1],
						[x0, 0, d.z1]
					].map((p) => Q(...p));
				g.fillStyle = hexA(col, 0.035);
				g.beginPath();
				q.forEach((p, i) => (i ? g.lineTo(p[0], p[1]) : g.moveTo(p[0], p[1])));
				g.closePath();
				g.fill();
				g.strokeStyle = hexA(col, 0.3);
				g.lineWidth = 1;
				g.stroke();
				for (let i = 0; i <= 11; i++) {
					const x = L.X(i) - L.CW / 2,
						A = Q(x, 0, d.z0),
						B = Q(x, 0, d.z1);
					g.strokeStyle = hexA(c2, 0.09);
					g.beginPath();
					g.moveTo(A[0], A[1]);
					g.lineTo(B[0], B[1]);
					g.stroke();
				}
				const lp = Q(x0, 0, d.z0);
				txt(g, TREE[d.ci].n.toUpperCase(), lp[0], lp[1] - 6, col, 13, true);
				const fp = Q(x1 + 0.1, 0, (d.z0 + d.z1) / 2);
				for (let j = 0; j < 3; j++) {
					g.strokeStyle = hexA(red, 0.6 * (1 - j * 0.22));
					g.lineWidth = 1.5;
					g.beginPath();
					g.ellipse(
						fp[0],
						fp[1],
						12 + j * 8 + Math.sin(t * 2 + j) * 1.5,
						(12 + j * 8) * 0.5,
						0,
						Math.PI * 0.5,
						Math.PI * 1.5
					);
					g.stroke();
				}
				const ex = (EXAMS[TREE[d.ci].n] || {}).label || '';
				txt(g, 'EXAM', fp[0] + 6, fp[1] - 2, red, 11, true);
				txt(g, ex.replace('Final · ', ''), fp[0] + 6, fp[1] + 12, hexA('#ffffff', 0.7), 10);
			});
			const d0 = L.D[0];
			for (let i = 0; i <= 10; i++) {
				const p = Q(L.X(i), 0, d0.z0 - 0.05);
				txt(
					g,
					i ? 'W' + i : 'BEFORE',
					p[0],
					p[1],
					i === this.week ? c1 : hexA('#ffffff', 0.4),
					10,
					i === this.week,
					'center'
				);
			}
			{
				const x = L.X(this.week),
					A = Q(x - L.CW / 2, 0, L.D[0].z0),
					B = Q(x + L.CW / 2, 0, L.D[0].z0),
					C2 = Q(x + L.CW / 2, 0, L.D[L.D.length - 1].z1),
					D2 = Q(x - L.CW / 2, 0, L.D[L.D.length - 1].z1);
				g.fillStyle = hexA(c1, 0.06);
				g.beginPath();
				g.moveTo(A[0], A[1]);
				g.lineTo(B[0], B[1]);
				g.lineTo(C2[0], C2[1]);
				g.lineTo(D2[0], D2[1]);
				g.closePath();
				g.fill();
			}
			// prerequisite arcs
			const arc = (ka, kb) => {
					const p = L.P[ka],
						q = L.P[kb],
						hgt = -(0.05 + Math.hypot(q.x - p.x, q.z - p.z) * 0.14),
						pts = [];
					for (let i = 0; i <= 14; i++) {
						const u = i / 14;
						pts.push(Q(lerp(p.x, q.x, u), hgt * 4 * u * (1 - u) - 0.03, lerp(p.z, q.z, u)));
					}
					return pts;
				},
				line = (pts, col, al, wd, dash) => {
					g.strokeStyle = hexA(col, al);
					g.lineWidth = wd;
					if (dash) g.setLineDash(dash);
					g.beginPath();
					pts.forEach((p, i) => (i ? g.lineTo(p[0], p[1]) : g.moveTo(p[0], p[1])));
					g.stroke();
					if (dash) g.setLineDash([]);
				},
				spark = (pts, u, col, al) => {
					const i = Math.min(pts.length - 2, Math.floor(u * (pts.length - 1))),
						fr = u * (pts.length - 1) - i,
						x = lerp(pts[i][0], pts[i + 1][0], fr),
						y = lerp(pts[i][1], pts[i + 1][1], fr);
					g.fillStyle = hexA(col, al);
					g.beginPath();
					g.arc(x, y, 2.2, 0, TAU);
					g.fill();
				};
			L.E.forEach(([a, b], i) => {
				const on = tr && tr.up.has(a) && tr.up.has(b),
					dn = tr && !on && (a === f || tr.dn.has(a)) && tr.dn.has(b),
					al = tr ? (on ? 0.85 : dn ? 0.6 : 0.035) : 0.14,
					pts = arc(a, b);
				line(pts, on ? '#f2f6f8' : dn ? c2 : colC(L.P[a].ci), al, on || dn ? 1.8 : 1);
				if (!reduce && (on || dn || (!tr && i % 3 === 0)))
					spark(pts, ((t * 0.25 + i * 0.37) % 1.3) / 1.3, '#ffffff', on || dn ? 0.9 : 0.45);
			});
			L.REL.forEach(([a, b], i) => {
				if (!f || (a !== f && b !== f)) return;
				const pts = arc(a, b);
				line(pts, c2, 0.7, 1.1, [4, 4]);
				if (!reduce) spark(pts, (t * 0.18 + i * 0.3) % 1, c2, 0.9);
			});
			if (this.sel) {
				const ch = this.chain(this.sel);
				if (ch.length > 1) {
					const P2 = [];
					for (let i = 1; i < ch.length; i++) P2.push(...arc(ch[i - 1], ch[i]));
					line(P2, c1, 0.9, 2.6);
					if (!reduce) spark(P2, (t * 0.12) % 1, '#ffffff', 1);
				}
			}
			// suggested attacks: weakest taught topics, weighed by exam weight
			const sugg = Object.values(UK)
				.filter((u) => u.ready > 0)
				.sort((x, y) => x.ready - 0.08 * (x.wt - 2) - (y.ready - 0.08 * (y.wt - 2)))
				.slice(0, 3);
			// topics as domes of light
			const placed = [],
				labs = [];
			Object.entries(L.P).forEach(([kk, p]) => {
				const u = UK[kk];
				if (!u) return;
				const al = lit(kk),
					col = colC(p.ci),
					taught = u.ready > 0 || u.taught <= this.week,
					on = kk === this.sel || kk === this.hover,
					n = 14 + Math.round(u.wt * 8),
					rx = 0.055,
					rz = 0.034,
					top = Q(p.x, -(0.02 + u.wt * 0.012), p.z),
					base = Q(p.x, 0, p.z);
				if (on || (f && tr.up.has(kk))) {
					g.strokeStyle = hexA(on ? '#f2f6f8' : col, 0.6 * al);
					g.lineWidth = 1;
					g.beginPath();
					g.ellipse(base[0], base[1], rx * S * 1.05, rz * S * 0.6, 0, 0, TAU);
					g.stroke();
				}
				for (let i = 0; i < n; i++) {
					const r = Math.sqrt((i + 0.5) / n),
						b = i * 2.39996 + t * 0.12,
						P3 = Q(
							p.x + Math.cos(b) * r * rx,
							-(1 - r * r) * (0.02 + u.wt * 0.012),
							p.z + Math.sin(b) * r * rz
						),
						tw = 0.5 + 0.5 * Math.sin(t * 2 + i * 0.7 + p.x * 9);
					if (taught) {
						g.fillStyle = hexA(
							on ? '#f2f6f8' : u.ready < 0.4 ? red : col,
							al * (0.3 + 0.6 * u.ready) * (0.65 + 0.35 * tw)
						);
						g.fillRect(P3[0] - 1.3, P3[1] - 1.3, 2.6, 2.6);
					} else if (i % 2 === 0) {
						g.strokeStyle = hexA(col, al * 0.45);
						g.lineWidth = 0.8;
						g.strokeRect(P3[0] - 1.2, P3[1] - 1.2, 2.4, 2.4);
					}
				}
				if (taught && u.ready < 0.4 && !tr) {
					g.strokeStyle = hexA(red, 0.35 + 0.35 * Math.sin(t * 4 + p.x * 7));
					g.lineWidth = 1;
					g.beginPath();
					g.ellipse(base[0], base[1], rx * S * 1.25, rz * S * 0.75, 0, 0, TAU);
					g.stroke();
				}
				const si = sugg.findIndex((q) => q.key === kk);
				if (si >= 0 && kk !== table.target) {
					const bb = rx * S * 1.15;
					g.strokeStyle = hexA(red, 0.75 * al);
					g.setLineDash([2, 3]);
					g.strokeRect(top[0] - bb, top[1] - bb * 0.55, bb * 2, bb * 1.1);
					g.setLineDash([]);
					txt(g, String(si + 1), top[0] + bb + 3, top[1] - bb * 0.55 + 8, red, 11, true);
				}
				if (kk === table.target) {
					const bb = rx * S * 1.2 + 2 * Math.sin(t * 4);
					g.strokeStyle = c1;
					g.lineWidth = 2;
					[
						[-1, -1],
						[1, -1],
						[1, 1],
						[-1, 1]
					].forEach(([a2, b2]) => {
						g.beginPath();
						g.moveTo(top[0] + a2 * bb, top[1] + b2 * bb * 0.55 - b2 * 6);
						g.lineTo(top[0] + a2 * bb, top[1] + b2 * bb * 0.55);
						g.lineTo(top[0] + a2 * bb - a2 * 6, top[1] + b2 * bb * 0.55);
						g.stroke();
					});
					txt(g, 'TARGET', top[0], top[1] - bb * 0.55 - 6, c1, 10, true, 'center');
				}
				labs.push({ kk, p, al, on, y: base[1] + rz * S * 0.6 + 11, x: base[0] });
				this.hits.push({ x: base[0], y: base[1] - 4, kk, u });
			});
			labs
				.sort(
					(a, b) => (b.on ? 2 : 0) + (b.al > 0.5 ? 1 : 0) - ((a.on ? 2 : 0) + (a.al > 0.5 ? 1 : 0))
				)
				.forEach((L2) => {
					const lines = L2.p.lab,
						fs = Math.round(clamp(10 * Math.sqrt(this.cam.z), 10, 13));
					g.font = fs + 'px sans-serif';
					const bw = Math.max(...lines.map((l) => g.measureText(l).width)),
						box = [L2.x - bw / 2 - 2, L2.y - fs, bw + 4, lines.length * (fs + 1) + 3];
					if (
						!L2.on &&
						placed.some(
							(q) =>
								box[0] < q[0] + q[2] &&
								box[0] + box[2] > q[0] &&
								box[1] < q[1] + q[3] &&
								box[1] + box[3] > q[1]
						)
					)
						return;
					placed.push(box);
					g.globalAlpha = L2.on ? 1 : Math.max(0.3, L2.al) * 0.85;
					lines.forEach((l, i) =>
						txt(g, l, L2.x, L2.y + i * (fs + 1), L2.on ? '#f2f6f8' : '#dfe7ec', fs, L2.on, 'center')
					);
					g.globalAlpha = 1;
				});
			// review flashes
			this.fx = this.fx.filter((q) => performance.now() / 1000 - q.s < 1.6);
			this.fx.forEach((q) => {
				const u = (performance.now() / 1000 - q.s) / 1.6;
				g.strokeStyle = hexA(c2, 1 - u);
				g.lineWidth = 2;
				g.beginPath();
				g.ellipse(q.x, q.y, 10 + u * 50, (10 + u * 50) * 0.5, 0, 0, TAU);
				g.stroke();
				txt(g, q.txt, q.x, q.y - 24 - u * 24, hexA('#ffffff', 1 - u), 12, true, 'center');
			});
			// HUD: suggested attacks, and a card for the topic in focus
			g.fillStyle = 'rgba(5,8,11,.72)';
			g.fillRect(6, 8, 300, 24 + sugg.length * 30);
			txt(g, 'SUGGESTED ATTACKS · WEEK ' + this.week, 14, 24, hexA('#ffffff', 0.6), 10, true);
			sugg.forEach((u, i) => {
				const bo = this.boost[u.key],
					why =
						(bo && bo.w >= u.taught
							? 'reviewed W' + bo.w + ', fading'
							: 'taught W' + u.taught + ', never reviewed') + (u.wt >= 3 ? ' · big on exams' : '');
				txt(
					g,
					i + 1 + '  ' + u.tp.n + '  ' + Math.round(u.ready * 100) + '%',
					14,
					42 + i * 30,
					u.ready < 0.4 ? red : '#e6eef3',
					11,
					false
				);
				txt(g, '   ' + why, 14, 55 + i * 30, hexA('#ffffff', 0.45), 10, false);
			});
			if (f && L.P[f]) {
				const u = UK[f],
					p = L.P[f],
					up = (L.UP[f] || []).length,
					dn = (L.DN[f] || []).length,
					cw = Math.min(380, w - 24),
					lines = [
						TREE[p.ci].n +
							' · ' +
							(p.wk ? 'week ' + p.wk : 'review before week 1') +
							' · exam weight ' +
							u.wt +
							' of 3',
						'Builds on ' +
							up +
							' topic' +
							(up === 1 ? '' : 's') +
							', leads to ' +
							dn +
							' · ' +
							(u.ready === 0 ? 'not taught yet' : Math.round(u.ready * 100) + '% ready'),
						f === this.sel
							? 'White: everything it rests on. Blue: what it unlocks. Click again to review.'
							: 'Click to light up its whole chain.'
					];
				const bh = 26 + lines.length * 16,
					by = h - bh - 10;
				g.fillStyle = 'rgba(6,10,14,.9)';
				g.fillRect(12, by, cw, bh);
				g.strokeStyle = hexA(c1, 0.6);
				g.lineWidth = 1;
				g.strokeRect(12, by, cw, bh);
				txt(g, p.tp.f || p.tp.n, 22, by + 19, '#ffffff', 13, true);
				lines.forEach((l, i) =>
					txt(g, l, 22, by + 36 + i * 16, i === 2 ? hexA(c2, 0.85) : hexA('#ffffff', 0.75), 11)
				);
			}
			this.play = null;
			if (this.sel && L.P[this.sel] && f === this.sel) {
				const p = L.P[f],
					id = null;
				if (id) {
					const x = 74,
						y = h - 26 - 3 * 16 - 10 - 20;
					this.play = { x, y, id };
					playBtn(g, x, y, this.playHover);
				}
			}
		},
		onPlay(x, y) {
			const b = this.play;
			return b && Math.abs(x - b.x) < 66 && Math.abs(y - b.y) < 20;
		},
		move(x, y) {
			this.playHover = this.onPlay(x, y);
			if (this.playHover) {
				this.hover = null;
				return;
			}
			let best = null,
				bd = 24 * 24;
			for (const hh of this.hits) {
				const d = (hh.x - x) ** 2 + (hh.y - y) ** 2;
				if (d < bd) {
					bd = d;
					best = hh.kk;
				}
			}
			this.hover = best;
		},
		click(x, y) {
			if (this.onPlay(x, y)) {
				this.show.show(this.play.id, x, y);
				this.play = null;
				return;
			}
			let best = null,
				bd = 26 * 26;
			for (const hh of this.hits) {
				const d = (hh.x - x) ** 2 + (hh.y - y) ** 2;
				if (d < bd) {
					bd = d;
					best = hh;
				}
			}
			if (!best) {
				this.sel = null;
				return;
			}
			if (this.sel !== best.kk) {
				this.sel = best.kk;
				this.target = best.kk;
				this.lastT = best.kk;
				return;
			}
			if (best.u.ready === 0) return;
			const b = this.boost[best.kk] || { w: -1, v: 0 },
				before = best.u.ready;
			this.boost[best.kk] = { w: this.week, v: Math.min(0.55, b.v + 0.25) };
			const ci = TREE.findIndex((c) => c.n === best.kk.split('|')[0]),
				after = this.unitsFor(ci).find((u) => u.key === best.kk).ready;
			this.fx.push({
				x: best.x,
				y: best.y,
				s: performance.now() / 1000,
				txt: 'Reviewed · ' + Math.round(before * 100) + '% → ' + Math.round(after * 100) + '%'
			});
		},
		back() {
			this.sel = null;
		}
	};

	// the Study page's side: selection, course filter, style and the canvas loop
	const gidOf = {};
	TREE.forEach((c) => c.k.forEach((tp) => (gidOf[c.n + '|' + tp.n] = tp.gid)));
	const keyOfGid = {};
	for (const k in gidOf) keyOfGid[gidOf[k]] = k;
	const draw0 = table.draw.bind(table),
		click0 = table.click.bind(table);
	table.draw = (g, w, h, t, dt, rd) => {
		reduce = !!rd;
		draw0(g, w, h, t, dt);
	};
	table.click = (x, y) => {
		const was = table.sel;
		click0(x, y);
		if (table.sel && table.sel !== was) onSelect?.(gidOf[table.sel] || null);
	};
	table.selectGraphId = (gid) => {
		const k = keyOfGid[gid];
		if (k && k !== table.sel) table.sel = k;
	};
	table.showCourseIndex = (ci) => {
		table.course = ci;
	};
	table.setStyle = (id) => {
		if (PAL[id]) pal = id;
	};
	table.gidOf = gidOf;
	return table;
}
