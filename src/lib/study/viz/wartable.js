// Study war table: each course is a tilted deck, weeks run left to right, and every topic
// is a dome of light where it is taught. Arcs join each topic to what it builds on. Click
// a topic and everything it rests on lights up white, what it leads to glows in the
// course colour, and the rest dims. The layout half is pure (buildTable).
import { TAU, clamp, lerp, hexA, txt } from './common.js';

const WEEKS = 10;

/**
 * Tree root -> decks and topic slots. weekOf(topic, j, m) gives a topic's week (0 = before
 * week 1); without real weeks, topics spread over the quarter in teaching order.
 * edges: [[fromKey, toKey]] meaning "from is needed for to"; defaults to teaching order.
 */
export function buildTable(treeRoot, { weekOf, edges } = {}) {
	const CW = 0.17,
		RH = 0.105,
		GAP = 0.16,
		X = (wk) => (wk - 5) * CW;
	const P = {},
		D = [],
		E = [];
	let z = 0;
	treeRoot.children.forEach((c, ci) => {
		const m = c.children.length,
			by = {};
		c.children.forEach((tp, j) => {
			const wk = clamp(
				Math.round(weekOf ? weekOf(tp, j, m) : m > 1 ? 1 + (j / (m - 1)) * (WEEKS - 1) : 1),
				0,
				WEEKS
			);
			(by[wk] ??= []).push({ tp, j });
		});
		const n = Math.max(1, ...Object.values(by).map((a) => a.length));
		D.push({ ci, key: c.node_key, n: c.title, course: c.course, z0: z, z1: z + n * RH });
		for (const wk in by)
			by[wk].forEach(({ tp, j }, i) => {
				P[tp.node_key] = {
					key: tp.node_key,
					n: tp.title,
					ci,
					j,
					wk: +wk,
					subs: tp.children.length,
					course: c.course,
					x: X(+wk),
					z: z + RH * (i + 0.5) + ((n - by[wk].length) * RH) / 2
				};
			});
		if (!edges)
			for (let j = 1; j < m; j++) E.push([c.children[j - 1].node_key, c.children[j].node_key]);
		z += n * RH + GAP;
	});
	if (edges) edges.forEach(([a, b]) => P[a] && P[b] && E.push([a, b]));
	const mid = (z - GAP) / 2;
	D.forEach((d) => {
		d.z0 -= mid;
		d.z1 -= mid;
	});
	for (const k in P) P[k].z -= mid;
	const UP = {},
		DN = {};
	E.forEach(([a, b]) => {
		(UP[b] ??= []).push(a);
		(DN[a] ??= []).push(b);
	});
	return { P, D, E, UP, DN, X, CW, RH };
}

/** Everything a topic rests on (up, including itself) and everything it leads to (dn). */
export function trace(L, k) {
	const up = new Set([k]),
		dn = new Set();
	const go = (i, M, S) =>
		(M[i] || []).forEach((j) => {
			if (!S.has(j)) {
				S.add(j);
				go(j, M, S);
			}
		});
	go(k, L.UP, up);
	go(k, L.DN, dn);
	return { up, dn };
}

function view(ay, ax, S, cx, cy) {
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

/** Week of the quarter today: 0 before it starts, 1 to 10 during. */
export function weekNow(start, today = new Date()) {
	const d = (today - start) / 86400000;
	return d < 0 ? 0 : clamp(1 + Math.floor(d / 7), 1, WEEKS);
}

/**
 * @param {{ colorOf: (course: string) => string, onSelect: (key: string|null) => void, week?: number, opts?: object }} o
 */
export function createTable({ colorOf, onSelect, week = 0, opts = {} }) {
	const v = {
		L: null,
		sel: null,
		hover: null,
		hits: [],
		week,
		fitK: '',
		fit: null,
		dragging: false,
		cam: { z: 1, zc: 0 },
		deck: null
	};
	v.setTree = (treeRoot) => {
		v.L = buildTable(treeRoot, opts);
		v.fitK = '';
		v.sel = null;
	};
	v.setSelected = (key) => {
		if (!v.L) return;
		v.sel = key && v.L.P[key] ? key : null;
		const d = key && v.L.D.find((x) => x.key === key);
		if (d) v.deck = d;
	};
	v.showCourse = (key) => {
		v.deck = (key && v.L?.D.find((x) => x.key === key)) || null;
	};
	v.draw = (g, w, h, t, dt, reduce) => {
		const L = v.L;
		g.fillStyle = '#05080b';
		g.fillRect(0, 0, w, h);
		if (!L) return;
		const pitch = 0.95,
			yaw = reduce ? 0 : Math.sin(t * 0.12) * 0.025,
			grid = '#7fb8d6',
			fin = '#ff4a3a';
		if (v.fitK !== w + 'x' + h) {
			const V0 = view(0, pitch, 1, 0, 0);
			let x0 = 1e9,
				x1 = -1e9,
				y0 = 1e9,
				y1 = -1e9;
			L.D.forEach((d) =>
				[
					[L.X(0) - L.CW * 0.8, d.z0 - 0.06],
					[L.X(WEEKS) + L.CW * 0.7 + 0.3, d.z0],
					[L.X(WEEKS) + L.CW * 0.7 + 0.3, d.z1],
					[L.X(0) - L.CW * 0.8, d.z1]
				].forEach(([x, z]) => {
					const p = V0(x, 0, z);
					x0 = Math.min(x0, p[0]);
					x1 = Math.max(x1, p[0]);
					y0 = Math.min(y0, p[1]);
					y1 = Math.max(y1, p[1]);
				})
			);
			v.fit = {
				S: Math.min((w - 20) / (x1 - x0), (h - 42) / (y1 - y0)),
				mx: (x0 + x1) / 2,
				my: (y0 + y1) / 2
			};
			v.fitK = w + 'x' + h;
		}
		const k = 1 - Math.exp(-dt * 3),
			tz = v.deck ? 1.55 : 1,
			tc = v.deck ? (v.deck.z0 + v.deck.z1) / 2 : 0;
		v.cam.z = Math.exp(lerp(Math.log(v.cam.z), Math.log(tz), k));
		v.cam.zc = lerp(v.cam.zc, tc, k);
		const S = v.fit.S * v.cam.z,
			V = view(yaw, pitch, S, w / 2 - v.fit.mx * S, (30 + h - 12) / 2 - v.fit.my * S),
			Q = (x, y, z) => V(x, y, z - v.cam.zc);
		const f = v.hover || v.sel,
			tr = f ? trace(L, f) : null,
			lit = (kk) => (!tr || tr.up.has(kk) || tr.dn.has(kk) ? 1 : 0.2);
		v.hits = [];
		// decks, week columns, finals
		L.D.forEach((d) => {
			const x0 = L.X(0) - L.CW * 0.7,
				x1 = L.X(WEEKS) + L.CW * 0.7,
				col = colorOf(d.course);
			const q = [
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
			for (let i = 0; i <= WEEKS + 1; i++) {
				const x = L.X(i) - L.CW / 2,
					A = Q(x, 0, d.z0),
					B = Q(x, 0, d.z1);
				g.strokeStyle = hexA(grid, 0.09);
				g.beginPath();
				g.moveTo(A[0], A[1]);
				g.lineTo(B[0], B[1]);
				g.stroke();
			}
			const lp = Q(x0, 0, d.z0);
			txt(g, d.n.toUpperCase(), lp[0], lp[1] - 6, col, 13, true);
			v.hits.push({ x: lp[0] + 30, y: lp[1] - 10, kk: d.key, r: 22, deck: true });
			const fp = Q(x1 + 0.1, 0, (d.z0 + d.z1) / 2);
			for (let j = 0; j < 3; j++) {
				g.strokeStyle = hexA(fin, 0.6 * (1 - j * 0.22));
				g.lineWidth = 1.5;
				g.beginPath();
				g.ellipse(
					fp[0],
					fp[1],
					12 + j * 8 + (reduce ? 0 : Math.sin(t * 2 + j) * 1.5),
					(12 + j * 8) * 0.5,
					0,
					Math.PI * 0.5,
					Math.PI * 1.5
				);
				g.stroke();
			}
			txt(g, 'FINAL', fp[0] + 6, fp[1] + 4, fin, 11, true);
		});
		const d0 = L.D[0];
		if (d0)
			for (let i = 0; i <= WEEKS; i++) {
				const p = Q(L.X(i), 0, d0.z0 - 0.05);
				txt(
					g,
					i ? 'W' + i : 'BEFORE',
					p[0],
					p[1],
					i === v.week ? '#ffffff' : hexA('#ffffff', 0.4),
					10,
					i === v.week,
					'center'
				);
			}
		if (L.D.length && v.week > 0) {
			const x = L.X(v.week),
				last = L.D[L.D.length - 1];
			const A = Q(x - L.CW / 2, 0, d0.z0),
				B = Q(x + L.CW / 2, 0, d0.z0),
				C2 = Q(x + L.CW / 2, 0, last.z1),
				D2 = Q(x - L.CW / 2, 0, last.z1);
			g.fillStyle = hexA('#ffffff', 0.05);
			g.beginPath();
			g.moveTo(A[0], A[1]);
			g.lineTo(B[0], B[1]);
			g.lineTo(C2[0], C2[1]);
			g.lineTo(D2[0], D2[1]);
			g.closePath();
			g.fill();
		}
		// arcs: what each topic builds on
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
		};
		const line = (pts, col, al, wd) => {
			g.strokeStyle = hexA(col, al);
			g.lineWidth = wd;
			g.beginPath();
			pts.forEach((p, i) => (i ? g.lineTo(p[0], p[1]) : g.moveTo(p[0], p[1])));
			g.stroke();
		};
		const spark = (pts, u, al) => {
			const i = Math.min(pts.length - 2, Math.floor(u * (pts.length - 1))),
				fr = u * (pts.length - 1) - i;
			g.fillStyle = hexA('#ffffff', al);
			g.beginPath();
			g.arc(lerp(pts[i][0], pts[i + 1][0], fr), lerp(pts[i][1], pts[i + 1][1], fr), 2.2, 0, TAU);
			g.fill();
		};
		L.E.forEach(([a, b], i) => {
			const up = tr && tr.up.has(a) && tr.up.has(b),
				dn = tr && !up && (a === f || tr.dn.has(a)) && tr.dn.has(b);
			const pts = arc(a, b),
				col = colorOf(L.P[a].course);
			line(
				pts,
				up ? '#f2f6f8' : col,
				tr ? (up ? 0.85 : dn ? 0.6 : 0.035) : 0.14,
				up || dn ? 1.8 : 1
			);
			if (!reduce && (up || dn || (!tr && i % 3 === 0)))
				spark(pts, ((t * 0.25 + i * 0.37) % 1.3) / 1.3, up || dn ? 0.9 : 0.45);
		});
		// topics as domes of light
		const placed = [],
			labs = [];
		Object.values(L.P).forEach((p) => {
			const al = lit(p.key),
				col = colorOf(p.course),
				on = p.key === v.sel || p.key === v.hover,
				past = p.wk <= v.week,
				n = 14 + p.subs * 6;
			const rx = 0.055,
				rz = 0.034,
				ht = 0.02 + Math.min(4, p.subs) * 0.012,
				base = Q(p.x, 0, p.z);
			if (on || (tr && tr.up.has(p.key))) {
				g.strokeStyle = hexA(on ? '#f2f6f8' : col, 0.6 * al);
				g.lineWidth = 1;
				g.beginPath();
				g.ellipse(base[0], base[1], rx * S * 1.05, rz * S * 0.6, 0, 0, TAU);
				g.stroke();
			}
			for (let i = 0; i < n; i++) {
				const r = Math.sqrt((i + 0.5) / n),
					b = i * 2.39996 + (reduce ? 0 : t * 0.12),
					P3 = Q(p.x + Math.cos(b) * r * rx, -(1 - r * r) * ht, p.z + Math.sin(b) * r * rz);
				const tw = 0.5 + 0.5 * Math.sin(t * 2 + i * 0.7 + p.x * 9);
				if (past) {
					g.fillStyle = hexA(on ? '#f2f6f8' : col, al * 0.85 * (0.65 + 0.35 * tw));
					g.fillRect(P3[0] - 1.3, P3[1] - 1.3, 2.6, 2.6);
				} else if (i % 2 === 0) {
					g.strokeStyle = hexA(col, al * 0.5);
					g.lineWidth = 0.8;
					g.strokeRect(P3[0] - 1.2, P3[1] - 1.2, 2.4, 2.4);
				}
			}
			labs.push({ p, al, on, x: base[0], y: base[1] + rz * S * 0.6 + 11 });
			v.hits.push({ x: base[0], y: base[1] - 4, kk: p.key });
		});
		labs
			.sort(
				(a, b) => (b.on ? 2 : 0) + (b.al > 0.5 ? 1 : 0) - ((a.on ? 2 : 0) + (a.al > 0.5 ? 1 : 0))
			)
			.forEach((L2) => {
				const fs = Math.round(clamp(10 * Math.sqrt(v.cam.z), 10, 13));
				let lab = L2.p.n;
				if (!L2.on && lab.length > 22) lab = lab.slice(0, 21) + '…';
				g.font = (L2.on ? '600 ' : '') + fs + 'px system-ui, sans-serif';
				const bw = g.measureText(lab).width,
					box = [L2.x - bw / 2 - 2, L2.y - fs, bw + 4, fs + 4];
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
				txt(g, lab, L2.x, L2.y, L2.on ? '#f2f6f8' : '#dfe7ec', fs, L2.on, 'center');
				g.globalAlpha = 1;
			});
		// a card for the topic in focus
		if (f && L.P[f]) {
			const p = L.P[f],
				up = (L.UP[f] || []).length,
				dn = (L.DN[f] || []).length,
				cw = Math.min(380, w - 24);
			const lines = [
				(p.wk ? 'Week ' + p.wk : 'Before week 1') +
					(opts.weekOf ? '' : ' (estimated from teaching order)') +
					' · ' +
					p.subs +
					' subtopic' +
					(p.subs === 1 ? '' : 's'),
				'Builds on ' + up + ' topic' + (up === 1 ? '' : 's') + ', leads to ' + dn,
				f === v.sel
					? 'White: what it rests on. Colour: what it leads to.'
					: 'Click to light up its chain and open its notes.'
			];
			const bh = 26 + lines.length * 16,
				by = h - bh - 10;
			g.fillStyle = 'rgba(6,10,14,.9)';
			g.fillRect(12, by, cw, bh);
			g.strokeStyle = hexA(colorOf(p.course), 0.6);
			g.lineWidth = 1;
			g.strokeRect(12, by, cw, bh);
			txt(g, p.n, 22, by + 19, '#ffffff', 13, true);
			lines.forEach((l, i) =>
				txt(g, l, 22, by + 36 + i * 16, hexA('#ffffff', i === 2 ? 0.6 : 0.75), 11)
			);
		} else
			txt(g, 'Hover a topic to trace it · click to open its notes', 14, 22, hexA(grid, 0.8), 12);
	};
	const pick = (x, y) => {
		let best = null,
			bd = 26 * 26;
		for (const hh of v.hits) {
			const d = (hh.x - x) ** 2 + (hh.y - y) ** 2;
			if (d < (hh.r || 26) ** 2 && d < bd) {
				bd = d;
				best = hh;
			}
		}
		return best;
	};
	v.move = (x, y) => {
		const p = pick(x, y);
		v.hover = p && !p.deck ? p.kk : null;
	};
	v.click = (x, y) => {
		const p = pick(x, y);
		if (!p) {
			v.sel = null;
			v.deck = null;
			onSelect?.(null);
			return;
		}
		if (p.deck) {
			v.deck = v.L.D.find((d) => d.key === p.kk);
			onSelect?.(p.kk);
			return;
		}
		v.sel = p.kk;
		onSelect?.(p.kk);
	};
	return v;
}
