// Your fleet in the Knowledge swarm. A command carrier parks on the outer edge of the course
// systems with escorts and swarms of interceptors around it. Its size follows the hours you
// have free today. Attack a topic and a 25-minute focus session starts: interceptors launch one
// by one, fly a glowing route to the topic and fight there for the whole session, then fly
// home during a 5-minute rest. Board the ship to see it all as a full-screen command view.
// Only today's hours, minutes spent and a running session are kept, in this browser.
import { TAU, clamp, lerp, rnd, hexA, txt } from './common.js';

const L = 0.055, // carrier length in world units
	SESSION_MIN = 25,
	REST_S = 300,
	STORE = 'study-fleet';
const BLUE = '#cfe3ee',
	OURS = '#e6f2ff',
	ENGINE = '#cfe8ff',
	RED = '#ff4a3a',
	HOT = '#ffd28a',
	ROUTE = '#7fd8ff',
	REST_C = '#5fd0ff',
	ORANGE = '#ff8a3a';
const nowS = () => Date.now() / 1000;
const bez = (A, B, u, lift) => {
	const m = [(A[0] + B[0]) / 2, Math.min(A[1], B[1]) - lift, (A[2] + B[2]) / 2];
	return [0, 1, 2].map((i) => (1 - u) ** 2 * A[i] + 2 * (1 - u) * u * m[i] + u * u * B[i]);
};

/** Wireframe carrier in its own frame: x runs from stern (-0.5) to bow (+0.5). */
export function carrierModel() {
	const lines = [],
		panels = [];
	const ln = (a, b, al = 0.6) => lines.push([a, b, al]);
	const ring = (x, r, n = 8, y0 = 0) =>
		Array.from({ length: n }, (_, j) => {
			const a = (j * TAU) / n + TAU / 16;
			return [x, y0 + Math.cos(a) * r, Math.sin(a) * r];
		});
	// ringed spine
	let prev = null;
	for (let i = 0; i <= 10; i++) {
		const r = ring(-0.42 + i * 0.07, 0.045);
		r.forEach((p, j) => ln(p, r[(j + 1) % r.length], 0.45));
		if (prev) r.forEach((p, j) => ln(prev[j], p, 0.35));
		prev = r;
	}
	// forward hull: a long tapered block
	const box = (x0, x1, w0, w1, h0, h1, y = 0, al = 0.75) => {
		const c = (x, w, h) => [
			[x, y + h, w],
			[x, y + h, -w],
			[x, y - h, -w],
			[x, y - h, w]
		];
		const A = c(x0, w0, h0),
			B = c(x1, w1, h1);
		for (let j = 0; j < 4; j++) {
			ln(A[j], A[(j + 1) % 4], al);
			ln(B[j], B[(j + 1) % 4], al);
			ln(A[j], B[j], al);
			panels.push([A[j], A[(j + 1) % 4], B[(j + 1) % 4], B[j]]);
		}
	};
	box(0.05, 0.52, 0.06, 0.022, 0.05, 0.018);
	box(-0.05, 0.12, 0.075, 0.06, 0.07, 0.05, 0.01, 0.6);
	// dorsal row and ventral drums
	for (let i = 0; i < 6; i++)
		box(-0.32 + i * 0.07, -0.27 + i * 0.07, 0.02, 0.02, 0.012, 0.012, 0.07, 0.5);
	for (let i = 0; i < 4; i++) {
		const x = -0.3 + i * 0.075,
			a = ring(x, 0.035, 10, -0.085),
			b = ring(x + 0.055, 0.035, 10, -0.085);
		a.forEach((p, j) => {
			ln(p, a[(j + 1) % 10], 0.5);
			ln(b[j], b[(j + 1) % 10], 0.5);
			if (j % 2 === 0) ln(p, b[j], 0.4);
		});
	}
	// engine block with six pods
	box(-0.52, -0.4, 0.11, 0.09, 0.08, 0.07, 0, 0.8);
	const nozzles = [];
	[-0.07, 0, 0.07].forEach((z) =>
		[-0.035, 0.035].forEach((y) => {
			const r = ring(-0.55, 0.022, 8, y).map((p) => [p[0], p[1], p[2] + z]);
			r.forEach((p, j) => ln(p, r[(j + 1) % 8], 0.7));
			nozzles.push([-0.56, y, z]);
		})
	);
	// masts
	ln([0.1, 0.06, 0], [0.12, 0.17, 0], 0.6);
	ln([-0.2, 0.08, 0], [-0.2, 0.15, 0], 0.5);
	// launch deck slots under the hull
	const slots = Array.from({ length: 8 }, (_, i) => [
		-0.25 + i * 0.06,
		-0.12,
		(i % 2 ? 1 : -1) * 0.03
	]);
	return { lines, panels, nozzles, slots };
}

/** Small escort frigate. */
function escortModel() {
	const lines = [],
		P = [
			[0.5, 0, 0],
			[-0.2, 0.08, 0.12],
			[-0.2, 0.08, -0.12],
			[-0.2, -0.06, 0],
			[-0.45, 0.05, 0.08],
			[-0.45, 0.05, -0.08],
			[-0.45, -0.04, 0]
		];
	[
		[0, 1],
		[0, 2],
		[0, 3],
		[1, 2],
		[2, 3],
		[3, 1],
		[1, 4],
		[2, 5],
		[3, 6],
		[4, 5],
		[5, 6],
		[6, 4]
	].forEach(([a, b]) => lines.push([P[a], P[b]]));
	return { lines, eng: [[-0.48, 0.02, 0]] };
}

function load() {
	try {
		const s = JSON.parse(localStorage.getItem(STORE) || '{}'),
			day = new Date().toDateString();
		return s.day === day ? s : { day, hours: s.hours ?? 4, spent: 0, session: null, rest: null };
	} catch {
		return { day: new Date().toDateString(), hours: 4, spent: 0, session: null, rest: null };
	}
}

/**
 * view: the swarm (needs v.root, v.byKey, v.focus, v.cam and v.flyTo(node)).
 * Returns { ship, draw, click, move, boarded }.
 */
export function createFleet(view) {
	const ship = { n: 'Your ship', key: null, depth: -2, ship: true, parent: null, w: [0, 0, 0] };
	const M = carrierModel(),
		EM = escortModel();
	const st = load();
	const f = { ship, st, fast: false, hover: null, btns: [], flash: '', flashT: 0 };
	const save = () => {
		try {
			localStorage.setItem(STORE, JSON.stringify(f.st));
		} catch {
			/* private mode: keep it in memory */
		}
	};
	f.boarded = () => view.focus === ship;
	const budget = () => {
		const total = Math.round(f.st.hours * 60);
		return { total, left: Math.max(0, total - f.st.spent) };
	};
	const fleetSize = () => {
		const h = budget().left / 60;
		return { escorts: clamp(Math.round(h * 1.4), 0, 14), dust: clamp(Math.round(h * 32), 0, 320) };
	};
	// the ship's frame: parked outside the systems, facing the middle
	const ang = (7 * Math.PI) / 6;
	ship.w = [Math.cos(ang) * 2.6, -0.3, Math.sin(ang) * 2.6];
	const fwd = [-Math.cos(ang), 0, -Math.sin(ang)],
		side = [-fwd[2], 0, fwd[0]];
	const frameAt =
		(O, s, roll = 0) =>
		(q) => {
			const y = q[1] * Math.cos(roll) - q[2] * Math.sin(roll),
				z = q[1] * Math.sin(roll) + q[2] * Math.cos(roll);
			return [
				O[0] + (fwd[0] * q[0] + side[0] * z) * s,
				O[1] + y * s,
				O[2] + (fwd[2] * q[0] + side[2] * z) * s
			];
		};
	const X = frameAt(ship.w, L);
	const escortHome = (i, t) => {
		const r = rnd(i * 11 + 3),
			a = (i / 14) * TAU + r() * 0.3,
			rad = 0.07 + r() * 0.06;
		return X([
			-0.2 + Math.cos(a) * rad * 9 + Math.sin(t * 0.05 + i) * 0.3,
			Math.sin(a * 2) * 2 + (r() - 0.5) * 1.5,
			Math.sin(a) * rad * 18
		]);
	};
	// a squad's centre weaves a figure eight around its lead; members swirl round the centre
	const weave = (C, k, seed, rt, R, dir) => {
		const r = rnd(k * 31 + seed),
			sp = (0.25 + r() * 0.2) * dir,
			ph = r() * TAU,
			tilt = r() * Math.PI,
			a = rt * sp + ph;
		const x = Math.cos(a) * R,
			y = Math.sin(2 * a) * R * 0.35,
			z = Math.sin(a) * R * 0.8;
		return [
			C[0] + x * Math.cos(tilt) - z * Math.sin(tilt),
			C[1] + y,
			C[2] + x * Math.sin(tilt) + z * Math.cos(tilt)
		];
	};
	const member = (C, j, seed, rt, R) => {
		const r = rnd(j * 13 + seed),
			a = rt * (0.6 + r()) + r() * TAU,
			b = r() * TAU,
			rr = R * (0.4 + r() * 0.6);
		return [C[0] + Math.cos(a) * rr, C[1] + Math.sin(a + b) * rr * 0.5, C[2] + Math.sin(a) * rr];
	};
	const targetOf = () => {
		const s = f.st.session || f.st.rest,
			n = s && view.byKey.get(s.key);
		return n && n.w ? n : null;
	};
	const elapsed = (s) => s.el0 + (nowS() - s.t0) * (s.fast ? 60 : 1);
	f.attack = () => {
		if (f.st.rest) return note('Resting: your fleet is flying home');
		if (f.st.session) return;
		let tg = view.lastTopic;
		if (!tg) return note('Fly to a topic first, then board and attack it');
		if (tg.depth === 2) tg = tg.parent;
		const F = fleetSize();
		if (budget().left < SESSION_MIN) return note('No focus time left today: add an hour');
		f.st.session = {
			key: tg.key,
			name: tg.n,
			el0: 0,
			t0: nowS(),
			fast: f.fast,
			dur: SESSION_MIN * 60,
			n: Math.max(20, Math.round(F.dust * 0.6)),
			ne: Math.max(1, Math.ceil(F.escorts * 0.5)),
			nd: 24 + 6 * Math.min(8, tg.kids?.length || 3),
			seed: Math.floor(Math.random() * 1e4),
			D0: F.dust,
			E0: F.escorts
		};
		save();
	};
	const endSession = () => {
		const S = f.st.session;
		f.st.spent += SESSION_MIN;
		f.st.rest = { ...S, el0: 0, t0: nowS(), fast: f.fast };
		f.st.session = null;
		save();
	};
	const setFast = (on) => {
		for (const s of [f.st.session, f.st.rest])
			if (s) {
				s.el0 = elapsed(s);
				s.t0 = nowS();
				s.fast = on;
			}
		f.fast = on;
		save();
	};
	const note = (s) => {
		f.flash = s;
		f.flashT = nowS();
	};
	const dart = (g, p, q2, col, a, z) => {
		if (!p) return;
		if (z < 1.6 || !q2) {
			g.fillStyle = hexA(col, a);
			g.fillRect(p[0] - z / 2, p[1] - z / 2, z, z);
			return;
		}
		g.save();
		g.translate(p[0], p[1]);
		g.rotate(Math.atan2(p[1] - q2[1], p[0] - q2[0]));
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
	const route = (g, P, A, B, col, dir, a, rt) => {
		const pts = [];
		for (let k = 0; k <= 40; k++) {
			const p = P(bez(A, B, k / 40, 0.3));
			if (p) pts.push(p);
		}
		if (pts.length < 2) return;
		g.lineCap = 'round';
		[
			[9, 0.05],
			[4, 0.1],
			[1.6, 0.28],
			[0.7, 0.7]
		].forEach(([lw, al]) => {
			g.strokeStyle = hexA(col, al * a);
			g.lineWidth = lw;
			g.beginPath();
			pts.forEach((p, i) => (i ? g.lineTo(p[0], p[1]) : g.moveTo(p[0], p[1])));
			g.stroke();
		});
		g.lineCap = 'butt';
		for (let j = 0; j < 6; j++) {
			const u = (((rt * 0.07 * dir + j / 6) % 1) + 1) % 1,
				fi = u * (pts.length - 1),
				i0 = Math.floor(fi),
				p = pts[i0],
				q = pts[Math.min(pts.length - 1, i0 + 1)],
				x = lerp(p[0], q[0], fi - i0),
				y = lerp(p[1], q[1], fi - i0),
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
	};

	f.draw = (g, w, h, t, P, reduce) => {
		const rt = reduce ? 0 : t,
			S = f.st.session,
			R = f.st.rest,
			sp = P(ship.w);
		if (S && elapsed(S) >= S.dur) endSession();
		if (R && elapsed(R) >= REST_S) {
			f.st.rest = null;
			save();
		}
		const F = fleetSize(),
			RS = f.st.session || f.st.rest,
			goneE = RS ? RS.ne : 0,
			goneD = RS ? RS.n : 0,
			TE = RS ? RS.E0 : F.escorts,
			TD = RS ? RS.D0 : F.dust;
		f.shipHit = null;
		// carrier
		if (sp) {
			const px = sp[2] * L,
				lw = clamp(px / 300, 0.5, 1.2);
			if (px < 5) {
				g.fillStyle = hexA(BLUE, 0.9);
				g.fillRect(sp[0] - 1.5, sp[1] - 1, 3, 2);
			} else {
				g.fillStyle = 'rgba(10,16,22,.85)';
				M.panels.forEach((q) => {
					const pp = q.map((v) => P(X(v)));
					if (pp.some((v) => !v)) return;
					g.beginPath();
					pp.forEach((v, i) => (i ? g.lineTo(v[0], v[1]) : g.moveTo(v[0], v[1])));
					g.closePath();
					g.fill();
				});
				g.lineWidth = lw;
				M.lines.forEach(([A, B, al]) => {
					const a = P(X(A)),
						b = P(X(B));
					if (!a || !b) return;
					g.strokeStyle = hexA(BLUE, al * clamp(0.3 + px / 200, 0.3, 1));
					g.beginPath();
					g.moveTo(a[0], a[1]);
					g.lineTo(b[0], b[1]);
					g.stroke();
				});
				M.nozzles.forEach((n, i) => {
					const p = P(X(n));
					if (!p) return;
					const r = clamp(px * 0.02, 0.8, 6) * (0.9 + 0.1 * Math.sin(rt * 23 + i));
					g.fillStyle = hexA(ENGINE, 0.25);
					g.beginPath();
					g.arc(p[0], p[1], r * 2, 0, TAU);
					g.fill();
					g.fillStyle = hexA(ENGINE, 0.9);
					g.beginPath();
					g.arc(p[0], p[1], r, 0, TAU);
					g.fill();
				});
			}
			f.shipHit = { x: sp[0], y: sp[1], r: Math.max(16, px * 0.5) };
			if (!f.boarded() && (f.hover === 'ship' || px < 40)) {
				txt(g, 'YOUR SHIP', sp[0] + 12, sp[1] - 8, hexA(BLUE, 0.85), 10, true);
				if (f.hover === 'ship')
					txt(g, 'click to board', sp[0] + 12, sp[1] + 5, hexA(BLUE, 0.6), 10);
			}
		}
		// escorts at home
		for (let i = goneE; i < TE && i < 16; i++) {
			const hp = escortHome(i, rt),
				p = P(hp);
			if (!p) continue;
			const epx = p[2] * 0.012;
			if (epx < 6) {
				g.fillStyle = hexA(BLUE, 0.9);
				g.fillRect(p[0] - 1.2, p[1] - 1.2, 2.4, 2.4);
				continue;
			}
			const XF = frameAt(hp, 0.012, Math.sin(rt * 0.4 + i) * 0.05);
			g.strokeStyle = hexA(BLUE, clamp(0.25 + epx / 120, 0.25, 0.8));
			g.lineWidth = 0.8;
			EM.lines.forEach(([A, B]) => {
				const a = P(XF(A)),
					b = P(XF(B));
				if (!a || !b) return;
				g.beginPath();
				g.moveTo(a[0], a[1]);
				g.lineTo(b[0], b[1]);
				g.stroke();
			});
			const e = P(XF(EM.eng[0]));
			if (e) {
				g.fillStyle = hexA(ENGINE, 0.85);
				g.beginPath();
				g.arc(e[0], e[1], clamp(epx * 0.03, 1, 3), 0, TAU);
				g.fill();
			}
		}
		// interceptors at home: most swarm round the carrier, some round escorts, a few roam.
		// Each keeps its own place; the ones on a mission simply leave it.
		const MS = [
			[0.46, 0.15, 0.19],
			[0.46, 0.15, -0.19],
			[0, 0.25, 0.25],
			[0, 0.25, -0.25],
			[-0.4, 0.19, 0.38],
			[-0.4, 0.19, -0.38],
			[-0.12, -0.28, 0],
			[0.23, -0.22, 0.15],
			[0.23, -0.22, -0.15],
			[-0.63, 0, 0.56],
			[-0.63, 0, -0.56]
		];
		const kindOf = (i) => {
			const r = rnd(i * 19 + 3);
			return [r(), Math.floor(r() * 1e3), r()];
		};
		const dk = TD + '|' + goneD + '|' + goneE;
		if (f.depKey !== dk) {
			const sc = [];
			for (let i = 0; i < TD; i++) {
				const [kind, k] = kindOf(i),
					onGone = kind >= 0.52 && TE && k % TE < goneE;
				sc.push([(onGone ? 0 : 1) + ((i * 0.6180339887) % 1), i]);
			}
			sc.sort((a, b) => a[0] - b[0]);
			f.dep = new Set(sc.slice(0, goneD).map((x) => x[1]));
			f.depKey = dk;
		}
		const homeOf = (i, tt) => {
			const [kind, k, r3] = kindOf(i),
				dir = k % 2 ? 1 : -1;
			let lead, R;
			if (kind < 0.13) {
				lead = X([-0.2, 0, 0]);
				R = 0.035 + 0.025 * r3;
			} else if (kind < 0.52 || !TE || k % TE < goneE) {
				lead = X(MS[k % MS.length]);
				R = 0.007 + 0.004 * r3;
			} else {
				lead = escortHome(k % TE, tt);
				R = 0.006;
			}
			return member(
				weave(lead, k % 37, 77, tt * (kind < 0.13 ? 0.5 : 1.4), R, dir),
				i,
				5,
				tt,
				kind < 0.13 ? 0.008 : 0.0035
			);
		};
		for (let i = 0; i < TD && i < 400; i++) {
			if (f.dep.has(i)) continue;
			const p = P(homeOf(i, rt));
			if (!p) continue;
			const z = clamp(p[2] * 0.00042, 0.8, 2.2);
			if (z > 1.7) dart(g, p, P(homeOf(i, rt - 0.06)), OURS, 0.9, z);
			else {
				g.fillStyle = hexA(i % 4 ? '#dfefff' : ROUTE, 0.6 + 0.3 * Math.sin(rt * 2 + i));
				g.fillRect(p[0] - z / 2, p[1] - z / 2, z, z);
			}
		}
		const T = targetOf();
		if (RS && !T) {
			// the target left the tree: call the fleet home
			f.st.session = null;
			f.st.rest = null;
			save();
		}
		const zOf = (p) => clamp(p[2] * 0.0007, 0.9, 3);
		const deck = (i, seed) => {
			const q = X(M.slots[i % M.slots.length]),
				r = rnd(i * 3 + seed);
			return [q[0] + (r() - 0.5) * 0.004, q[1] + (r() - 0.5) * 0.003, q[2] + (r() - 0.5) * 0.004];
		};
		let stats = null;
		if (f.st.session && T) {
			const S2 = f.st.session,
				el = elapsed(S2),
				Tw = T.w,
				tr = clamp(S2.dur * 0.12, 60, 240),
				trav = tr * 0.6,
				nSq = clamp(Math.round(S2.n / 12), 3, 14),
				launch = (i) => S2.dur * 0.7 * Math.pow(i / S2.n, 1.5),
				sq = (i, tt) => {
					const k = i % nSq;
					return member(weave(Tw, k, S2.seed, tt, 0.045, k % 2 ? 1 : -1), i, S2.seed, tt, 0.006);
				};
			route(g, P, ship.w, Tw, ROUTE, 1, 1, rt);
			let engaged = 0,
				inbound = 0;
			const OUR = [];
			for (let i = 0; i < S2.n; i++) {
				const l = launch(i);
				if (el < l) continue;
				const u = (el - l) / trav;
				if (u >= 1) {
					engaged++;
					const p = P(sq(i, rt));
					OUR.push({ p, i });
					dart(g, p, P(sq(i, rt - 0.08)), i % 4 ? OURS : ROUTE, 0.85, p ? zOf(p) : 1);
					continue;
				}
				inbound++;
				const r = rnd(i * 7 + S2.seed),
					jit = [(r() - 0.5) * 0.06, (r() - 0.5) * 0.03, (r() - 0.5) * 0.06],
					pos = (uu, tt) =>
						bez(deck(i, S2.seed), sq(i, tt), uu, 0.3).map(
							(v, k) => v + jit[k] * Math.sin(uu * Math.PI)
						),
					du = ((S2.fast ? 60 : 1) * 0.08) / trav,
					p = P(pos(u, rt));
				if (p)
					dart(g, p, P(pos(Math.max(0, u - du), rt - 0.08)), i % 4 ? OURS : ROUTE, 0.85, zOf(p));
			}
			for (let i = 0; i < S2.ne; i++) {
				const r = rnd(i * 17 + S2.seed + 3),
					delay = tr * 0.1 + r() * tr * 0.2,
					u = clamp((el - delay) / (tr * 0.7), 0, 1),
					C = weave(Tw, i + 40, S2.seed, rt * 0.6, 0.07, 1),
					p = P(u < 1 ? bez(escortHome(i, rt), C, u, 0.3) : C);
				if (p) {
					g.fillStyle = hexA(BLUE, 0.95);
					g.fillRect(p[0] - 1.8, p[1] - 1.2, 3.6, 2.4);
				}
			}
			// defenders: red swarms weaving round the topic, thinning as the session goes on
			const cP = clamp((el - tr) / (S2.dur - tr), 0, 1),
				alive = Math.round(S2.nd * (1 - 0.92 * cP * cP * (3 - 2 * cP))),
				nEs = clamp(Math.round(S2.nd / 10), 3, 9),
				THEM = [];
			for (let k = 0; k < alive; k++) {
				const s2 = k % nEs,
					q = member(
						weave(Tw, s2 + 100, S2.seed, rt, 0.042, s2 % 2 ? -1 : 1),
						k + 500,
						S2.seed,
						rt,
						0.007
					),
					q2 = member(
						weave(Tw, s2 + 100, S2.seed, rt - 0.08, 0.042, s2 % 2 ? -1 : 1),
						k + 500,
						S2.seed,
						rt - 0.08,
						0.007
					),
					p = P(q);
				THEM.push({ p });
				if (p) dart(g, p, P(q2), RED, 0.85, zOf(p));
			}
			// shots between the swarms
			const lim = Math.min(w, h) * 0.07;
			let shots = 0;
			for (let k = 0; k < OUR.length && shots < 14 && !reduce; k += 3) {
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
				const mine = o.i % 3 !== 0;
				g.strokeStyle = hexA(mine ? HOT : RED, 0.85 * (1 - ph / 0.35));
				g.lineWidth = 1;
				g.beginPath();
				g.moveTo((mine ? o.p : best.p)[0], (mine ? o.p : best.p)[1]);
				g.lineTo((mine ? best.p : o.p)[0], (mine ? best.p : o.p)[1]);
				g.stroke();
			}
			stats = {
				engaged,
				inbound,
				deck: S2.n - engaged - inbound,
				alive,
				left: Math.max(0, S2.dur - el)
			};
			const tp = P(Tw);
			if (tp && !f.boarded()) {
				const mm = Math.floor(stats.left / 60),
					ss = String(Math.floor(stats.left % 60)).padStart(2, '0');
				txt(
					g,
					engaged ? 'ENGAGED · ' + mm + ':' + ss + ' OF FOCUS LEFT' : 'FIRST WAVE EN ROUTE',
					tp[0],
					tp[1] + 40,
					ORANGE,
					11,
					true,
					'center'
				);
			}
		}
		if (f.st.rest && T) {
			const R2 = f.st.rest,
				el = elapsed(R2),
				Tw = T.w,
				nSq = clamp(Math.round(R2.n / 12), 3, 14),
				back = Math.min(120, REST_S * 0.6);
			route(g, P, ship.w, Tw, REST_C, -1, 0.55, rt);
			for (let i = 0; i < R2.n; i++) {
				const k = i % nSq,
					d0 = rnd(i * 5 + R2.seed)() * REST_S * 0.25,
					u = clamp((el - d0) / back, 0, 1);
				if (u >= 1) continue;
				const from = (tt) =>
						member(weave(Tw, k, R2.seed, tt, 0.045, k % 2 ? 1 : -1), i, R2.seed, tt, 0.006),
					home = X(M.slots[i % M.slots.length]),
					pos = (uu, tt) => (uu <= 0 ? from(tt) : bez(from(tt), home, uu, 0.3)),
					du = ((R2.fast ? 60 : 1) * 0.08) / back,
					p = P(pos(u, rt));
				if (p) dart(g, p, P(pos(Math.max(0, u - du), rt - 0.08)), OURS, u > 0 ? 0.8 : 0.55, zOf(p));
			}
		}
		if (f.boarded()) hud(g, w, h, t, F, stats);
		else f.btns = [];
		if (f.flash && nowS() - f.flashT < 3)
			txt(g, f.flash, w / 2, h - 48, hexA(HOT, 0.9), 12, true, 'center');
	};

	// the command view: the whole screen is your visor, information sits in its corners
	const hud = (g, w, h, t, F, stats) => {
		const S = f.st.session,
			R = f.st.rest,
			B = budget(),
			pad = 22,
			dim = hexA(BLUE, 0.45),
			lab = hexA(ROUTE, 0.85);
		g.strokeStyle = hexA(BLUE, 0.35);
		g.lineWidth = 1;
		[
			[pad, pad, 1, 1],
			[w - pad, pad, -1, 1],
			[pad, h - pad, 1, -1],
			[w - pad, h - pad, -1, -1]
		].forEach(([x, y, sx, sy]) => {
			g.beginPath();
			g.moveTo(x, y + 40 * sy);
			g.lineTo(x, y);
			g.lineTo(x + 40 * sx, y);
			g.stroke();
		});
		g.strokeStyle = hexA(BLUE, 0.12);
		g.beginPath();
		g.arc(w / 2, h / 2, 18, 0, TAU);
		g.moveTo(w / 2 - 30, h / 2);
		g.lineTo(w / 2 - 22, h / 2);
		g.moveTo(w / 2 + 22, h / 2);
		g.lineTo(w / 2 + 30, h / 2);
		g.stroke();
		f.btns = [];
		const link = (s, x, y, id, on = true, align = 'left') => {
			g.font = '11px system-ui, sans-serif';
			const bw = g.measureText(s).width,
				x0 = align === 'right' ? x - bw : x,
				hot = f.hover === id && on;
			txt(g, s, x0, y, on ? hexA(ROUTE, hot ? 1 : 0.8) : dim, 11);
			if (on) {
				g.fillStyle = hexA(ROUTE, hot ? 0.9 : 0.4);
				g.fillRect(x0, y + 3, bw, 1);
				f.btns.push({ id, x: x0 - 4, y: y - 12, w: bw + 8, h: 18 });
			}
			return bw;
		};
		const state = S ? (stats?.engaged ? 'ENGAGED' : 'EN ROUTE') : R ? 'RESTING' : 'STANDING BY',
			stCol = S ? RED : R ? REST_C : BLUE,
			tgName = (S || R)?.name || view.lastTopic?.n;
		// top left: status and target
		txt(g, 'COMMAND · YOUR SHIP', pad + 10, pad + 20, lab, 10, true);
		g.fillStyle = stCol;
		g.beginPath();
		g.arc(pad + 14, pad + 38, 3.5, 0, TAU);
		g.fill();
		txt(g, state, pad + 24, pad + 42, stCol, 13, true);
		txt(g, 'TARGET', pad + 10, pad + 64, dim, 9, true);
		txt(
			g,
			tgName || 'none · fly to a topic first',
			pad + 10,
			pad + 80,
			tgName ? '#eef4f8' : dim,
			13
		);
		// top right: focus time today
		txt(g, 'FOCUS TODAY', w - pad - 10, pad + 20, lab, 10, true, 'right');
		txt(g, (B.left / 60).toFixed(1) + ' h', w - pad - 10, pad + 52, '#eef4f8', 24, false, 'right');
		txt(
			g,
			'of ' + f.st.hours.toFixed(1) + ' h' + (S ? ' · 25 min in use' : ''),
			w - pad - 10,
			pad + 66,
			dim,
			9,
			false,
			'right'
		);
		g.fillStyle = hexA(BLUE, 0.15);
		g.fillRect(w - pad - 150, pad + 74, 140, 3);
		g.fillStyle = ORANGE;
		g.fillRect(w - pad - 150, pad + 74, 140 * (B.total ? B.left / B.total : 0), 3);
		const pw = link('+ hour', w - pad - 10, pad + 96, 'plus', f.st.hours < 12, 'right');
		link('− hour', w - pad - 26 - pw, pad + 96, 'minus', f.st.hours > 0, 'right');
		// bottom left: the fleet
		txt(g, 'FLEET', pad + 10, h - pad - 58, lab, 10, true);
		const home = S || R;
		txt(
			g,
			'Home: ' +
				Math.max(0, home ? home.E0 - home.ne : F.escorts) +
				' escorts · ' +
				Math.max(0, home ? home.D0 - home.n : F.dust) +
				' interceptors',
			pad + 10,
			h - pad - 40,
			'#eef4f8',
			12
		);
		txt(
			g,
			S
				? 'Deployed: ' + S.ne + ' escorts · ' + S.n + ' interceptors'
				: R
					? 'Returning: ' + R.n + ' interceptors'
					: 'All docked',
			pad + 10,
			h - pad - 24,
			S ? ORANGE : R ? REST_C : dim,
			12
		);
		txt(g, 'More hours today, bigger fleet', pad + 10, h - pad - 10, dim, 10);
		// bottom right: timer and actions
		const left = S
				? (stats?.left ?? S.dur)
				: R
					? Math.max(0, REST_S - elapsed(R))
					: SESSION_MIN * 60,
			clock = Math.floor(left / 60) + ':' + String(Math.floor(left % 60)).padStart(2, '0');
		txt(
			g,
			S ? 'SESSION' : R ? 'REST' : 'NEXT SESSION',
			w - pad - 10,
			h - pad - 76,
			lab,
			10,
			true,
			'right'
		);
		txt(
			g,
			clock,
			w - pad - 10,
			h - pad - 46,
			S ? ORANGE : R ? REST_C : '#eef4f8',
			24,
			false,
			'right'
		);
		if (S) {
			g.fillStyle = hexA(BLUE, 0.15);
			g.fillRect(w - pad - 150, h - pad - 38, 140, 3);
			g.fillStyle = ORANGE;
			g.fillRect(w - pad - 150, h - pad - 38, 140 * (1 - left / S.dur), 3);
		}
		let x = w - pad - 10;
		x -= link('LEAVE SHIP', x, h - pad - 14, 'leave', true, 'right') + 18;
		x -=
			link(f.fast ? 'PREVIEW 60× ON' : 'PREVIEW 60×', x, h - pad - 14, 'fast', true, 'right') + 18;
		if (S || R) txt(g, S ? 'ATTACKING' : 'RESTING', x, h - pad - 14, dim, 11, false, 'right');
		else link('ATTACK · 25 MIN', x, h - pad - 14, 'attack', !!view.lastTopic, 'right');
	};
	const hitBtn = (x, y) =>
		f.btns.find((b) => x >= b.x && x <= b.x + b.w && y >= b.y && y <= b.y + b.h);
	f.move = (x, y) => {
		const b = f.boarded() && hitBtn(x, y);
		if (b) return (f.hover = b.id);
		const s = f.shipHit;
		f.hover = s && Math.hypot(s.x - x, s.y - y) < s.r ? 'ship' : null;
		return f.hover;
	};
	/** True when the fleet used the click. */
	f.click = (x, y) => {
		if (f.boarded()) {
			const b = hitBtn(x, y);
			if (!b) return false;
			if (b.id === 'attack') f.attack();
			else if (b.id === 'fast') setFast(!f.fast);
			else if (b.id === 'plus') f.st.hours = Math.min(12, f.st.hours + 1);
			else if (b.id === 'minus') f.st.hours = Math.max(0, f.st.hours - 1);
			else if (b.id === 'leave') view.flyTo(view.lastTopic || view.root);
			save();
			return true;
		}
		const s = f.shipHit;
		if (s && Math.hypot(s.x - x, s.y - y) < s.r) {
			view.flyTo(ship);
			return true;
		}
		return false;
	};
	return f;
}
