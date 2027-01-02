// The Knowledge swarm from the Sci-fi interfaces prototype, running on your Study tree.
// Courses are star systems you fly into; the battle layer marks weak topics as enemy
// positions; your command ship parks on the outer edge and attacks a topic for a 25-minute
// focus session, then its interceptors fly home for a 5-minute rest. Styles recolour the
// whole view. Board the ship to see the command view across the four corners of the screen.
//
// createCommandSwarm({ tree, mats, related, exams, week, onSelect, onChange }):
//   tree: [{ n: course, id, k: [{ n: topic, id, w?: week, x?: examWeight, k: [{ n: subtopic, id }] }] }]
//   mats: { "Course|Subtopic": [[kind, label, text]] }   study material dots around a subtopic
//   related: [[topicTitle, topicTitle]]   links between courses that light up together
//   exams: { [course]: { label } }
//   anim: the animation library's swarm adapter, or null. A topic's or subtopic's animations
//     (a: [{ id, n }]) become bodies you fly into, and play there
/* eslint-disable */

export const STYLES = [
	{ id: 'ender', label: 'Ender' },
	{ id: 'ultron', label: 'Ultron' },
	{ id: 'prometheus', label: 'Prometheus' },
	{ id: 'matrix', label: 'Matrix' },
	{ id: 'dune', label: 'Dune' }
];

export function createCommandSwarm({
	tree,
	mats = {},
	related = [],
	exams = {},
	anim = null,
	week = 4,
	onSelect,
	onChange
}) {
	const TREE = tree,
		MATS = mats,
		RELATED = related,
		EXAMS = exams;
	let reduce = false;
	const TAU = Math.PI * 2;
	function rnd(s) {
		return () => (s = (s * 16807) % 2147483647) / 2147483647;
	}
	const PAL = {
		ender: ['#ff8a3a', '#5fd0ff', 0],
		ultron: ['#ff4a3a', '#6fd5ff', 0],
		prometheus: ['#59e3a6', '#d9fff0', 0],
		matrix: ['#3dff6e', '#b8ffc8', 0],
		dune: ['#ffb36b', '#ead6ad', 1]
	};
	let pal = 'ender';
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
	// Dune style: a steady warm grade with a soft vignette and fixed fine grain; nothing moves
	function grain(g, w, h) {
		if (!C()[2]) return;
		g.save();
		g.globalCompositeOperation = 'soft-light';
		g.fillStyle = 'rgba(255,176,96,.22)';
		g.fillRect(0, 0, w, h);
		g.globalCompositeOperation = 'source-over';
		const v = g.createRadialGradient(
			w / 2,
			h * 0.48,
			Math.min(w, h) * 0.28,
			w / 2,
			h / 2,
			Math.max(w, h) * 0.75
		);
		v.addColorStop(0, 'rgba(30,14,2,0)');
		v.addColorStop(1, 'rgba(30,14,2,.42)');
		g.fillStyle = v;
		g.fillRect(0, 0, w, h);
		const r = rnd(77);
		for (let k = 0; k < 420; k++) {
			g.fillStyle = 'rgba(255,226,186,' + (r() * 0.06).toFixed(3) + ')';
			g.fillRect(r() * w, r() * h, 1.2, 1.2);
		}
		g.restore();
	}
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

	const KIND = ['COURSE', 'TOPIC', 'SUBTOPIC', 'STUDY MATERIAL'];
	function wrap(g, s, x, y, maxW, lh, col, size, maxLines) {
		g.font = size + "px 'IBM Plex Sans',system-ui,sans-serif";
		g.fillStyle = col;
		const words = s.split(' ');
		let line = '',
			n = 0;
		for (const wd of words) {
			const tst = line ? line + ' ' + wd : wd;
			if (g.measureText(tst).width > maxW && line) {
				g.fillText(line, x, y + n * lh);
				n++;
				line = wd;
				if (n >= maxLines - 1) {
					const rest = words.slice(words.indexOf(wd)).join(' ');
					let l2 = rest;
					while (g.measureText(l2 + '…').width > maxW && l2.length > 3) l2 = l2.slice(0, -1);
					g.fillText(l2 + (l2 === rest ? '' : '…'), x, y + n * lh);
					return n + 1;
				}
			} else line = tst;
		}
		if (line) {
			g.fillText(line, x, y + n * lh);
			n++;
		}
		return n;
	}
	// a short tour for idle moments: each course, one of its topics, back out
	function tourOf(T) {
		const out = [];
		T.forEach((c) => {
			const tp = c.k[Math.floor(c.k.length / 2)];
			out.push([c.n]);
			if (tp) {
				out.push([c.n, tp.n]);
				if (tp.k && tp.k[0]) out.push([c.n, tp.n, tp.k[0].n]);
				out.push([c.n, tp.n]);
			}
			out.push([c.n], []);
		});
		return out;
	}
	// readiness per topic, as the war table models it: taught in its week, then fading until reviewed
	const table = {
		week,
		boost: {},
		target: null,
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
		}
	};

	const swarm = {
		id: 'swarm',
		nodes: [],
		cam: { t: [0, 0, 0], ld: Math.log(5.2), yaw: 0.5, pitch: 0.42 },
		focus: null,
		tD: 5.2,
		battle: true,
		fx: [],
		showPanel: false,
		hits: [],
		tour: 0,
		lastAct: -99,
		prevT: [0, 0, 0],
		prevLd: Math.log(5.2),
		speed: 0,
		init() {
			const N = this.nodes,
				root = {
					n: 'Your studies',
					depth: -1,
					kids: [],
					base: [0, 0, 0],
					r: 3,
					parent: null,
					idx: 0
				};
			this.root = root;
			this.focus = root;
			const mk = (n, parent, depth, base, r, np, pr, idx, extra) => {
				const o = { n, parent, depth, kids: [], base, r, idx, pts: [], ...(extra || {}) };
				const rr = rnd(hashSeed(n + depth + idx + (parent ? parent.n : '')));
				for (let k = 0; k < np; k++) {
					const u = rr() * TAU,
						v = Math.acos(2 * rr() - 1),
						d = Math.cbrt(rr()) * pr;
					o.pts.push([
						Math.sin(v) * Math.cos(u) * d,
						Math.cos(v) * d * 0.8,
						Math.sin(v) * Math.sin(u) * d
					]);
				}
				parent.kids.push(o);
				N.push(o);
				return o;
			};
			TREE.forEach((c, i) => {
				const a = -Math.PI / 2 + (i * TAU) / TREE.length,
					co = mk(
						c.n,
						root,
						0,
						[Math.cos(a) * 1.35, (i - (TREE.length - 1) / 2) * 0.12, Math.sin(a) * 1.35],
						0.55,
						150,
						0.3,
						i,
						{ key: c.id }
					);
				const m = c.k.length;
				c.k.forEach((tp, j) => {
					const f = m > 1 ? j / (m - 1) : 0,
						ang = a + Math.PI * 0.35 + f * TAU * 0.9,
						rad = 0.45 + 0.55 * f,
						to = mk(
							tp.n,
							co,
							1,
							[Math.cos(ang) * rad, -0.4 + 0.8 * f, Math.sin(ang) * rad],
							0.09,
							28,
							0.03,
							j,
							{ or: 0.03, key: tp.id }
						);
					const s = [...(tp.a || []).map((x) => ({ n: x.n, k: [], anim: x.id })), ...(tp.k || [])];
					s.forEach((sb, q) => {
						const b = (q / s.length) * TAU,
							so = mk(
								sb.n,
								to,
								2,
								[Math.cos(b) * 0.045, Math.sin(b * 2) * 0.008, Math.sin(b) * 0.045],
								0.02,
								6,
								0.004,
								q,
								{ course: c.n, or: 0.009, key: sb.id }
							);
						const mt = [
							...(sb.a || []).map((x) => ['anim', 'Animation', x.n, x.id]),
							...((!sb.anim && MATS[c.n + '|' + sb.n]) || [])
						];
						so.mats = mt;
						so.anim = sb.anim;
						mt.forEach((mm, z) => {
							const e = (z / mt.length) * TAU;
							mk(
								mm[1],
								so,
								3,
								[Math.cos(e) * 0.013, Math.sin(e * 3) * 0.002, Math.sin(e) * 0.013],
								0.005,
								3,
								0.001,
								z,
								{ mat: mm }
							);
						});
					});
				});
			});
			const byName = (n) => N.find((x) => x.n === n && x.depth < 2);
			this.links = RELATED.map(([a, b]) => [byName(a), byName(b)]).filter((p) => p[0] && p[1]);
			this.ship = {
				n: 'Mothership',
				depth: -2,
				kids: [],
				parent: root,
				idx: 0,
				r: 0.05,
				pts: [],
				ship: true,
				ang: (Math.PI * 7) / 6,
				rad: 2.6,
				yy: -0.3
			};
			this.drones = [];
			this.session = null;
			this.tourSteps = tourOf(TREE);
		},
		find(path) {
			let n = this.root;
			for (const p of path) {
				n = n.kids.find((k) => k.n === p) || n;
			}
			return n;
		},
		dist(n) {
			return { '-2': 0.2, '-1': 5.2, 0: 2, 1: 0.15, 2: 0.04, 3: 0.018 }[n.depth];
		},
		setFocus(n, manual) {
			const was = this.focus;
			if (n && n.ship && was !== n) {
				this.alignUntil = now() + 1.8;
				this.alignYaw = Math.atan2(-Math.cos(n.ang), -Math.sin(n.ang)) + 0.5;
				this.alignPitch = 0.2;
			} else if (was && was.ship && n !== was) {
				this.alignUntil = now() + 1.8;
				this.alignYaw = null;
				this.alignPitch = 0.42;
			}
			this.focus = n;
			if (n && n.depth >= 1) {
				let k = n;
				while (k.depth > 1) k = k.parent;
				this.lockT = k;
			}
			this.tD = this.dist(n);
			if (manual) this.lastAct = now();
		},
		step(dir) {
			const f = this.focus;
			this.lastAct = now();
			if (!f.parent) {
				this.setFocus(this.root.kids[dir > 0 ? 0 : this.root.kids.length - 1], true);
				return;
			}
			const sib = f.parent.kids,
				j = (f.idx + dir + sib.length) % sib.length;
			this.setFocus(sib[j], true);
		},
		camPos() {
			const c = this.cam,
				d = Math.exp(c.ld),
				cp = Math.cos(c.pitch);
			return [
				c.t[0] - d * cp * Math.sin(c.yaw),
				c.t[1] - d * Math.sin(c.pitch),
				c.t[2] - d * cp * Math.cos(c.yaw)
			];
		},
		openOf(n, cp) {
			const kd = Math.hypot(n.w[0] - cp[0], n.w[1] - cp[1], n.w[2] - cp[2]),
				R0 = n.or || n.r;
			if (n.depth < 0) return 1;
			if (n.depth === 0) return ease((n.r * 9 - kd) / (n.r * 5));
			let o = ease((R0 * 10 - kd) / (R0 * 5.5));
			const f = this.focus;
			if (f && f.depth >= n.depth) {
				let k = f;
				while (k && k.depth > n.depth) k = k.parent;
				if (k !== n) o *= 0.2;
			}
			return o;
		},
		layout() {
			const sh = this.ship;
			if (sh)
				sh.w = [
					Math.cos(sh.ang) * sh.rad,
					sh.yy + Math.sin(now() * 0.6) * 0.006,
					Math.sin(sh.ang) * sh.rad
				];
			const cp = this.camPos(),
				walk = (n) => {
					n.open = this.openOf(n, cp);
					const s = n.depth < 0 ? 1 : 0.22 + 0.78 * n.open;
					n.kids.forEach((k) => {
						k.w = [n.w[0] + k.base[0] * s, n.w[1] + k.base[1] * s, n.w[2] + k.base[2] * s];
						walk(k);
					});
				};
			this.root.w = [0, 0, 0];
			walk(this.root);
		},
		proj(w, h, cx) {
			const c = this.cam,
				d = Math.exp(c.ld),
				cy = Math.cos(c.yaw),
				sy = Math.sin(c.yaw),
				cpp = Math.cos(c.pitch),
				sp = Math.sin(c.pitch),
				F = Math.min(w, h) * 1.1,
				cyy = h / 2;
			return (p) => {
				const x = p[0] - c.t[0],
					y = p[1] - c.t[1],
					z = p[2] - c.t[2],
					x1 = x * cy - z * sy,
					z1 = x * sy + z * cy,
					y1 = y * cpp - z1 * sp,
					z2 = y * sp + z1 * cpp,
					zc = z2 + d;
				if (zc < 0.008) return null;
				return [cx + (F * x1) / zc, cyy + (F * y1) / zc, F / zc, zc];
			};
		},
		colOf(n, c1, c2) {
			let k = n;
			while (k.depth > 0) k = k.parent;
			return n.depth === 3 ? '#ffffff' : n.depth === 2 ? c2 : k.idx % 2 ? c2 : c1;
		},
		draw(g, w, h, t, dt) {
			if (!this.t0) this.t0 = t;
			const [c1, c2] = C(),
				cam = this.cam,
				panel = this.showPanel && w >= 560 && this.focus !== this.ship,
				pw = panel ? Math.min(260, w * 0.3) : 0,
				cx = (w - pw) / 2;
			if (now() - this.lastAct > 12 && !reduce && this.focus !== this.ship) {
				if (now() - this.tour > 3.6) {
					this.tour = now();
					this.tourI = ((this.tourI ?? -1) + 1) % this.tourSteps.length;
					this.setFocus(this.find(this.tourSteps[this.tourI]), false);
				}
			}
			const k = 1 - Math.exp(-dt * 1.8);
			this.dtLast = dt;
			this.layout();
			const ft = this.focus.w || [0, 0, 0];
			for (let i = 0; i < 3; i++) cam.t[i] = lerp(cam.t[i], ft[i], k);
			cam.ld = lerp(cam.ld, Math.log(this.tD), k * 0.9);
			if (this.dragOn) this.alignUntil = 0;
			if (now() < (this.alignUntil || 0)) {
				if (this.alignYaw != null) {
					let dy = this.alignYaw - cam.yaw;
					while (dy > Math.PI) dy -= TAU;
					while (dy < -Math.PI) dy += TAU;
					cam.yaw += dy * k * 1.4;
				}
				cam.pitch = lerp(cam.pitch, this.alignPitch, k * 1.4);
			}
			if (this.focus !== this.ship && !this.dragOn) cam.yaw += dt * 0.04;
			this.layout();
			const d = Math.exp(cam.ld),
				mv =
					Math.hypot(...cam.t.map((v, i) => v - this.prevT[i])) / d +
					Math.abs(cam.ld - this.prevLd);
			this.prevT = cam.t.slice();
			this.prevLd = cam.ld;
			this.speed = lerp(this.speed, dt > 0 ? mv / dt : 0, 0.2);
			const P = this.proj(w, h, cx),
				zoomDir = Math.sign(this.prevLd - Math.log(this.tD)) || 1;
			this.hits = [];
			// keep node labels out of the bridge's corners
			this._placed = [
				[8, 24, 350, 310],
				[w - pw - 240, 24, 240, 340],
				[8, h - 120, 320, 120],
				[w - pw - 360, h - 130, 360, 130]
			];
			const streak = clamp(this.speed * 0.06, 0, 0.25);
			const fade = (p) => clamp(1.5 - p[3] / (d * 3), 0.12, 1);
			const sr = rnd(5);
			for (let i = 0; i < 260; i++) {
				const q = [(sr() - 0.5) * 30, (sr() - 0.5) * 14, (sr() - 0.5) * 30],
					p = P(q);
				if (!p) continue;
				const a = 0.25 * clamp(p[2] / 200, 0, 1) + 0.05;
				g.strokeStyle = hexA(c2, a);
				g.fillStyle = hexA(c2, a);
				if (streak > 0.01) {
					g.lineWidth = 1;
					g.beginPath();
					g.moveTo(p[0], p[1]);
					g.lineTo(p[0] - (p[0] - cx) * streak, p[1] - (p[1] - h / 2) * streak);
					g.stroke();
				} else g.fillRect(p[0], p[1], 1.2, 1.2);
			}
			g.lineWidth = 1;
			const gs = Math.max(0.01, d * 0.25),
				gy = ft[1] + d * 0.35;
			for (let i = -8; i <= 8; i++) {
				const a1 = P([ft[0] + i * gs, gy, ft[2] - 8 * gs]),
					b1 = P([ft[0] + i * gs, gy, ft[2] + 8 * gs]),
					a2 = P([ft[0] - 8 * gs, gy, ft[2] + i * gs]),
					b2 = P([ft[0] + 8 * gs, gy, ft[2] + i * gs]);
				g.strokeStyle = hexA(c2, 0.07);
				if (a1 && b1) {
					g.beginPath();
					g.moveTo(a1[0], a1[1]);
					g.lineTo(b1[0], b1[1]);
					g.stroke();
				}
				if (a2 && b2) {
					g.beginPath();
					g.moveTo(a2[0], a2[1]);
					g.lineTo(b2[0], b2[1]);
					g.stroke();
				}
			}
			const seg = (a, b, col, al, wd) => {
				const p = P(a),
					q = P(b);
				if (!p || !q) return;
				g.strokeStyle = hexA(col, al * Math.min(fade(p), fade(q)));
				g.lineWidth = wd || 1;
				g.beginPath();
				g.moveTo(p[0], p[1]);
				g.lineTo(q[0], q[1]);
				g.stroke();
			};
			const ov = clamp((d - 0.8) / 2, 0.3, 1);
			// bridges: streams of particles flowing between the star systems
			const sys = this.root.kids;
			for (let i = 0; i < sys.length; i++)
				for (let j = i + 1; j < sys.length; j++) {
					const A = sys[i].w,
						B = sys[j].w,
						mid = [((A[0] + B[0]) / 2) * 0.4, (A[1] + B[1]) / 2 + 0.15, ((A[2] + B[2]) / 2) * 0.4],
						br = rnd(i * 7 + j);
					for (let k = 0; k < 46; k++) {
						const u = (br() + t * 0.04 * (k % 2 ? 1 : -1) + 1) % 1,
							jit = [(br() - 0.5) * 0.12, (br() - 0.5) * 0.08, (br() - 0.5) * 0.12],
							q = [0, 1, 2].map(
								(m) =>
									(1 - u) ** 2 * A[m] +
									2 * (1 - u) * u * mid[m] +
									u * u * B[m] +
									jit[m] * Math.sin(u * Math.PI)
							),
							pp = P(q);
						if (!pp) continue;
						g.fillStyle = hexA(k % 3 ? c2 : c1, 0.18 + 0.25 * ov);
						g.fillRect(pp[0] - 0.8, pp[1] - 0.8, 1.6, 1.6);
					}
					seg(A, mid, c2, 0.12, 1);
					seg(mid, B, c2, 0.12, 1);
				}
			this.links.forEach(([a, b], i) => {
				if (ov < 0.05) return;
				g.setLineDash([4, 5]);
				seg(a.w, b.w, c2, 0.45 * ov, 1);
				g.setLineDash([]);
				const u = (t * 0.25 + i * 0.3) % 1,
					p = P(a.w.map((v, j) => lerp(v, b.w[j], u)));
				if (p) {
					g.fillStyle = hexA(c2, ov);
					g.fillRect(p[0] - 1.5, p[1] - 1.5, 3, 3);
				}
			});
			this.nodes.forEach((n) => {
				const par = n.parent,
					po = par.open;
				if (n.depth > 0 && po < 0.03) return;
				const col = this.colOf(n, c1, c2);
				if (n.depth >= 1) seg(par.w, n.w, col, 0.12 + 0.25 * po, 1);
				if (n.depth === 1 && n.idx > 0) {
					const prev = par.kids[n.idx - 1];
					seg(prev.w, n.w, c1, 0.06 + 0.1 * po, 0.8);
				}
			});
			this.nodes.forEach((n) => {
				const vis = n.depth === 0 ? 1 : n.parent.open;
				if (vis < 0.03 && n.depth > 0) return;
				const p = P(n.w);
				if (!p) return;
				const col = this.colOf(n, c1, c2),
					fd = fade(p);
				const cloudA = 1 - n.open * (n.depth === 0 ? 0.7 : 0.6),
					sc = n.depth === 0 ? 1 : 0.4 + 0.6 * n.parent.open;
				for (const q of n.pts) {
					const pp = P([n.w[0] + q[0] * sc, n.w[1] + q[1] * sc, n.w[2] + q[2] * sc]);
					if (!pp) continue;
					const sz = clamp(pp[2] * 0.0035, 0.6, 2.6),
						al = cloudA * clamp(vis * 1.2, 0, 1) * (0.35 + 0.65 * clamp(pp[2] / 400, 0, 1)) * fd;
					if (streak > 0.02 && zoomDir > 0) {
						g.strokeStyle = hexA(col, al);
						g.lineWidth = sz;
						g.beginPath();
						g.moveTo(pp[0], pp[1]);
						g.lineTo(pp[0] - (pp[0] - cx) * streak * 0.6, pp[1] - (pp[1] - h / 2) * streak * 0.6);
						g.stroke();
					} else {
						g.fillStyle = hexA(col, al);
						g.fillRect(pp[0] - sz / 2, pp[1] - sz / 2, sz, sz);
					}
				}
				const rad = clamp(p[2] * n.r * 0.08, 1.5, n.depth === 3 ? 5 : 9);
				g.fillStyle = hexA(col, vis * fd);
				g.beginPath();
				if (n.depth === 3) {
					g.rect(p[0] - rad, p[1] - rad, rad * 2, rad * 2);
				} else g.arc(p[0], p[1], rad, 0, TAU);
				g.fill();
				if (n === this.focus) {
					g.strokeStyle = hexA('#ffffff', 0.8);
					g.lineWidth = 1;
					g.beginPath();
					g.arc(p[0], p[1], rad + 6 + 2 * Math.sin(t * 3), 0, TAU);
					g.stroke();
				}
				const lvl =
						n.parent === this.focus ||
						(this.focus && n.parent === this.focus.parent && n.depth > 0),
					showL =
						n.depth === 0
							? d > 0.8
							: n === this.hover ||
								n === this.focus ||
								n.parent.open > 0.5 ||
								(lvl && n.parent.open > 0.45);
				if (showL && p[0] > -50 && p[0] < w - pw + 20 && p[1] > -20 && p[1] < h + 20) {
					const a =
						n.depth === 0
							? fd
							: n === this.hover || n === this.focus
								? 1
								: clamp((n.parent.open - 0.45) * 3, 0, 1) * 0.75 * fd;
					const lab = (n.depth === 1 ? String(n.idx + 1).padStart(2, '0') + '  ' : '') + n.n,
						big = n === this.hover || n === this.focus,
						fsz = n.depth === 0 ? 14 : big ? 12 : 11;
					g.font = fsz + 'px sans-serif';
					const bw = g.measureText(lab).width,
						bx = [p[0] + rad + 4, p[1] - fsz + 2, bw + 6, fsz + 4],
						hit = this._placed.some(
							(q) =>
								bx[0] < q[0] + q[2] &&
								bx[0] + bx[2] > q[0] &&
								bx[1] < q[1] + q[3] &&
								bx[1] + bx[3] > q[1]
						);
					if (hit && !big && n.depth > 0) {
					} else {
						this._placed.push(bx);
						g.globalAlpha = a;
						txt(
							g,
							lab,
							p[0] + rad + 6,
							p[1] + 4,
							n.depth === 0 ? '#ffffff' : '#e6eef3',
							fsz,
							n.depth === 0 || big
						);
						g.globalAlpha = 1;
					}
				}
				if (vis > 0.3 && p[0] < w - pw)
					this.hits.push({ x: p[0], y: p[1], n, r: Math.max(rad + 8, 16) });
			});
			{
				let ft = this.focus;
				while (ft && ft.depth > 1) ft = ft.parent;
				if (ft && ft.depth === 1) {
					const others = new Set();
					this.links.forEach(([a, b]) => {
						if (a === ft) others.add(b);
						else if (b === ft) others.add(a);
					});
					others.forEach((o) => {
						const p = P(o.w);
						if (!p) return;
						const col = this.colOf(o, c1, c2),
							R0 = clamp(p[2] * (o.or || o.r) * 1.6, 10, 120),
							pu = 0.5 + 0.5 * Math.sin(t * 2.2),
							fp = P(ft.w),
							W2 = w - pw;
						const off = p[0] < 0 || p[0] > W2 || p[1] < 0 || p[1] > h;
						if (off && fp) {
							const dx = p[0] - fp[0],
								dy = p[1] - fp[1];
							let u = 1;
							if (p[0] > W2 - 14) u = Math.min(u, (W2 - 14 - fp[0]) / dx);
							if (p[0] < 14) u = Math.min(u, (14 - fp[0]) / dx);
							if (p[1] > h - 14) u = Math.min(u, (h - 14 - fp[1]) / dy);
							if (p[1] < 14) u = Math.min(u, (14 - fp[1]) / dy);
							u = clamp(u, 0, 1);
							const ex = fp[0] + dx * u,
								ey = fp[1] + dy * u,
								an = Math.atan2(dy, dx);
							g.save();
							g.translate(ex, ey);
							g.rotate(an);
							g.fillStyle = hexA(col, 0.6 + 0.4 * pu);
							g.beginPath();
							g.moveTo(8, 0);
							g.lineTo(-5, 6);
							g.lineTo(-5, -6);
							g.closePath();
							g.fill();
							g.strokeStyle = hexA(col, 0.5 * pu);
							g.beginPath();
							g.arc(0, 0, 12 + 4 * pu, 0, TAU);
							g.stroke();
							g.restore();
						}
						const gr = g.createRadialGradient(p[0], p[1], 0, p[0], p[1], R0 * 1.6);
						gr.addColorStop(0, hexA(col, 0.35));
						gr.addColorStop(1, hexA(col, 0));
						g.fillStyle = gr;
						g.beginPath();
						g.arc(p[0], p[1], R0 * 1.6, 0, TAU);
						g.fill();
						g.strokeStyle = hexA(col, 0.5 + 0.4 * pu);
						g.lineWidth = 1.2;
						g.beginPath();
						g.arc(p[0], p[1], R0 * (0.9 + 0.15 * pu), 0, TAU);
						g.stroke();
						g.strokeStyle = hexA(col, 0.25);
						g.beginPath();
						g.arc(p[0], p[1], R0 * 1.35, 0, TAU);
						g.stroke();
						for (const q of o.pts) {
							const pp = P([o.w[0] + q[0], o.w[1] + q[1], o.w[2] + q[2]]);
							if (pp) {
								g.fillStyle = hexA('#ffffff', 0.5 + 0.3 * pu);
								g.fillRect(pp[0] - 0.8, pp[1] - 0.8, 1.6, 1.6);
							}
						}
						o.kids.forEach((k) => {
							const kp = P(k.w);
							if (!kp) return;
							g.fillStyle = hexA(col, 0.9);
							g.beginPath();
							g.arc(kp[0], kp[1], 2.2, 0, TAU);
							g.fill();
							g.strokeStyle = hexA(col, 0.45 * pu);
							g.beginPath();
							g.arc(kp[0], kp[1], 5, 0, TAU);
							g.stroke();
						});
						if (fp) {
							g.strokeStyle = hexA(col, 0.55);
							g.lineWidth = 1.2;
							g.setLineDash([4, 5]);
							g.lineDashOffset = -t * 20;
							g.beginPath();
							g.moveTo(fp[0], fp[1]);
							g.lineTo(p[0], p[1]);
							g.stroke();
							g.setLineDash([]);
							g.lineDashOffset = 0;
						}
					});
				}
			}
			this.drawShip(g, P, w, h, t, c1, c2, d, pw);
			if (this.battle) this.drawFleet(g, P, w, h, t, c1, c2, d);
			// an open animation covers the view, so the battle layer waits
			const showing =
				!!anim &&
				anim.draw(g, this, { project: P, width: w, height: h, panelWidth: pw, dt, style: pal });
			this.animOpen = showing;
			if (showing) this.hud = [];
			else if (this.battle) this.drawBattle(g, P, w, h, t, c1, c2, d, pw);
			if (panel) this.panel(g, w, h, pw, c1, c2, t);
			if (!showing) this.commandPanel(g, w, h, t, c1, c2, pw);
			const crumb = [];
			let f = this.focus;
			while (f) {
				crumb.unshift(f.n);
				f = f.parent;
			}
			crumb.length = 0; // where you are is part of the bridge view now
			g.font = "600 13px 'Chakra Petch',sans-serif";
			g.fillStyle = '#eef4f8';
			let cs = crumb.join('  ›  ').toUpperCase();
			while (g.measureText(cs).width > w - pw - 90 && cs.length > 10) cs = '…' + cs.slice(2);
			g.fillText(cs, 14, h - 16);
			const hA = this.focus === this.ship || showing ? 0 : clamp(1 - (t - this.t0 - 7) / 2, 0, 1);
			if (hA > 0) {
				txt(
					g,
					'Click a world to fly in · drag to turn · scroll to zoom · click your carrier to board',
					(w - pw) / 2,
					h - 34,
					hexA(c2, hA * 0.8),
					11,
					false,
					'center'
				);
			}
			if (this.hover && this.hover !== this.focus) this.tip(g, P, w, h, c1, c2);
			if (this.flash && now() - this.flashT < 1.8)
				txt(g, this.flash + ' is the smallest level', 14, 76, c1, 12, true);
		},
		panel(g, w, h, pw, c1, c2, t) {
			const x0 = w - pw,
				f = this.focus;
			g.fillStyle = 'rgba(4,8,12,.62)';
			g.fillRect(x0, 0, pw, h);
			g.strokeStyle = hexA(c2, 0.3);
			g.beginPath();
			g.moveTo(x0, 0);
			g.lineTo(x0, h);
			g.stroke();
			const px = x0 + 14,
				iw = pw - 28;
			let y = 24;
			// mini-map
			const mm = 56,
				mx = x0 + pw / 2,
				my = y + mm * 0.7;
			g.strokeStyle = hexA(c2, 0.25);
			g.beginPath();
			g.arc(mx, my, mm * 0.6, 0, TAU);
			g.stroke();
			this.root.kids.forEach((c, i) => {
				const p = [mx + (c.base[0] / 2.4) * mm * 0.5, my + (c.base[2] / 2.4) * mm * 0.5];
				let k = f;
				while (k && k.depth > 0) k = k.parent;
				const on = k === c;
				g.fillStyle = on ? c1 : hexA(c2, 0.6);
				g.beginPath();
				g.arc(p[0], p[1], on ? 5 : 3.5, 0, TAU);
				g.fill();
				txt(
					g,
					c.n,
					p[0],
					p[1] + (c.base[2] < 0 ? -8 : 14),
					hexA('#ffffff', on ? 0.95 : 0.5),
					10,
					on,
					'center'
				);
			});
			const cp = this.camPos();
			g.strokeStyle = c1;
			g.beginPath();
			const cmx = mx + (cp[0] / 2.4) * mm * 0.5,
				cmy = my + (cp[2] / 2.4) * mm * 0.5;
			g.arc(clamp(cmx, x0 + 8, w - 8), clamp(cmy, y, y + mm * 1.4), 2.5, 0, TAU);
			g.stroke();
			y += mm * 1.55;
			if (f === this.ship) {
				txt(g, 'YOU', px, y, c2, 10, true);
				y += 20;
				txt(g, 'Mothership', px, y, '#ffffff', 15, true);
				y += 22;
				wrap(
					g,
					'Your command panel is at the bottom left: focus time, fleet, target and the attack controls.',
					px,
					y,
					iw,
					15,
					hexA('#ffffff', 0.6),
					11,
					5
				);
				return;
			}
			txt(g, f.depth < 0 ? 'OVERVIEW' : KIND[f.depth], px, y, c2, 10, true);
			y += 20;
			y += wrap(g, f.n, px, y, iw, 18, '#ffffff', 15, 2) * 18;
			if (f.parent && f.depth >= 1) {
				txt(
					g,
					(f.depth === 1 ? 'Topic ' : f.depth === 2 ? 'Subtopic ' : 'Part ') +
						(f.idx + 1) +
						' of ' +
						f.parent.kids.length,
					px,
					y,
					hexA('#ffffff', 0.6),
					11
				);
				y += 18;
			}
			if (anim?.drawPanel(g, f, px, y, iw, h)) return;
			if (f.depth === 3 && f.mat) {
				y += 4;
				y += wrap(g, f.mat[2] || 'Open it in your hub', px, y, iw, 16, '#e6eef3', 12, 7) * 16;
				y += 10;
				txt(
					g,
					'In your hub this would open ' + f.mat[1].toLowerCase() + '.',
					px,
					y,
					hexA('#ffffff', 0.5),
					10
				);
				return;
			}
			if (f.depth === 2) {
				const why = (f.mats || []).find((m) => m[0] === 'why');
				if (why) {
					y += 4;
					y += wrap(g, why[2], px, y, iw, 15, hexA('#ffffff', 0.85), 11, 5) * 15;
					y += 8;
				}
			}
			if (f.kids.length) {
				txt(
					g,
					f.depth === 2
						? 'STUDY MATERIALS'
						: f.depth < 0
							? 'COURSES'
							: f.depth === 0
								? 'TOPICS IN ORDER'
								: 'SUBTOPICS',
					px,
					y,
					c2,
					10,
					true
				);
				y += 16;
				const maxRows = Math.floor((h - y - 10) / 16);
				f.kids.slice(0, maxRows).forEach((kd, i) => {
					const lab =
						(f.depth === 0 ? String(i + 1).padStart(2, '0') + ' ' : '') +
						kd.n +
						(kd.mat &&
						kd.mat[2] &&
						kd.mat[0] !== 'why' &&
						kd.mat[0] !== 'reading' &&
						kd.mat[0] !== 'video'
							? ' · ' + kd.mat[2]
							: '');
					let s = lab;
					g.font = "11px 'IBM Plex Sans',sans-serif";
					while (g.measureText(s).width > iw && s.length > 4) s = s.slice(0, -2);
					if (s !== lab) s += '…';
					g.fillStyle = hexA(this.colOf(kd, c1, c2), 0.95);
					g.fillRect(px, y - 7, 4, 4);
					txt(g, s, px + 10, y - 2, '#e6eef3', 11);
					y += 16;
				});
				if (f.kids.length > maxRows)
					txt(
						g,
						'+' + (f.kids.length - maxRows) + ' more',
						px + 10,
						y - 2,
						hexA('#ffffff', 0.5),
						11
					);
			} else if (f.depth === 2)
				txt(g, 'No study materials saved yet', px, y, hexA('#ffffff', 0.5), 11);
		},

		tip(g, P, w, h, c1, c2) {
			const n = this.hover,
				p = P(n.w);
			if (!p) return;
			let lines = [];
			if (n.depth === 1) {
				const u = this.battle ? table.unitsFor(n.parent.idx)[n.idx] : null;
				lines.push('Topic ' + (n.idx + 1) + ' of ' + n.parent.kids.length + ' in ' + n.parent.n);
				if (u) lines.push(u.ready === 0 ? 'Not taught yet' : Math.round(u.ready * 100) + '% ready');
				if (n.kids.length) lines.push(n.kids.length + ' subtopics');
			} else if (n.anim) {
				lines.push('Animation');
			} else if (n.depth === 2) {
				lines.push((n.mats || []).length + ' study materials');
			} else if (n.depth === 3 && n.mat && n.mat[2]) {
				lines.push(n.mat[2].length > 70 ? n.mat[2].slice(0, 68) + '…' : n.mat[2]);
			} else if (n.depth === 0) {
				lines.push(n.kids.length + ' topics');
			}
			g.font = "600 13px 'IBM Plex Sans',sans-serif";
			let bw = g.measureText(n.n).width;
			g.font = "11px 'IBM Plex Sans',sans-serif";
			lines.forEach((l) => (bw = Math.max(bw, g.measureText(l).width)));
			bw += 20;
			const bh = 24 + lines.length * 15;
			let bx = p[0] + 16,
				by = p[1] - bh - 10;
			if (bx + bw > w - 6) bx = p[0] - bw - 16;
			if (by < 6) by = p[1] + 16;
			g.fillStyle = 'rgba(6,10,14,.88)';
			g.fillRect(bx, by, bw, bh);
			g.strokeStyle = hexA(c1, 0.6);
			g.lineWidth = 1;
			g.strokeRect(bx, by, bw, bh);
			txt(g, n.n, bx + 10, by + 18, '#ffffff', 13, true);
			lines.forEach((l, i) => txt(g, l, bx + 10, by + 34 + i * 15, hexA('#ffffff', 0.75), 11));
		},
		move(x, y) {
			if (anim?.inside(x, y)) {
				this.hover = null;
				return;
			}
			this.cmdHover = null;
			if (this.cmdBtns) {
				const cb = this.cmdBtns.find(
					(q) => x >= q.x && x <= q.x + q.w && y >= q.y && y <= q.y + q.h
				);
				if (cb) {
					this.cmdHover = cb.act;
					this.hover = null;
					return;
				}
			}
			let best = null,
				bd = 1e9;
			for (const h of this.hits) {
				const dd = Math.hypot(h.x - x, h.y - y);
				if (dd < h.r && dd - h.n.depth * 4 < bd) {
					bd = dd - h.n.depth * 4;
					best = h.n;
				}
			}
			this.hover = best;
		},
		drawBattle(g, P, w, h, t, c1, c2, d, pw) {
			const red = '#ff4a3a',
				U = TREE.map((c, ci) => table.unitsFor(ci));
			let fc = this.focus;
			while (fc && fc.depth > 0) fc = fc.parent;
			const uni = !fc || fc.depth < 0 || fc.open < 0.35;
			const cP = this.root.kids.map((co) => P(co.w)),
				nn = (arr, i) => {
					let m = 1e9;
					arr.forEach((q, k) => {
						if (k !== i && q && arr[i])
							m = Math.min(m, Math.hypot(q[0] - arr[i][0], q[1] - arr[i][1]));
					});
					return m;
				};
			this.root.kids.forEach((co, ci) => {
				const us = U[ci],
					avg = us.reduce((a, u) => a + u.ready, 0) / us.length,
					p = cP[ci];
				if (!p) return;
				const rr = Math.max(6, Math.min(clamp(p[2] * 0.72, 18, 600), nn(cP, ci) / 2 - 6));
				g.strokeStyle = hexA('#ffffff', 0.08);
				g.lineWidth = 2;
				g.beginPath();
				g.arc(p[0], p[1], rr, 0, TAU);
				g.stroke();
				g.strokeStyle = hexA(avg < 0.4 ? red : c2, 0.7);
				g.beginPath();
				g.arc(p[0], p[1], rr, -Math.PI / 2, -Math.PI / 2 + TAU * Math.max(0.01, avg));
				g.stroke();
				if (uni) {
					txt(
						g,
						Math.round(avg * 100) + '% ready',
						p[0],
						p[1] + rr + 16,
						avg < 0.4 ? red : c2,
						12,
						true,
						'center'
					);
					const ex = EXAMS[co.n];
					txt(
						g,
						ex ? ex.label : 'Exam date not set',
						p[0],
						p[1] + rr + 31,
						hexA('#ffffff', 0.55),
						10,
						false,
						'center'
					);
				}
				const near = clamp(table.week / 10, 0, 1),
					dist = 1.05 - 0.4 * near,
					weak = us.filter((u) => u.ready > 0 && u.ready < 0.4);
				for (let k = 0; k < 7; k++) {
					const a = t * 0.12 + k * 0.22 + ci * 2.1,
						q = [
							co.w[0] + Math.cos(a) * dist,
							co.w[1] + 0.22 + Math.sin(k * 1.3) * 0.05,
							co.w[2] + Math.sin(a) * dist
						],
						ep = P(q);
					if (!ep) continue;
					const s2 = clamp(ep[2] * 0.012, 2, 8);
					g.fillStyle = hexA(red, 0.85);
					g.beginPath();
					g.moveTo(ep[0], ep[1] - s2);
					g.lineTo(ep[0] + s2, ep[1] + s2);
					g.lineTo(ep[0] - s2, ep[1] + s2);
					g.closePath();
					g.fill();
					if (k < 3 && weak.length && Math.sin(t * 4 + k * 2) > 0.3) {
						const wu = weak[(k + Math.floor(t * 0.5)) % weak.length],
							tp = P(co.kids[wu.j].w);
						if (tp) {
							g.strokeStyle = hexA(red, 0.6);
							g.lineWidth = 1;
							g.beginPath();
							g.moveTo(ep[0], ep[1]);
							g.lineTo(tp[0], tp[1]);
							g.stroke();
							g.fillStyle = hexA(red, 0.9);
							g.beginPath();
							g.arc(tp[0], tp[1], 3, 0, TAU);
							g.fill();
						}
					}
				}
			});
			if (!uni) {
				const us = U[fc.idx],
					tP = fc.kids.map((tn) => P(tn.w));
				fc.kids.forEach((tn, j) => {
					const u = us[j];
					if (!u) return;
					const p = tP[j];
					if (!p) return;
					const gap = nn(tP, j) / 2,
						r2 = Math.max(
							3,
							Math.min(clamp(p[2] * 0.13, 7, 30), gap - (u.ready > 0 && u.ready < 0.4 ? 6 : 2))
						),
						col = u.ready === 0 ? '#8a8f96' : u.ready < 0.4 ? red : u.ready < 0.65 ? c1 : c2;
					g.strokeStyle = hexA('#ffffff', 0.08);
					g.lineWidth = 2;
					g.beginPath();
					g.arc(p[0], p[1], r2, 0, TAU);
					g.stroke();
					g.strokeStyle = hexA(col, 0.9);
					g.beginPath();
					g.arc(p[0], p[1], r2, -Math.PI / 2, -Math.PI / 2 + TAU * Math.max(0.02, u.ready));
					g.stroke();
					if (u.ready > 0 && u.ready < 0.4) {
						g.strokeStyle = hexA(red, 0.35 + 0.4 * Math.sin(t * 6 + j));
						g.lineWidth = 1;
						g.beginPath();
						g.arc(p[0], p[1], r2 + 5, 0, TAU);
						g.stroke();
					}
					if (fc.open > 0.6)
						txt(
							g,
							u.ready === 0 ? '—' : Math.round(u.ready * 100) + '%',
							p[0],
							p[1] + r2 + 12,
							hexA(col, 0.7),
							10,
							false,
							'center'
						);
				});
			}
			const sugg = [];
			U.forEach((us, ci) => {
				if (!uni && ci !== fc.idx) return;
				us.forEach((u) => {
					if (u.ready > 0) sugg.push({ ci, u });
				});
			});
			sugg.sort((x, y) => x.u.ready - 0.08 * (x.u.wt - 2) - (y.u.ready - 0.08 * (y.u.wt - 2)));
			this.sugg = sugg.slice(0, 3);
			const f = this.focus;
			let tn = null,
				tu = null,
				tci = -1;
			if (f.depth >= 1) {
				let tpn = f;
				while (tpn.depth > 1) tpn = tpn.parent;
				tn = f;
				tci = tpn.parent.idx;
				tu = U[tci][tpn.idx];
			} else if (f.depth === 0) {
				tn = f;
				tci = f.idx;
			} else if (f === this.ship && this.lockT) {
				tn = this.lockT;
				tci = tn.parent.idx;
				tu = U[tci][tn.idx];
			}
			this.target = tu ? { ci: tci, u: tu, node: tn } : null;
			if (tu) table.target = tu.key;
			this.sugg.forEach((sg, i) => {
				const nd = this.root.kids[sg.ci].kids[sg.u.j];
				if (nd === f) return;
				const p = P(nd.w);
				if (!p) return;
				const bb = 11;
				g.strokeStyle = hexA(red, 0.75);
				g.lineWidth = 1;
				g.setLineDash([2, 3]);
				g.strokeRect(p[0] - bb, p[1] - bb, 2 * bb, 2 * bb);
				g.setLineDash([]);
				txt(g, String(i + 1), p[0] + bb + 3, p[1] - bb + 5, red, 11, true);
			});
			const tp = tn ? P(tn.w) : null;
			if (tp) {
				const bb = 16 + 3 * Math.sin(t * 4);
				g.strokeStyle = c1;
				g.lineWidth = 2;
				[
					[-1, -1],
					[1, -1],
					[1, 1],
					[-1, 1]
				].forEach(([a2, c3]) => {
					g.beginPath();
					g.moveTo(tp[0] + a2 * bb, tp[1] + c3 * bb - c3 * 6);
					g.lineTo(tp[0] + a2 * bb, tp[1] + c3 * bb);
					g.lineTo(tp[0] + a2 * bb - a2 * 6, tp[1] + c3 * bb);
					g.stroke();
				});
				txt(
					g,
					'TARGET · ' +
						tn.n +
						(tu ? ' · ' + (tu.ready === 0 ? 'not taught' : Math.round(tu.ready * 100) + '%') : ''),
					tp[0],
					tp[1] - bb - 8,
					c1,
					12,
					true,
					'center'
				);
			}
			// suggestion list (click a row to fly there)
			this.hud = [];
			g.fillStyle = 'rgba(0,0,0,0)';
			g.fillRect(6, 42, 330, this.sugg.length ? 92 + this.sugg.length * 30 : 24);
			if (this.sugg.length) {
				txt(g, 'SUGGESTED ATTACKS', 32, 186, hexA('#ffffff', 0.6), 10, true);
				this.sugg.forEach((sg, i) => {
					const y = 204 + i * 30,
						lab = i + 1 + '  ' + sg.u.tp.n + '  ' + Math.round(sg.u.ready * 100) + '%',
						bo = table.boost[sg.u.key],
						why =
							(bo && bo.w >= sg.u.taught
								? 'reviewed W' + bo.w + ', fading'
								: 'taught W' + sg.u.taught + ', never reviewed') +
							(sg.u.ready < 0.4 ? ' · weak' : '') +
							(sg.u.wt >= 3 ? ' · big on exams' : '');
					txt(g, lab, 32, y, sg.u.ready < 0.4 ? red : '#e6eef3', 11, false);
					txt(g, '   ' + why, 32, y + 13, hexA('#ffffff', 0.45), 10, false);
					g.font = "11px 'IBM Plex Sans',sans-serif";
					this.hud.push({
						x: 28,
						y: y - 12,
						w: Math.max(g.measureText(lab).width, g.measureText(why).width + 18) + 10,
						h: 28,
						sg
					});
				});
			}
			this.fx = this.fx.filter((f) => now() - f.s < 1.6);
			this.fx.forEach((f) => {
				const tn = this.root.kids[f.ci].kids[f.j],
					p = P(tn.w);
				if (!p) return;
				const u = (now() - f.s) / 1.6;
				g.strokeStyle = hexA(c2, 1 - u);
				g.lineWidth = 2;
				g.beginPath();
				g.arc(p[0], p[1], 12 + u * 60, 0, TAU);
				g.stroke();
				txt(
					g,
					'Reviewed · ' + f.txt,
					p[0],
					p[1] - 30 - u * 30,
					hexA('#ffffff', 1 - u),
					13,
					true,
					'center'
				);
			});
			const all = U.flat(),
				avg = all.reduce((a, u) => a + u.ready, 0) / all.length,
				weakN = all.filter((u) => u.ready > 0 && u.ready < 0.4).length;
			txt(
				g,
				'BATTLE · WEEK ' +
					table.week +
					' · ' +
					Math.round(avg * 100) +
					'% READY · ' +
					weakN +
					' UNDER ATTACK',
				32,
				166,
				red,
				10,
				true
			);
		},
		budget() {
			const tot = Math.round((this.hours ?? 4) * 60),
				sp = this.spentToday || 0;
			return { total: tot, spent: sp, left: Math.max(0, tot - sp) };
		},
		fleetSize() {
			const b = this.budget(),
				h = b.left / 60;
			return {
				escorts: clamp(Math.round(h * 1.4), 0, 14),
				dust: clamp(Math.round(h * 32), 0, 320)
			};
		},
		wing() {
			return this.fleetSize().dust;
		},
		attack() {
			if (this.session) return;
			if (this.returning) {
				this.flash2 = 'Resting: your fleet is flying home';
				this.flash2T = now();
				return;
			}
			let tg = this.lockT;
			if (!tg) {
				const s0 = this.sugg && this.sugg[0];
				if (!s0) return;
				tg = this.root.kids[s0.ci].kids[s0.u.j];
			}
			const u = table.unitsFor(tg.parent.idx)[tg.idx];
			if (!u || u.ready === 0) {
				this.flash2 = 'Not taught yet: nothing to attack';
				this.flash2T = now();
				return;
			}
			const b = this.budget();
			if (b.left < 10) {
				this.flash2 = 'No focus time left today';
				this.flash2T = now();
				return;
			}
			const m = Math.min(25, b.left),
				F = this.fleetSize(),
				share = m / b.left;
			this.lockT = tg;
			this.session = {
				tg,
				start: now(),
				m,
				dur: m * 60,
				n: Math.max(20, Math.round(F.dust * 0.6)),
				ne: Math.max(1, Math.ceil(F.escorts * 0.5)),
				nd: Math.round(24 + 60 * (1 - u.ready)),
				ci: tg.parent.idx,
				j: tg.idx,
				seed: Math.floor(Math.random() * 1e4),
				D0: F.dust,
				E0: F.escorts
			};
		},
		endSession() {
			const S = this.session;
			if (!S) return;
			const u = table.unitsFor(S.ci)[S.j],
				b = table.boost[u.key] || { w: -1, v: 0 },
				before = u.ready;
			table.boost[u.key] = { w: table.week, v: Math.min(0.55, b.v + 0.25) };
			const after = table.unitsFor(S.ci).find((x) => x.key === u.key).ready;
			this.spentToday = (this.spentToday || 0) + S.m;
			this.fx.push({
				ci: S.ci,
				j: S.j,
				s: now(),
				txt: Math.round(before * 100) + '% → ' + Math.round(after * 100) + '%'
			});
			this.returning = { s: now(), n: S.n, ne: S.ne, tg: S.tg, seed: S.seed, D0: S.D0, E0: S.E0 };
			this.session = null;
		},
		// a squad's centre flies a figure-eight round the planet in its own tilted plane, so squads weave through each other
		weave(T, k, seed, rt, R, dir) {
			const r = rnd(k * 53 + seed),
				a = r() * TAU,
				b = r() * TAU,
				c = r() * TAU,
				om = (0.16 + 0.1 * r()) * dir,
				th = r() * TAU + rt * om,
				rr = R * (0.7 + 0.6 * r());
			const x = Math.cos(th) * rr,
				y = Math.sin(th) * Math.cos(th) * rr * 1.3,
				z = Math.sin(th * 2 + c) * rr * 0.25,
				ca = Math.cos(a),
				sa = Math.sin(a),
				cb = Math.cos(b),
				sb = Math.sin(b);
			const x1 = x * ca - y * sa,
				y1 = x * sa + y * ca,
				y2 = y1 * cb - z * sb,
				z2 = y1 * sb + z * cb;
			return [T[0] + x1, T[1] + y2 * 0.45, T[2] + z2];
		},
		// a member trails its squad centre a little and swirls round it
		member(C, j, seed, rt, R) {
			const r = rnd(j * 97 + seed),
				a = r() * TAU + rt * (1.2 + r() * 1.4) * (r() < 0.5 ? -1 : 1),
				b = r() * TAU + rt * (0.8 + r()),
				rr = R * (0.35 + 0.65 * r());
			return [
				C[0] + Math.cos(a) * Math.cos(b) * rr,
				C[1] + Math.sin(b) * rr * 0.6,
				C[2] + Math.sin(a) * Math.cos(b) * rr
			];
		},
		commandPanel(g, w, h, t, c1, c2, pw) {
			const S = this.session,
				b = this.budget(),
				FS = this.fleetSize(),
				tg = S ? S.tg : this.lockT,
				red = '#ff4a3a',
				W = w - pw,
				M = 22,
				dim = hexA('#ffffff', 0.45),
				hud = hexA(c2, 0.75);
			const u = tg ? table.unitsFor(tg.parent.idx)[tg.idx] : null,
				el = S ? this.focusClock() : 0,
				tr = S ? clamp(S.dur * 0.12, 60, 240) : 0,
				R = this.returning,
				rest = R ? Math.max(0, 300 - (now() - R.s) * (this.fast ? 60 : 1)) : 0,
				state = S ? (el < tr * 0.6 ? 'EN ROUTE' : 'ENGAGED') : R ? 'RESTING' : 'STANDING BY',
				sc = S ? (el < tr * 0.6 ? c1 : red) : R ? c2 : hexA('#ffffff', 0.6),
				mmss = (v) => Math.floor(v / 60) + ':' + String(Math.floor(v % 60)).padStart(2, '0');
			g.strokeStyle = hexA(c2, 0.35);
			g.lineWidth = 1;
			[
				[M, M, 1, 1],
				[W - M, M, -1, 1],
				[M, h - M, 1, -1],
				[W - M, h - M, -1, -1]
			].forEach(([x, y, sx, sy]) => {
				g.beginPath();
				g.moveTo(x, y + sy * 40);
				g.lineTo(x, y);
				g.lineTo(x + sx * 40, y);
				g.stroke();
			});
			const cx = W / 2,
				cy = h / 2;
			g.strokeStyle = hexA(c2, 0.15);
			[
				[-1, 0],
				[1, 0],
				[0, -1],
				[0, 1]
			].forEach(([dx, dy]) => {
				g.beginPath();
				g.moveTo(cx + dx * 14, cy + dy * 14);
				g.lineTo(cx + dx * 26, cy + dy * 26);
				g.stroke();
			});
			this.cmdBtns = [];
			const link = (lab, x, y, act, align, dis, on) => {
				g.font = "600 11px 'IBM Plex Sans',sans-serif";
				const tw = g.measureText(lab).width,
					x0 = align === 'right' ? x - tw : x,
					hov = this.cmdHover === act;
				txt(g, lab, x0, y, dis ? hexA('#ffffff', 0.25) : on ? c1 : hov ? '#ffffff' : hud, 11, true);
				if (!dis) {
					g.strokeStyle = hexA(on ? c1 : c2, hov ? 0.9 : 0.4);
					g.beginPath();
					g.moveTo(x0, y + 4);
					g.lineTo(x0 + tw, y + 4);
					g.stroke();
					this.cmdBtns.push({ x: x0 - 4, y: y - 13, w: tw + 8, h: 20, act });
				}
				return tw;
			};
			let y = M + 22;
			txt(g, 'COMMAND · MOTHERSHIP', M + 10, y, hud, 10, true);
			y += 20;
			g.fillStyle = sc;
			g.beginPath();
			g.arc(M + 14, y - 4, 3.5 + (S ? Math.sin(t * 5) : 0), 0, TAU);
			g.fill();
			txt(g, state, M + 24, y, sc, 13, true);
			y += 24;
			txt(g, 'TARGET', M + 10, y, dim, 9, true);
			y += 16;
			txt(g, tg ? tg.n : 'none · fly to a topic', M + 10, y, tg ? '#ffffff' : dim, 13, !!tg);
			if (u) {
				y += 16;
				txt(
					g,
					u.ready === 0 ? 'not taught yet' : Math.round(u.ready * 100) + '% ready',
					M + 10,
					y,
					u.ready < 0.4 ? red : hexA('#ffffff', 0.7),
					11
				);
			}
			const lf = Math.max(0, b.left - (S ? S.m : 0));
			y = M + 22;
			txt(g, 'FOCUS TODAY', W - M - 10, y, hud, 10, true, 'right');
			y += 30;
			txt(g, (lf / 60).toFixed(1) + ' h', W - M - 10, y, '#ffffff', 24, true, 'right');
			y += 14;
			txt(
				g,
				'of ' + (b.total / 60).toFixed(1) + ' h' + (S ? ' · ' + S.m + ' min in use' : ''),
				W - M - 10,
				y,
				dim,
				10,
				false,
				'right'
			);
			y += 10;
			g.fillStyle = 'rgba(255,255,255,.12)';
			g.fillRect(W - M - 150, y, 140, 2);
			g.fillStyle = c1;
			g.fillRect(W - M - 150, y, 140 * (b.total ? lf / b.total : 0), 2);
			y += 22;
			const tw = link('+ hour', W - M - 10, y, 'hp', 'right');
			link('− hour', W - M - 10 - tw - 16, y, 'hm', 'right');
			y = h - M - 74;
			txt(g, 'FLEET', M + 10, y, hud, 10, true);
			y += 18;
			txt(
				g,
				'Home: ' +
					Math.max(0, FS.escorts - (S ? S.ne : 0)) +
					' escorts · ' +
					Math.max(0, FS.dust - (S ? S.n : 0)) +
					' interceptors',
				M + 10,
				y,
				'#e6eef3',
				11
			);
			y += 16;
			txt(
				g,
				S
					? 'Deployed: ' + S.ne + ' escorts · ' + S.n + ' interceptors'
					: R
						? 'Returning: ' + R.n + ' interceptors'
						: 'All docked',
				M + 10,
				y,
				S ? c1 : R ? c2 : dim,
				11
			);
			y += 16;
			txt(g, 'More hours today, bigger fleet', M + 10, y, hexA('#ffffff', 0.3), 10);
			y = h - M - 74;
			txt(g, S ? 'SESSION' : R ? 'REST' : 'NEXT SESSION', W - M - 10, y, hud, 10, true, 'right');
			y += 28;
			txt(
				g,
				S ? mmss(Math.max(0, S.dur - el)) : R ? mmss(rest) : Math.min(25, b.left) + ':00',
				W - M - 10,
				y,
				S ? c1 : R ? c2 : '#ffffff',
				22,
				true,
				'right'
			);
			if (S) {
				g.fillStyle = 'rgba(255,255,255,.12)';
				g.fillRect(W - M - 150, y + 8, 140, 2);
				g.fillStyle = c1;
				g.fillRect(W - M - 150, y + 8, 140 * clamp(el / S.dur, 0, 1), 2);
			}
			y += 30;
			let xr = W - M - 10;
			xr -= link('LEAVE SHIP', xr, y, 'leave', 'right') + 18;
			xr -=
				link(
					this.fast ? 'PREVIEW 60× ON' : 'PREVIEW 60×',
					xr,
					y,
					'fast',
					'right',
					false,
					this.fast
				) + 18;
			link(
				S ? 'ATTACKING' : R ? 'RESTING' : 'ATTACK · 25 MIN',
				xr,
				y,
				'atk',
				'right',
				!!S || !!R || !u || u.ready === 0 || b.left < 10,
				!!S
			);
		},
		focusClock() {
			const S = this.session;
			if (!S) return 0;
			return (now() - S.start) * (this.fast ? 60 : 1);
		},
		escortModel() {
			if (this._esc) return this._esc;
			const L = [],
				ring = (x, r, n) => {
					const o = [];
					for (let j = 0; j < n; j++) {
						const a = (j * TAU) / n;
						o.push([x, Math.cos(a) * r, Math.sin(a) * r]);
					}
					return o;
				},
				R = [ring(-0.45, 0.07, 6), ring(-0.2, 0.08, 6), ring(0.2, 0.06, 6), ring(0.42, 0.03, 6)];
			R.forEach((r) => r.forEach((q, j) => L.push([q, r[(j + 1) % 6]])));
			for (let i = 0; i < R.length - 1; i++) R[i].forEach((q, j) => L.push([q, R[i + 1][j]]));
			R[3].forEach((q) => L.push([q, [0.55, 0, 0]]));
			[
				[0, 0.16],
				[0, -0.16]
			].forEach(([y, z]) => {
				L.push([
					[-0.5, y, z],
					[-0.15, y, z]
				]);
				L.push([
					[-0.3, 0, 0],
					[-0.3, y, z]
				]);
				L.push([
					[-0.5, y + 0.03, z],
					[-0.5, y - 0.03, z]
				]);
			});
			L.push([
				[-0.05, 0.08, 0],
				[-0.05, 0.17, 0]
			]);
			return (this._esc = {
				lines: L,
				eng: [
					[-0.47, 0, 0],
					[-0.52, 0, 0.16],
					[-0.52, 0, -0.16]
				],
				win: [
					[0.1, 0.03, 0.06],
					[0, 0.035, 0.07],
					[-0.1, 0.035, 0.075],
					[0.1, 0.03, -0.06],
					[0, 0.035, -0.07],
					[-0.1, 0.035, -0.075]
				]
			});
		},
		frameAt(S, f, scale, roll) {
			const up = [0, -1, 0],
				rt = [
					f[1] * up[2] - f[2] * up[1],
					f[2] * up[0] - f[0] * up[2],
					f[0] * up[1] - f[1] * up[0]
				];
			return (q) => {
				const y = q[1] * Math.cos(roll) - q[2] * Math.sin(roll),
					z = q[1] * Math.sin(roll) + q[2] * Math.cos(roll);
				return [
					S[0] + (f[0] * q[0] + up[0] * y + rt[0] * z) * scale,
					S[1] + (f[1] * q[0] + up[1] * y + rt[1] * z) * scale,
					S[2] + (f[2] * q[0] + up[2] * y + rt[2] * z) * scale
				];
			};
		},
		fleetHome(i, kind, t) {
			const sh = this.ship,
				X = this.shipFrame(),
				r = rnd(i * 13 + (kind === 'e' ? 7 : 1)),
				a = r() * TAU,
				b = r();
			if (kind === 'e') {
				const q = [(r() - 0.5) * 2.2, (r() - 0.5) * 0.7, (b < 0.5 ? -1 : 1) * (0.8 + r() * 1.1)];
				return X([
					q[0] + Math.sin(t * 0.07 + i) * 0.05,
					q[1] + Math.cos(t * 0.05 + i) * 0.03,
					q[2]
				]);
			}
			const rr = 1.1 + r() * 2.2,
				w = 0.06 + r() * 0.05,
				ang = a + t * w;
			return X([
				Math.cos(ang) * rr * 1.3,
				(r() - 0.5) * 1.2 + Math.sin(t * 0.3 + i) * 0.05,
				Math.sin(ang) * rr
			]);
		},
		shipModel() {
			if (this._model) return this._model;
			const quads = [],
				lines = [];
			const cyl = (x0, x1, r, yc, zc, n, segs, k, al, band) => {
				const R = [];
				for (let i = 0; i <= segs; i++) {
					const x = lerp(x0, x1, i / segs),
						rr = r * (band && i % 2 ? band : 1),
						ring = [];
					for (let j = 0; j < n; j++) {
						const a = (j * TAU) / n + Math.PI / n;
						ring.push([x, yc + Math.cos(a) * rr, zc + Math.sin(a) * rr]);
					}
					R.push(ring);
				}
				for (let i = 0; i < segs; i++)
					for (let j = 0; j < n; j++) {
						const A = R[i][j],
							B = R[i][(j + 1) % n],
							C2 = R[i + 1][(j + 1) % n],
							D = R[i + 1][j];
						quads.push([A, B, C2, D, k]);
					}
				R.forEach((ring, i) => {
					for (let j = 0; j < n; j++)
						lines.push([ring[j], ring[(j + 1) % n], al * (i % 2 ? 1 : 0.6)]);
				});
				for (let j = 0; j < n; j += 2) lines.push([R[0][j], R[segs][j], al * 0.7]);
				quads.push([...R[0].slice(0, 4), k]);
				quads.push([R[0][0], R[0][4], R[0][5], R[0][7], k]);
				return R;
			};
			const tbox = (x0, x1, w, h, yc, zc, k, al) => {
				const c = (x) => [
						[x, yc + h, zc - w],
						[x, yc + h, zc + w],
						[x, yc - h, zc + w],
						[x, yc - h, zc - w]
					],
					A = c(x0),
					B = c(x1);
				for (let i = 0; i < 4; i++) {
					const j = (i + 1) % 4;
					quads.push([A[i], A[j], B[j], B[i], k]);
					lines.push([A[i], B[i], al]);
					lines.push([A[i], A[j], al]);
					lines.push([B[i], B[j], al]);
				}
			};
			cyl(-0.34, 0.26, 0.05, 0, 0, 8, 12, 4, 0.7, 1.18); // ringed spine
			cyl(0.26, 0.46, 0.07, 0, 0, 8, 4, 5, 0.85, 1.06); // forward hull
			cyl(0.46, 0.5, 0.055, 0, 0, 8, 1, 5, 0.9); // bow cap
			cyl(-0.22, 0.2, 0.038, 0.085, 0, 8, 8, 6, 0.6, 1.15); // dorsal module row
			[-0.2, -0.1, 0, 0.1].forEach((x) => cyl(x, x + 0.075, 0.034, -0.075, 0, 8, 2, 3, 0.55, 1.1)); // ventral drums
			tbox(-0.46, -0.34, 0.075, 0.07, 0, 0, 3, 0.8); // engine frame
			const eng = [];
			[
				[0.045, -0.05],
				[0.045, 0.05],
				[-0.045, -0.05],
				[-0.045, 0.05],
				[0, -0.105],
				[0, 0.105]
			].forEach(([y, z]) => {
				cyl(-0.6, -0.46, 0.03, y, z, 8, 3, 7, 0.6, 1.1);
				eng.push([-0.6, y, z]);
			}); // engine pods
			lines.push([[0.36, 0.07, 0], [0.36, 0.19, 0], 0.8]);
			lines.push([[0.33, 0.13, 0], [0.39, 0.13, 0], 0.6]);
			lines.push([[-0.05, -0.11, 0], [-0.05, -0.2, 0], 0.7]); // masts
			const cloud = [],
				cr = rnd(77);
			quads.forEach((q) => {
				const n = q[4] === 4 ? 9 : q[4] === 6 ? 7 : q[4] === 7 ? 4 : 7;
				for (let i = 0; i < n; i++) {
					const u = cr(),
						v = cr();
					cloud.push(
						[0, 1, 2].map((m) => lerp(lerp(q[0][m], q[1][m], u), lerp(q[3][m], q[2][m], u), v))
					);
				}
			});
			const slots = [];
			[1, -1].forEach((sd) => {
				for (let i = 0; i < 4; i++) slots.push([-0.1 + i * 0.08, -0.02, 0.052 * sd]);
			});
			const win = [];
			for (let x = -0.32; x < 0.25; x += 0.018)
				[1, -1].forEach((sd) => {
					win.push([x, 0.022, 0.05 * sd]);
					if (((x * 100) | 0) % 3 === 0) win.push([x, -0.012, 0.054 * sd]);
				});
			for (let x = -0.2; x < 0.2; x += 0.02) win.push([x, 0.12, 0]);
			for (let x = 0.28; x < 0.44; x += 0.016)
				[1, -1].forEach((sd) => win.push([x, 0.03, 0.066 * sd]));
			const gr = rnd(9);
			for (let k = 0; k < 0; k++) {
				const x = -0.33 + gr() * 0.58,
					a = gr() * TAU,
					r0 = 0.052,
					dx = gr() < 0.5 ? 0.012 : 0,
					q1 = [x, Math.cos(a) * r0, Math.sin(a) * r0],
					q2 = [
						x + dx + 0.004,
						Math.cos(a + (dx ? 0 : 0.25)) * r0,
						Math.sin(a + (dx ? 0 : 0.25)) * r0
					];
				lines.push([q1, q2, 0.35]);
			}
			return (this._model = {
				win: [],
				cloud: [],
				quads,
				lines,
				slots,
				nozzles: eng,
				pods: [],
				lights: [
					[0.5, 0, 0, '#ffffff'],
					[0.36, 0.19, 0, '#ff4a3a'],
					[-0.05, -0.2, 0, '#59e3a6'],
					[0.2, 0.13, 0, '#ffffff']
				],
				hangar: slots
			});
		},
		shipFrame() {
			const sh = this.ship,
				S = sh.w,
				f = [-Math.cos(sh.ang), 0, -Math.sin(sh.ang)],
				up = [0, -1, 0],
				rt = [
					f[1] * up[2] - f[2] * up[1],
					f[2] * up[0] - f[0] * up[2],
					f[0] * up[1] - f[1] * up[0]
				],
				L = 0.055,
				roll = Math.sin(now() * 0.5) * 0.02;
			return (q) => {
				const y = q[1] * Math.cos(roll) - q[2] * Math.sin(roll),
					z = q[1] * Math.sin(roll) + q[2] * Math.cos(roll);
				return [
					S[0] + (f[0] * q[0] + up[0] * y + rt[0] * z) * L,
					S[1] + (f[1] * q[0] + up[1] * y + rt[1] * z) * L,
					S[2] + (f[2] * q[0] + up[2] * y + rt[2] * z) * L
				];
			};
		},
		drawShip(g, P, w, h, t, c1, c2, d, pw) {
			const sh = this.ship,
				M = this.shipModel(),
				X = this.shipFrame(),
				hull = '#cfe3ee',
				sp = P(sh.w);
			if (!sp) return;
			const px = sp[2] * 0.055,
				near = clamp((px - 14) / 60, 0, 1);
			if (px < 10) {
				g.fillStyle = hexA(hull, 0.9);
				g.save();
				g.translate(sp[0], sp[1]);
				g.rotate(Math.PI / 4);
				g.fillRect(-2.5, -2.5, 5, 5);
				g.restore();
			} else {
				const Q = M.quads
					.map((q) => {
						const pts = q.slice(0, 4).map((v) => P(X(v)));
						if (pts.some((p) => !p)) return null;
						return { pts, z: pts.reduce((a, p) => a + p[3], 0) / 4, k: q[4] };
					})
					.filter(Boolean)
					.sort((a, b) => b.z - a.z);
				Q.forEach((q) => {
					g.fillStyle =
						q.k === 9
							? 'rgba(14,22,30,.94)'
							: q.k === 8
								? 'rgba(10,16,22,.9)'
								: q.k === 7
									? 'rgba(12,18,24,.92)'
									: 'rgba(' + (8 + q.k * 3) + ',' + (13 + q.k * 3) + ',' + (18 + q.k * 3) + ',.95)';
					g.beginPath();
					q.pts.forEach((p, i) => (i ? g.lineTo(p[0], p[1]) : g.moveTo(p[0], p[1])));
					g.closePath();
					g.fill();
				});
				M.lines.forEach(([A, B, al]) => {
					const p = P(X(A)),
						q = P(X(B));
					if (!p || !q) return;
					g.strokeStyle = hexA(hull, al * (0.35 + 0.5 * near));
					g.lineWidth = clamp(px / 220, 0.5, 1.3);
					g.beginPath();
					g.moveTo(p[0], p[1]);
					g.lineTo(q[0], q[1]);
					g.stroke();
				});
				M.cloud.forEach((v, i) => {
					const p = P(X(v));
					if (!p) return;
					g.fillStyle = hexA(
						i % 5 ? hull : c2,
						(0.25 + 0.45 * near) * (0.7 + 0.3 * Math.sin(t * 2 + i))
					);
					g.fillRect(p[0] - 0.6, p[1] - 0.6, 1.2, 1.2);
				});
				M.slots.forEach((v, i) => {
					const p = P(X(v));
					if (!p) return;
					const lit = this.session ? 0.6 + 0.4 * Math.sin(t * 8 + i) : 0.35;
					g.fillStyle = hexA(c1, lit);
					g.fillRect(p[0] - 1, p[1] - 1, 2, 2);
				});
				const burn = this.session ? 1 : 0.6,
					eng = '#cfe8ff';
				M.nozzles.forEach((n, i) => {
					const p = P(X(n));
					if (!p) return;
					const r = clamp(px * 0.026, 0.8, 7) * (0.9 + 0.1 * Math.sin(t * 23 + i));
					g.fillStyle = hexA(eng, 0.9 * burn);
					g.beginPath();
					g.arc(p[0], p[1], r, 0, TAU);
					g.fill();
					g.fillStyle = hexA('#ffffff', 0.8 * burn);
					g.beginPath();
					g.arc(p[0], p[1], r * 0.45, 0, TAU);
					g.fill();
					for (let k = 1; k < 7; k++) {
						const e = P(
							X([n[0] - k * 0.05 * burn * (1 + 0.2 * Math.sin(t * 9 + k + i)), n[1], n[2]])
						);
						if (!e) continue;
						g.fillStyle = hexA(eng, 0.4 * burn * (1 - k / 7));
						g.beginPath();
						g.arc(e[0], e[1], r * (1 - k / 9), 0, TAU);
						g.fill();
					}
				});
				if (px > 24)
					M.win.forEach((v, i) => {
						if (Math.sin(t * 0.9 + i * 1.7) < -0.75) return;
						const p = P(X(v));
						if (!p) return;
						g.fillStyle = hexA(i % 7 ? '#ffd9a0' : '#cfe8ff', 0.55 + 0.35 * near);
						g.fillRect(p[0] - 0.6, p[1] - 0.6, 1.2, 1.2);
					});
				M.lights.forEach(([x, y, z, col], i) => {
					const on = Math.sin(t * (i === 2 ? 6 : 2.2) + i) > 0.4;
					if (!on) return;
					const p = P(X([x, y, z]));
					if (!p) return;
					g.fillStyle = col;
					g.beginPath();
					g.arc(p[0], p[1], clamp(px * 0.012, 1, 3), 0, TAU);
					g.fill();
				});
				if (near > 0.2) {
					g.save();
					for (let k = 0; k < 24; k++) {
						const a = (k * TAU) / 24 + t * 0.2,
							A = X([-0.02, Math.cos(a) * 0.16, Math.sin(a) * 0.16]),
							B = X([-0.02, Math.cos(a) * 0.175, Math.sin(a) * 0.175]),
							p = P(A),
							q = P(B);
						if (!p || !q) continue;
						g.strokeStyle = hexA(c2, 0.35 * near * (k % 6 === 0 ? 1.6 : 1));
						g.lineWidth = 1;
						g.beginPath();
						g.moveTo(p[0], p[1]);
						g.lineTo(q[0], q[1]);
						g.stroke();
					}
					g.restore();
				}
			}
			{
				const FS = this.fleetSize(),
					S = this.session,
					goneE = S ? S.ne : this.returning ? this.returning.ne : 0,
					goneD = S ? S.n : this.returning ? this.returning.n : 0,
					RS = S || this.returning,
					TE = RS && RS.E0 != null ? RS.E0 : FS.escorts + goneE,
					TD = RS && RS.D0 != null ? RS.D0 : FS.dust + goneD,
					EM = this.escortModel(),
					fwd = [-Math.cos(sh.ang), 0, -Math.sin(sh.ang)];
				for (let i = goneE; i < TE && i < 16; i++) {
					const hp = this.fleetHome(i, 'e', t),
						p = P(hp);
					if (!p) continue;
					const epx = p[2] * 0.012;
					if (epx < 6) {
						g.fillStyle = hexA('#cfe3ee', 0.9);
						g.fillRect(p[0] - 1.2, p[1] - 1.2, 2.4, 2.4);
						g.fillStyle = hexA('#cfe8ff', 0.7);
						g.fillRect(p[0] - 2.5, p[1] - 0.5, 1.2, 1.2);
						continue;
					}
					const XF = this.frameAt(hp, fwd, 0.012, Math.sin(t * 0.4 + i) * 0.05);
					EM.lines.forEach(([A, B]) => {
						const a1 = P(XF(A)),
							b1 = P(XF(B));
						if (!a1 || !b1) return;
						g.strokeStyle = hexA('#cfe3ee', clamp(0.25 + epx / 120, 0.25, 0.8));
						g.lineWidth = 0.8;
						g.beginPath();
						g.moveTo(a1[0], a1[1]);
						g.lineTo(b1[0], b1[1]);
						g.stroke();
					});
					EM.eng.forEach((q) => {
						const e = P(XF(q));
						if (e) {
							g.fillStyle = hexA('#cfe8ff', 0.85);
							g.beginPath();
							g.arc(e[0], e[1], clamp(epx * 0.03, 1, 3), 0, TAU);
							g.fill();
						}
					});
					EM.win.forEach((q, k) => {
						if (Math.sin(t * 1.3 + k + i) < -0.6) return;
						const e = P(XF(q));
						if (e) {
							g.fillStyle = hexA('#ffd9a0', 0.8);
							g.fillRect(e[0] - 0.5, e[1] - 0.5, 1, 1);
						}
					});
				}
				const rtH = now(),
					MS = [
						[0.4, 0.12, 0.15],
						[0.4, 0.12, -0.15],
						[0, 0.2, 0.2],
						[0, 0.2, -0.2],
						[-0.35, 0.15, 0.3],
						[-0.35, 0.15, -0.3],
						[-0.1, -0.22, 0],
						[0.2, -0.18, 0.12],
						[0.2, -0.18, -0.12],
						[-0.55, 0, 0.45],
						[-0.55, 0, -0.45]
					].map((q) => [q[0] * 1.15, q[1] * 1.25, q[2] * 1.25]),
					FC = X([-0.2, 0, 0]);
				const hostOf = (i) => {
					const r = rnd(i * 19 + 3),
						kind = r(),
						k = Math.floor(r() * 1e3);
					return kind < 0.13 || kind < 0.52 || !TE ? -1 : k % TE;
				};
				const dk = TD + '|' + goneD + '|' + goneE;
				if (this._depKey !== dk) {
					const sc = [];
					for (let i = 0; i < TD; i++) {
						const hI = hostOf(i);
						sc.push([(hI >= 0 && hI < goneE ? 0 : 1) + ((i * 0.6180339887) % 1), i]);
					}
					sc.sort((x, y) => x[0] - y[0]);
					this._dep = new Set(sc.slice(0, goneD).map((x) => x[1]));
					this._depKey = dk;
				}
				const homeOf = (i, rr) => {
					const r = rnd(i * 19 + 3),
						kind = r(),
						k = Math.floor(r() * 1e3);
					let lead,
						R = 0.007,
						dir = k % 2 ? 1 : -1;
					if (kind < 0.13) {
						lead = FC;
						R = 0.035 + 0.025 * r();
					} else if (kind < 0.52 || !TE || k % TE < goneE) {
						lead = X(MS[k % MS.length]);
						R = 0.007 + 0.004 * r();
					} else {
						lead = this.fleetHome(k % TE, 'e', t);
						R = 0.006;
					}
					return this.member(
						this.weave(lead, k % 37, 77, rr * (kind < 0.13 ? 0.5 : 1.4), R, dir),
						i,
						5,
						rr,
						kind < 0.13 ? 0.008 : 0.0035
					);
				};
				for (let i = 0; i < TD && i < 400; i++) {
					if (this._dep.has(i)) continue;
					const q = homeOf(i, rtH),
						p = P(q);
					if (!p) continue;
					const z = clamp(p[2] * 0.00042, 0.8, 2.2);
					if (z > 1.7) {
						const q2 = P(homeOf(i, rtH - 0.06));
						const an = q2 ? Math.atan2(p[1] - q2[1], p[0] - q2[0]) : 0;
						g.save();
						g.translate(p[0], p[1]);
						g.rotate(an);
						g.fillStyle = hexA('#e6f2ff', 0.9);
						g.beginPath();
						g.moveTo(z * 1.6, 0);
						g.lineTo(-z, z * 0.7);
						g.lineTo(-z * 0.5, 0);
						g.lineTo(-z, -z * 0.7);
						g.closePath();
						g.fill();
						g.fillStyle = hexA(c2, 0.7);
						g.fillRect(-z * 1.4, -0.5, z * 0.6, 1);
						g.restore();
					} else {
						g.fillStyle = hexA(i % 4 ? '#dfefff' : c2, 0.6 + 0.3 * Math.sin(t * 2 + i));
						g.fillRect(p[0] - z / 2, p[1] - z / 2, z, z);
					}
				}
			}
			// sensor lines: the ship can reach all three systems
			if (this.focus === sh)
				this.root.kids.forEach((co) => {
					const q = P(co.w);
					if (!q) return;
					g.setLineDash([2, 7]);
					g.strokeStyle = hexA(c2, 0.22);
					g.lineWidth = 1;
					g.beginPath();
					g.moveTo(sp[0], sp[1]);
					g.lineTo(q[0], q[1]);
					g.stroke();
					g.setLineDash([]);
				});
			// who and where you are
			const b = this.budget(),
				tg = this.session ? this.session.tg : this.lockT,
				big = this.focus === sh || this.hover === sh;
			if (this.focus !== sh) {
				txt(g, 'YOU', sp[0] + 10, sp[1] - 6, hexA(c1, 0.95), 10, true);
				txt(g, (b.left / 60).toFixed(1) + ' h', sp[0] + 10, sp[1] + 7, hexA('#ffffff', 0.6), 10);
			}
			this.cmdBtns = null;
			this.hits.push({ x: sp[0], y: sp[1], n: sh, r: Math.max(16, px * 0.5) });
			if (this.flash2 && now() - this.flash2T < 2) txt(g, this.flash2, 14, 76, '#ff4a3a', 12, true);
		},
		drawFleet(g, P, w, h, t, c1, c2, d) {
			const S = this.session,
				red = '#ff4a3a',
				hot = '#ffd28a',
				ours = '#e6f2ff';
			const bez = (A, B, u, lift) => {
				const m = [(A[0] + B[0]) / 2, Math.min(A[1], B[1]) - lift, (A[2] + B[2]) / 2];
				return [0, 1, 2].map((i) => (1 - u) ** 2 * A[i] + 2 * (1 - u) * u * m[i] + u * u * B[i]);
			};
			const dart = (p, q2, col, a, z) => {
				if (!p) return;
				if (z < 1.6 || !q2) {
					g.fillStyle = hexA(col, a);
					g.fillRect(p[0] - z / 2, p[1] - z / 2, z, z);
					return;
				}
				const an = Math.atan2(p[1] - q2[1], p[0] - q2[0]);
				g.save();
				g.translate(p[0], p[1]);
				g.rotate(an);
				g.fillStyle = hexA(col, a);
				g.beginPath();
				g.moveTo(z * 1.6, 0);
				g.lineTo(-z, z * 0.7);
				g.lineTo(-z * 0.5, 0);
				g.lineTo(-z, -z * 0.7);
				g.closePath();
				g.fill();
				g.restore();
			};
			const zOf = (p) => clamp(p[2] * 0.0007, 0.9, 3);
			const tg = S ? S.tg : this.lockT,
				rt = now();
			if (!S && !this.returning && tg && tg.w) {
				const T = tg.w,
					H0 = this.ship.w,
					pts = [];
				for (let k = 0; k <= 24; k++) {
					const p = P(bez(H0, T, k / 24, 0.35));
					if (p) pts.push(p);
				}
				g.setLineDash([2, 7]);
				g.lineDashOffset = -t * 10;
				g.strokeStyle = hexA(c1, 0.3);
				g.lineWidth = 1;
				g.beginPath();
				pts.forEach((p, i) => (i ? g.lineTo(p[0], p[1]) : g.moveTo(p[0], p[1])));
				g.stroke();
				g.setLineDash([]);
				g.lineDashOffset = 0;
				const mp = pts[12];
				if (mp) {
					const F = this.fleetSize();
					txt(
						g,
						'PLANNED · fleet ready: ' + F.escorts + ' escorts, ' + F.dust + ' interceptors',
						mp[0] + 6,
						mp[1] - 4,
						hexA(c1, 0.8),
						10,
						true
					);
				}
			}
			const route = (A, B, col, dir, a) => {
				const pts = [];
				for (let k = 0; k <= 40; k++) {
					const p = P(bez(A, B, k / 40, 0.3));
					if (p) pts.push(p);
				}
				if (pts.length < 2) return;
				const line = () => {
					g.beginPath();
					pts.forEach((p, i) => (i ? g.lineTo(p[0], p[1]) : g.moveTo(p[0], p[1])));
				};
				g.lineCap = 'round';
				[
					[9, 0.05],
					[4, 0.1],
					[1.6, 0.28],
					[0.7, 0.7]
				].forEach(([lw, al]) => {
					g.strokeStyle = hexA(col, al * a);
					g.lineWidth = lw;
					line();
					g.stroke();
				});
				g.lineCap = 'butt';
				for (let j = 0; j < 6; j++) {
					const u = (((rt * 0.07 * dir + j / 6) % 1) + 1) % 1,
						f = u * (pts.length - 1),
						i0 = Math.floor(f),
						p = pts[i0],
						q = pts[Math.min(pts.length - 1, i0 + 1)];
					if (!p || !q) continue;
					const x = lerp(p[0], q[0], f - i0),
						y = lerp(p[1], q[1], f - i0),
						fade = Math.sin(u * Math.PI);
					g.fillStyle = hexA(col, 0.12 * a * fade);
					g.beginPath();
					g.arc(x, y, 7, 0, TAU);
					g.fill();
					g.fillStyle = hexA('#ffffff', 0.85 * a * fade);
					g.beginPath();
					g.arc(x, y, 1.6, 0, TAU);
					g.fill();
				}
				const e = dir > 0 ? pts[pts.length - 1] : pts[0],
					pr = 0.5 + 0.5 * Math.sin(rt * 2.4);
				g.strokeStyle = hexA(col, 0.5 * a);
				g.lineWidth = 1;
				g.beginPath();
				g.arc(e[0], e[1], 9 + pr * 5, 0, TAU);
				g.stroke();
			};
			if (S) {
				const T = S.tg.w,
					el = this.focusClock();
				if (el >= S.dur) {
					this.endSession();
					return;
				}
				const tr = clamp(S.dur * 0.12, 60, 240),
					A0 = this.ship.w,
					front = clamp(el / tr, 0, 1);
				route(A0, T, '#7fd8ff', 1, 1);
				// every interceptor is launched from the carrier's deck and flies the whole way as itself, then joins a squad
				const nSq = clamp(Math.round(S.n / 12), 3, 14),
					trav = tr * 0.6,
					M = this.shipModel(),
					X = this.shipFrame(),
					deck = (i) => {
						const q = X(M.slots[i % M.slots.length]),
							r = rnd(i * 3 + S.seed);
						return [
							q[0] + (r() - 0.5) * 0.004,
							q[1] + (r() - 0.5) * 0.003,
							q[2] + (r() - 0.5) * 0.004
						];
					},
					launch = (i) => S.dur * 0.7 * Math.pow(i / S.n, 1.5);
				const sq = (i, rr) => {
					const k = i % nSq;
					return this.member(
						this.weave(T, k, S.seed, rr, 0.045, k % 2 ? 1 : -1),
						i,
						S.seed,
						rr,
						0.006
					);
				};
				const OUR = [],
					FLY = [];
				for (let i = 0; i < S.n; i++) {
					const l = launch(i);
					if (el < l) continue;
					const u = (el - l) / trav;
					if (u >= 1) {
						OUR.push({ q: sq(i, rt), q2: sq(i, rt - 0.08), i });
						continue;
					}
					const r = rnd(i * 7 + S.seed),
						jit = [(r() - 0.5) * 0.06, (r() - 0.5) * 0.03, (r() - 0.5) * 0.06],
						pos = (uu, rr) => {
							const sn = Math.sin(uu * Math.PI);
							return bez(deck(i), sq(i, rr), uu, 0.3).map((v, k) => v + jit[k] * sn);
						},
						du = ((this.fast ? 60 : 1) * 0.08) / trav;
					FLY.push({ q: pos(u, rt), q2: pos(Math.max(0, u - du), rt - 0.08), i });
				}
				FLY.forEach((f) => {
					const p = P(f.q);
					if (p) dart(p, P(f.q2), f.i % 4 ? ours : c2, 0.85, zOf(p));
				});
				for (let i = 0; i < S.ne; i++) {
					const r = rnd(i * 17 + S.seed + 3),
						delay = tr * 0.1 + r() * tr * 0.2,
						u = clamp((el - delay) / (tr * 0.7), 0, 1),
						C = this.weave(T, i + 40, S.seed, rt * 0.6, 0.07, 1),
						q = u < 1 ? bez(this.fleetHome(i, 'e', t), C, u, 0.3) : C,
						p = P(q);
					if (p) {
						g.fillStyle = hexA('#cfe3ee', 0.95);
						g.fillRect(p[0] - 1.8, p[1] - 1.2, 3.6, 2.4);
						g.fillStyle = hexA('#cfe8ff', 0.85);
						g.fillRect(p[0] - 3.4, p[1] - 0.6, 1.4, 1.2);
					}
				}
				// defenders: red swarms on their own weaving paths, thinning as the session goes on
				const cP = clamp((el - tr) / (S.dur - tr), 0, 1),
					alive = Math.round(S.nd * (1 - 0.92 * ease(cP))),
					nEs = clamp(Math.round(S.nd / 10), 3, 9),
					THEM = [];
				for (let k = 0; k < alive; k++) {
					const sq = k % nEs,
						C = this.weave(T, sq + 100, S.seed, rt, 0.042, sq % 2 ? -1 : 1),
						q = this.member(C, k + 500, S.seed, rt, 0.007),
						C2 = this.weave(T, sq + 100, S.seed, rt - 0.08, 0.042, sq % 2 ? -1 : 1),
						q2 = this.member(C2, k + 500, S.seed, rt - 0.08, 0.007);
					THEM.push({ q, q2, k });
				}
				THEM.forEach((e) => {
					const p = P(e.q);
					e.p = p;
					if (p) dart(p, P(e.q2), red, 0.85, zOf(p) * 1.05);
				});
				OUR.forEach((o) => {
					const p = P(o.q);
					o.p = p;
					if (p) dart(p, P(o.q2), o.i % 4 ? ours : c2, 0.95, zOf(p));
				});
				// dogfights: shots only between ships that are close to each other right now
				if (OUR.length && THEM.length) {
					const lim = Math.min(w, h) * 0.07;
					let shots = 0;
					for (let k = 0; k < OUR.length && shots < 14; k += 3) {
						const o = OUR[k];
						if (!o.p) continue;
						const ph = (rt * 2.2 + o.i * 0.37) % 1;
						if (ph > 0.35) continue;
						let best = null,
							bd = lim;
						for (let m = 0; m < THEM.length; m += 2) {
							const e = THEM[m];
							if (!e.p) continue;
							const dd = Math.hypot(o.p[0] - e.p[0], o.p[1] - e.p[1]);
							if (dd < bd) {
								bd = dd;
								best = e;
							}
						}
						if (!best) continue;
						shots++;
						const mine = o.i % 3 !== 0,
							A = mine ? o.p : best.p,
							B = mine ? best.p : o.p;
						g.strokeStyle = hexA(mine ? hot : red, 0.85 * (1 - ph / 0.35));
						g.lineWidth = 1;
						g.beginPath();
						g.moveTo(A[0], A[1]);
						g.lineTo(lerp(A[0], B[0], 0.85), lerp(A[1], B[1], 0.85));
						g.stroke();
						if (mine && ph < 0.12) {
							g.fillStyle = hexA('#ffffff', 0.85);
							g.fillRect(B[0] - 1.4, B[1] - 1.4, 2.8, 2.8);
						}
					}
				}
				if (S.lastAlive == null) S.lastAlive = alive;
				if (alive < S.lastAlive) {
					for (let k = alive; k < S.lastAlive; k++) {
						const sq = k % nEs;
						this.booms.push({
							q: this.member(
								this.weave(T, sq + 100, S.seed, rt, 0.042, sq % 2 ? -1 : 1),
								k + 500,
								S.seed,
								rt,
								0.007
							),
							s: rt
						});
					}
					S.lastAlive = alive;
				}
				this.booms = (this.booms || []).filter((bm) => rt - bm.s < 1.4);
				this.booms.forEach((bm, k) => {
					const p = P(bm.q);
					if (!p) return;
					const u = (rt - bm.s) / 1.4,
						r = 2 + u * 9;
					g.strokeStyle = hexA(hot, 0.8 * (1 - u));
					g.lineWidth = 1;
					g.beginPath();
					g.arc(p[0], p[1], r, 0, TAU);
					g.stroke();
					for (let j = 0; j < 6; j++) {
						const a = (j * TAU) / 6 + k;
						g.fillStyle = hexA(hot, 1 - u);
						g.fillRect(
							p[0] + Math.cos(a) * r * 1.4 - 0.7,
							p[1] + Math.sin(a) * r * 1.4 - 0.7,
							1.4,
							1.4
						);
					}
				});
				const tp = P(T),
					left = Math.max(0, S.dur - el),
					mm = Math.floor(left / 60),
					ss = Math.floor(left % 60);
				if (tp) {
					txt(
						g,
						!OUR.length
							? 'FIRST WAVE EN ROUTE · ARRIVES IN ' +
									Math.max(1, Math.ceil((trav - el) / 60)) +
									' MIN'
							: 'ENGAGED · ' + mm + ':' + String(ss).padStart(2, '0') + ' OF FOCUS LEFT',
						tp[0],
						tp[1] + 40,
						c1,
						11,
						true,
						'center'
					);
					txt(
						g,
						OUR.length +
							' interceptors engaged · ' +
							FLY.length +
							' inbound · ' +
							(S.n - OUR.length - FLY.length) +
							' waiting on deck · ' +
							S.ne +
							' escorts · ' +
							alive +
							' defenders' +
							(this.fast ? ' · preview 60×' : ''),
						tp[0],
						tp[1] + 54,
						hexA('#ffffff', 0.65),
						10,
						false,
						'center'
					);
				}
			}
			const R = this.returning;
			if (R) {
				const rel = (now() - R.s) * (this.fast ? 60 : 1),
					REST = 300;
				if (rel >= REST) {
					this.returning = null;
				} else {
					const T = R.tg.w,
						M = this.shipModel(),
						X = this.shipFrame(),
						nSq = clamp(Math.round(R.n / 12), 3, 14),
						back = Math.min(120, REST * 0.6);
					route(this.ship.w, T, c2, -1, 0.55);
					for (let i = 0; i < R.n; i++) {
						const k = i % nSq,
							d0 = rnd(i * 5 + R.seed)() * REST * 0.25,
							u = clamp((rel - d0) / back, 0, 1);
						if (u >= 1) continue;
						const from = (rr) =>
								this.member(
									this.weave(T, k, R.seed, rr, 0.045, k % 2 ? 1 : -1),
									i,
									R.seed,
									rr,
									0.006
								),
							home = X(M.slots[i % M.slots.length]),
							pos = (uu, rr) => (uu <= 0 ? from(rr) : bez(from(rr), home, uu, 0.3)),
							du = ((this.fast ? 60 : 1) * 0.08) / back,
							q = pos(u, rt),
							p = P(q);
						if (p)
							dart(p, P(pos(Math.max(0, u - du), rt - 0.08)), ours, u > 0 ? 0.8 : 0.55, zOf(p));
					}
					const tp = P(T);
					if (tp)
						txt(
							g,
							'REST · FLEET RETURNING · ' +
								Math.floor((REST - rel) / 60) +
								':' +
								String(Math.floor((REST - rel) % 60)).padStart(2, '0'),
							tp[0],
							tp[1] + 40,
							hexA(c2, 0.9),
							11,
							true,
							'center'
						);
				}
			}
		},
		click(x, y) {
			if (anim?.click(x, y)) return;
			if (this.cmdBtns) {
				const cb = this.cmdBtns.find(
					(q) => x >= q.x && x <= q.x + q.w && y >= q.y && y <= q.y + q.h
				);
				if (cb) {
					if (cb.act === 'atk') this.attack();
					else if (cb.act === 'fast') {
						this.fast = !this.fast;
						onChange?.();
					} else if (cb.act === 'leave') this.setFocus(this.root, true);
					else {
						this.hours = clamp((this.hours ?? 4) + (cb.act === 'hp' ? 0.5 : -0.5), 0, 10);
						onChange?.();
					}
					this.lastAct = now();
					return;
				}
			}
			if (this.battle && this.hud) {
				const hb = this.hud.find((b) => x >= b.x && x <= b.x + b.w && y >= b.y && y <= b.y + b.h);
				if (hb) {
					this.setFocus(this.root.kids[hb.sg.ci].kids[hb.sg.u.j], true);
					return;
				}
			}
			let best = null,
				bd = 1e9;
			for (const h of this.hits) {
				const dd = Math.hypot(h.x - x, h.y - y);
				if (dd < h.r && dd - h.n.depth * 4 < bd) {
					bd = dd - h.n.depth * 4;
					best = h.n;
				}
			}
			if (!best) return;
			if (best === this.focus && !best.kids.length && !best.ship) {
				this.flash = best.n;
				this.flashT = now();
			}
			this.setFocus(best, true);
		},
		key(e) {
			if (anim?.key(e)) return true;
			if (e.key === 'ArrowRight') {
				this.step(1);
				return true;
			}
			if (e.key === 'ArrowLeft') {
				this.step(-1);
				return true;
			}
			if (e.key === 'Escape' || e.key === 'Backspace') {
				this.back();
				return true;
			}
			return false;
		},
		wheel(dy) {
			this.tD = clamp(this.tD * Math.exp(dy * 0.0015), 0.03, 14);
			this.lastAct = now();
		},
		back() {
			if (this.focus.parent) this.setFocus(this.focus.parent, true);
		}
	};

	swarm.init();

	// the Study page's side of it: selection, styles, pointer input and the canvas loop
	const keyOf = (n) => {
		let k = n;
		while (k && !k.key && k.depth > 0) k = k.parent;
		return (k && k.key) || null;
	};
	const byKey = new Map(swarm.nodes.filter((n) => n.key).map((n) => [n.key, n]));
	const setFocus0 = swarm.setFocus.bind(swarm);
	swarm.setFocus = (n, manual) => {
		setFocus0(n, manual);
		if (manual && n && !n.ship) onSelect?.(keyOf(n));
		onChange?.();
	};
	swarm.setSelected = (key) => {
		const n = key && byKey.get(key);
		if (n && n !== swarm.focus && keyOf(swarm.focus) !== key) setFocus0(n, false);
	};
	swarm.showCourse = (key) => {
		if (swarm.focus === swarm.ship) return;
		setFocus0((key && byKey.get(key)) || swarm.root, false);
	};
	swarm.setStyle = (id) => {
		if (PAL[id]) {
			pal = id;
			onChange?.();
		}
	};
	swarm.style = () => pal;
	swarm.colors = () => C();
	swarm.drag = (dx, dy) => {
		swarm.dragOn = true;
		swarm.cam.yaw += dx * 0.008;
		swarm.cam.pitch = clamp(swarm.cam.pitch + dy * 0.006, -0.2, 1.2);
		swarm.lastAct = now();
	};

	// ---- the bridge: one command view for the whole swarm, information in its corners ----
	swarm.commandPanel = function (g, w, h, t, c1, c2, pw) {
		const S = this.session,
			b = this.budget(),
			FS = this.fleetSize(),
			tg = S ? S.tg : this.lockT,
			red = '#ff4a3a',
			W = w - pw,
			M = 22,
			dim = hexA('#ffffff', 0.45),
			hud = hexA(c2, 0.75),
			aboard = this.focus === this.ship;
		const u = tg ? table.unitsFor(tg.parent.idx)[tg.idx] : null,
			el = S ? this.focusClock() : 0,
			tr = S ? clamp(S.dur * 0.12, 60, 240) : 0,
			R = this.returning,
			rest = R ? Math.max(0, 300 - (now() - R.s) * (this.fast ? 60 : 1)) : 0,
			state = S ? (el < tr * 0.6 ? 'EN ROUTE' : 'ENGAGED') : R ? 'RESTING' : 'STANDING BY',
			sc = S ? (el < tr * 0.6 ? c1 : red) : R ? c2 : hexA('#ffffff', 0.6),
			mmss = (v) => Math.floor(v / 60) + ':' + String(Math.floor(v % 60)).padStart(2, '0');
		// visor frame: corner brackets, a faint reticle, a thin rule along each edge
		g.lineWidth = 1;
		[
			[M, M, 1, 1],
			[W - M, M, -1, 1],
			[M, h - M, 1, -1],
			[W - M, h - M, -1, -1]
		].forEach(([x, y, sx, sy]) => {
			g.strokeStyle = hexA(c2, 0.4);
			g.beginPath();
			g.moveTo(x, y + sy * 46);
			g.lineTo(x, y);
			g.lineTo(x + sx * 46, y);
			g.stroke();
			g.fillStyle = hexA(c2, 0.5);
			g.fillRect(x + sx * 50 - 1, y - 1, 2, 2);
		});
		g.strokeStyle = hexA(c2, 0.07);
		g.beginPath();
		g.moveTo(M + 70, M);
		g.lineTo(W - M - 70, M);
		g.moveTo(M + 70, h - M);
		g.lineTo(W - M - 70, h - M);
		g.stroke();
		const cx = W / 2,
			cy = h / 2;
		g.strokeStyle = hexA(c2, aboard ? 0.18 : 0.1);
		[
			[-1, 0],
			[1, 0],
			[0, -1],
			[0, 1]
		].forEach(([dx, dy]) => {
			g.beginPath();
			g.moveTo(cx + dx * 14, cy + dy * 14);
			g.lineTo(cx + dx * 26, cy + dy * 26);
			g.stroke();
		});
		this.cmdBtns = [];
		// a control is a line of HUD text with a hairline under it; hover brightens it
		const link = (lab, x, y, act, align, dis, on, size = 11) => {
			g.font = '600 ' + size + "px 'IBM Plex Sans',system-ui,sans-serif";
			const tw = g.measureText(lab).width,
				x0 = align === 'right' ? x - tw : x,
				hov = this.cmdHover === act;
			txt(g, lab, x0, y, dis ? hexA('#ffffff', 0.25) : on ? c1 : hov ? '#ffffff' : hud, size, true);
			if (!dis) {
				g.strokeStyle = hexA(on ? c1 : c2, hov ? 0.9 : on ? 0.7 : 0.3);
				g.beginPath();
				g.moveTo(x0, y + 4);
				g.lineTo(x0 + tw, y + 4);
				g.stroke();
				this.cmdBtns.push({ x: x0 - 4, y: y - 13, w: tw + 8, h: 20, act });
			}
			return tw;
		};
		// top left: command state, where you are, the target
		let y = M + 22;
		txt(g, 'COMMAND · MOTHERSHIP', M + 10, y, hud, 10, true);
		y += 20;
		g.fillStyle = sc;
		g.beginPath();
		g.arc(M + 14, y - 4, 3.5 + (S ? Math.sin(t * 5) : 0), 0, TAU);
		g.fill();
		txt(g, state, M + 24, y, sc, 13, true);
		y += 22;
		const loc = [];
		for (let f = this.focus; f && f.depth >= 0; f = f.parent) loc.unshift(f.n);
		txt(g, 'LOCATION', M + 10, y, dim, 9, true);
		y += 15;
		let ls = aboard ? 'On the bridge' : loc.length ? loc.join('  ›  ') : 'All courses';
		g.font = "12px 'IBM Plex Sans',system-ui,sans-serif";
		while (g.measureText(ls).width > 300 && ls.length > 10) ls = '…' + ls.slice(2);
		txt(g, ls, M + 10, y, '#e6eef3', 12);
		y += 22;
		txt(g, 'TARGET', M + 10, y, dim, 9, true);
		y += 16;
		txt(g, tg ? tg.n : 'none · fly to a topic', M + 10, y, tg ? '#ffffff' : dim, 13, !!tg);
		if (u)
			txt(
				g,
				u.ready === 0 ? '  not taught yet' : '  ' + Math.round(u.ready * 100) + '% ready',
				M + 10 + g.measureText(tg.n).width + 4,
				y,
				u.ready < 0.4 ? red : hexA('#ffffff', 0.7),
				11
			);
		// top right: focus time, hours, style, radar
		const lf = Math.max(0, b.left - (S ? S.m : 0));
		y = M + 22;
		txt(g, 'FOCUS TODAY', W - M - 10, y, hud, 10, true, 'right');
		y += 30;
		txt(g, (lf / 60).toFixed(1) + ' h', W - M - 10, y, '#ffffff', 24, true, 'right');
		y += 14;
		txt(
			g,
			'of ' + (b.total / 60).toFixed(1) + ' h' + (S ? ' · ' + S.m + ' min in use' : ''),
			W - M - 10,
			y,
			dim,
			10,
			false,
			'right'
		);
		y += 10;
		g.fillStyle = 'rgba(255,255,255,.12)';
		g.fillRect(W - M - 150, y, 140, 2);
		g.fillStyle = c1;
		g.fillRect(W - M - 150, y, 140 * (b.total ? lf / b.total : 0), 2);
		y += 22;
		const tw = link('+ hour', W - M - 10, y, 'hp', 'right');
		link('− hour', W - M - 10 - tw - 16, y, 'hm', 'right');
		y += 22;
		let xs = W - M - 10;
		for (let i = STYLES.length - 1; i >= 0; i--) {
			const st = STYLES[i];
			xs -=
				link(st.label.toUpperCase(), xs, y, 'st:' + st.id, 'right', false, pal === st.id, 9) + 10;
		}
		txt(g, 'STYLE', xs, y, dim, 9, true, 'right');
		this.radar(g, W - M - 72, y + 82, 60, t, c1, c2);
		// bottom left: the fleet
		y = h - M - 74;
		txt(g, 'FLEET', M + 10, y, hud, 10, true);
		y += 18;
		txt(
			g,
			'Home: ' +
				Math.max(0, FS.escorts - (S ? S.ne : 0)) +
				' escorts · ' +
				Math.max(0, FS.dust - (S ? S.n : 0)) +
				' interceptors',
			M + 10,
			y,
			'#e6eef3',
			11
		);
		y += 16;
		txt(
			g,
			S
				? 'Deployed: ' + S.ne + ' escorts · ' + S.n + ' interceptors'
				: R
					? 'Returning: ' + R.n + ' interceptors'
					: 'All docked',
			M + 10,
			y,
			S ? c1 : R ? c2 : dim,
			11
		);
		y += 16;
		txt(g, 'More hours today, bigger fleet', M + 10, y, hexA('#ffffff', 0.3), 10);
		// bottom right: the clock and the orders
		y = h - M - 92;
		txt(g, S ? 'SESSION' : R ? 'REST' : 'NEXT SESSION', W - M - 10, y, hud, 10, true, 'right');
		y += 28;
		txt(
			g,
			S ? mmss(Math.max(0, S.dur - el)) : R ? mmss(rest) : Math.min(25, b.left) + ':00',
			W - M - 10,
			y,
			S ? c1 : R ? c2 : '#ffffff',
			22,
			true,
			'right'
		);
		if (S) {
			g.fillStyle = 'rgba(255,255,255,.12)';
			g.fillRect(W - M - 150, y + 8, 140, 2);
			g.fillStyle = c1;
			g.fillRect(W - M - 150, y + 8, 140 * clamp(el / S.dur, 0, 1), 2);
		}
		y += 28;
		let xr = W - M - 10;
		xr -=
			link(this.battle ? 'BATTLE ON' : 'BATTLE OFF', xr, y, 'bt', 'right', false, this.battle) + 18;
		link(this.fast ? 'PREVIEW 60× ON' : 'PREVIEW 60×', xr, y, 'fast', 'right', false, this.fast);
		y += 20;
		xr = W - M - 10;
		xr -= link(aboard ? 'LEAVE THE BRIDGE' : 'TO THE BRIDGE', xr, y, 'board', 'right') + 18;
		link(
			S ? 'ATTACKING' : R ? 'RESTING' : 'ATTACK · 25 MIN',
			xr,
			y,
			'atk',
			'right',
			!this.battle || !!S || !!R || !u || u.ready === 0 || b.left < 10,
			!!S
		);
		// bottom centre: a scan of whatever you are looking at
		const f = this.hover || this.focus;
		if (f && f.depth >= 0 && !f.ship) {
			const lines = [];
			if (f.depth === 0)
				lines.push(f.kids.length + ' topics' + (EXAMS[f.n] ? ' · ' + EXAMS[f.n].label : ''));
			else if (f.depth === 1) {
				const uu = table.unitsFor(f.parent.idx)[f.idx];
				lines.push(
					(uu.ready === 0 ? 'not taught yet' : Math.round(uu.ready * 100) + '% ready') +
						' · taught week ' +
						uu.taught +
						' · ' +
						f.kids.length +
						' ideas'
				);
			} else if (f.depth === 2)
				lines.push(f.anim ? 'Animation' : (f.mats || []).length + ' study materials');
			else if (f.mat && f.mat[2])
				lines.push(f.mat[2].length > 90 ? f.mat[2].slice(0, 88) + '…' : f.mat[2]);
			const by = h - M - 46;
			txt(g, 'SCAN · ' + KIND[f.depth], cx, by, hud, 9, true, 'center');
			txt(g, f.n, cx, by + 18, '#ffffff', 14, true, 'center');
			if (lines[0]) txt(g, lines[0], cx, by + 34, hexA('#ffffff', 0.6), 11, false, 'center');
		}
	};
	// radar: a top-down map of the courses, your carrier, where you look and the target
	swarm.radar = function (g, x, y, r, t, c1, c2) {
		const k = r / 3.1,
			at = (w) => [x + w[0] * k, y + w[2] * k];
		g.strokeStyle = hexA(c2, 0.35);
		g.lineWidth = 1;
		g.beginPath();
		g.arc(x, y, r, 0, TAU);
		g.stroke();
		g.strokeStyle = hexA(c2, 0.14);
		g.beginPath();
		g.arc(x, y, r * 0.5, 0, TAU);
		g.moveTo(x - r, y);
		g.lineTo(x + r, y);
		g.moveTo(x, y - r);
		g.lineTo(x, y + r);
		g.stroke();
		if (!reduce) {
			const a = t * 1.2;
			g.strokeStyle = hexA(c2, 0.3);
			g.beginPath();
			g.moveTo(x, y);
			g.lineTo(x + Math.cos(a) * r, y + Math.sin(a) * r);
			g.stroke();
		}
		txt(g, 'RADAR', x - r, y - r - 6, hexA('#ffffff', 0.45), 9, true);
		let fc = this.focus;
		while (fc && fc.depth > 0) fc = fc.parent;
		this.root.kids.forEach((c, i) => {
			if (!c.w) return;
			const p = at(c.w),
				on = fc === c,
				col = courseCol(i);
			if (on)
				c.kids.forEach((tp) => {
					if (!tp.w) return;
					const q = at(tp.w);
					g.fillStyle = hexA(col, 0.6);
					g.fillRect(q[0] - 0.8, q[1] - 0.8, 1.6, 1.6);
				});
			g.fillStyle = hexA(col, on ? 1 : 0.75);
			g.beginPath();
			g.arc(p[0], p[1], on ? 4.5 : 3.5, 0, TAU);
			g.fill();
			txt(g, c.n, p[0], p[1] + 13, hexA('#ffffff', on ? 0.9 : 0.5), 9, on, 'center');
			this.cmdBtns.push({ x: p[0] - 10, y: p[1] - 10, w: 20, h: 20, act: 'go:' + i });
		});
		const tg = this.session ? this.session.tg : this.lockT;
		const sp = at(this.ship.w);
		if (tg && tg.w) {
			const q = at(tg.w);
			g.strokeStyle = hexA('#ff4a3a', 0.8);
			g.beginPath();
			g.arc(q[0], q[1], 5 + (reduce ? 0 : Math.sin(t * 4)), 0, TAU);
			g.stroke();
			if (this.session) {
				g.setLineDash([2, 3]);
				g.strokeStyle = hexA(c1, 0.7);
				g.beginPath();
				g.moveTo(sp[0], sp[1]);
				g.lineTo(q[0], q[1]);
				g.stroke();
				g.setLineDash([]);
			}
		}
		g.fillStyle = c2;
		g.beginPath();
		g.moveTo(sp[0], sp[1] - 4);
		g.lineTo(sp[0] + 3.5, sp[1] + 3);
		g.lineTo(sp[0] - 3.5, sp[1] + 3);
		g.closePath();
		g.fill();
		txt(g, 'YOU', sp[0] + 6, sp[1] + 3, hexA(c2, 0.9), 8, true);
		this.cmdBtns.push({ x: sp[0] - 9, y: sp[1] - 9, w: 18, h: 18, act: 'board' });
		const cp = this.camPos(),
			cc = at(cp),
			fx = this.cam.t[0] - cp[0],
			fz = this.cam.t[2] - cp[2],
			an = Math.atan2(fz, fx),
			px = clamp(cc[0], x - r, x + r),
			py = clamp(cc[1], y - r, y + r);
		g.fillStyle = hexA('#ffffff', 0.12);
		g.beginPath();
		g.moveTo(px, py);
		g.arc(px, py, r * 0.42, an - 0.45, an + 0.45);
		g.closePath();
		g.fill();
		g.strokeStyle = '#ffffff';
		g.beginPath();
		g.arc(px, py, 2.2, 0, TAU);
		g.stroke();
	};
	const click0 = swarm.click.bind(swarm);
	swarm.click = function (x, y) {
		const cb = (this.cmdBtns || []).find(
			(q) => x >= q.x && x <= q.x + q.w && y >= q.y && y <= q.y + q.h
		);
		if (cb && /^(bt|board|st:|go:)/.test(cb.act)) {
			if (cb.act === 'bt') this.battle = !this.battle;
			else if (cb.act === 'board')
				this.setFocus(this.focus === this.ship ? this.lockT || this.root : this.ship, true);
			else if (cb.act.startsWith('st:')) this.setStyle(cb.act.slice(3));
			else this.setFocus(this.root.kids[+cb.act.slice(3)], true);
			this.lastAct = now();
			onChange?.();
			return;
		}
		click0(x, y);
		onChange?.();
	};
	const draw0 = swarm.draw.bind(swarm);
	swarm.draw = (g, w, h, t, dt, rd) => {
		reduce = !!rd;
		if (!swarm.dragging) swarm.dragOn = false;
		draw0(g, w, h, t, dt);
		grain(g, w, h, t);
	};
	return swarm;
}
