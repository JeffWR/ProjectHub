// Knowledge swarm: the study tree as star systems. Each course is a cloud of points, its
// topics orbit it in teaching order, and each topic's subtopics orbit the topic. Click
// anything to fly in; scroll to zoom; drag to turn. The layout half is pure (buildSwarm).
import { TAU, clamp, lerp, ease, rnd, hashSeed, hexA, mix, txt } from './common.js';
import { linkMap } from './links.js';
import { createFleet } from './fleet.js';

const DIST = { '-2': 0.2, '-1': 5.2, 0: 2, 1: 0.15, 2: 0.04 };

/** Tree root from buildTree -> swarm nodes with their resting offsets from their parent. */
export function buildSwarm(treeRoot) {
	const nodes = [];
	const root = {
		key: treeRoot.node_key,
		n: treeRoot.title,
		depth: -1,
		kids: [],
		base: [0, 0, 0],
		r: 3,
		parent: null,
		idx: 0,
		pts: []
	};
	const mk = (src, parent, depth, base, r, np, pr, idx, extra) => {
		const o = {
			key: src.node_key,
			n: src.title,
			course: src.course,
			parent,
			depth,
			kids: [],
			base,
			r,
			idx,
			pts: [],
			...(extra || {})
		};
		const rr = rnd(hashSeed(src.node_key + depth));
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
		nodes.push(o);
		return o;
	};
	const courses = treeRoot.children;
	courses.forEach((c, i) => {
		const a = -Math.PI / 2 + (i * TAU) / Math.max(1, courses.length);
		const co = mk(
			c,
			root,
			0,
			[Math.cos(a) * 1.35, (i - (courses.length - 1) / 2) * 0.12, Math.sin(a) * 1.35],
			0.55,
			150,
			0.3,
			i
		);
		const m = c.children.length;
		c.children.forEach((tp, j) => {
			const f = m > 1 ? j / (m - 1) : 0,
				ang = a + Math.PI * 0.35 + f * TAU * 0.9,
				rad = 0.45 + 0.55 * f;
			const to = mk(
				tp,
				co,
				1,
				[Math.cos(ang) * rad, -0.4 + 0.8 * f, Math.sin(ang) * rad],
				0.09,
				28,
				0.03,
				j,
				{ or: 0.03 }
			);
			const s = tp.children;
			s.forEach((sb, q) => {
				const b = (q / s.length) * TAU;
				mk(
					sb,
					to,
					2,
					[Math.cos(b) * 0.045, Math.sin(b * 2) * 0.008, Math.sin(b) * 0.045],
					0.02,
					6,
					0.004,
					q,
					{ or: 0.009 }
				);
			});
		});
	});
	return { root, nodes };
}

/**
 * @param {{ colorOf: (course: string) => string, onSelect: (key: string) => void }} opts
 * colorOf returns '#rrggbb'.
 */
export function createSwarm({ colorOf, onSelect }) {
	const v = {
		cam: { t: [0, 0, 0], ld: Math.log(5.2), yaw: 0.5, pitch: 0.42 },
		tD: 5.2,
		hits: [],
		hover: null,
		focus: null,
		root: null,
		nodes: [],
		byKey: new Map(),
		prevT: [0, 0, 0],
		prevLd: Math.log(5.2),
		speed: 0,
		t0: 0,
		dragging: false
	};
	v.setTree = (treeRoot) => {
		const keep = v.focus?.key;
		const b = buildSwarm(treeRoot);
		v.root = b.root;
		v.nodes = b.nodes;
		v.byKey = new Map(b.nodes.map((n) => [n.key, n]));
		v.links = linkMap(b.nodes.filter((n) => n.depth === 1));
		v.focus = v.focus?.ship ? v.focus : (keep && v.byKey.get(keep)) || v.root;
		if (v.lastTopic) v.lastTopic = v.byKey.get(v.lastTopic.key) || null;
		v.tD = DIST[v.focus.depth] ?? 0.04;
	};
	const setFocus = (n) => {
		v.focus = n;
		if (n.depth >= 1) v.lastTopic = n;
		v.tD = DIST[n.depth] ?? 0.04;
	};
	/** Fly to a node (the page's selection, or null for the overview). */
	v.setSelected = (key) => {
		const n = key ? v.byKey.get(key) : null;
		if (n && n !== v.focus) setFocus(n);
		if (!key && v.focus !== v.root && v.focus?.depth > 0) setFocus(v.root);
	};
	v.showCourse = (key) => setFocus((key && v.byKey.get(key)) || v.root);
	v.flyTo = setFocus;
	const fleet = createFleet(v);
	v.fleet = fleet;
	const camPos = () => {
		const c = v.cam,
			d = Math.exp(c.ld),
			cp = Math.cos(c.pitch);
		return [
			c.t[0] - d * cp * Math.sin(c.yaw),
			c.t[1] - d * Math.sin(c.pitch),
			c.t[2] - d * cp * Math.cos(c.yaw)
		];
	};
	const openOf = (n, cp) => {
		const kd = Math.hypot(n.w[0] - cp[0], n.w[1] - cp[1], n.w[2] - cp[2]),
			R0 = n.or || n.r;
		if (n.depth < 0) return 1;
		if (n.depth === 0) return ease((n.r * 9 - kd) / (n.r * 5));
		let o = ease((R0 * 10 - kd) / (R0 * 5.5));
		const f = v.focus;
		if (f && f.depth >= n.depth) {
			let k = f;
			while (k && k.depth > n.depth) k = k.parent;
			if (k !== n) o *= 0.2;
		}
		return o;
	};
	const layout = () => {
		const cp = camPos();
		const walk = (n) => {
			n.open = openOf(n, cp);
			const s = n.depth < 0 ? 1 : 0.22 + 0.78 * n.open;
			n.kids.forEach((k) => {
				k.w = [n.w[0] + k.base[0] * s, n.w[1] + k.base[1] * s, n.w[2] + k.base[2] * s];
				walk(k);
			});
		};
		v.root.w = [0, 0, 0];
		walk(v.root);
	};
	const proj = (w, h) => {
		const c = v.cam,
			d = Math.exp(c.ld),
			cy = Math.cos(c.yaw),
			sy = Math.sin(c.yaw),
			cpp = Math.cos(c.pitch),
			sp = Math.sin(c.pitch),
			F = Math.min(w, h) * 1.1;
		return (p) => {
			const x = p[0] - c.t[0],
				y = p[1] - c.t[1],
				z = p[2] - c.t[2];
			const x1 = x * cy - z * sy,
				z1 = x * sy + z * cy,
				y1 = y * cpp - z1 * sp,
				z2 = y * sp + z1 * cpp,
				zc = z2 + d;
			if (zc < 0.008) return null;
			return [w / 2 + (F * x1) / zc, h / 2 + (F * y1) / zc, F / zc, zc];
		};
	};
	const colOf = (n) => {
		let k = n;
		while (k.depth > 0) k = k.parent;
		const base = colorOf(k.course || k.n);
		return n.depth === 2 ? mix(base, '#ffffff', 0.4) : base;
	};
	const ACCENT = '#dfe7ec';

	v.draw = (g, w, h, t, dt, reduce) => {
		if (!v.root) return;
		if (!v.t0) v.t0 = t;
		const cam = v.cam,
			k = 1 - Math.exp(-dt * 1.8);
		layout();
		const ft = v.focus.w || [0, 0, 0];
		for (let i = 0; i < 3; i++) cam.t[i] = lerp(cam.t[i], ft[i], k);
		cam.ld = lerp(cam.ld, Math.log(v.tD), k * 0.9);
		if (!v.dragging && !reduce && !fleet.boarded()) cam.yaw += dt * 0.04;
		layout();
		const d = Math.exp(cam.ld);
		const mv = Math.hypot(...cam.t.map((x, i) => x - v.prevT[i])) / d + Math.abs(cam.ld - v.prevLd);
		v.prevT = cam.t.slice();
		v.prevLd = cam.ld;
		v.speed = lerp(v.speed, dt > 0 ? mv / dt : 0, 0.2);
		const P = proj(w, h),
			cx = w / 2,
			zoomDir = Math.sign(v.prevLd - Math.log(v.tD)) || 1;
		v.hits = [];
		const placed = [];
		const streak = reduce ? 0 : clamp(v.speed * 0.06, 0, 0.25);
		const fade = (p) => clamp(1.5 - p[3] / (d * 3), 0.12, 1);
		// deep space background and a floor grid under the focus
		g.fillStyle = '#05080b';
		g.fillRect(0, 0, w, h);
		const star = '#7fb8d6',
			sr = rnd(5);
		for (let i = 0; i < 260; i++) {
			const p = P([(sr() - 0.5) * 30, (sr() - 0.5) * 14, (sr() - 0.5) * 30]);
			if (!p) continue;
			const a = 0.25 * clamp(p[2] / 200, 0, 1) + 0.05;
			g.strokeStyle = hexA(star, a);
			g.fillStyle = hexA(star, a);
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
		g.strokeStyle = hexA(star, 0.07);
		for (let i = -8; i <= 8; i++) {
			for (const [a1, b1] of [
				[P([ft[0] + i * gs, gy, ft[2] - 8 * gs]), P([ft[0] + i * gs, gy, ft[2] + 8 * gs])],
				[P([ft[0] - 8 * gs, gy, ft[2] + i * gs]), P([ft[0] + 8 * gs, gy, ft[2] + i * gs])]
			]) {
				if (!a1 || !b1) continue;
				g.beginPath();
				g.moveTo(a1[0], a1[1]);
				g.lineTo(b1[0], b1[1]);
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
		// streams of particles flowing between the course systems
		const sys = v.root.kids;
		for (let i = 0; i < sys.length; i++)
			for (let j = i + 1; j < sys.length; j++) {
				const A = sys[i].w,
					B = sys[j].w,
					mid = [((A[0] + B[0]) / 2) * 0.4, (A[1] + B[1]) / 2 + 0.15, ((A[2] + B[2]) / 2) * 0.4],
					br = rnd(i * 7 + j + 1);
				for (let q = 0; q < 46; q++) {
					const u = (br() + (reduce ? 0 : t * 0.04 * (q % 2 ? 1 : -1)) + 1) % 1;
					const jit = [(br() - 0.5) * 0.12, (br() - 0.5) * 0.08, (br() - 0.5) * 0.12];
					const pp = P(
						[0, 1, 2].map(
							(m) =>
								(1 - u) ** 2 * A[m] +
								2 * (1 - u) * u * mid[m] +
								u * u * B[m] +
								jit[m] * Math.sin(u * Math.PI)
						)
					);
					if (!pp) continue;
					g.fillStyle = hexA(colOf(q % 2 ? sys[i] : sys[j]), 0.18 + 0.25 * ov);
					g.fillRect(pp[0] - 0.8, pp[1] - 0.8, 1.6, 1.6);
				}
				seg(A, mid, star, 0.12, 1);
				seg(mid, B, star, 0.12, 1);
			}
		// branches: parent to child, and each topic to the one taught before it
		v.nodes.forEach((n) => {
			const par = n.parent,
				po = par.open;
			if (n.depth > 0 && po < 0.03) return;
			const col = colOf(n);
			if (n.depth >= 1) seg(par.w, n.w, col, 0.12 + 0.25 * po, 1);
			if (n.depth === 1 && n.idx > 0) seg(par.kids[n.idx - 1].w, n.w, col, 0.06 + 0.1 * po, 0.8);
		});
		// linked topics in other courses glow, with a faint arc to each; no names, just where
		const litT = [v.focus, v.hover]
			.map((n) => (n?.depth === 2 ? n.parent : n))
			.find((n) => n?.depth === 1);
		(litT ? v.links.get(litT.key) || [] : []).forEach((key, i) => {
			const pn = v.byKey.get(key);
			if (!pn?.w) return;
			const A = litT.w,
				B = pn.w,
				col = colOf(pn),
				mid = [(A[0] + B[0]) / 2, Math.min(A[1], B[1]) - 0.25, (A[2] + B[2]) / 2],
				at = (u) =>
					[0, 1, 2].map((m) => (1 - u) ** 2 * A[m] + 2 * (1 - u) * u * mid[m] + u * u * B[m]);
			for (let k = 0; k < 24; k++) seg(at(k / 24), at((k + 1) / 24), col, 0.22, 1);
			if (!reduce) {
				const sp = P(at((t * 0.25 + i * 0.37) % 1));
				if (sp) {
					g.fillStyle = hexA('#ffffff', 0.8);
					g.fillRect(sp[0] - 1, sp[1] - 1, 2, 2);
				}
			}
			const pulse = reduce ? 0.5 : 0.5 + 0.5 * Math.sin(t * 2.2 + i);
			const p = P(B),
				cp = P(pn.parent.w);
			if (cp) {
				g.strokeStyle = hexA(col, 0.18 + 0.12 * pulse);
				g.lineWidth = 1;
				g.beginPath();
				g.arc(cp[0], cp[1], clamp(cp[2] * pn.parent.r * 0.5, 14, 140), 0, TAU);
				g.stroke();
			}
			const on = p && p[0] > 8 && p[0] < w - 8 && p[1] > 8 && p[1] < h - 8;
			if (on) {
				for (let r = 0; r < 3; r++) {
					g.fillStyle = hexA(col, 0.07 + 0.05 * pulse);
					g.beginPath();
					g.arc(p[0], p[1], 6 + r * 5 + pulse * 3, 0, TAU);
					g.fill();
				}
				g.strokeStyle = hexA(col, 0.75);
				g.beginPath();
				g.arc(p[0], p[1], 10 + pulse * 4, 0, TAU);
				g.stroke();
			} else {
				// off screen: a small arrow on the edge pointing the way
				const q = p || cp;
				if (!q) return;
				const a = Math.atan2(q[1] - h / 2, q[0] - w / 2),
					ex = clamp(w / 2 + Math.cos(a) * w, 14, w - 14),
					ey = clamp(h / 2 + Math.sin(a) * h, 14, h - 14);
				g.fillStyle = hexA(col, 0.55 + 0.35 * pulse);
				g.beginPath();
				g.moveTo(ex + Math.cos(a) * 8, ey + Math.sin(a) * 8);
				g.lineTo(ex + Math.cos(a + 2.5) * 6, ey + Math.sin(a + 2.5) * 6);
				g.lineTo(ex + Math.cos(a - 2.5) * 6, ey + Math.sin(a - 2.5) * 6);
				g.closePath();
				g.fill();
			}
		});
		// clouds, bodies and labels
		v.nodes.forEach((n) => {
			const vis = n.depth === 0 ? 1 : n.parent.open;
			if (vis < 0.03 && n.depth > 0) return;
			const p = P(n.w);
			if (!p) return;
			const col = colOf(n),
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
			const rad = clamp(p[2] * n.r * 0.08, 1.5, 9);
			g.fillStyle = hexA(col, vis * fd);
			g.beginPath();
			g.arc(p[0], p[1], rad, 0, TAU);
			g.fill();
			if (n === v.focus) {
				g.strokeStyle = hexA('#ffffff', 0.8);
				g.lineWidth = 1;
				g.beginPath();
				g.arc(p[0], p[1], rad + 6 + (reduce ? 0 : 2 * Math.sin(t * 3)), 0, TAU);
				g.stroke();
			}
			const lvl = n.parent === v.focus || (v.focus && n.parent === v.focus.parent && n.depth > 0);
			const big = n === v.hover || n === v.focus;
			const showL =
				n.depth === 0 ? d > 0.8 : big || n.parent.open > 0.5 || (lvl && n.parent.open > 0.45);
			if (showL && p[0] > -50 && p[0] < w + 20 && p[1] > -20 && p[1] < h + 20) {
				const a =
					n.depth === 0 ? fd : big ? 1 : clamp((n.parent.open - 0.45) * 3, 0, 1) * 0.75 * fd;
				const lab = (n.depth === 1 ? String(n.idx + 1).padStart(2, '0') + '  ' : '') + n.n,
					fsz = n.depth === 0 ? 14 : big ? 12 : 11;
				g.font = (n.depth === 0 || big ? '600 ' : '') + fsz + 'px system-ui, sans-serif';
				const bw = g.measureText(lab).width,
					bx = [p[0] + rad + 4, p[1] - fsz + 2, bw + 6, fsz + 4];
				const hit = placed.some(
					(q) =>
						bx[0] < q[0] + q[2] &&
						bx[0] + bx[2] > q[0] &&
						bx[1] < q[1] + q[3] &&
						bx[1] + bx[3] > q[1]
				);
				if (!hit || big || n.depth === 0) {
					placed.push(bx);
					g.globalAlpha = a;
					txt(
						g,
						lab,
						p[0] + rad + 6,
						p[1] + 4,
						n.depth === 0 ? '#ffffff' : ACCENT,
						fsz,
						n.depth === 0 || big
					);
					g.globalAlpha = 1;
				}
			}
			if (vis > 0.3) v.hits.push({ x: p[0], y: p[1], n, r: Math.max(rad + 8, 16) });
		});
		fleet.draw(g, w, h, t, P, reduce);
		if (fleet.boarded()) return;
		// where you are, bottom left
		const crumb = [];
		for (let f = v.focus; f; f = f.parent) crumb.unshift(f.n);
		let cs = crumb.join('  ›  ').toUpperCase();
		g.font = '600 12px system-ui, sans-serif';
		while (g.measureText(cs).width > w - 30 && cs.length > 10) cs = '…' + cs.slice(2);
		txt(g, cs, 14, h - 16, '#eef4f8', 12, true);
		const hA = clamp(1 - (t - v.t0 - 7) / 2, 0, 1);
		if (hA > 0)
			txt(
				g,
				'Click to fly in and open its notes · scroll to zoom · drag to turn · click your ship to board',
				14,
				22,
				hexA(star, hA),
				12
			);
	};
	const pick = (x, y) => {
		let best = null,
			bd = 1e9;
		for (const hh of v.hits) {
			const dd = Math.hypot(hh.x - x, hh.y - y);
			if (dd < hh.r && dd - hh.n.depth * 4 < bd) {
				bd = dd - hh.n.depth * 4;
				best = hh.n;
			}
		}
		return best;
	};
	v.move = (x, y) => (v.hover = fleet.move(x, y) ? null : pick(x, y));
	v.click = (x, y) => {
		if (fleet.click(x, y)) return;
		const n = pick(x, y);
		if (!n) return;
		setFocus(n);
		onSelect?.(n.depth >= 0 ? n.key : null);
	};
	v.drag = (dx) => (v.cam.yaw -= dx * 0.006);
	v.wheel = (dy) => (v.tD = clamp(v.tD * Math.exp(dy * 0.0015), 0.03, 14));
	v.back = () => {
		if (fleet.boarded()) return setFocus(v.lastTopic || v.root);
		if (v.focus.parent) setFocus(v.focus.parent);
		onSelect?.(v.focus.depth >= 0 ? v.focus.key : null);
	};
	return v;
}
