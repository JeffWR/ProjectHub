// Knowledge graph: the study tree as a flat galaxy seen at an angle. Foundations sit in
// the centre, each course is a core point in its own sector, its topics spiral out around
// it in teaching order, and each topic's subtopics orbit it as moons. Soft curves join
// Foundations > course > topic. Hover lights a node's path back to the centre; click
// opens its notes. The layout half is pure (buildGraph).
import { TAU, clamp, lerp, now, hexA, txt } from './common.js';
import { linkMap } from './links.js';

const K = 0.714; // vertical squash of the plane, used to keep orbits apart on screen

/** Tree root from buildTree -> { cores, topics } with positions in polar (r, th). */
export function buildGraph(treeRoot) {
	const courses = treeRoot.children;
	const cores = courses.map((c, ci) => {
		const th = -Math.PI / 2 + (ci * TAU) / Math.max(1, courses.length);
		return {
			key: c.node_key,
			n: c.title,
			course: c.course,
			kind: 'course',
			ci,
			r: 0.7,
			th,
			x: 0.7 * Math.cos(th),
			y: 0.7 * Math.sin(th) * K
		};
	});
	const N = [];
	courses.forEach((c, ci) => {
		const co = cores[ci];
		c.children.forEach((tp, j) => {
			const a = co.th + Math.PI + j * 2.39996,
				rl = 0.12 + 0.062 * Math.sqrt(j + 0.5);
			const subs = tp.children.map((sb) => ({ key: sb.node_key, n: sb.title, kind: 'sub' }));
			N.push({
				key: tp.node_key,
				n: tp.title,
				kind: 'topic',
				ci,
				j,
				subs,
				core: co,
				ro: 0.03 + 0.0042 * subs.length,
				x: co.x + Math.cos(a) * rl,
				y: co.y + Math.sin(a) * rl,
				rl
			});
		});
	});
	// push apart until no two orbits overlap, keeping each topic near its own core
	for (let it = 0; it < 360; it++) {
		const F = N.map(() => [0, 0]);
		for (let i = 0; i < N.length; i++)
			for (let k = i + 1; k < N.length; k++) {
				const A = N[i],
					B = N[k],
					dx = B.x - A.x,
					dy = B.y - A.y,
					d = Math.hypot(dx, dy) || 1e-4;
				const need = (A.ro + B.ro) * 1.22 + (A.ci === B.ci ? 0.018 : 0.08);
				if (d < need) {
					const pu = (need - d) * 0.5;
					F[i][0] -= (dx / d) * pu;
					F[i][1] -= (dy / d) * pu;
					F[k][0] += (dx / d) * pu;
					F[k][1] += (dy / d) * pu;
				}
			}
		N.forEach((n, i) => {
			cores.forEach((co) => {
				const dx = n.x - co.x,
					dy = n.y - co.y,
					d = Math.hypot(dx, dy) || 1e-4,
					own = co === n.core,
					keep = own ? 0.085 + n.ro : 0.34;
				if (d < keep) {
					F[i][0] += (dx / d) * (keep - d) * 0.5;
					F[i][1] += (dy / d) * (keep - d) * 0.5;
				}
				if (own && d > n.rl) {
					F[i][0] -= (dx / d) * (d - n.rl) * 0.04;
					F[i][1] -= (dy / d) * (d - n.rl) * 0.04;
				}
			});
			const d = Math.hypot(n.x, n.y);
			if (d < 0.2 && d > 0) {
				F[i][0] += (n.x / d) * (0.2 - d) * 0.5;
				F[i][1] += (n.y / d) * (0.2 - d) * 0.5;
			}
		});
		N.forEach((n, i) => {
			n.x += F[i][0];
			n.y += F[i][1];
		});
	}
	N.forEach((n) => {
		n.r = Math.hypot(n.x, n.y / K);
		n.th = Math.atan2(n.y / K, n.x);
	});
	return { cores, topics: N };
}

/**
 * @param {{ colorOf: (course: string) => string, onSelect: (key: string|null) => void, accent?: string }} opts
 */
export function createGraph({ colorOf, onSelect, accent = '#ff8a3a' }) {
	const v = {
		cam: { fr: 0, ft: 0, s: 0.82 },
		tgt: { fr: 0, ft: 0, s: 0.82 },
		sel: null,
		selSub: null,
		hover: null,
		hits: [],
		pulses: [],
		nextP: 0,
		start: 0,
		born: 0,
		cores: [],
		topics: [],
		byKey: new Map(),
		dragging: false
	};
	v.setTree = (treeRoot) => {
		const b = buildGraph(treeRoot);
		v.cores = b.cores;
		v.topics = b.topics;
		v.byKey = new Map();
		b.cores.forEach((c) => v.byKey.set(c.key, c));
		b.topics.forEach((n) => {
			v.byKey.set(n.key, n);
			n.subs.forEach((s) => {
				s.top = n;
				v.byKey.set(s.key, s);
			});
		});
		v.links = linkMap(b.topics);
		v.sel = null;
		v.selSub = null;
	};
	const flyTo = (n) => {
		if (!n) {
			v.sel = null;
			v.selSub = null;
			v.tgt = { fr: 0, ft: 0, s: 0.82 };
			return;
		}
		if (n.kind === 'course') {
			v.sel = null;
			v.selSub = null;
			v.tgt = { fr: n.r, ft: n.th, s: 1.9 };
			return;
		}
		const top = n.kind === 'sub' ? n.top : n;
		if (v.sel !== top) v.born = now();
		v.sel = top;
		v.selSub = n.kind === 'sub' ? n : null;
		v.tgt = { fr: top.r, ft: top.th, s: n.kind === 'sub' ? 3 : 2.4 };
	};
	/** The page's selection (a node_key), or null for the overview. */
	v.setSelected = (key) => {
		const n = key ? v.byKey.get(key) : null;
		const cur = v.selSub || v.sel;
		if (n && n === cur) return;
		if (!n && !cur) return;
		flyTo(n);
	};
	v.showCourse = (key) => flyTo(key ? v.byKey.get(key) : null);

	v.draw = (g, w, h, t, dt, reduce) => {
		if (!v.start) v.start = t;
		const grow = reduce ? 1 : clamp((t - v.start) / 3, 0, 1),
			kk = 1 - Math.exp(-dt * 2.4);
		v.cam.fr = lerp(v.cam.fr, v.tgt.fr, kk);
		v.cam.ft = lerp(v.cam.ft, v.tgt.ft, kk);
		v.cam.s = Math.exp(lerp(Math.log(v.cam.s), Math.log(v.tgt.s), kk));
		g.fillStyle = '#05080b';
		g.fillRect(0, 0, w, h);
		const sq = 0.44,
			E = sq * 1.4,
			R = Math.min(w * 0.46, h) * v.cam.s,
			rot = reduce ? 0 : t * 0.015,
			cx = w * 0.5,
			cy = h * 0.52;
		const raw = (r, th) => [Math.cos(th + rot) * r * R, Math.sin(th + rot) * r * R * sq],
			off = raw(v.cam.fr, v.cam.ft);
		const P = (r, th) => {
			const p = raw(r, th);
			return [cx + p[0] - off[0], cy + p[1] - off[1]];
		};
		v.lastV = { cx, cy, R, off, rot, sq };
		v.hits = [];
		const reach = grow * 1.4,
			c0 = P(0, 0),
			grid = '#7fb8d6';
		for (const k of [0.25, 0.5, 0.75, 1]) {
			g.strokeStyle = hexA(grid, 0.1);
			g.lineWidth = 1;
			g.beginPath();
			g.ellipse(c0[0], c0[1], R * k, R * k * sq, 0, 0, TAU);
			g.stroke();
		}
		for (let k = 0; k < 36; k++) {
			const a = (k * TAU) / 36,
				p = P(0.12, a),
				q = P(1, a);
			g.strokeStyle = hexA(grid, 0.04);
			g.beginPath();
			g.moveTo(p[0], p[1]);
			g.lineTo(q[0], q[1]);
			g.stroke();
		}
		// auto-open the topic nearest the centre once zoomed in
		let auto = null;
		if (!v.sel && v.cam.s > 1.8) {
			let bd = 1e9;
			v.topics.forEach((n) => {
				const q = P(n.r, n.th),
					dd = Math.hypot(q[0] - cx, q[1] - cy);
				if (dd < bd) {
					bd = dd;
					auto = n;
				}
			});
			if (bd > Math.min(w, h) * 0.45) auto = null;
		}
		if (auto !== v.auto) {
			v.auto = auto;
			if (auto) v.born = now();
		}
		const S = v.sel || auto,
			H = v.hover;
		const path = new Set();
		const lit = H || v.selSub || v.sel;
		if (lit) {
			const top = lit.kind === 'sub' ? lit.top : lit;
			path.add(lit);
			if (top) {
				path.add(top);
				if (top.core) path.add(top.core);
			}
		}
		// linked topics in other courses light up too, with their course core; no names
		const linked = [];
		if (lit) {
			const top = lit.kind === 'sub' ? lit.top : lit;
			((top && v.links?.get(top.key)) || []).forEach((k) => {
				const pn = v.byKey.get(k);
				if (!pn || pn.kind === 'sub') return;
				linked.push([top, pn]);
				path.add(pn);
				if (pn.core) path.add(pn.core);
			});
		}
		const isLinked = new Set(linked.map((x) => x[1]));
		const any = path.size > 0;
		const cv = (A, B, bend) => {
			const dx = B[0] - A[0],
				dy = B[1] - A[1];
			return [(A[0] + B[0]) / 2 - dy * bend, (A[1] + B[1]) / 2 + dx * bend];
		};
		const curve = (A, M, B, col, al, wd) => {
			g.strokeStyle = hexA(col, al);
			g.lineWidth = wd;
			g.beginPath();
			g.moveTo(A[0], A[1]);
			g.quadraticCurveTo(M[0], M[1], B[0], B[1]);
			g.stroke();
			return [A, M, B];
		};
		const spark = (e, u, col, al, sz) => {
			const [A, M, B] = e,
				x = (1 - u) ** 2 * A[0] + 2 * (1 - u) * u * M[0] + u * u * B[0],
				y = (1 - u) ** 2 * A[1] + 2 * (1 - u) * u * M[1] + u * u * B[1];
			g.fillStyle = hexA(col, al);
			g.beginPath();
			g.arc(x, y, sz || 1.6, 0, TAU);
			g.fill();
		};
		const vis = (n) => n.r <= reach;
		const edges = [];
		v.cores.forEach((co) => {
			const B = P(co.r, co.th),
				e = curve(
					c0,
					cv(c0, B, 0.12),
					B,
					colorOf(co.course),
					any && !path.has(co) ? 0.08 : 0.3,
					1.6
				);
			if (!reduce) spark(e, (t * 0.16 + co.ci * 0.33) % 1, '#ffffff', 0.75, 2);
		});
		v.topics.forEach((n) => {
			if (!vis(n)) return;
			const A = P(n.core.r, n.core.th),
				B = P(n.r, n.th),
				on = path.has(n);
			const e = curve(
				A,
				cv(A, B, 0.18 * (n.j % 2 ? 1 : -1)),
				B,
				colorOf(n.core.course),
				on ? 0.6 : any ? 0.03 : 0.14,
				on ? 1.4 : 1
			);
			if (!any) edges.push(e);
		});
		if (!reduce && t > v.nextP && edges.length) {
			v.nextP = t + 0.15;
			v.pulses.push({ e: edges[Math.floor(Math.random() * edges.length)], s: t });
		}
		linked.forEach(([a, b], i) => {
			if (!vis(a) || !vis(b)) return;
			const A = P(a.r, a.th),
				B = P(b.r, b.th),
				e = curve(A, cv(A, B, 0.22), B, '#ffffff', 0.22, 1);
			if (!reduce) spark(e, (t * 0.3 + i * 0.37) % 1, '#ffffff', 0.85, 1.6);
			const pulse = reduce ? 0.5 : 0.5 + 0.5 * Math.sin(t * 2.2 + i);
			g.strokeStyle = hexA(colorOf(b.core.course), 0.6 + 0.3 * pulse);
			g.lineWidth = 1;
			g.beginPath();
			g.arc(B[0], B[1], 7 + pulse * 3, 0, TAU);
			g.stroke();
		});
		v.pulses = v.pulses.filter((p) => t - p.s < 1.4);
		if (!any) v.pulses.forEach((p) => spark(p.e, (t - p.s) / 1.4, '#ffffff', 0.85, 1.4));
		// Foundations
		g.strokeStyle = accent;
		g.lineWidth = 1.5;
		g.beginPath();
		g.ellipse(c0[0], c0[1], R * 0.06, R * 0.06 * sq, 0, 0, TAU);
		g.stroke();
		g.fillStyle = accent;
		g.beginPath();
		g.arc(c0[0], c0[1], 4.5 + (reduce ? 0 : Math.sin(t * 2)), 0, TAU);
		g.fill();
		txt(
			g,
			'FOUNDATIONS',
			c0[0],
			c0[1] + R * 0.06 * sq + 16,
			hexA('#ffffff', 0.6),
			10,
			true,
			'center'
		);
		v.hits.push({ x: c0[0], y: c0[1], n: { kind: 'root', n: 'Foundations' }, r: 14 });
		// course cores
		const boxes = [];
		v.cores.forEach((co) => {
			const p = P(co.r, co.th),
				col = colorOf(co.course),
				hot = v.hover === co,
				dim = any && !path.has(co);
			const ps = 3.2 + (hot ? 1 : 0) + (reduce ? 0 : 0.6 * Math.sin(t * 1.6 + co.ci));
			g.fillStyle = hexA(col, dim ? 0.4 : 1);
			g.fillRect(p[0] - ps, p[1] - ps, ps * 2, ps * 2);
			g.strokeStyle = hexA(col, dim ? 0.15 : 0.5);
			g.lineWidth = 0.8;
			g.beginPath();
			g.ellipse(p[0], p[1], 9, 9 * E, 0, 0, TAU);
			g.stroke();
			const lab = co.n.toUpperCase();
			g.font = '600 12px system-ui, sans-serif';
			const bw = g.measureText(lab).width;
			txt(g, lab, p[0], p[1] - 12, hexA(col, dim ? 0.4 : 0.95), 12, true, 'center');
			boxes.push([p[0] - bw / 2 - 3, p[1] - 26, bw + 6, 18]);
			v.hits.push({ x: p[0], y: p[1], n: co, r: 14 });
		});
		// topics as small points, their subtopics orbiting as moons
		const labs = [],
			sz = clamp(v.cam.s * 0.8, 0.6, 1.6);
		v.topics.forEach((n) => {
			if (!vis(n)) return;
			const p = P(n.r, n.th),
				col = colorOf(n.core.course),
				on = path.has(n);
			const dim = (any && !on) || (S && S !== n && S._op > 0.5);
			const oz = clamp((v.cam.s - 1.4) / 1.6, 0, 1),
				op = n === S ? Math.max(clamp((now() - v.born) / 0.9, 0, 1), 0.35) : oz * 0.15;
			const ro = n.ro * R,
				rp = Math.min(ro * (1 + op * 0.28), Math.max(ro, Math.min(w, h) * 0.34)),
				pr = 2 * sz;
			n._op = op;
			g.strokeStyle = hexA(col, dim ? 0.05 : 0.22);
			g.lineWidth = 0.7;
			g.beginPath();
			g.ellipse(p[0], p[1], rp, rp * E, 0, 0, TAU);
			g.stroke();
			g.fillStyle = hexA(on ? '#f2f6f8' : col, dim ? 0.25 : 0.95);
			g.fillRect(p[0] - pr, p[1] - pr, pr * 2, pr * 2);
			const spin = (0.05 + 0.012 * (n.j % 3)) * (n.j % 2 ? 1 : -1),
				ki = Math.max(1, n.subs.length);
			n.subs.forEach((sb, i) => {
				const an = (i / ki) * TAU + (reduce ? 0 : t * spin) + n.j,
					x = p[0] + Math.cos(an) * rp,
					y = p[1] + Math.sin(an) * rp * E;
				const hot = v.hover === sb || v.selSub === sb,
					tw = 0.5 + 0.5 * Math.sin(t * 2 + i + n.j),
					ds = (1.1 + op * 0.9) * sz;
				g.fillStyle = hexA(hot ? '#f2f6f8' : col, dim ? 0.2 : hot ? 1 : 0.55 + 0.4 * tw);
				g.fillRect(x - ds, y - ds, 2 * ds, 2 * ds);
				if ((op > 0.45 && !dim) || hot) {
					g.globalAlpha = hot ? 1 : clamp((op - 0.45) * 3, 0, 1) * 0.85;
					const right = Math.cos(an) >= 0;
					txt(
						g,
						sb.n,
						x + (right ? ds + 5 : -ds - 5),
						y + 3,
						hot ? '#f2f6f8' : '#dfe7ec',
						10,
						false,
						right ? 'left' : 'right'
					);
					g.globalAlpha = 1;
				}
				if (op > 0.3 && rp > 30) v.hits.push({ x, y, n: sb, r: Math.max(7, ds + 5) });
			});
			const strong = v.hover === n || v.sel === n;
			if (strong || (!dim && !isLinked.has(n) && (v.cam.s > 1.3 || n.j < 3)))
				labs.push({
					n,
					p,
					strong,
					below: rp * E + (op > 0.45 ? 14 : 4),
					pr: strong ? 4 : op > 0.45 ? 0.2 : 1
				});
			v.hits.push({ x: p[0], y: p[1], n, r: op > 0.3 ? 12 : Math.max(12, Math.min(rp, 40)) });
		});
		labs.sort((a, b) => b.pr - a.pr);
		const placed = [...boxes],
			fs = Math.round(clamp(9.5 * Math.sqrt(v.cam.s), 9.5, 13)),
			cap = v.cam.s < 1.3 ? 9 : v.cam.s < 2 ? 18 : 40;
		let shown = 0;
		for (const L of labs) {
			if (!L.strong && shown >= cap) break;
			let lab = L.n.n.toUpperCase();
			if (!L.strong && lab.length > 20) lab = lab.slice(0, 19) + '…';
			g.font = fs + 'px ui-monospace, monospace';
			const bw = g.measureText(lab).width,
				x = L.p[0] - bw / 2,
				y = L.p[1] + L.below + fs,
				box = [x - 2, y - fs, bw + 4, fs + 4];
			if (
				!L.strong &&
				placed.some(
					(q) =>
						box[0] < q[0] + q[2] &&
						box[0] + box[2] > q[0] &&
						box[1] < q[1] + q[3] &&
						box[1] + box[3] > q[1]
				)
			)
				continue;
			placed.push(box);
			shown++;
			g.globalAlpha = L.strong ? 0.95 : 0.5;
			g.fillStyle = L.strong ? '#f2f6f8' : '#dfe7ec';
			g.fillText(lab, x, y);
			g.globalAlpha = 1;
		}
		const hA = clamp(1 - (t - v.start - 7) / 2, 0, 1);
		if (hA > 0)
			txt(
				g,
				'Hover to light a path · click to open its notes · scroll to zoom',
				14,
				22,
				hexA(grid, hA),
				12
			);
	};
	const pick = (x, y) => {
		let best = null,
			bd = 1e9;
		for (const hh of v.hits) {
			const d = Math.hypot(hh.x - x, hh.y - y);
			if (d < hh.r && d < bd) {
				bd = d;
				best = hh.n;
			}
		}
		return best;
	};
	v.move = (x, y) => (v.hover = pick(x, y));
	v.click = (x, y) => {
		const n = pick(x, y);
		if (!n || n.kind === 'root') {
			flyTo(null);
			onSelect?.(null);
			return;
		}
		flyTo(n);
		onSelect?.(n.key);
	};
	v.wheel = (dy, x, y) => {
		const ns = clamp(v.tgt.s * Math.exp(-dy * 0.0015), 0.7, 5),
			V = v.lastV;
		if (V && dy < 0 && x != null) {
			const rx = x - V.cx + V.off[0],
				ry = (y - V.cy + V.off[1]) / V.sq,
				r = Math.hypot(rx, ry) / V.R,
				th = Math.atan2(ry, rx) - V.rot,
				u = 0.35;
			const fx = lerp(v.tgt.fr * Math.cos(v.tgt.ft), r * Math.cos(th), u),
				fy = lerp(v.tgt.fr * Math.sin(v.tgt.ft), r * Math.sin(th), u);
			v.tgt.fr = Math.hypot(fx, fy);
			v.tgt.ft = Math.atan2(fy, fx);
		} else if (dy > 0 && ns < 1.2) v.tgt.fr = lerp(v.tgt.fr, 0, 0.4);
		v.tgt.s = ns;
	};
	return v;
}
