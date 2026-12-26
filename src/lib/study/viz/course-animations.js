/* Course animations 2.1.0: 81 step-by-step 3D animations for Stats 120B, CS 171 and CS 161.
   A built copy of the course animation library, as a module. Don't edit it here: change the
   library's src/ and copy the new build over. animations.js says which one goes where. */
/* ENGINE: draws animated 3D line work on a plain 2D canvas. No libraries.
   World axes: x right (-6..6), y up (0..4.5), z towards the viewer (-2.5..2.5).

   A scene is { title, seconds, steps: [[second, caption], ...], cam: {pitch, yaw}, draw(s) }.
   draw(s) runs once per frame. s is a Stage and s.t is the time in seconds. Useful calls:
     s.between(a, b)            0 to 1, eased, as time goes from a to b
     s.count(a, d, max)         how many steps of length d have passed since a
     s.line(p, q, colour, alpha, {w, k, dash, arr, gap})     s.path(points, colour, alpha, {w, k, dash})
     s.text(x, y, z, string, colour, alpha, size, {b, al, dy})
     s.box(x, y, z, w, h, d, colour, alpha, label)           s.ball(x, y, z, r, colour, alpha, label)
     s.graph(points, edges, {node, edge})                    s.panel(x, y, z, w, h, lines)
     s.axis / s.plot / s.area   charts                       s.shot / s.flow   moving pulses
     s.target / s.ring / s.ship / s.arc                      s.perm   items that change order
   Colours are theme letters: c main, o look here, g finished, r danger, w text, d quiet. */
const engine = (() => {
  /* THEME: every colour and font the diagrams use. Pick a style with CourseAnimations.setStyle('ender'), or call CourseAnimations.setTheme({...}).
   c main lines, o look here, g second or finished, r rejected or danger, w text, d quiet axes, bg stage,
   k1 and k2 the style's warm and cool pair (courses, grid, stars, brackets), grain 1 adds film grain. */
  const styles = {
    ender: { name: 'Ender orange', k1: '#ff8a3a', k2: '#5fd0ff', c: '#5fd0ff', o: '#ff8a3a', g: '#ffffff', r: '#ff4a3a', grain: 0 },
    ultron: { name: 'Ultron red', k1: '#ff4a3a', k2: '#6fd5ff', c: '#6fd5ff', o: '#ff4a3a', g: '#ffffff', r: '#ffc23a', grain: 0 },
    prometheus: { name: 'Prometheus green', k1: '#59e3a6', k2: '#d9fff0', c: '#59e3a6', o: '#f1fff9', g: '#8fc7ff', r: '#ff4a3a', grain: 0 },
    matrix: { name: 'Matrix mono', k1: '#3dff6e', k2: '#b8ffc8', c: '#2fbf57', o: '#f0fff3', g: '#3dff6e', r: '#ff4a3a', grain: 0 },
    dune: { name: 'Dune grain', k1: '#ffb36b', k2: '#ead6ad', c: '#c2ab7c', o: '#ffb36b', g: '#6fc6ff', r: '#ff4a3a', grain: 1 },
  };
  const theme = { ...styles.ender, w: '#eef4f8', d: '#8a98a6', bg: '#06080b', font: '"IBM Plex Sans",system-ui,sans-serif', stars: true, grid: true };
  const TAU = Math.PI * 2,
    COL = theme,
    scenes = {},
    fits = {};
  const clamp = (x, a = 0, b = 1) => (x < a ? a : x > b ? b : x),
    lerp = (a, b, u) => a + (b - a) * u,
    ease = x => {
      x = clamp(x);
      return x * x * (3 - 2 * x);
    };
  const hex = (c, a) =>
    (COL[c] || c) +
    Math.round(clamp(a) * 255)
      .toString(16)
      .padStart(2, '0');
  class Stage {
    constructor(g, w, h, o = {}) {
      this.g = g;
      this.w = w;
      this.h = h;
      this.q = [];
      this.tx = [];
      this.S = Math.min(w / 13.4, h / 7.4) * (o.zoom || 1);
      this.cx = w / 2;
      this.cy = h * (o.cy || 0.6);
      this.ox = o.x || 0;
      this.oy = o.y || 1.5;
      this.oz = o.z || 0;
      this.fs = clamp(w / 860, 0.6, 1.25) * (o.fs || 1);
      const y = o.yaw || 0,
        p = o.pitch ?? 0.42;
      this.ca = Math.cos(y);
      this.sa = Math.sin(y);
      this.cb = Math.cos(p);
      this.sb = Math.sin(p);
      this.D = o.D || 17;
      this.t = 0;
      this.m = o.measure || null;
    }
    project(a) {
      const x = a[0] - this.ox,
        y = a[1] - this.oy,
        z = (a[2] || 0) - this.oz,
        x1 = x * this.ca + z * this.sa,
        z1 = -x * this.sa + z * this.ca,
        y1 = y * this.cb - z1 * this.sb,
        z2 = y * this.sb + z1 * this.cb,
        f = this.D / Math.max(1, this.D - z2);
      if (this.m && !this.mt) {
        const X = x1 * f,
          Y = -y1 * f,
          b = this.m.b;
        if (X < b[0]) b[0] = X;
        if (X > b[1]) b[1] = X;
        if (Y < b[2]) b[2] = Y;
        if (Y > b[3]) b[3] = Y;
      }
      return [this.cx + x1 * this.S * f, this.cy - y1 * this.S * f, z2, f];
    }
    between(a, b) {
      return ease((this.t - a) / (b - a));
    }
    after(a) {
      return this.t >= a;
    }
    count(a, d, max = 1e9) {
      return clamp(Math.floor((this.t - a) / d), -1, max);
    }
    queue(z, f) {
      this.q.push([z, f]);
    }
    // line; k draws it on from a to b, arr adds an arrow head, dash dashes it
    line(a, b, col = 'c', al = 1, { w = 1.6, k = 1, dash = 0, arr = 0, gap = 0 } = {}) {
      if (al <= 0 || k <= 0) return;
      if (gap) {
        const n = Math.hypot(b[0] - a[0], b[1] - a[1], b[2] - a[2]) || 1,
          u = gap / n;
        [a, b] = [a.map((v, i) => lerp(v, b[i], u)), b.map((v, i) => lerp(v, a[i], u))];
      }
      const e = a.map((v, i) => lerp(v, b[i], k)),
        p = this.project(a),
        q = this.project(e);
      this.queue((p[2] + q[2]) / 2 - 0.05, g => {
        g.lineCap = 'round';
        if (w > 1.2 && !dash) {
          g.strokeStyle = hex(col, al * 0.1);
          g.lineWidth = w * 3.4;
          g.beginPath();
          g.moveTo(p[0], p[1]);
          g.lineTo(q[0], q[1]);
          g.stroke();
        }
        g.setLineDash(dash ? [3, 5] : []);
        g.strokeStyle = hex(col, al);
        g.lineWidth = w;
        g.beginPath();
        g.moveTo(p[0], p[1]);
        g.lineTo(q[0], q[1]);
        g.stroke();
        g.setLineDash([]);
        if (arr && k > 0.97) {
          const n = Math.hypot(q[0] - p[0], q[1] - p[1]) || 1,
            x = (q[0] - p[0]) / n,
            y = (q[1] - p[1]) / n,
            s = 8 * this.fs + w;
          g.fillStyle = hex(col, al);
          g.beginPath();
          g.moveTo(q[0], q[1]);
          g.lineTo(q[0] - x * s - y * s * 0.45, q[1] - y * s + x * s * 0.45);
          g.lineTo(q[0] - x * s + y * s * 0.45, q[1] - y * s - x * s * 0.45);
          g.fill();
        }
        if (k < 1) {
          g.fillStyle = hex('w', al);
          g.beginPath();
          g.arc(q[0], q[1], 2.6 * this.fs, 0, TAU);
          g.fill();
        }
      });
    }
    path(pts, col = 'c', al = 1, { w = 2.2, k = 1, dash = 0 } = {}) {
      if (al <= 0 || k <= 0 || pts.length < 2) return;
      const m = (pts.length - 1) * k,
        n = Math.floor(m),
        P = pts.slice(0, n + 1);
      if (n < pts.length - 1) P.push(pts[n].map((v, i) => lerp(v, pts[n + 1][i], m - n)));
      const R = P.map(p => this.project(p));
      this.queue(R.reduce((s, p) => s + p[2], 0) / R.length, g => {
        g.lineJoin = 'round';
        g.beginPath();
        R.forEach((p, i) => (i ? g.lineTo(p[0], p[1]) : g.moveTo(p[0], p[1])));
        if (!dash) {
          g.strokeStyle = hex(col, al * 0.12);
          g.lineWidth = w * 3.4;
          g.stroke();
        }
        g.setLineDash(dash ? [3, 5] : []);
        g.strokeStyle = hex(col, al);
        g.lineWidth = w;
        g.stroke();
        g.setLineDash([]);
        if (k < 1) {
          const q = R[R.length - 1];
          g.fillStyle = '#fff';
          g.beginPath();
          g.arc(q[0], q[1], 3 * this.fs, 0, TAU);
          g.fill();
        }
      });
    }
    poly(pts, col = 'c', al = 0.2, line = 0.7, zb = 0) {
      if (al <= 0 && line <= 0) return;
      const R = pts.map(p => this.project(p));
      this.queue(R.reduce((s, p) => s + p[2], 0) / R.length + zb, g => {
        g.beginPath();
        R.forEach((p, i) => (i ? g.lineTo(p[0], p[1]) : g.moveTo(p[0], p[1])));
        g.closePath();
        if (al > 0) {
          g.fillStyle = hex(col, al);
          g.fill();
        }
        if (line > 0) {
          g.strokeStyle = hex(col, line);
          g.lineWidth = 1.2;
          g.stroke();
        }
      });
    }
    area(pts, col = 'c', al = 0.25, y0 = 0) {
      if (pts.length > 1)
        this.poly([[pts[0][0], y0, pts[0][2] || 0], ...pts, [pts[pts.length - 1][0], y0, pts[pts.length - 1][2] || 0]], col, al, 0, -0.02);
    }
    // solid with outline pts [[x,z]..], from height y to y+h
    prism(pts, y, h, col = 'c', al = 1, hot = 0) {
      if (al <= 0) return;
      const lo = pts.map(p => this.project([p[0], y, p[1]])),
        hi = pts.map(p => this.project([p[0], y + h, p[1]])),
        n = pts.length;
      const z = hi.reduce((s, p) => s + p[2], 0) / n;
      this.queue(z, g => {
        const F = (q, tint) => {
          let A = 0;
          for (let i = 0; i < q.length; i++) {
            const a = q[i],
              b = q[(i + 1) % q.length];
            A += a[0] * b[1] - b[0] * a[1];
          }
          g.beginPath();
          q.forEach((p, i) => (i ? g.lineTo(p[0], p[1]) : g.moveTo(p[0], p[1])));
          g.closePath();
          return A;
        };
        g.lineJoin = 'round';
        g.lineWidth = 1;
        for (let i = 0; i < n; i++) {
          const j = (i + 1) % n,
            q = [lo[i], lo[j], hi[j], hi[i]],
            A = F(q);
          if (A * this.wind(lo) > 0 || Math.abs(h) < 1e-3) {
            g.fillStyle = hex('bg', al * 0.82);
            g.fill();
            g.fillStyle = hex(col, al * (0.1 + hot * 0.14 + (i % 2) * 0.05));
            g.fill();
            g.strokeStyle = hex(col, al * 0.75);
            g.stroke();
          }
        }
        F(hi);
        g.fillStyle = hex('bg', al * 0.82);
        g.fill();
        g.fillStyle = hex(col, al * (0.26 + hot * 0.36));
        g.fill();
        g.strokeStyle = hex(col, al);
        g.lineWidth = 1.4 + hot;
        g.stroke();
      });
    }
    wind(q) {
      let A = 0;
      for (let i = 0; i < q.length; i++) {
        const a = q[i],
          b = q[(i + 1) % q.length];
        A += a[0] * b[1] - b[0] * a[1];
      }
      return Math.sign(A) || 1;
    }
    box(x, y, z, w, h, d, col = 'c', al = 1, lab = '', o = {}) {
      if (al <= 0) return;
      const a = w / 2,
        b = d / 2;
      this.prism(
        [
          [x - a, z - b],
          [x + a, z - b],
          [x + a, z + b],
          [x - a, z + b],
        ],
        y,
        Math.max(h, 0.02),
        col,
        al,
        o.hot || 0,
      );
      if (lab !== '') {
        const F = h * this.cb > d * this.sb * 1.05;
        o.up
          ? this.text(x, y + h + o.up, z, lab, o.tc || 'w', al, o.s || 14, { b: 1, dy: -6 })
          : F && !o.top
            ? this.text(x, y + h / 2, z + b, lab, o.tc || 'w', al, o.s || 14, { b: 1, dy: 5 })
            : this.text(x, y + h, z, lab, o.tc || 'w', al, o.s || 14, { b: 1, dy: 4 });
      }
    }
    text(x, y, z, s, col = 'w', al = 1, size = 13, { b = 0, al: align = 'center', dy = 4 } = {}) {
      if (al <= 0.02 || s === '' || (this.lite && !b)) return;
      s = String(s);
      const hat = s.indexOf('\u0302') - 1;
      s = s.replace('\u0302', '');
      if (this.m) {
        this.mt = 1;
        const q = this.project([x, y, z]);
        this.mt = 0;
        const W = s.length * size * 0.56;
        this.m.t.push([
          (q[0] - this.cx) / this.S,
          (q[1] - this.cy) / this.S,
          align === 'left' ? 0 : align === 'right' ? W : W / 2,
          align === 'left' ? W : align === 'right' ? 0 : W / 2,
          size - dy,
          dy + size * 0.3,
        ]);
        return;
      }
      const p = this.project([x, y, z]);
      this.tx.push([
        p[2],
        g => {
          const f = size * this.fs;
          g.font = (b ? '600 ' : '') + f.toFixed(1) + 'px ' + theme.font;
          g.textAlign = align;
          g.lineJoin = 'round';
          g.strokeStyle = hex('bg', al * 0.9);
          g.lineWidth = f * 0.32;
          g.strokeText(s, p[0], p[1] + dy * this.fs);
          g.fillStyle = hex(col, al);
          g.fillText(s, p[0], p[1] + dy * this.fs);
          if (hat >= 0) {
            const w = g.measureText(s).width,
              x0 =
                p[0] -
                (align === 'left' ? 0 : align === 'right' ? w : w / 2) +
                g.measureText(s.slice(0, hat)).width +
                g.measureText(s[hat]).width * 0.55,
              yy = p[1] + dy * this.fs - f * 0.84;
            g.strokeStyle = hex(col, al);
            g.lineWidth = f * 0.09;
            g.beginPath();
            g.moveTo(x0 - f * 0.17, yy + f * 0.1);
            g.lineTo(x0, yy - f * 0.04);
            g.lineTo(x0 + f * 0.17, yy + f * 0.1);
            g.stroke();
          }
        },
      ]);
    }
    ball(x, y, z, r = 0.3, col = 'c', al = 1, lab = '', o = {}) {
      if (al <= 0) return;
      if (this.m)
        for (const d of [-1.15, 1.15]) {
          this.project([x + d * r, y, z]);
          this.project([x, y + d * r, z]);
        }
      const p = this.project([x, y, z]),
        R = Math.max(1.4, r * this.S * p[3]);
      this.queue(p[2] + r * 0.5, g => {
        if (R < 4 || r <= 0.1) {
          g.fillStyle = hex(col, al);
          g.fillRect(p[0] - R, p[1] - R, R * 2, R * 2);
          return;
        }
        const hot = o.hot || 0;
        g.beginPath();
        g.arc(p[0], p[1], R, 0, TAU);
        g.fillStyle = hex('bg', al * 0.88);
        g.fill();
        g.fillStyle = hex(col, al * ((R > 7 ? 0.12 : 0.5) + hot * (R > 7 ? 0.34 : 0.3)));
        g.fill();
        g.strokeStyle = hex(col, al * (0.55 + hot * 0.45));
        g.lineWidth = 1 + hot;
        g.stroke();
        if (hot) {
          g.strokeStyle = hex(col, al * 0.3 * hot);
          g.lineWidth = 1;
          g.beginPath();
          g.arc(p[0], p[1], R * 1.22, 0, TAU);
          g.stroke();
        }
        if (R > 7) this.cloud(g, p[0], p[1], R * 1.12, col, al, Math.min(90, (20 + R * 2) | 0), x + z, lab !== '');
      });
      if (lab !== '') this.text(x, y, z, lab, 'w', al, o.s || 14, { b: 1, dy: 5 });
    }
    // turning ball of light points; hollow leaves the middle free for a label
    cloud(g, X, Y, R, col, al, n, seed = 0, hollow = 0) {
      const a = (this.clock || 0) * 0.35 + seed,
        sz = clamp(R * 0.07, 1, 2.4);
      for (let i = 0; i < n; i++) {
        const v = 1 - (2 * (i + 0.5)) / n,
          q = Math.sqrt(1 - v * v),
          b = i * 2.39996 + a,
          x = Math.cos(b) * q,
          z = Math.sin(b) * q,
          y = v * 0.94 - z * 0.34;
        if (hollow && x * x + y * y < 0.42) continue;
        g.fillStyle = hex(col, al * (z > 0 ? 0.95 : 0.35));
        g.fillRect(X + x * R - sz / 2, Y + y * R - sz / 2, sz, sz);
      }
    }
    ring(x, y, z, r, col = 'c', al = 1, { w = 1.3, up = 0, a0 = 0, a1 = 1, dash = 0 } = {}) {
      if (al <= 0) return;
      const p = [];
      for (let i = 0; i <= 40; i++) {
        const a = (a0 + ((a1 - a0) * i) / 40) * TAU;
        p.push(up ? [x + Math.cos(a) * r, y + Math.sin(a) * r, z] : [x + Math.cos(a) * r, y, z + Math.sin(a) * r]);
      }
      this.path(p, col, al, { w, dash });
    }
    along(pts, u) {
      let L = [0];
      for (let i = 1; i < pts.length; i++) L.push(L[i - 1] + Math.hypot(...pts[i].map((v, j) => v - pts[i - 1][j])));
      const d = clamp(u) * L[L.length - 1];
      let i = 1;
      while (i < pts.length - 1 && L[i] < d) i++;
      const f = (d - L[i - 1]) / (L[i] - L[i - 1] || 1);
      return pts[i - 1].map((v, j) => lerp(v, pts[i][j], f));
    }
    shot(pts, u, col = 'w', r = 0.09) {
      if (u <= 0 || u >= 1) return;
      for (let k = 0; k < 5; k++) {
        const v = u - k * 0.025;
        if (v > 0) {
          const p = this.along(pts, v);
          this.ball(p[0], p[1], p[2], r * (1 - k * 0.15), k ? col : 'w', 1 - k * 0.2);
        }
      }
    }
    flow(a, b, col = 'w', n = 3, sp = 0.5, al = 1) {
      for (let i = 0; i < n; i++) {
        const u = (this.t * sp + i / n) % 1,
          p = a.map((v, j) => lerp(v, b[j], u));
        this.ball(...p, 0.06, col, al * Math.sin(u * Math.PI));
      }
    }
    arc(a, b, hgt = 1, n = 24) {
      const p = [];
      for (let i = 0; i <= n; i++) {
        const u = i / n;
        p.push([lerp(a[0], b[0], u), lerp(a[1], b[1], u) + Math.sin(u * Math.PI) * hgt, lerp(a[2], b[2], u)]);
      }
      return p;
    }
    target(x, y, z, r = 0.5, col = 'o', al = 1) {
      if (al <= 0) return;
      const p = this.project([x, y, z]),
        R = r * this.S * p[3] * (1.08 + 0.08 * Math.sin(this.t * 5));
      this.tx.push([
        p[2],
        g => {
          g.strokeStyle = hex(col, al);
          g.lineWidth = 2;
          const k = R * 0.4;
          for (const [a, b] of [
            [-1, -1],
            [1, -1],
            [1, 1],
            [-1, 1],
          ]) {
            g.beginPath();
            g.moveTo(p[0] + a * R, p[1] + b * (R - k));
            g.lineTo(p[0] + a * R, p[1] + b * R);
            g.lineTo(p[0] + a * (R - k), p[1] + b * R);
            g.stroke();
          }
        },
      ]);
    }
    // plot helpers: chart standing at depth z. A={x0,x1,y0,h,X:[lo,hi],Y:hi}
    plot(A, fn, z = 0, n = 80, lo, hi) {
      const p = [],
        a = lo ?? A.X[0],
        b = hi ?? A.X[1];
      for (let i = 0; i <= n; i++) {
        const v = a + ((b - a) * i) / n;
        p.push([this.px(A, v), this.py(A, fn(v)), z]);
      }
      return p;
    }
    px(A, v) {
      return lerp(A.x0, A.x1, (v - A.X[0]) / (A.X[1] - A.X[0]));
    }
    py(A, v) {
      return (A.y0 || 0) + clamp(v / A.Y, -0.02, 1.02) * A.h;
    }
    axis(A, z, ticks = [], al = 1, name = '') {
      this.line([A.x0, A.y0 || 0, z], [A.x1, A.y0 || 0, z], 'd', al);
      for (const v of ticks) {
        const [k, s] = Array.isArray(v) ? v : [v, v],
          x = this.px(A, k);
        this.line([x, A.y0 || 0, z], [x, (A.y0 || 0) - 0.1, z], 'd', al);
        this.text(x, (A.y0 || 0) - 0.12, z, String(s).replace(/^-/, '−'), 'd', al, 13, { dy: 14 });
      }
      if (name) this.text((A.x0 + A.x1) / 2, (A.y0 || 0) - 0.5, z, name, 'd', al, 13, { dy: 16 });
    }
    // small wireframe fighter pointing along direction [dx,dz]
    ship(x, y, z, dx, dz, r = 0.3, col = 'r', al = 1) {
      if (al <= 0) return;
      const n = Math.hypot(dx, dz) || 1,
        a = dx / n,
        b = dz / n,
        q = (f, s, u) => [x + (a * f - b * s) * r, y + u * r, z + (b * f + a * s) * r],
        N = q(1.5, 0, 0),
        L = q(-0.8, 0.9, 0),
        R = q(-0.8, -0.9, 0),
        T = q(-0.6, 0, 0.55),
        B = q(-0.35, 0, 0);
      this.poly([N, L, B, R], col, 0.55 * al, al, 0.02);
      this.poly([N, T, L], col, 0.6 * al, al * 0.9, 0.03);
      this.poly([N, T, R], col, 0.85 * al, al * 0.9, 0.03);
      const p = q(-1, 0, 0.1);
      this.ball(...p, Math.min(0.045, (0.05 * r) / 0.3), 'w', al * (0.6 + 0.4 * Math.sin((this.clock || 0) * 9 + x)));
    }
    // node graph. P: {id:[x,y,z]}, E: [[u,v,weight?]], node(k)->[colour,hot,alpha,label], edge(u,v)->[colour,alpha,width]
    graph(P, E, { r = 0.42, dir = 1, node, edge, al = 1, s: size = 15 } = {}) {
      for (const [u, v, w] of E) {
        const [c, a, wd] = (edge && edge(u, v)) || ['c', 0.45, 1.6];
        this.line(P[u], P[v], c, a * al, { gap: r * 1.15, arr: dir, w: wd || 1.8 });
        if (w !== undefined && w !== '') {
          const m = P[u].map((q, i) => q * 0.5 + P[v][i] * 0.5);
          this.text(m[0], m[1] + 0.22, m[2], String(w).replace('-', '−'), a > 0.6 ? 'w' : 'd', al, 13, { b: 1 });
        }
      }
      for (const k in P) {
        const [c, h, a, l] = (node && node(k)) || ['c', 0, 1];
        this.ball(...P[k], r, c, (a ?? 1) * al, l ?? k, { hot: h || 0, s: size });
      }
    }
    // upright glass panel with lines of text: [text,colour,size]
    panel(x, y, z, w, h, lines, col = 'c', al = 1, fill = 0.1) {
      if (al <= 0) return;
      this.poly(
        [
          [x - w / 2, y, z],
          [x + w / 2, y, z],
          [x + w / 2, y + h, z],
          [x - w / 2, y + h, z],
        ],
        'bg',
        al * 0.75,
        0,
        -0.02,
      );
      this.poly(
        [
          [x - w / 2, y, z],
          [x + w / 2, y, z],
          [x + w / 2, y + h, z],
          [x - w / 2, y + h, z],
        ],
        col,
        al * fill,
        al * 0.8,
        -0.01,
      );
      lines.forEach((l, i) => {
        const [t, c, z2] = Array.isArray(l) ? l : [l];
        this.text(x, y + h - ((i + 0.5) * h) / lines.length, z, t, c || 'w', al, z2 || 14, { b: i === 0 || !c, dy: 5 });
      });
    }
    // items that change order: states = arrays of ids, times = when each move starts
    perm(states, times, dur = 0.8) {
      const t = this.t;
      let i = 0;
      while (i < times.length && t >= times[i]) i++;
      const cur = states[Math.min(i, states.length - 1)],
        prv = states[Math.max(0, i - 1)],
        u = i ? ease((t - times[i - 1]) / dur) : 1;
      return id => {
        const a = prv.indexOf(id),
          b = cur.indexOf(id);
        return { x: lerp(a, b, u), lift: a !== b ? Math.sin(u * Math.PI) : 0, mv: a !== b && u < 1, i, b };
      };
    }
    grid() {
      if (!theme.grid) return;
      const g = this.g,
        n = 9;
      g.lineWidth = 1;
      for (let i = -n; i <= n; i++) {
        const e = Math.abs(i) / n;
        for (const [a, b] of [
          [
            [i, 0, -4.5],
            [i, 0, 4.5],
          ],
          [
            [-n, 0, i / 2],
            [n, 0, i / 2],
          ],
        ]) {
          const p = this.project(a),
            q = this.project(b);
          g.strokeStyle = hex('k2', (i % 3 ? 0.05 : 0.11) * (1 - e * 0.6));
          g.beginPath();
          g.moveTo(p[0], p[1]);
          g.lineTo(q[0], q[1]);
          g.stroke();
        }
      }
      const sw = (((this.clock || 0) * 0.12) % 1) * 18 - 9,
        p = this.project([sw, 0, -4.5]),
        q = this.project([sw, 0, 4.5]);
      g.strokeStyle = hex('k2', 0.16);
      g.beginPath();
      g.moveTo(p[0], p[1]);
      g.lineTo(q[0], q[1]);
      g.stroke();
    }
    flush() {
      this.q.sort((a, b) => a[0] - b[0]);
      for (const i of this.q) i[1](this.g);
      this.tx.sort((a, b) => a[0] - b[0]);
      for (const i of this.tx) i[1](this.g);
    }
  }
  const stars = [];
  let sd = 11;
  const rnd = () => (sd = (sd * 16807) % 2147483647) / 2147483647;
  for (let i = 0; i < 200; i++) stars.push([rnd(), rnd(), rnd()]);
  /* near-black space; warp 0..1 stretches the stars outward while the camera flies in */
  const backdrop = (g, w, h, t, warp = 0) => {
    g.fillStyle = theme.bg;
    g.fillRect(0, 0, w, h);
    if (!theme.stars) return;
    for (const s of stars) {
      const x = (s[0] * w + t * s[2] * 2) % w,
        y = s[1] * h,
        a = 0.12 + 0.42 * s[2] * (0.6 + 0.4 * Math.sin(t * 1.5 + s[0] * 40));
      if (warp > 0.01) {
        g.strokeStyle = hex('k2', a + warp * 0.3);
        g.lineWidth = 1;
        g.beginPath();
        g.moveTo(x, y);
        g.lineTo(x + (x - w / 2) * warp * (0.3 + s[2] * 0.5), y + (y - h / 2) * warp * (0.3 + s[2] * 0.5));
        g.stroke();
      } else {
        g.fillStyle = hex('k2', a);
        g.fillRect(x, y, 1 + s[2] * 0.6, 1 + s[2] * 0.6);
      }
    }
  };
  /* film grain and scan lines, only for styles that ask for it */
  const grain = (g, w, h, t) => {
    if (!theme.grain) return;
    const n = Math.min(500, ((w * h) / 900) | 0);
    for (let i = 0; i < n; i++) {
      const a = Math.sin(i * 127.1 + Math.floor(t * 20) * 311.7) * 43758.5,
        b = a * 1.37;
      g.fillStyle = `rgba(255,230,190,${0.09 * (a * 3.1 - Math.floor(a * 3.1))})`;
      g.fillRect((a - Math.floor(a)) * w, (b - Math.floor(b)) * h, 1.5, 1.5);
    }
    g.fillStyle = 'rgba(0,0,0,.16)';
    for (let y = (t * 30) % 4; y < h; y += 4) g.fillRect(0, y, w, 1.5);
  };
  /* Frames each scene: runs it silently at a few moments, finds everything it draws, and scales it to fill the stage. */
  const fit = (id, w, h, o) => {
    const F = (fits[id] ??= {}),
      key = w + 'x' + h;
    if (F[key]) return F[key];
    const c = scenes[id],
      k = c.cam || {};
    if (!F.m) {
      F.m = { b: [9, -9, 9, -9], t: [] };
      for (let i = 0; i < 14; i++) {
        const s = new Stage(null, 900, 520, { pitch: k.pitch ?? 0.42, yaw: (k.yaw || 0) + [-0.16, 0, 0.16][i % 3], measure: F.m });
        s.t = s.clock = (c.seconds * (i + 0.5)) / 14;
        c.draw(s);
      }
    }
    const fs = clamp(w / 820, 0.84, 1.3) * (o.fs || 1),
      M = F.m,
      pad = Math.min(w, h) * 0.045;
    let S = w / 13,
      cx = 0,
      cy = 0;
    for (let i = 0; i < 8; i++) {
      let [l, r, t, b] = M.b.map(v => v * S);
      for (const q of M.t) {
        l = Math.min(l, q[0] * S - q[2] * fs);
        r = Math.max(r, q[0] * S + q[3] * fs);
        t = Math.min(t, q[1] * S - q[4] * fs);
        b = Math.max(b, q[1] * S + q[5] * fs);
      }
      S *= lerp(1, Math.min((w - 2 * pad) / (r - l), (h - 2 * pad) / (b - t)), 0.9);
      cx = w / 2 - (l + r) / 2;
      cy = h / 2 - (t + b) / 2;
    }
    return (F[key] = { S: Math.min(S, w / 9), cx, cy, fs });
  };
  return {
    theme,
    styles,
    fit,
    grain,
    setTheme: o => {
      Object.assign(theme, o);
    },
    setStyle: k => {
      Object.assign(theme, styles[k] || styles.ender);
    },
    hex,
    clamp,
    lerp,
    ease,
    Stage,
    scenes,
    backdrop,
    rng: s => () => (s = (s * 16807) % 2147483647) / 2147483647,
    add(id, o) {
      scenes[id] = o;
      delete fits[id];
    },
    info: id => scenes[id],
    draw(g, w, h, id, t, o = {}) {
      const c = scenes[id];
      if (!c) return;
      const k = c.cam || {},
        clock = o.clock ?? t,
        pitch = (k.pitch ?? 0.42) + (o.pitch || 0),
        yaw = (k.yaw || 0) + (o.yaw ?? Math.sin(clock * 0.25) * 0.16);
      if (!o.bare) backdrop(g, w, h, clock);
      const v = fit(id, w, h, o),
        z = o.zoom || 1,
        s = new Stage(g, w, h, { pitch, yaw });
      s.S = v.S * z;
      s.cx = w / 2 + (v.cx - w / 2) * z;
      s.cy = h / 2 + (v.cy - h / 2) * z;
      s.fs = v.fs;
      s.lite = o.lite;
      s.clock = clock;
      s.t = t;
      s.grid();
      c.draw(s);
      s.flush();
      if (!o.bare) grain(g, w, h, clock);
      const f = Math.max(ease(1 - t / 0.35), ease((t - c.seconds + 0.35) / 0.35));
      if (f > 0) {
        g.fillStyle = hex('bg', f * 0.9);
        g.fillRect(0, 0, w, h);
      }
      return s;
    },
  };
})();
/* Stats 120B scenes */
{
  const { add: ADD, lerp, ease, clamp, rng } = engine,
    id = n => 'STATS120B-T' + String(n).padStart(2, '0'),
    add = (n, o) => ADD(id(n), o);
  const lg = x => {
    const c = [76.18009172947146, -86.50532032941677, 24.01409824083091, -1.231739572450155, 0.1208650973866179e-2, -0.5395239384953e-5];
    let y = x,
      t = x + 5.5;
    t -= (x + 0.5) * Math.log(t);
    let s = 1.000000000190015;
    for (const k of c) s += k / ++y;
    return -t + Math.log((2.5066282746310005 * s) / x);
  };
  const norm = (m, s) => x => Math.exp(-((x - m) ** 2) / 2 / s / s) / s / 2.50662827,
    gam = (a, b) => x => (x <= 0 ? (a === 1 ? b : 0) : Math.exp(a * Math.log(b) + (a - 1) * Math.log(x) - b * x - lg(a))),
    beta = (a, b) => x => (x <= 0 || x >= 1 ? 0 : Math.exp((a - 1) * Math.log(x) + (b - 1) * Math.log(1 - x) + lg(a + b) - lg(a) - lg(b))),
    tp = k => x => (Math.exp(lg((k + 1) / 2) - lg(k / 2)) / Math.sqrt(k * Math.PI)) * (1 + (x * x) / k) ** (-(k + 1) / 2);
  const erf = x => {
      const t = 1 / (1 + 0.3275911 * Math.abs(x)),
        y = 1 - ((((1.061405429 * t - 1.453152027) * t + 1.421413741) * t - 0.284496736) * t + 0.254829592) * t * Math.exp(-x * x);
      return x < 0 ? -y : y;
    },
    Phi = z => 0.5 * (1 + erf(z / Math.SQRT2)),
    pct = x => Math.round(x * 100) + '%';
  const gauss = r => Math.sqrt(-2 * Math.log(r())) * Math.cos(6.2831853 * r());

  add(1, {
    title: 'How the named distributions connect',
    seconds: 17,
    cam: { pitch: 0.62 },
    steps: [
      [0, 'Every distribution in 120B is built from a few simple ones.'],
      [1.5, 'Add up Bernoulli trials to get a binomial. With many rare trials it becomes a Poisson.'],
      [5, 'Add up exponential waiting times to get a gamma. X/(X+Y) of two gammas is a beta.'],
      [8.5, 'A binomial with large n looks normal. That is the central limit theorem.'],
      [11, 'Square and add standard normals to get chi-square, which is also a gamma.'],
      [13.5, 'Divide a standard normal by the root of a scaled chi-square and you get t.'],
    ],
    draw(s) {
      const N = {
        Bernoulli: [-4.3, -2.9],
        Binomial: [0, -2.9],
        Poisson: [4.3, -2.9],
        Exponential: [-4.3, 0.1],
        Gamma: [0, 0.1],
        Beta: [4.3, 0.1],
        Normal: [-4.3, 3],
        'Chi-square': [0, 3],
        t: [4.3, 3],
      };
      const F = {
        Bernoulli: x => (x < 0.12 || x > 0.88 ? 0.9 : 0),
        Binomial: x => norm(0.5, 0.16)(x) / 2.6,
        Poisson: x => gam(3, 9)(x) / 2.6,
        Exponential: x => Math.exp(-3.5 * x),
        Gamma: x => gam(4, 10)(x) / 2.7,
        Beta: x => beta(2.5, 4)(x) / 2.4,
        Normal: x => norm(0.5, 0.15)(x) / 2.7,
        'Chi-square': x => gam(2.5, 7)(x) / 2.4,
        t: x => tp(2)((x - 0.5) * 9) / 0.4,
      };
      const E = [
        ['Bernoulli', 'Binomial', 'add n', 1.5],
        ['Binomial', 'Poisson', 'n large, p small', 3],
        ['Exponential', 'Gamma', 'add n', 5],
        ['Gamma', 'Beta', 'X/(X+Y)', 6.6],
        ['Binomial', 'Normal', 'CLT, n large', 8.5],
        ['Normal', 'Chi-square', 'square, add', 11],
        ['Gamma', 'Chi-square', 'shape k/2, rate 1/2', 12.2],
        ['Normal', 't', 'Z ÷ √(χ²/k)', 13.5],
        ['Chi-square', 't', '', 13.8],
      ];
      const n0 = (b, a) => (b === 't' && a === 'Normal' ? 15 : 12);
      const born = { Bernoulli: 0.3, Exponential: 4.2, Normal: 9.2 };
      for (const e of E) born[e[1]] ??= e[3] + 0.7;
      for (const [a, b, l, t] of E) {
        const p = N[a],
          q = N[b],
          k = s.between(t, t + 0.9),
          lift = a === 'Normal' && b === 't' ? 1.1 : 0.0;
        if (k > 0) {
          const P = s.arc([p[0], 0.45, p[1]], [q[0], 0.45, q[1]], lift || 0.35);
          s.path(P, 'o', 0.75, { k, w: 1.8 });
          s.shot(P, (s.t * 0.45 + t) % 1.4, 'o');
          const m = P[a === 'Binomial' && b === 'Normal' ? 18 : n0(b, a)];
          s.text(
            m[0] + (a === 'Binomial' && b === 'Normal' ? 0.75 : 0) + (a === 'Gamma' && b === 'Chi-square' ? 2 : 0),
            m[1] + 0.12,
            m[2],
            l,
            'o',
            s.between(t + 0.4, t + 1) * (s.fs < 0.9 ? 1 - s.between(t + 3, t + 3.5) : 1), // on a phone, only the newest links keep their label
            12,
          );
        }
      }
      for (const n in N) {
        const [x, z] = N[n],
          a = s.between(born[n], born[n] + 0.6);
        s.box(x, 0, z, 2.1, 0.14, 1, z > 2 ? 'g' : 'c', a);
        const p = [];
        for (let i = 0; i <= 30; i++) p.push([x - 0.85 + (1.7 * i) / 30, 0.16 + clamp(F[n](i / 30)) * 0.95 * a, z]);
        s.area(p, z > 2 ? 'g' : 'c', 0.25 * a, 0.16);
        s.path(p, z > 2 ? 'g' : 'c', a, { w: 1.6 });
        s.text(x, 0.05, z + 0.62, n, 'w', a, 14, { b: 1, dy: 8 });
      }
    },
  });

  const G2 = [
    [1.8, 2.4, 2.9, 3.2, 3.6, 4.1],
    [4.7, 5.5, 5.9, 6.2, 6.6, 7.1],
    [7.8, 8.3, 8.9, 9.3, 9.6, 10.1],
  ];
  add(2, {
    title: 'Total variance = within + between',
    seconds: 14,
    cam: { pitch: 0.55, yaw: -0.1 },
    steps: [
      [0, 'Eighteen measurements in three groups. How spread out are they overall?'],
      [3, 'Within: how far each point sits from its own group’s average.'],
      [6, 'Between: how far the group averages sit from the overall average.'],
      [9.5, 'The two pieces add up to the total variance, with nothing left over.'],
    ],
    draw(s) {
      const X = v => (v - 6) * 0.85 - 1.2,
        m = G2.map(g => g.reduce((a, b) => a + b) / 6),
        M = G2.flat().reduce((a, b) => a + b) / 18,
        Wi = G2.flatMap((g, i) => g.map(v => (v - m[i]) ** 2)).reduce((a, b) => a + b) / 18,
        Be = m.reduce((a, v) => a + (v - M) ** 2, 0) / 3;
      G2.forEach((g, i) => {
        const z = -1.8 + i * 1.8;
        s.line([-5.6, 0, z], [3, 0, z], 'd', 0.4, { w: 1 });
        s.text(-5.6, 0.05, z, 'group ' + (i + 1), 'd', 1, 13, { al: 'right' });
        g.forEach((v, j) => {
          const a = s.between(0.2 + j * 0.12 + i * 0.4, 0.8 + j * 0.12 + i * 0.4);
          s.ball(X(v), 0.18 + (1 - a) * 3, z, 0.15, 'c', a);
          s.line([X(v), 0.18, z], [X(m[i]), 0.18, z], 'c', s.between(3, 3.6) * (1 - s.between(5.6, 6.2) * 0.7), {
            k: s.between(3 + j * 0.15, 3.8 + j * 0.15),
            w: 2.4,
          });
        });
        s.ball(X(m[i]), 0.18 + s.between(6, 6.8) * 0.9, z, 0.2, 'o', s.between(3.2, 4), '', { hot: 0.6 });
        s.line([X(m[i]), 1.08, z], [X(M), 1.08, z], 'o', s.between(6.8, 7.2), { k: s.between(6.8, 7.8), w: 3 });
      });
      const w = s.between(5.8, 6.6);
      s.poly(
        [
          [X(M), 0, -2.4],
          [X(M), 0, 2.4],
          [X(M), 2, 2.4],
          [X(M), 2, -2.4],
        ],
        'w',
        0.06 * w,
        0.5 * w,
      );
      s.text(X(M), 2.05, -2.2, 'overall average', 'w', w, 13);
      const b = s.between(9.5, 10.4),
        h1 = Wi * 0.42,
        h2 = Be * 0.42;
      s.box(4.6, 0, 0, 0.9, h1 * b, 0.9, 'c', b);
      s.box(4.6, h1, 0, 0.9, h2 * s.between(10.4, 11.3), 0.9, 'o', s.between(10.4, 10.8));
      s.text(5.2, h1 / 2, 0, 'within ' + Wi.toFixed(2), 'c', b, 13, { al: 'left' });
      s.text(5.2, h1 + h2 / 2, 0, 'between ' + Be.toFixed(2), 'o', s.between(10.6, 11.2), 13, { al: 'left' });
      s.text(4.6, h1 + h2, 0, 'total ' + (Wi + Be).toFixed(2), 'w', s.between(11.3, 12), 15, { b: 1, dy: -8 });
    },
  });

  add(3, {
    title: 'What a transformation does to probability',
    seconds: 13,
    cam: { pitch: 0.24 },
    steps: [
      [0, 'Start with X spread evenly on (0,1). Each bead carries the same probability.'],
      [2.2, 'Send every bead up to the curve y = −ln x.'],
      [5, 'Now read off Y. Beads bunch up near 0 and thin out higher up.'],
      [8.5, 'Where the beads are stretched apart the density is low. The result is Exp(1).'],
    ],
    draw(s) {
      const A = { x0: -5, x1: 0.4, h: 4.1, X: [0, 1], Y: 3.6 };
      s.axis(A, 0, [0, 0.5, 1], 1, 'x, uniform');
      s.path(
        s.plot(A, x => Math.min(3.6, -Math.log(x)), 0, 90, 0.028, 1),
        'c',
        1,
        { k: s.between(1, 2.4) },
      );
      s.text(-3.4, 3.6, 0, 'y = −ln x', 'c', s.between(1.6, 2.4), 14, { al: 'left' });
      for (let i = 0; i < 24; i++) {
        const x = (i + 0.5) / 24,
          y = -Math.log(x),
          a = s.between(2.2 + i * 0.05, 3.6 + i * 0.05),
          b = s.between(5 + i * 0.06, 6.6 + i * 0.06),
          X = lerp(s.px(A, x), 1.5, b),
          Y = s.py(A, y) * a;
        if (a > 0 && b < 1) s.line([s.px(A, x), 0, 0], [X, Y, 0], 'c', 0.18, { w: 1 });
        s.ball(X, Y + 0.02, 0, 0.11, b > 0.5 ? 'o' : 'c', s.between(0.2, 0.8));
      }
      s.line([1.5, 0, 0], [1.5, 4.1, 0], 'd');
      s.text(1.5, 4.15, 0, 'Y', 'd', 1, 14, { dy: -6 });
      const P = [];
      for (let i = 0; i <= 50; i++) {
        const y = (3.6 * i) / 50;
        P.push([1.5 + 3.6 * Math.exp(-y), s.py(A, y), 0]);
      }
      const k = s.between(8.5, 10);
      s.poly([[1.5, 0, 0], ...P], 'o', 0.22 * k, 0);
      s.path(P, 'o', 1, { k });
      s.text(3.1, 1.7, 0, 'density e⁻ʸ', 'o', s.between(9.4, 10), 15, { b: 1, al: 'left' });
    },
  });

  add(4, {
    title: 'Where χ² and t come from',
    seconds: 15,
    cam: { pitch: 0.3 },
    steps: [
      [0, 'Take a sample from a normal population.'],
      [1.6, 'It gives two independent pieces: the mean, and the spread S².'],
      [4, 'Scale S² and you have a chi-square. Divide the mean’s error by S/√n and you have t.'],
      [7.2, 'With few degrees of freedom t has heavy tails, because S is a shaky guess for σ.'],
      [10, 'As the degrees of freedom grow, t closes in on the normal curve.'],
    ],
    draw(s) {
      const f = 1 - s.between(6.4, 7.2);
      if (f > 0) {
        const B = (x, y, z, w, a, b, c, k) => {
          s.box(x, y, z, w, 1, 0.5, c, k * f);
          s.text(x, y + 0.66, z + 0.3, a, 'w', k * f, 15, { b: 1 });
          s.text(x, y + 0.24, z + 0.3, b, 'd', k * f, 12);
        };
        for (let i = 0; i < 9; i++) s.ball(-1.6 + i * 0.4, 4.1 + Math.sin(s.t * 2 + i) * 0.05, 0, 0.11, 'c', s.between(i * 0.1, 0.5 + i * 0.1) * f);
        s.text(0, 4.35, 0, 'X₁ … Xₙ from N(μ, σ²)', 'w', f, 14, { b: 1, dy: -6 });
        B(-3.2, 2.2, 0, 2.9, 'X̄', 'N(μ, σ²/n)', 'c', s.between(1.6, 2.4));
        B(3.2, 2.2, 0, 2.9, '(n−1)S²/σ²', 'χ² with n−1 df', 'g', s.between(2.2, 3));
        s.line([-0.6, 3.9, 0], [-2.8, 3, 0], 'c', f, { k: s.between(1.4, 2.1), arr: 1 });
        s.line([0.6, 3.9, 0], [2.8, 3, 0], 'g', f, { k: s.between(1.9, 2.6), arr: 1 });
        s.line([-1.7, 2.55, 0], [1.7, 2.55, 0], 'd', s.between(3, 3.5) * f, { dash: 1 });
        s.text(0, 2.6, 0, 'independent', 'd', s.between(3, 3.5) * f, 13, { dy: -5 });
        B(0, 0.3, 0, 3.4, '(X̄−μ) / (S/√n)', 't with n−1 df', 'o', s.between(4.4, 5.2));
        s.line([-2.8, 2.15, 0], [-1, 1.08, 0], 'o', f, { k: s.between(4, 4.7), arr: 1 });
        s.line([2.8, 2.15, 0], [1, 1.08, 0], 'o', f, { k: s.between(4, 4.7), arr: 1 });
      }
      const a = s.between(7, 7.8);
      if (a > 0) {
        const A = { x0: -5.4, x1: 5.4, h: 4, X: [-4.5, 4.5], Y: 0.42 },
          df = 2 * Math.exp(s.between(9.6, 13) * Math.log(20)),
          P = s.plot(A, tp(df), 0);
        s.axis(A, 0, [-4, -2, 0, 2, 4], a);
        s.path(s.plot(A, norm(0, 1), -0.4), 'c', a);
        const e = s.plot(A, tp(df), 0, 30, 2, 4.5),
          e2 = s.plot(A, tp(df), 0, 30, -4.5, -2);
        s.area(e, 'o', 0.4 * a);
        s.area(e2, 'o', 0.4 * a);
        s.path(P, 'o', a);
        s.text(1.5, 3.6, -0.4, 'normal', 'c', a, 14, { b: 1, al: 'left' });
        s.text(2.9, 1.35, 0, 't with ' + Math.round(df) + ' df', 'o', a, 15, { b: 1, al: 'left' });
      }
    },
  });

  add(5, {
    title: 'The CLT at work on a skewed distribution',
    seconds: 14,
    cam: { pitch: 0.36, yaw: -0.22 },
    steps: [
      [0, 'One exponential value: lopsided, nothing like a bell.'],
      [2.5, 'Average 2 of them, then 5. A hump appears.'],
      [6, 'With 10 it is nearly symmetric.'],
      [8, 'With 30 the exact curve and the normal curve (dashed) almost match.'],
      [10.5, 'The curves also get narrower, because the standard error is σ/√n.'],
    ],
    draw(s) {
      [1, 2, 5, 10, 30].forEach((n, i) => {
        const z = -2.2 + i * 1.1,
          a = s.between(0.3 + i * 2, 0.9 + i * 2),
          A = { x0: -4.6, x1: 4.4, h: 3.7, X: [0, 3], Y: 2.35 },
          P = s.plot(A, gam(n, n), z, 90, 0.001);
        s.line([-4.6, 0, z], [4.4, 0, z], 'd', a * 0.7, { w: 1 });
        s.area(P, i === 4 ? 'o' : 'c', a * (0.12 + 0.05 * i));
        s.path(P, i === 4 ? 'o' : 'c', a, { k: s.between(0.3 + i * 2, 1.7 + i * 2) });
        s.path(s.plot(A, norm(1, 1 / Math.sqrt(n)), z), 'w', s.between(1.5 + i * 2, 2 + i * 2) * 0.6, { dash: 1, w: 1.3 });
        s.text(4.6, 0.1, z, 'n = ' + n, i === 4 ? 'o' : 'w', a, 14, { b: 1, al: 'left' });
      });
      s.axis({ x0: -4.6, x1: 4.4, X: [0, 3] }, 2.5, [0, 1, 2, 3], 1, 'value of the average (true mean is 1)');
    },
  });

  const SH = [
    [0, 0, 0.2],
    [0, 0, 0.62],
    [0.6, 0.3, 0.15],
    [0.7, 0.4, 0.55],
  ].map(([x, y, sd], k) => {
    const r = rng(77 + k * 5);
    return Array.from({ length: 14 }, () => {
      let a = x + gauss(r) * sd,
        b = y + gauss(r) * sd;
      const m = Math.min(1, 1.3 / Math.hypot(a, b));
      return [a * m, b * m];
    });
  });
  add(6, {
    title: 'Bias and variance on a target',
    seconds: 13,
    cam: { pitch: 0.12, yaw: -0.2 },
    steps: [
      [0, 'Four estimators each take 14 shots. The centre is the true θ.'],
      [1.5, 'Tight around the centre: low bias, low variance.'],
      [4, 'Spread out but centred: unbiased, high variance.'],
      [6.5, 'Tight but off to one side: biased. More shots never fix this.'],
      [9, 'MSE is the average squared miss, so it charges for both: variance + bias².'],
    ],
    draw(s) {
      SH.forEach((S, k) => {
        const cx = [-4.5, -1.5, 1.5, 4.5][k],
          cy = 2.2,
          z = -1.5,
          t0 = 0.8 + k * 2.3;
        for (const r of [0.45, 0.9, 1.35]) s.ring(cx, cy, z, r, 'c', 0.5, { up: 1 });
        s.line([cx - 0.15, cy, z], [cx + 0.15, cy, z], 'w');
        s.line([cx, cy - 0.15, z], [cx, cy + 0.15, z], 'w');
        S.forEach(([x, y], i) => {
          const t = t0 + i * 0.12,
            u = s.between(t, t + 0.5);
          if (u > 0) {
            const p = [lerp(cx * 0.3, cx + x, u), lerp(0.2, cy + y, u), lerp(1.5, z, u)];
            s.ball(...p, 0.09, u < 1 ? 'w' : 'o', 1);
            if (u < 1) s.line([lerp(cx * 0.3, cx + x, u - 0.12), lerp(0.2, cy + y, u - 0.12), lerp(1.5, z, u - 0.12)], p, 'o', 0.6);
          }
        });
        const m = S.reduce((a, p) => [a[0] + p[0] / 14, a[1] + p[1] / 14], [0, 0]),
          mse = S.reduce((a, p) => a + p[0] ** 2 + p[1] ** 2, 0) / 14,
          q = s.between(t0 + 2.1, t0 + 2.6);
        s.line([cx, cy, z], [cx + m[0], cy + m[1], z], 'r', q, { w: 3 });
        s.text(cx, 0.72, z, k < 2 ? 'low bias' : 'high bias', 'w', 1, 13);
        s.text(cx, 0.32, z, k % 2 ? 'high variance' : 'low variance', 'w', 1, 13);
        s.text(cx, -0.15, z, 'MSE ' + mse.toFixed(2), 'o', q, 15, { b: 1 });
      });
    },
  });

  add(7, {
    title: 'Consistency: the estimator closes in on θ',
    seconds: 12,
    cam: { pitch: 0.3, yaw: -0.15 },
    steps: [
      [0, 'Draw a narrow band around the true θ.'],
      [1.5, 'With n = 4, most estimates land outside it.'],
      [4, 'With n = 16, about a third do.'],
      [6.5, 'With n = 64, about 5% do.'],
      [9, 'However narrow the band, the chance outside goes to 0. That is consistency.'],
    ],
    draw(s) {
      const A = { x0: -5, x1: 4, h: 3.9, X: [-1.6, 1.6], Y: 3.3 },
        l = s.px(A, -0.25),
        r = s.px(A, 0.25),
        b = s.between(0.2, 1);
      for (const x of [l, r])
        s.poly(
          [
            [x, 0, -2],
            [x, 0, 2],
            [x, 4, 2],
            [x, 4, -2],
          ],
          'g',
          0.09 * b,
          0.6 * b,
        );
      s.text(l, 0, 2, 'θ−ε', 'g', b, 13, { dy: 18 });
      s.text(r, 0, 2, 'θ+ε', 'g', b, 13, { dy: 18 });
      [4, 16, 64].forEach((n, i) => {
        const t = 1.3 + i * 2.5,
          a = s.between(t, t + 0.5),
          z = -1.5 + i * 1.5,
          f = norm(0, 1 / Math.sqrt(n)),
          o = s.between(t + 1, t + 1.6);
        s.line([-5, 0, z], [4, 0, z], 'd', a, { w: 1 });
        s.area(s.plot(A, f, z, 40, -1.6, -0.25), 'r', 0.4 * o);
        s.area(s.plot(A, f, z, 40, 0.25, 1.6), 'r', 0.4 * o);
        s.path(s.plot(A, f, z, 120), 'c', a, { k: s.between(t, t + 1.2) });
        s.text(4.15, 0.15, z, `n = ${n}: ${pct(2 * (1 - Phi(0.25 * Math.sqrt(n))))} outside`, 'w', o, 13, { b: 1, al: 'left' });
      });
    },
  });

  const D8 = [0.42, 0.55, 0.61, 0.7, 0.74, 0.78, 0.85, 0.95];
  add(8, {
    title: 'Method of moments: match and solve',
    seconds: 12,
    cam: { pitch: 0.22 },
    steps: [
      [0, 'The curve shows the mean the model predicts for each θ: (θ+1)/(θ+2).'],
      [2.6, 'Now the data. Balance the sample to find its average, 0.70.'],
      [5.5, 'Set the model’s mean equal to it: go across until you hit the curve.'],
      [7.8, 'Drop down and read off the estimate: θ̂ = 1.33.'],
    ],
    draw(s) {
      const A = { x0: -3.6, x1: 5.2, h: 4, X: [0, 5], Y: 1 },
        f = t => ((t + 1) / (t + 2) - 0.4) / 0.5;
      s.axis(A, 0, [0, 1, 2, 3, 4, 5], 1, 'θ');
      s.path(s.plot(A, f, 0), 'c', 1, { k: s.between(0.4, 2.4) });
      s.text(0.6, 3.7, 0, 'E[X] = (θ+1)/(θ+2)', 'c', s.between(1.8, 2.4), 14, { b: 1 });
      const Y = v => s.py(A, (v - 0.4) / 0.5),
        m = D8.reduce((a, b) => a + b) / 8,
        c = s.between(4, 5);
      s.line([-4.6, 0, 0], [-4.6, 4.2, 0], 'd');
      D8.forEach((v, i) => {
        const a = s.between(2.6 + i * 0.12, 3.2 + i * 0.12);
        s.ball(-4.6, lerp(Y(v), Y(m), c * 0.0), (1 - a) * 3, 0.12, 'o', a * (1 - c * 0.6));
      });
      s.ball(-4.6, Y(m), 0, 0.17, 'o', c, '', { hot: 1 });
      s.text(-4.75, Y(m), 0, 'x̄ = ' + m.toFixed(2), 'o', c, 14, { b: 1, al: 'right' });
      const x = s.px(A, 4 / 3);
      s.line([-4.6, Y(m), 0], [x, Y(m), 0], 'o', 1, { k: s.between(5.5, 7), w: 2.5 });
      s.line([x, Y(m), 0], [x, 0, 0], 'o', 1, { k: s.between(7.8, 8.8), w: 2.5, arr: 1 });
      s.target(x, 0, 0, 0.35, 'o', s.between(8.8, 9.2));
      s.text(x + 0.35, 0.4, 0, 'θ̂ = 1.33', 'w', s.between(8.8, 9.3), 17, { b: 1, al: 'left' });
    },
  });

  add(9, {
    title: 'Two shapes of likelihood',
    seconds: 14,
    cam: { pitch: 0.24 },
    steps: [
      [0, 'Slide the parameter and watch how well it explains the data.'],
      [2, 'Exponential: the likelihood rises, flattens, then falls. At the top the slope is 0.'],
      [6.5, 'Uniform on (0, θ): any θ below the largest observation is impossible.'],
      [9, 'So the likelihood jumps there, then only falls. The best θ̂ is max xᵢ.'],
      [11.5, 'Calculus finds the first peak. It can never find the second one.'],
    ],
    draw(s) {
      const A = { x0: -5.6, x1: -0.7, h: 3.6, X: [0, 3], Y: 1.05 },
        B = { x0: 0.7, x1: 5.6, h: 3.6, X: [0, 3], Y: 1.05 },
        f = l => (l > 0 ? (l * Math.exp(1 - l)) ** 8 : 0),
        g = t => (t < 1 ? 0 : t ** -5);
      s.axis(A, 0, [0, [1, '1/x̄'], 2, 3], 1, 'λ');
      s.axis(B, 0, [0, [1, 'max xᵢ'], 2, 3], 1, 'θ');
      s.text(-3.1, 4.1, 0, 'Exp(λ)', 'w', 1, 15, { b: 1 });
      s.text(3.2, 4.1, 0, 'Uniform(0, θ)', 'w', 1, 15, { b: 1 });
      const u = s.t < 5 ? 3 * s.between(1, 4.2) : lerp(3, 1, s.between(4.6, 5.6)),
        Q = s.plot(A, f, 0, 100);
      s.area(Q, 'c', 0.14);
      s.path(Q, 'c', 1, { k: s.between(1, 4.2) });
      const d = 1e-3,
        sl = (((f(u + d) - f(u - d)) / (2 * d)) * 3.6) / 1.05 / (4.9 / 3),
        x = s.px(A, u),
        y = s.py(A, f(u));
      s.line([x - 0.7, y - 0.7 * sl, 0], [x + 0.7, y + 0.7 * sl, 0], 'o', s.between(1, 1.4), { w: 2.4 });
      s.ball(x, y, 0, 0.15, 'o', 1, '', { hot: 1 });
      s.text(-3.7, 3.75, 0, 'slope 0', 'o', s.between(5.6, 6.1), 14, { b: 1, al: 'right' });
      const v = s.t < 10.5 ? 3 * s.between(6.5, 10) : lerp(3, 1, s.between(10.4, 11.3)),
        a = s.between(6.4, 6.9);
      [0.3, 0.55, 0.8, 1].forEach((o, i) => s.ball(s.px(B, o), 0, 0.0, 0.1, i === 3 ? 'w' : 'd', a));
      s.line([s.px(B, 0), 0, 0], [s.px(B, 1), 0, 0], 'r', a, { w: 3, k: s.between(6.5, 7.8) });
      s.text(s.px(B, 0.5), 0.25, 0, 'impossible', 'r', s.between(7.2, 7.8), 13);
      s.line([s.px(B, 1), 0, 0], [s.px(B, 1), 3.43, 0], 'o', s.between(7.8, 8.2), { dash: 1 });
      const R = s.plot(B, g, 0, 80, 1, 3);
      s.area(R, 'c', 0.14 * s.between(8, 9));
      s.path(R, 'c', 1, { k: clamp((v - 1) / 2) * (s.t < 10.4 ? 1 : 0) + (s.t >= 10.4 ? 1 : 0) });
      s.ball(s.px(B, v), s.py(B, g(v)), 0, 0.15, 'o', a, '', { hot: 1 });
      s.target(s.px(B, 1), 3.43, 0, 0.35, 'o', s.between(11.3, 11.8));
    },
  });

  add(10, {
    title: 'Information is curvature',
    seconds: 12,
    cam: { pitch: 0.3, yaw: -0.12 },
    steps: [
      [0, 'The log-likelihood near its peak, for a small sample.'],
      [2, 'Add data. The hill sharpens around θ̂.'],
      [6, 'A sharper hill means only values close to θ̂ stay plausible.'],
      [8.5, 'That curvature is Fisher information, and 1/(nI) is the smallest variance an unbiased estimator can have.'],
    ],
    draw(s) {
      const A = { x0: -5, x1: 5, h: 4, X: [-1, 1], Y: 1 },
        hill = (n, z, col, al, w) => {
          const P = [];
          for (let i = 0; i <= 90; i++) {
            const t = -1 + i / 45,
              y = (-n * t * t) / 2;
            if (y >= -7) P.push([s.px(A, t), 4 + (y * 4) / 7, z]);
          }
          s.path(P, col, al, { w });
        };
      s.axis(A, 0, [[0, 'θ̂']]);
      [5, 10, 20, 40].forEach((n, i) => hill(n, -2 + i * 0.45, 'c', s.between(2 + i, 2.6 + i) * 0.4, 1.2));
      const n = 5 * Math.exp(s.between(2, 6) * Math.log(12));
      hill(n, 0, 'o', 1, 2.6);
      const w = 2 / Math.sqrt(n),
        x = Math.min(1, w),
        y = 4 - (2 * 4) / 7;
      s.line([s.px(A, -x), y, 0], [s.px(A, x), y, 0], 'g', 1, { w: 3 });
      for (const q of [-x, x]) s.line([s.px(A, q), y, 0], [s.px(A, q), 0, 0], 'g', 0.5, { dash: 1 });
      s.text(0, y - 0.1, 0, '± 2 standard errors', 'g', 1, 14, { b: 1, dy: 16 });
      s.text(0, 4.2, 0, 'n = ' + Math.round(n), 'o', 1, 17, { b: 1, dy: -6 });
      s.text(3.7, 1, 0, '1/(nI) shrinks', 'w', s.between(8.5, 9.2), 14, { b: 1 });
    },
  });

  add(11, {
    title: 'Sufficiency: only the total matters',
    seconds: 15,
    cam: { pitch: 0.62, yaw: -0.15 },
    steps: [
      [0, 'All 16 ways that 4 coin flips can come out.'],
      [2, 'Sort them by T, the number of heads.'],
      [4.6, 'Block height is each outcome’s probability. Slide p from low to high.'],
      [8, 'Heights change between columns, but inside a column they always stay equal.'],
      [11.5, 'So once you know T, the exact order tells you nothing more about p.'],
    ],
    draw(s) {
      const p = lerp(0.3, 0.72, 0.5 - 0.5 * Math.cos(clamp((s.t - 4.6) / 7) * Math.PI * 3)),
        u = s.between(2, 4),
        h = s.between(4.4, 5),
        cnt = [0, 0, 0, 0, 0];
      for (let i = 0; i < 16; i++) {
        const b = [8, 4, 2, 1].map(k => (i & k ? 1 : 0)),
          T = b[0] + b[1] + b[2] + b[3],
          r = cnt[T]++,
          x = lerp(((i % 8) - 3.5) * 1.3, (T - 2) * 2.3, u),
          z = lerp(i < 8 ? -1 : 1, (r - 2.5) * 0.82 + (T === 2 ? 0 : (5 - [1, 4, 6, 4, 1][T]) * 0.36), u),
          a = s.between(i * 0.06, 0.5 + i * 0.06),
          H = 0.12 + h * p ** T * (1 - p) ** (4 - T) * 9;
        s.box(x, 0, z, 1.15, H, 0.66, T === 2 ? 'o' : 'c', a, b.map(v => (v ? 'H' : 'T')).join(''), { s: 12, top: 1 });
      }
      for (let T = 0; T < 5; T++) s.text((T - 2) * 2.3, 0, 2.7, 'T = ' + T, 'w', s.between(3.6, 4.2), 14, { b: 1, dy: 16 });
      s.text(0, 3.9, -2, 'p = ' + p.toFixed(2), 'g', h, 18, { b: 1 });
    },
  });

  const CI = (() => {
    for (let k = 1; k < 999; k++) {
      const r = rng(k * 31 + 7),
        a = Array.from({ length: 20 }, () => gauss(r) * 0.25),
        m = a.filter(x => Math.abs(x) > 0.49);
      if (m.length === 1 && Math.abs(m[0]) < 0.7 && a.findIndex(x => Math.abs(x) > 0.49) > 9) return a;
    }
  })();
  add(12, {
    title: 'What “95% confident” means',
    seconds: 14,
    cam: { pitch: 0.5, yaw: -0.35 },
    steps: [
      [0, 'μ is one fixed number. You never get to see it.'],
      [1.6, 'Each sample launches one interval. The interval is what moves around.'],
      [8.5, 'This one missed. Nothing in the sample tells you so.'],
      [10.5, 'Over the long run about 95% of intervals catch μ. That is a promise about the method.'],
    ],
    draw(s) {
      const X = v => v * 4.6;
      s.poly(
        [
          [0, 0, -2.7],
          [0, 0, 2.7],
          [0, 2.6, 2.7],
          [0, 2.6, -2.7],
        ],
        'g',
        0.1,
        0.8,
      );
      s.text(0, 2.65, -2.7, 'true μ', 'g', 1, 15, { b: 1, dy: -6 });
      let hit = 0,
        n = 0;
      CI.forEach((m, i) => {
        const t = 1.4 + i * 0.36,
          a = s.between(t, t + 0.5),
          z = -2.5 + i * 0.26,
          bad = Math.abs(m) > 0.49,
          c = bad ? 'r' : 'c',
          y = 0.3 + (19 - i) * 0.035;
        if (a >= 1) {
          n++;
          if (!bad) hit++;
        }
        s.line([X(m) - X(0.49) * a, y, z], [X(m) + X(0.49) * a, y, z], c, a, { w: bad ? 3.4 : 2.2 });
        s.ball(X(m), y, z, 0.08, c, a);
        if (bad) s.target(X(m), y, z, 0.45, 'r', s.between(t + 0.5, t + 0.8));
      });
      s.text(-5, 3.4, 0, `${hit} of ${n} caught μ`, 'w', s.between(1.6, 2.2), 18, { b: 1, al: 'left' });
    },
  });

  add(13, {
    title: 'Which confidence interval?',
    seconds: 17,
    cam: { pitch: 0.42 },
    steps: [
      [0, 'Start with what you are estimating.'],
      [1.5, 'One mean with σ known: use z.'],
      [4, 'One mean with σ unknown and normal data: use t with n−1 df. This is the usual case.'],
      [6.5, 'A proportion: z with standard error √(p̂(1−p̂)/n).'],
      [9, 'A difference: add the two variances. If the data are paired, use the differences as one sample.'],
      [11.5, 'A variance: χ² with n−1 df. This interval is not symmetric.'],
      [14, 'All but the last have one shape: estimate ± critical value × standard error.'],
    ],
    draw(s) {
      const R = [0, 3.4, -2],
        K = {
          m: [-4.4, 2, -0.6, 'one mean'],
          p: [-1.2, 2, -0.6, 'a proportion'],
          d: [1.8, 2, -0.6, 'a difference'],
          v: [4.7, 2, -0.6, 'a variance'],
        },
        E = [
          ['m', -5.1, 'z', 'X̄ ± z·σ/√n', 'σ known'],
          ['m', -3.1, 't', 'X̄ ± t·S/√n', 'σ unknown'],
          ['p', -0.9, 'z', 'p̂ ± z·SE', ''],
          ['d', 1.9, 'z or t', '√(SE₁² + SE₂²)', ''],
          ['v', 4.7, 'χ²', '(n−1)S² / χ²', ''],
        ],
        i = s.t < 1.5 ? -1 : Math.min(5, Math.floor((s.t - 1.5) / 2.5));
      s.box(...R, 3, 0.6, 0.3, 'c', s.between(0, 0.6), 'What are you estimating?', { s: 13, up: 0.0 });
      for (const k in K) {
        const [x, y, z, l] = K[k],
          on = E[i]?.[0] === k || (i === 5 && k !== 'v');
        s.line([0, 3.4, -1.6], [x, 2.45, -0.6], on ? 'o' : 'c', on ? 1 : 0.35, { k: s.between(0.4, 1.2), w: on ? 2.6 : 1.3 });
        s.box(x, y, z, 2.2, 0.5, 0.3, on ? 'o' : 'c', s.between(0.8, 1.4), l, { s: 13, hot: on ? 0.6 : 0 });
      }
      E.forEach(([k, x, a, b, c], j) => {
        const on = i === j || (i === 5 && j < 4),
          al = s.between(0.9 + j * 0.1, 1.6 + j * 0.1) * (on || i < 0 ? 1 : 0.4),
          q = K[k];
        s.line([q[0], 2, q[2]], [x, 0.95, 1.2], on ? 'o' : 'c', al, { w: on ? 2.6 : 1.2 });
        if (i === j)
          s.shot(
            [
              [0, 3.6, -1.6],
              [q[0], 2.3, -0.6],
              [x, 1, 1.2],
            ],
            (s.t - 1.5 - i * 2.5) / 1.2,
            'o',
          );
        s.box(x, 0.0, 1.2, 1.85, 0.9, 0.6, on ? 'g' : 'c', al, '', { hot: on ? 0.5 : 0 });
        s.text(x, 0.66, 1.55, a, 'w', al, 16, { b: 1 });
        s.text(x, 0.25, 1.55, b, 'w', al, 12);
        if (c) s.text(x + (j ? 0.3 : -0.3), 1.25, 1.2, c, 'd', al, 12);
      });
    },
  });

  add(14, {
    title: 'The two errors and power in one picture',
    seconds: 16,
    cam: { pitch: 0.3, yaw: -0.16 },
    steps: [
      [0, 'If H₀ is true, the sample mean follows the left curve, centred at 50.'],
      [2.2, 'If μ is really 54, it follows the right curve.'],
      [4, 'The cutoff decides. Right of it you reject H₀.'],
      [5.5, 'Move it left: more power, but more false alarms (α).'],
      [8.2, 'Move it right: fewer false alarms, but more misses (β).'],
      [11.5, 'Lock α at 5%. The cutoff is 53.29 and the power is 64%.'],
    ],
    draw(s) {
      const A = { x0: -5.4, x1: 5.4, h: 3.6, X: [44, 60], Y: 0.205 },
        f = norm(50, 2),
        g = norm(54, 2),
        t = s.t,
        c =
          t < 5.5
            ? 53.29
            : t < 8.2
              ? lerp(53.29, 51.5, s.between(5.5, 7.4))
              : lerp(lerp(51.5, 55, s.between(8.2, 10.6)), 53.29, s.between(11.2, 12.2)),
        z0 = -0.7,
        z1 = 0.7,
        b = s.between(2.2, 3),
        k = s.between(4, 4.8);
      s.axis(A, 1.3, [46, 50, 54, 58], 1, 'sample mean');
      s.path(s.plot(A, f, z0), 'd', 1, { k: s.between(0.3, 1.6) });
      s.path(s.plot(A, g, z1), 'c', b, { k: s.between(2.2, 3.4) });
      s.area(s.plot(A, f, z0, 40, c, 60), 'r', 0.55 * k);
      s.area(s.plot(A, g, z1, 40, 44, c), 'o', 0.3 * k);
      s.area(s.plot(A, g, z1, 40, c, 60), 'c', 0.32 * k);
      const x = s.px(A, c);
      s.poly(
        [
          [x, 0, -1.4],
          [x, 0, 1.4],
          [x, 3.9, 1.4],
          [x, 3.9, -1.4],
        ],
        'w',
        0.08 * k,
        0.8 * k,
      );
      s.text(x, 4, -1.4, 'cutoff ' + c.toFixed(2), 'w', k, 14, { b: 1, dy: -5 });
      s.text(s.px(A, 50), 3.75, z0, 'H₀: μ = 50', 'd', 1 - k * 0.3, 14, { b: 1 });
      s.text(s.px(A, 56), 3.55, z1, 'μ = 54', 'c', b, 14, { b: 1, al: 'left' });
      s.text(-5.4, 4.3, 0, 'α  ' + pct(1 - Phi((c - 50) / 2)), 'r', k, 17, { b: 1, al: 'left' });
      s.text(-5.4, 3.75, 0, 'β  ' + pct(Phi((c - 54) / 2)), 'o', k, 17, { b: 1, al: 'left' });
      s.text(-5.4, 3.2, 0, 'power  ' + pct(1 - Phi((c - 54) / 2)), 'c', k, 17, { b: 1, al: 'left' });
    },
  });

  const X15 = [12.1, 11.8, 12.5, 12.0, 11.6, 12.3, 12.4, 11.9, 12.2, 12.0];
  add(15, {
    title: 'A t test, start to finish',
    seconds: 15,
    cam: { pitch: 0.24 },
    steps: [
      [0, 'Ten measurements. Could the true mean really be 11.8?'],
      [2.8, 'Measure the gap in standard errors: t = (12.08 − 11.8) / (0.278/√10) = 3.18.'],
      [6, 'If H₀ were true, t would follow this curve with 9 degrees of freedom.'],
      [8, 'Reject beyond ±2.26, the 5% cutoffs.'],
      [10, 'Our statistic lands at 3.18, out in the tail. p ≈ 0.011, so reject H₀.'],
    ],
    draw(s) {
      const f = 1 - s.between(5.2, 6),
        X = v => (v - 12.05) * 9;
      if (f > 0) {
        s.line([-5, 1, 0], [5, 1, 0], 'd', f);
        X15.forEach((v, i) => {
          const a = s.between(i * 0.12, 0.6 + i * 0.12),
            dup = X15.slice(0, i).filter(q => q === v).length;
          s.ball(X(v), 1.2 + dup * 0.35 + (1 - a) * 2, 0, 0.15, 'c', a * f);
        });
        [11.6, 12, 12.4].forEach(v => s.text(X(v), 0.9, 0, v.toFixed(1), 'd', f, 13, { dy: 16 }));
        s.line([X(11.8), 1, 0], [X(11.8), 3, 0], 'r', f * s.between(1.4, 2), { w: 2.5 });
        s.text(X(11.8), 3.05, 0, 'H₀: 11.8', 'r', f * s.between(1.4, 2), 14, { b: 1, dy: -6 });
        s.line([X(12.08), 1, 0], [X(12.08), 3, 0], 'o', f * s.between(2, 2.6), { w: 2.5 });
        s.text(X(12.08), 3.05, 0, 'mean 12.08', 'o', f * s.between(2, 2.6), 14, { b: 1, dy: -6 });
        s.line([X(11.8), 2.4, 0], [X(12.08), 2.4, 0], 'w', f * s.between(2.8, 3.4), { arr: 1, k: s.between(2.8, 3.6) });
        s.text(X(11.94), 3.8, 0, '3.18 standard errors', 'w', f * s.between(3.4, 4), 15, { b: 1 });
      }
      const a = s.between(5.8, 6.5);
      if (a > 0) {
        const A = { x0: -5.4, x1: 5.4, h: 3.8, X: [-4.4, 4.4], Y: 0.41 },
          g = tp(9),
          r = s.between(8, 8.8);
        s.axis(A, 0, [-2.26, 0, 2.26], a, 't with 9 df');
        s.path(s.plot(A, g, 0), 'c', a, { k: s.between(6, 7.4) });
        for (const [l, h] of [
          [-4.4, -2.262],
          [2.262, 4.4],
        ])
          s.area(s.plot(A, g, 0, 30, l, h), 'r', 0.5 * r);
        s.text(-4, 1, 0, 'reject', 'r', r, 14, { b: 1 });
        const x = s.px(A, lerp(4.4, 3.18, s.between(10, 11.2))),
          q = s.between(9.9, 10.3);
        s.line([x, 0, 0], [x, 2, 0], 'o', q, { w: 3 });
        s.ball(x, 2, 0, 0.16, 'o', q, '', { hot: 1 });
        s.target(x, 0.1, 0, 0.4, 'o', s.between(11.2, 11.7));
        s.text(x, 2.4, 0, 't = 3.18', 'w', q, 16, { b: 1 });
        s.text(x, 2.9, 0, 'p ≈ 0.011', 'o', s.between(11.4, 12), 16, { b: 1 });
      }
    },
  });

  add(16, {
    title: 'More data, more power',
    seconds: 13,
    cam: { pitch: 0.42, yaw: -0.5, x: 0.2 },
    steps: [
      [0, 'Height is the chance of detecting a real effect.'],
      [1.5, 'Small samples: only big shifts are likely to be noticed.'],
      [4.5, 'Add data and the whole surface climbs.'],
      [7.5, 'For 80% power against a shift of 3, follow the ridge until it crosses the line, at about n = 69.'],
      [10.5, 'With no shift, the height is just α = 5%, whatever n is.'],
    ],
    draw(s) {
      const pw = (d, n) => Phi((d * Math.sqrt(n)) / 10 - 1.645),
        X = d => -4 + d * 1.4,
        Z = n => 2.6 - ((n - 10) / 110) * 5.2,
        Y = p => p * 3.8,
        m = 10 + 110 * s.between(1, 6);
      for (let n = 10; n <= m; n += 10) {
        const P = [];
        for (let i = 0; i <= 30; i++) P.push([X(i / 5), Y(pw(i / 5, n)), Z(n)]);
        s.path(P, 'c', 0.75, { w: 1.4 });
      }
      for (let d = 0; d <= 6; d += 0.5) {
        const P = [];
        for (let n = 10; n <= m; n += 5) P.push([X(d), Y(pw(d, n)), Z(n)]);
        s.path(P, 'c', 0.35, { w: 1 });
      }
      [0, 2, 4, 6].forEach(d => s.text(X(d), 0, 2.7, d, 'd', 1, 13, { dy: 16 }));
      s.text(X(3), 0, 3.3, 'true shift', 'd', 1, 13, { dy: 18 });
      [10, 40, 80, 120].forEach(n => s.text(X(6) + 0.2, 0, Z(n), 'n = ' + n, 'd', 1, 12, { al: 'left' }));
      const k = s.between(7.5, 9.6),
        n = 10 + 59 * k,
        a = s.between(7.4, 7.8),
        Q = [];
      for (let i = 10; i <= n; i += 2) Q.push([X(3), Y(pw(3, i)), Z(i)]);
      s.path(Q, 'o', a, { w: 3 });
      s.ball(X(3), Y(pw(3, n)), Z(n), 0.15, 'o', a, '', { hot: 1 });
      s.text(X(3), Y(pw(3, n)) + 0.35, Z(n), `n = ${Math.round(n)}, power ${pct(pw(3, n))}`, 'w', a, 15, { b: 1 });
      s.line([X(0), Y(0.05), Z(10)], [X(0), Y(0.05), Z(120)], 'r', s.between(10.5, 11), { w: 3 });
      s.text(X(0) - 0.2, 0.2, 0, 'α', 'r', s.between(10.5, 11), 15, { b: 1, al: 'right' });
    },
  });

  const FL = [1, 1, 0, 1, 1, 0, 1, 1, 0, 1];
  add(17, {
    title: 'Bayes: prior × likelihood = posterior',
    seconds: 15,
    cam: { pitch: 0.24 },
    steps: [
      [0, 'Before any data: a Beta(2,2) prior, gently centred on 0.5.'],
      [2, 'Each success pushes belief right. Each failure pushes it left.'],
      [7, 'Every flip also makes the curve narrower. You are more certain.'],
      [10, 'After 7 successes in 10, the posterior is Beta(9,5).'],
      [12, 'Its mean is 0.643, between the prior’s 0.5 and the data’s 0.7.'],
    ],
    draw(s) {
      const A = { x0: -5, x1: 5, h: 3.7, X: [0, 1], Y: 3.4 },
        u = clamp((s.t - 2) / 0.75, 0, 10),
        n = Math.floor(u),
        f = ease((u - n) * 1.6);
      let a = 2,
        b = 2;
      for (let i = 0; i < n; i++) FL[i] ? a++ : b++;
      if (n < 10 && u > 0) FL[n] ? (a += f) : (b += f);
      s.axis(A, 0, [0, 0.25, 0.5, 0.75, 1], 1, 'p, the chance of success');
      s.path(s.plot(A, beta(2, 2), -0.8), 'd', 0.8, { dash: 1 });
      s.text(-3.4, 1.4, -0.8, 'prior', 'd', 1, 14);
      const P = s.plot(A, beta(a, b), 0, 100);
      s.area(P, 'c', 0.2);
      s.path(P, 'c', 1, { w: 2.8 });
      FL.forEach((v, i) => {
        const k = s.between(2 + i * 0.75 - 0.35, 2 + i * 0.75 + 0.25);
        s.ball(lerp(-4.5 + i * 1, v ? 4 : -4, 0), 4.35, (1 - k) * 3, 0.2, v ? 'g' : 'r', k, v ? '✓' : '✕', { s: 12 });
      });
      s.text(0, 3.72, 0.3, `Beta(${Math.round(a)}, ${Math.round(b)})`, 'w', s.t < 10 ? 1 : 0.0, 16, { b: 1 });
      const m = a / (a + b),
        q = s.between(10.5, 11.2);
      s.line([s.px(A, m), 0, 0], [s.px(A, m), s.py(A, beta(a, b)(m)), 0], 'o', q, { w: 2.6 });
      s.text(s.px(A, m), 3.78, 0, 'Beta(9, 5), mean 0.643', 'o', q, 15, { b: 1 });
      s.line([s.px(A, 0.7), 0, 0.3], [s.px(A, 0.7), 1.1, 0.3], 'g', s.between(12, 12.6), { w: 2.4 });
      s.text(s.px(A, 0.7) + 0.1, 1.1, 0.3, 'data 0.7', 'g', s.between(12, 12.6), 13, { al: 'left' });
    },
  });

  const U18 = (() => {
    const r = rng(99);
    return Array.from({ length: 60 }, (_, i) => ((i * 0.6180339 + r() * 0.02) % 1) * 0.985);
  })();
  add(18, {
    title: 'Inverse-CDF sampling',
    seconds: 14,
    cam: { pitch: 0.24 },
    steps: [
      [0, 'You can only generate U, spread evenly between 0 and 1.'],
      [1.5, 'Fire U sideways until it hits the CDF, then let it fall to the axis.'],
      [5, 'Steep parts of the CDF catch many shots. Flat parts catch few.'],
      [9.5, 'The landing points pile up in the shape of the exponential density.'],
    ],
    draw(s) {
      const A = { x0: -4.4, x1: 5, h: 4, X: [0, 4.4], Y: 1 },
        cnt = {};
      s.axis(A, 1.1, [0, 1, 2, 3, 4], 1, 'X = −ln(1−U)');
      s.line([-4.4, 0, 0], [-4.4, 4, 0], 'd');
      s.text(-4.95, 4, 0, '1', 'd', 1, 13, { al: 'right' });
      s.text(-4.95, 0, 0, '0', 'd', 1, 13, { al: 'right' });
      s.text(-4.95, 2, 0, 'U', 'w', 1, 16, { b: 1, al: 'right' });
      s.path(
        s.plot(A, x => 1 - Math.exp(-x), 0),
        'c',
        1,
        { k: s.between(0.2, 1.4) },
      );
      U18.forEach((u, i) => {
        const t = i < 4 ? 1.5 + i * 0.9 : 5 + (i - 4) * 0.085,
          d = i < 4 ? 1.1 : 0.6,
          k = clamp((s.t - t) / d),
          x = -Math.log(1 - u);
        if (k <= 0) return;
        const b = Math.floor(x / 0.4),
          n = (cnt[b] = (cnt[b] || 0) + (k >= 1 ? 1 : 0)),
          X = s.px(A, x),
          Y = u * 4;
        if (k < 1) {
          const h = ease(k * 2),
            v = ease(k * 2 - 1);
          s.line([-4.4, Y, 0], [lerp(-4.4, X, h), Y, 0], 'o', 0.8);
          if (v > 0) s.line([X, Y, 0], [X, lerp(Y, 0, v), 0], 'o', 0.8);
          s.ball(lerp(-4.4, X, h), lerp(Y, 0.1, v), 0, 0.11, 'o', 1, '', { hot: 1 });
        } else if (x < 4.4) s.box(s.px(A, b * 0.4 + 0.2), (n - 1) * 0.115, 1, 0.76, 0.1, 0.5, 'o', 1);
      });
      s.path(
        s.plot(A, x => (Math.exp(-x) * 0.4 * 60 * 0.115) / 4, 1.05),
        'g',
        s.between(10, 11),
        { k: s.between(10, 11.4) },
      );
      s.text(2.2, 0.9, 1.3, 'exponential density', 'g', s.between(11, 11.6), 14, { b: 1 });
    },
  });

  const BT = (() => {
    const r = rng(5),
      M = [];
    let first = [];
    for (let b = 0; b < 3000; b++) {
      const ix = X15.map(() => Math.floor(r() * 10));
      if (b < 3) first.push(ix);
      M.push(ix.reduce((a, i) => a + X15[i], 0) / 10);
    }
    const q = [...M].sort((a, b) => a - b);
    return { M, first, lo: q[75], hi: q[2924] };
  })();
  add(19, {
    title: 'The bootstrap: one sample, thousands of replays',
    seconds: 16,
    cam: { pitch: 0.36 },
    steps: [
      [0, 'You have ten measurements and no formula for the error.'],
      [1.6, 'Draw ten values from your own data, putting each one back. Some repeat, some never show up.'],
      [5, 'Average the resample and drop it on the axis. Then do it again.'],
      [8, 'Repeat 3,000 times. The pile approximates the sampling distribution.'],
      [12, `Cut 2.5% off each side: a 95% interval of ${BT.lo.toFixed(2)} to ${BT.hi.toFixed(2)}.`],
    ],
    draw(s) {
      const X = i => -4.5 + i,
        B = v => (v - 12.08) * 15;
      X15.forEach((v, i) => s.box(X(i), 3.3, -1.5, 0.86, 0.3, 0.5, 'c', s.between(i * 0.08, 0.5 + i * 0.08), v.toFixed(1), { s: 13 }));
      BT.first.forEach((ix, r) => {
        const t0 = 1.6 + r * 2,
          out = 1 - s.between(t0 + 2.5, t0 + 2.9);
        ix.forEach((j, i) => {
          const k = s.between(t0 + i * 0.1, t0 + 0.7 + i * 0.1),
            dup = ix.indexOf(j) < i;
          s.box(lerp(X(j), X(i), k), lerp(3.3, 2.1, k), lerp(-1.5, -0.4, k), 0.86, 0.3, 0.5, dup ? 'o' : 'g', k > 0 ? out : 0, X15[j].toFixed(1), {
            s: 13,
          });
        });
        const m = BT.M[r],
          q = 1 - s.between(8, 8.6),
          d = s.between(t0 + 1.8, t0 + 2.5);
        s.ball(B(m), lerp(2.3, 0.1, d), lerp(-0.4, 1.4, d), 0.14, 'o', d > 0 ? q : 0, '', { hot: 1 });
      });
      const n = Math.floor(3 + 2997 * ease((s.t - 8) / 3.5)),
        c = Array(29).fill(0);
      if (s.t > 7.6) {
        for (let i = 0; i < n; i++) {
          const b = Math.floor((BT.M[i] - 11.79) / 0.02 + 1e-6);
          if (b >= 0 && b < 29) c[b]++;
        }
        const cut = s.between(12, 12.6);
        c.forEach((v, b) => {
          const x = 11.8 + b * 0.02,
            inn = x >= BT.lo - 0.011 && x <= BT.hi + 0.011;
          if (v) s.box(B(x), 0, 1.4, 0.27, (v / 330) * 2, 0.5, cut > 0.5 && !inn ? 'd' : 'o', cut > 0.5 && !inn ? 0.6 : 1);
        });
        for (const v of [BT.lo, BT.hi]) {
          s.line([B(v), 0, 1.4], [B(v), 1.7, 1.4], 'g', cut, { w: 2.6 });
          s.text(B(v), 1.8, 1.4, v.toFixed(2), 'g', cut, 15, { b: 1, dy: -6 });
        }
        s.text(-5.6, 1.2, 1.4, n.toLocaleString() + ' resamples', 'w', 1, 15, { b: 1, al: 'left' });
      }
      s.line([-4.6, 0, 1.4], [4.6, 0, 1.4], 'd');
      s.text(0, 0, 1.8, 'average of each resample', 'd', 1, 13, { dy: 18 });
    },
  });
}
/* CS 171 scenes */
{
  const { add: ADD, lerp, ease, clamp, rng } = engine,
    add = (n, o) => ADD('CS171-T' + String(n).padStart(2, '0'), o);
  const tree = (n, W, dy, top = 4, x0 = 0) => {
    const P = [];
    for (let i = 0; i < n; i++) {
      const d = Math.floor(Math.log2(i + 1)),
        k = i + 1 - 2 ** d;
      P.push([x0 + ((k + 0.5) / 2 ** d - 0.5) * W, top - d * dy, 0]);
    }
    return P;
  };

  add(1, {
    title: 'The agent loop',
    seconds: 15,
    cam: { pitch: 0.4, yaw: -0.15 },
    steps: [
      [0, 'An agent sees the world only through percepts and changes it only through actions.'],
      [2, 'Percept in, decide, action out. Then it all repeats.'],
      [5.5, 'Simple reflex: the middle box is a list of if-then rules.'],
      [8, 'Model-based: it also remembers what it can no longer see.'],
      [10.5, 'Goal and utility-based: it imagines outcomes and picks the best one.'],
    ],
    draw(s) {
      const a = s.between(0, 0.8),
        B = { S: [-4, 1, -1.2, 'Sensors'], F: [-2, 1, 0.6, 'Agent function'], A: [-4, 1, 2.2, 'Actuators'] };
      s.box(-3.2, 0, 0.5, 5.2, 0.9, 4.8, 'c', a * 0.55);
      s.text(-3.2, 0.05, 3, 'AGENT', 'c', a, 15, { b: 1, dy: 14 });
      for (const k in B) {
        const [x, y, z, l] = B[k];
        s.box(x, y, z, k === 'F' ? 2.2 : 1.7, 0.5, 0.8, k === 'F' ? 'o' : 'c', a, l, { s: 13, hot: k === 'F' ? 0.5 : 0 });
      }
      s.ring(3.6, 0.02, 0.5, 2.1, 'g', a);
      s.ring(3.6, 0.02, 0.5, 1.5, 'g', a * 0.5);
      s.text(3.6, 0.05, 2.8, 'ENVIRONMENT', 'g', a, 15, { b: 1, dy: 14 });
      const u = ((s.t - 2) % 2.6) / 2.6,
        n = Math.max(0, Math.floor((s.t - 2) / 2.6)),
        on = s.t > 2;
      const w = (n + (u > 0.85 ? ease((u - 0.85) / 0.15) : 0)) * 1.1;
      s.ball(3.6 + Math.cos(w) * 1.5, 0.35, 0.5 + Math.sin(w) * 1.5, 0.32, 'g', a, '', { hot: 0.6 });
      s.box(3.6, 0, 0.5, 0.6, 0.6 + 0.2 * Math.sin(s.t), 0.6, 'g', a * 0.7);
      const L = [
        [3.6 + Math.cos(w) * 1.5, 0.5, 0.5 + Math.sin(w) * 1.5],
        [0, 2.2, -1.6],
        [-4, 1.7, -1.2],
        [-2, 1.7, 0.6],
        [-4, 1.7, 2.2],
        [0, 1.4, 3],
        [3.2, 0.5, 1.6],
      ];
      s.path(L.slice(0, 3), 'c', a * 0.45, { dash: 1, w: 1.3 });
      s.path(L.slice(4), 'o', a * 0.45, { dash: 1, w: 1.3 });
      s.line([-4, 1.55, -1.2], [-2, 1.55, 0.6], 'c', a * 0.6, { gap: 0.6, arr: 1 });
      s.line([-2, 1.55, 0.6], [-4, 1.55, 2.2], 'o', a * 0.6, { gap: 0.6, arr: 1 });
      if (on) s.shot(L, u, u < 0.5 ? 'c' : 'o', 0.15);
      s.text(0.9, 2.3, -1.6, 'percept', 'c', a, 14);
      s.text(0.3, 1.2, 3.1, 'action', 'o', a, 14, { dy: 18 });
      const m = s.t < 5.5 ? '' : s.t < 8 ? 'if percept then action' : s.t < 10.5 ? '+ memory of the world' : '+ simulate, score, choose';
      if (m) s.text(-2.6, 3.3, -0.6, m, 'w', 1, 14, { b: 1 });
      if (s.t > 10.5)
        for (let i = 0; i < 3; i++)
          s.path(s.arc([-2, 1.6, 0.6], [-1.2 + i * 0.9, 3.4, -0.5 + i * 0.4], 0.3), i === 1 ? 'g' : 'd', s.between(10.5 + i * 0.3, 11.2 + i * 0.3), {
            k: s.between(10.5 + i * 0.3, 11.6 + i * 0.3),
          });
    },
  });

  add(2, {
    title: 'Same tree, three visiting orders',
    seconds: 14,
    cam: { pitch: 0.3 },
    steps: [
      [0, 'Three searches race over the same tree. Numbers show the order of expansion.'],
      [2.5, 'BFS sweeps level by level. It holds a whole level in memory, O(b^d).'],
      [5.5, 'DFS dives first. It needs little memory, O(bm), but may return a deep goal.'],
      [8.5, 'Iterative deepening restarts one level deeper each time.'],
      [11.5, 'It repeats a few cheap nodes, and gets BFS’s shallow answers with DFS’s memory.'],
    ],
    draw(s) {
      const O = [
          [1, 2, 3, 4, 5, 6, 7],
          [1, 2, 4, 5, 3, 6, 7],
          [1, 1, 2, 3, 1, 2, 4, 5, 3, 6, 7],
        ],
        N = ['BFS', 'DFS', 'Iterative deepening'],
        n = s.count(1.2, 0.95);
      O.forEach((o, j) => {
        const P = tree(7, 3.7, 1.35, 3.7, (j - 1) * 4.2);
        for (let i = 1; i < 7; i++) s.line(P[i], P[(i - 1) >> 1], 'c', 0.4, { gap: 0.35 });
        P.forEach((p, i) => {
          const seen = o
              .slice(0, n + 1)
              .map((v, q) => (v === i + 1 ? q + 1 : 0))
              .filter(Boolean),
            cur = o[n] === i + 1 && n < o.length;
          s.ball(...p, 0.36, cur ? 'o' : seen.length ? 'g' : 'c', seen.length ? 1 : 0.55, seen.join(','), {
            hot: cur ? 1 : seen.length ? 0.3 : 0,
            s: seen.length > 2 ? 11 : 14,
          });
          if (cur) s.target(...p, 0.5);
        });
        s.text((j - 1) * 4.2, 4.5, 0, N[j], 'w', 1, 15, { b: 1 });
        if (j === 2 && n >= 0) s.text(4.2, 0.2, 0, 'depth limit ' + (n < 1 ? 0 : n < 4 ? 1 : 2), 'o', 1, 14, { b: 1 });
      });
    },
  });

  const AE = {
      S: [
        ['A', 1],
        ['B', 4],
      ],
      A: [
        ['B', 2],
        ['C', 5],
        ['G', 12],
      ],
      B: [['C', 2]],
      C: [['G', 3]],
    },
    AH = { S: 7, A: 6, B: 4, C: 2, G: 0 },
    AR = (() => {
      const g = { S: 0 },
        cl = [],
        op = new Set('S'),
        R = [],
        F = u => g[u] + AH[u];
      while (op.size) {
        const o = [...op].sort((a, b) => F(a) - F(b) || (a < b ? -1 : 1)),
          u = o[0];
        R.push({ u, g: { ...g }, open: o.map(x => [x, `${x}  ${g[x]} + ${AH[x]} = ${F(x)}`]), cl: [...cl] });
        op.delete(u);
        cl.push(u);
        if (u === 'G') break;
        for (const [v, w] of AE[u])
          if (!cl.includes(v) && g[u] + w < (g[v] ?? 99)) {
            g[v] = g[u] + w;
            op.add(v);
          }
      }
      return R;
    })();
  add(3, {
    title: 'A* step by step',
    seconds: 15,
    cam: { pitch: 0.42, yaw: -0.12 },
    steps: [
      [0, 'Each tower is a node. Its base is g, the cost so far. Its top is h, the guess still to go.'],
      [1.6, 'A* always expands the open node with the shortest total tower, f = g + h.'],
      [6, 'When a cheaper route to a node turns up, its tower drops.'],
      [11.4, 'G is expanded with cost 8. The heuristic never overestimates, so this is optimal.'],
    ],
    draw(s) {
      const P = { S: [-5.2, 0, 0.6], A: [-3.4, 0, -2.3], B: [-1.5, 0, 2.2], C: [0.6, 0, 1], G: [2.6, 0, -1.6] },
        n = clamp(s.count(1.4, 2), 0, 4),
        r = AR[n],
        nx = AR[Math.min(4, n + 1)],
        u = ease((s.t - 1.4 - n * 2 - 0.9) / 0.7),
        done = s.t > 11.4,
        best = ['SA', 'AB', 'BC', 'CG'];
      for (const k in AE)
        for (const [v, w] of AE[k]) {
          const b = done && best.includes(k + v),
            act = r.u === k && s.t > 1.4 && !done;
          s.line(P[k], P[v], b ? 'g' : act ? 'o' : 'c', b || act ? 1 : 0.4, { gap: 0.5, arr: 1, w: b ? 3.4 : act ? 2.6 : 1.5 });
          s.text(lerp(P[k][0], P[v][0], 0.5), 0.1, lerp(P[k][2], P[v][2], 0.5) + 0.1, w, 'w', 1, 13, { b: 1, dy: 12 });
        }
      for (const k in P) {
        const g = r.g[k] === undefined ? nx.g[k] : lerp(r.g[k], nx.g[k] ?? r.g[k], u),
          op = r.g[k] !== undefined ? 1 : nx.g[k] !== undefined ? u : 0,
          c = r.cl.includes(k) ? 'g' : r.u === k && s.t > 1.4 ? 'o' : 'c',
          [x, , z] = P[k];
        s.box(x, 0, z, 0.7, 0.08, 0.7, c, 1);
        if (op) {
          s.box(x, 0.08, z, 0.6, g * 0.24, 0.6, c, op, '', { hot: 0.5 });
          s.box(x, 0.08 + g * 0.24, z, 0.6, AH[k] * 0.24, 0.6, 'd', op * 0.7);
          s.text(x, 0.2 + (g + AH[k]) * 0.24, z, 'f = ' + Math.round(g + AH[k]), c, op, 14, { b: 1, dy: -4 });
        }
        s.text(x, 0.05, z + 0.5, `${k}  (h ${AH[k]})`, 'w', 1, 13, { b: 1, dy: 14 });
      }
      s.panel(
        5,
        1,
        -0.8,
        2.6,
        2.6,
        [['open list', 'd', 13], ...r.open.map((o, i) => [o[1], i ? 'w' : 'o', 14]), ...Array(3 - r.open.length).fill(['', 'w', 13])],
        'c',
        1,
      );
      if (done) s.shot(best.map(e => P[e[0]].map((v, i) => (i === 1 ? 0.2 : v))).concat([[2.6, 0.2, -1.6]]), (s.t - 11.4) / 2.2, 'g', 0.16);
    },
  });

  const bfs = (W, a, b) => {
      const q = [a],
        p = { [a]: null },
        ord = [];
      while (q.length) {
        const c = q.shift();
        ord.push(c);
        if (c + '' === b + '') break;
        for (const d of [
          [0, 1],
          [1, 0],
          [-1, 0],
          [0, -1],
        ]) {
          const n = [c[0] + d[0], c[1] + d[1]];
          if (n[0] >= 0 && n[0] < 5 && n[1] >= 0 && n[1] < 8 && !W.has(n + '') && !(n in p)) {
            p[n] = c;
            q.push(n);
          }
        }
      }
      const o = [];
      let c = b;
      while (c) {
        o.unshift(c);
        c = p[c];
      }
      return o;
    },
    W0 = new Set(['0,3', '1,3']),
    W1 = new Set([...W0, '2,3', '2,4']),
    P0 = bfs(W0, [2, 0], [2, 7]),
    P1 = bfs(W1, [2, 2], [2, 7]);
  add(4, {
    title: 'Replanning when the map changes',
    seconds: 13,
    cam: { pitch: 0.62, yaw: -0.2 },
    steps: [
      [0, 'Plan a route on the map you have, then start moving.'],
      [3.6, 'A sensor finds two blocked cells. The plan is broken.'],
      [5.5, 'Only the cells near the change have wrong distances. LPA* and D* Lite repair just those.'],
      [8, 'The repaired route goes around, and the ship carries on from where it is.'],
    ],
    draw(s) {
      const C = (r, c) => [(c - 3.5) * 1.25, (r - 2) * 1.1],
        rise = s.between(3.6, 4.4),
        rep = s.between(5.5, 6.3) * (1 - s.between(8.2, 9));
      for (let r = 0; r < 5; r++)
        for (let c = 0; c < 8; c++) {
          const [x, z] = C(r, c),
            k = r + ',' + c,
            w0 = W0.has(k),
            w = w0 || W1.has(k),
            near = r >= 2 && c >= 2 && c <= 5;
          s.box(
            x,
            0,
            z,
            1.14,
            w ? 0.1 + (w0 ? 1.1 * s.between(0, 0.8) : 1.1 * rise) : 0.1,
            1,
            w0 ? 'd' : w ? (rise > 0 ? 'r' : 'c') : near && rep > 0.1 ? 'o' : 'c',
            near && !w ? 0.5 + 0.5 * rep : 0.6,
            '',
            { hot: near ? rep * 0.7 : 0 },
          );
        }
      const Q = p =>
          p.map(([r, c]) => {
            const [x, z] = C(r, c);
            return [x, 0.35, z];
          }),
        A = Q(P0),
        B = Q(P1),
        st = 2 / 7;
      s.path(A, s.t > 4.2 ? 'r' : 'c', 1 - s.between(5.2, 5.8), { k: s.between(0.8, 2) });
      s.path(B, 'g', 1, { k: s.between(7, 8), w: 3 });
      const p = s.t < 8.2 ? s.along(A, st * s.between(2, 3.6)) : s.along(B, s.between(8.2, 11.6));
      s.ball(p[0], p[1] + 0.1, p[2], 0.24, 'o', 1, '', { hot: 1 });
      const [x, z] = C(2, 7);
      s.ring(x, 0.2, z, 0.4, 'g');
      s.text(x, 0.9, z, 'goal', 'g', 1, 14, { b: 1 });
      if (s.t > 4) s.text(C(2, 3)[0] + 0.6, 1.5, C(2, 3)[1], 'blocked', 'r', s.between(4, 4.4), 14, { b: 1 });
    },
  });

  const LF = x => 1.1 * Math.exp(-((x - 2.2) ** 2) / 1.1) + 2 * Math.exp(-((x - 7) ** 2) / 1.8) + 0.35 * Math.exp(-((x - 4.7) ** 2) / 0.3);
  add(5, {
    title: 'A landscape with traps',
    seconds: 16,
    cam: { pitch: 0.4, yaw: -0.22 },
    steps: [
      [0, 'Every spot is a state and height is its quality. The search only feels the slope under it.'],
      [1.6, 'Hill climbing goes up until nothing nearby is better. It stops on the small peak.'],
      [5, 'Random restarts drop in somewhere else. One of them finds the tall peak.'],
      [9, 'Annealing starts hot. It sometimes accepts a step down, with probability e^(ΔE/T).'],
      [13, 'As it cools it stops accepting bad steps and settles on top.'],
    ],
    draw(s) {
      const X = x => (x - 5) * 1.15,
        Y = x => LF(x) * 1.75;
      for (let j = 0; j <= 8; j++) {
        const z = -1.8 + j * 0.45,
          P = [];
        for (let i = 0; i <= 60; i++) P.push([X(i / 6), Y(i / 6) * Math.exp(-z * z * 0.12), z]);
        s.path(P, 'c', j === 4 ? 1 : 0.3, { w: j === 4 ? 2.6 : 1, k: s.between(0, 1.4) });
      }
      for (let i = 0; i <= 20; i++) {
        const P = [];
        for (let j = 0; j <= 8; j++) {
          const z = -1.8 + j * 0.45;
          P.push([X(i / 2), Y(i / 2) * Math.exp(-z * z * 0.12), z]);
        }
        s.path(P, 'c', 0.2 * s.between(0.5, 1.5), { w: 1 });
      }
      const at = (x, c, al, h = 0, l = '') => s.ball(X(x), Y(x) + 0.22 + h, 0, 0.22, c, al, l, { hot: 1 }),
        a = lerp(0.7, 2.2, s.between(1.8, 4));
      at(a, s.t > 4 ? 'r' : 'o', s.between(1.4, 1.8) * (1 - s.between(8.6, 9)));
      s.text(X(2.2), Y(2.2) + 0.75, 0, 'local maximum', 'r', s.between(4, 4.5), 14, { b: 1 });
      [
        [3.9, 4.7],
        [5.9, 7],
        [9, 7],
      ].forEach(([p, q], i) => {
        const t = 5 + i * 0.5;
        at(
          lerp(p, q, s.between(t + 0.7, t + 2.6)),
          q === 7 ? 'g' : 'd',
          s.between(t, t + 0.3) * (1 - s.between(8.6, 9)),
          (1 - s.between(t, t + 0.7)) * 2.5,
        );
      });
      s.text(X(7), Y(7) + 0.75, 0, 'global maximum', 'g', s.between(7.4, 8), 14, { b: 1 });
      if (s.t > 9) {
        const T = 1 - s.between(9, 13.5),
          x = lerp(2.2, 7, s.between(9.6, 12.8)) + Math.sin(s.t * 7) * 0.55 * T;
        at(x, 'o', s.between(9, 9.3));
        s.box(5.9, 0, 1.9, 0.35, 2.6 * T + 0.02, 0.35, T > 0.4 ? 'r' : 'c', 1);
        s.text(5.9, 2.6 * T + 0.15, 1.9, 'T', 'w', 1, 15, { b: 1, dy: -5 });
      }
    },
  });

  add(6, {
    title: 'Forward checking on the Australia map',
    seconds: 15,
    cam: { pitch: 0.52, yaw: -0.1 },
    steps: [
      [0, 'Each region starts with three possible colours. Neighbours must differ.'],
      [2, 'Assign WA = red. Cross red off its neighbours NT and SA.'],
      [5.5, 'Assign Q = green. Cross green off NT, SA and NSW.'],
      [9.5, 'NT and SA are both down to blue only, and they touch each other.'],
      [12, 'This branch is dead. Back up now, before trying anything else.'],
    ],
    draw(s) {
      const P = {
          WA: [-4.4, 0.3, 0],
          NT: [-1.6, 0.3, -1.9],
          SA: [-1, 0.3, 0.9],
          Q: [2, 0.3, -1.7],
          NSW: [2.8, 0.3, 0.6],
          V: [1.4, 0.3, 2.4],
          T: [4.9, 0.3, 2.4],
        },
        E = [
          ['WA', 'NT'],
          ['WA', 'SA'],
          ['NT', 'SA'],
          ['NT', 'Q'],
          ['SA', 'Q'],
          ['SA', 'NSW'],
          ['SA', 'V'],
          ['Q', 'NSW'],
          ['NSW', 'V'],
        ],
        cut = { NT: [3, 7], SA: [3.4, 7.4], NSW: [99, 7.8] },
        RGB = ['#ff5a48', '#4df0a0', '#5ec8ff'],
        asg = { WA: [2, 0, RGB[0]], Q: [5.5, 1, RGB[1]] },
        bad = s.between(9.5, 10),
        bl = 0.6 + 0.4 * Math.sin(s.t * 7);
      s.graph(P, E, {
        dir: 0,
        r: 0.52,
        node: k => {
          const a = asg[k];
          return a && s.t > a[0] ? [a[2], 1] : (k === 'NT' || k === 'SA') && bad ? [RGB[2], bad * bl] : ['d', 0];
        },
        edge: (u, v) =>
          u === 'NT' && v === 'SA' && bad
            ? ['r', bl, 4]
            : (u === 'WA' && s.t > 2.4) || ((v === 'Q' || u === 'Q') && s.t > 6)
              ? ['o', 0.8, 2.2]
              : ['c', 0.4, 1.6],
      });
      for (const k in P)
        [0, 1, 2].forEach(i => {
          const c = RGB[i],
            a = asg[k],
            x0 = cut[k] && i < 2 ? cut[k][i] : 99,
            gone = a && i !== a[1] ? s.between(a[0], a[0] + 0.4) : s.between(x0, x0 + 0.5),
            [x, , z] = P[k];
          s.ball(x + (i - 1) * 0.36, 1.25 + gone * 0.8, z, 0.14, c, (1 - gone) * s.between(i * 0.15, 0.6 + i * 0.15), '', { hot: 1 });
        });
      if (s.t > 2.2 && s.t < 3.4) {
        s.shot([P.WA, P.NT], (s.t - 2.2) / 0.8, 'r');
        s.shot([P.WA, P.SA], (s.t - 2.6) / 0.8, 'r');
      }
      if (s.t > 5.9 && s.t < 8.4) ['NT', 'SA', 'NSW'].forEach((k, i) => s.shot([P.Q, P[k]], (s.t - 6 - i * 0.4) / 0.9, 'g'));
      s.text(-1.3, 3.3, -0.5, 'conflict', 'r', bad, 17, { b: 1 });
      s.target(-1.3, 0.3, -0.5, 1.5, 'r', s.between(12, 12.4));
    },
  });

  add(7, {
    title: 'Minimax with alpha-beta',
    seconds: 15,
    cam: { pitch: 0.26 },
    steps: [
      [0, 'MAX picks a branch, then MIN picks the leaf that is worst for MAX.'],
      [1.2, 'First branch: MIN takes the smallest of 3, 12, 8. MAX is now sure of at least 3.'],
      [5.6, 'Second branch: the first leaf is 2. MIN can already hold it to 2 or less.'],
      [7.6, 'MAX has 3 in hand, so the other two leaves can’t matter. Skip them.'],
      [9.4, 'Third branch comes to 2. MAX chooses 3 after looking at 7 leaves instead of 9.'],
    ],
    draw(s) {
      const L = [3, 12, 8, 2, 4, 6, 14, 5, 2],
        T = [1.6, 2.5, 3.4, 6, 0, 0, 9.8, 10.7, 11.6],
        X = i => [-4.1, 0, 4.1][i],
        cut = s.between(7.6, 8.4),
        tri = (x, y, up, c, l, h) => {
          const k = up ? 1 : -1;
          s.poly(
            [
              [x, y + 0.62 * k, 0],
              [x + 0.75, y - 0.42 * k, 0],
              [x - 0.75, y - 0.42 * k, 0],
            ],
            'bg',
            0.9,
            0,
            0.02,
          );
          s.poly(
            [
              [x, y + 0.62 * k, 0],
              [x + 0.75, y - 0.42 * k, 0],
              [x - 0.75, y - 0.42 * k, 0],
            ],
            c,
            0.15 + h * 0.35,
            1,
            0.03,
          );
          s.text(x, y - 0.05 * k, 0, l, 'w', 1, 17, { b: 1, dy: 5 });
        };
      [0, 1, 2].forEach(i => {
        const pick = i === 0 && s.t > 12.6;
        s.line([0, 3.6, 0], [X(i), 2.6, 0], pick ? 'g' : 'c', pick ? 1 : 0.5, { w: pick ? 4 : 1.8 });
        [0, 1, 2].forEach(j => {
          const q = i * 3 + j,
            x = X(i) + (j - 1) * 1.25,
            pr = i === 1 && j > 0,
            on = !pr && s.t > T[q],
            now = on && s.t < T[q] + 0.9;
          s.line([X(i), 1.8, 0], [x, 0.7, 0], pr && cut ? 'r' : 'c', pr ? 0.5 * (1 - cut * 0.5) : 0.5, { dash: pr && cut > 0 });
          s.box(
            x,
            0,
            0,
            0.85,
            0.7,
            0.6,
            pr && cut ? 'r' : on ? (now ? 'o' : 'g') : 'c',
            pr ? 1 - cut * 0.55 : on ? 1 : 0.4,
            on ? L[q] : pr && cut > 0.5 ? '×' : '?',
            { hot: now ? 1 : 0, s: 16 },
          );
          if (now)
            s.shot(
              [
                [0, 3.6, 0],
                [X(i), 2.2, 0],
                [x, 0.7, 0],
              ],
              (s.t - T[q] + 0.5) / 0.9,
              'o',
            );
        });
      });
      const v = [s.t > 3.6 ? '3' : s.t > 1.8 ? '≤3' : '', s.t > 6.2 ? '≤2' : '', s.t > 11.8 ? '2' : s.t > 10.9 ? '≤5' : s.t > 10 ? '≤14' : ''];
      [0, 1, 2].forEach(i => tri(X(i), 2.2, false, i === 1 && cut ? 'r' : 'c', v[i], 0));
      tri(0, 4, true, 'o', s.t > 12.4 ? '3' : s.t > 4.4 ? '≥3' : '', s.t > 4.4 ? 0.6 : 0);
      s.text(1, 4.1, 0, 'MAX', 'd', 1, 14, { al: 'left' });
      s.text(5.3, 2.3, 0, 'MIN', 'd', 1, 14, { al: 'left' });
      if (s.t > 7.4 && s.t < 8.6)
        s.path(
          [
            [0, 3.5, 0],
            [0.6, 1.35, 0.1],
          ],
          'r',
          1,
          { k: s.between(7.4, 7.8), w: 4 },
        );
      s.text(0.7, -0.45, 0, 'pruned', 'r', cut, 15, { b: 1 });
    },
  });

  add(8, {
    title: 'Proof by resolution',
    seconds: 14,
    cam: { pitch: 0.28 },
    steps: [
      [0, 'We know three clauses: ¬Q ∨ R, ¬P ∨ Q, and P. Does R follow?'],
      [1.6, 'Assume the opposite. Add ¬R.'],
      [3.4, 'R and ¬R cancel. What is left is ¬Q.'],
      [6, 'Q and ¬Q cancel. What is left is ¬P.'],
      [8.6, 'P and ¬P cancel. Nothing is left: the empty clause.'],
      [11, 'Assuming ¬R led to a contradiction, so the KB entails R.'],
    ],
    draw(s) {
      const N = [
        ['¬Q ∨ R', -3.6, 3.9, 0.2, 'c'],
        ['¬R', -0.6, 3.9, 1.8, 'o'],
        ['¬Q', -2.1, 2.6, 4.4, 'c'],
        ['¬P ∨ Q', 0.9, 2.6, 0.5, 'c'],
        ['¬P', -0.6, 1.3, 7, 'c'],
        ['P', 2.4, 1.3, 0.8, 'c'],
        ['□', 0.9, 0, 9.6, 'g'],
      ];
      [
        [0, 1, 2, 3.4],
        [2, 3, 4, 6],
        [4, 5, 6, 8.6],
      ].forEach(([a, b, c, t]) => {
        for (const q of [a, b]) s.line([N[q][1], N[q][2], 0], [N[c][1], N[c][2] + 0.7, 0], 'o', 1, { k: s.between(t, t + 0.9), arr: 1, w: 2.4 });
        if (s.t > t && s.t < t + 1.6)
          s.target((N[a][1] + N[b][1]) / 2, N[a][2] + 0.35, 0, 0.5 + ease((s.t - t) / 1.6), 'o', 1 - ease((s.t - t - 0.8) / 0.8));
      });
      N.forEach(([l, x, y, t, c], i) => {
        const a = s.between(t, t + 0.6);
        s.box(x, y + (i < 2 || i === 3 || i === 5 ? (1 - a) * 1 : 0), 0, 2.2, 0.7, 0.7, c, a, i === 6 ? 'empty' : l, {
          s: 16,
          hot: i === 6 ? 1 : i === 1 ? 0.4 : 0,
        });
      });
      s.text(-3.6, 4.8, 0, 'from the KB', 'd', 1, 13);
      s.text(-0.6, 4.8, 0, 'negated goal', 'o', s.between(2, 2.6), 13);
      s.text(2.2, 0.35, 0, 'contradiction, so KB ⊨ R', 'g', s.between(10.4, 11), 16, { b: 1, al: 'left' });
    },
  });

  add(9, {
    title: 'Quantifier order changes the meaning',
    seconds: 14,
    cam: { pitch: 0.34 },
    steps: [
      [0, 'Four x’s and four y’s. An arrow means x loves y.'],
      [1.4, '∀x ∃y: go through each x and find it some y. Different x’s may pick different y’s.'],
      [6.5, '∃y ∀x: first fix one y. Then every single x has to point at that same y.'],
      [11, 'The right side is stronger. Whenever it is true, the left is true too, but not the other way.'],
    ],
    draw(s) {
      [
        [-3.2, '∀x ∃y Loves(x, y)', [1, 0, 3, 1], 1.4, 'c'],
        [3.2, '∃y ∀x Loves(x, y)', [2, 2, 2, 2], 7.2, 'o'],
      ].forEach(([X, t, e, t0, c], k) => {
        s.text(X, 4.6, 0, t, 'w', 1, 16, { b: 1 });
        for (let i = 0; i < 4; i++) {
          const y = 3.6 - i * 1.1,
            k2 = s.between(t0 + i * 0.95, t0 + 0.8 + i * 0.95);
          s.ball(X - 1.8, y, 0, 0.34, s.t > t0 + i * 0.95 && s.t < t0 + 0.9 + i * 0.95 ? 'o' : 'c', 1, 'x' + '₁₂₃₄'[i], {
            hot: k2 > 0 && k2 < 1 ? 1 : 0.1,
          });
          const h = k && i === 2 ? s.between(6.5, 7) : 0;
          s.ball(X + 1.8, y, 0, 0.34 + h * 0.08, h ? 'o' : 'd', 1, 'y' + '₁₂₃₄'[i], { hot: h });
          if (h) s.target(X + 1.8, y, 0, 0.62);
          s.line([X - 1.8, y, 0], [X + 1.8, 3.6 - e[i] * 1.1, 0], c, 1, { k: k2, gap: 0.45, arr: 1, w: 2.4 });
        }
      });
    },
  });

  add(10, {
    title: 'Two ways to run the same rules',
    seconds: 15,
    cam: { pitch: 0.4, yaw: -0.12 },
    steps: [
      [0, 'Toy rules: fever AND cough gives flu. Flu gives rest.'],
      [1.5, 'Forward chaining starts from the facts and fires every rule it can.'],
      [7, 'Backward chaining starts from the question: should I rest?'],
      [8.8, 'To show rest, show flu. To show flu, show fever and cough. Both are known facts.'],
      [12.5, 'Same rules, same answer. Forward is driven by data, backward by the question.'],
    ],
    draw(s) {
      const P = { fever: [-4.6, 0, -1.3], cough: [-4.6, 0, 1.3], flu: [0, 0, 0], rest: [4.6, 0, 0] },
        f = s.t < 7,
        t = f ? s.t - 1.5 : s.t - 7,
        st = k => (f ? { fever: 0, cough: 0, flu: 2, rest: 4.2 }[k] : { rest: 0, flu: 1.8, fever: 3.6, cough: 4.2 }[k]);
      for (const [a, b] of [
        ['fever', 'flu'],
        ['cough', 'flu'],
        ['flu', 'rest'],
      ]) {
        s.line(
          P[a].map((v, i) => (i === 1 ? 0.35 : v)),
          P[b].map((v, i) => (i === 1 ? 0.35 : v)),
          'c',
          0.5,
          { gap: 1.1, arr: 1 },
        );
        const p = [P[a], P[b]].map(q => [q[0], 1.1, q[2]]);
        if (!f) p.reverse();
        const t0 = f ? (b === 'flu' ? 0.7 : 2.9) : b === 'rest' ? 0.5 : 2.3;
        s.shot(p, (t - t0) / 1.2, f ? 'g' : 'o', 0.15);
      }
      for (const k in P) {
        const on = t >= st(k),
          ok = f ? on : t > 6 ? 1 : 0;
        s.box(...P[k], 1.9, 0.8, 1.1, on ? (f || ok ? 'g' : 'o') : 'c', on ? 1 : 0.5, k, { hot: on ? 0.7 : 0, s: 16 });
        if (!f && on && !ok) s.text(P[k][0], 1.9, P[k][2], 'need this?', 'o', 1, 13);
        if (!f && on && (k === 'fever' || k === 'cough') && t > 5) s.text(P[k][0], 1.9, P[k][2], 'known', 'g', ok ? 1 : s.between(12, 12.4), 13);
      }
      s.text(-2, 0.5, 0, 'AND', 'w', 1, 14, { b: 1 });
      s.text(0, 3.1, -1, f ? 'forward: facts → conclusions' : 'backward: goal → facts', f ? 'g' : 'o', s.t > 1.4 ? 1 : 0, 17, { b: 1 });
    },
  });

  add(11, {
    title: 'Inheritance with an exception',
    seconds: 15,
    cam: { pitch: 0.26 },
    steps: [
      [0, 'Facts hang on the most general class they fit. Links mean “is a”.'],
      [2, 'Can Pingu fly? Start at Pingu and climb.'],
      [4.2, 'Penguin says “cannot fly”. That is the closest answer, so stop.'],
      [7, 'Bird’s “can fly” is never reached. The exception wins because it is closer.'],
      [9.4, 'Does Pingu breathe? Nothing on the way says so until Animal does.'],
    ],
    draw(s) {
      const P = { Animal: [0, 3.9, 0], Bird: [0, 2.6, 0], Penguin: [-2.2, 1.3, 0], Canary: [2.2, 1.3, 0], Pingu: [-2.2, 0, 0] },
        F = { Animal: ['breathes', 1.2, 1], Bird: ['can fly, has wings', 1.2, 1], Penguin: ['cannot fly', -1.2, -1], Canary: ['can sing', 1.2, 1] };
      for (const [a, b] of [
        ['Bird', 'Animal'],
        ['Penguin', 'Bird'],
        ['Canary', 'Bird'],
        ['Pingu', 'Penguin'],
      ]) {
        s.line([P[a][0], P[a][1] + 0.6, 0], P[b], 'c', 0.6, { arr: 1, k: s.between(0.2, 1) });
      }
      const q1 = s.t < 9.4,
        c = q1 ? Math.min(1, s.count(2.2, 1.9)) : Math.min(3, s.count(9.6, 1)),
        way = ['Pingu', 'Penguin', 'Bird', 'Animal'];
      for (const k in P) {
        const w = way.indexOf(k),
          v = w >= 0 && w <= c,
          hit = q1 ? k === 'Penguin' && c === 1 : k === 'Animal' && c === 3;
        s.box(P[k][0], P[k][1], 0, 2, 0.6, 0.7, hit ? 'g' : v ? 'o' : k === 'Pingu' ? 'o' : 'c', 1, k, { s: 15, hot: v ? 0.8 : 0 });
        if (F[k]) {
          const no = q1 && k === 'Bird' && c >= 1;
          s.text(P[k][0] + F[k][1], P[k][1] + 0.3, 0, F[k][0], hit ? 'g' : 'w', no ? 0.3 : 1, 14, { b: hit, al: F[k][2] > 0 ? 'left' : 'right' });
        }
      }
      s.text(-4.9, 4.3, 0, q1 ? (s.t > 2 ? 'Can Pingu fly?' : '') : 'Does Pingu breathe?', 'o', 1, 17, { b: 1, al: 'left' });
      s.text(-4.9, 3.7, 0, q1 ? (c >= 1 && s.t > 4.4 ? 'No' : '') : c === 3 ? 'Yes' : '', 'g', 1, 19, { b: 1, al: 'left' });
    },
  });

  add(12, {
    title: 'One STRIPS action',
    seconds: 14,
    cam: { pitch: 0.34, yaw: -0.14 },
    steps: [
      [0, 'State: A sits on B, and C is clear. The action is Move(A, B, C).'],
      [1.8, 'Check the preconditions. All three facts are true now.'],
      [4.2, 'Do it. The delete list removes facts that stop being true.'],
      [6.8, 'The add list puts in the new facts.'],
      [9.5, 'Everything the action didn’t mention stays the same.'],
    ],
    draw(s) {
      const u = s.between(4.2, 7),
        x = lerp(-3.4, -1.2, s.between(4.9, 6.1)),
        y = 1 + Math.sin(Math.PI * clamp((s.t - 4.2) / 2.6)) * 1.2;
      s.box(-2.3, -0.12, 0, 5, 0.12, 2.2, 'd', 1);
      s.box(-3.4, 0, 0, 1, 1, 1, 'c', 1, 'B', { s: 18 });
      s.box(-1.2, 0, 0, 1, 1, 1, 'c', 1, 'C', { s: 18 });
      s.box(x, y, 0, 1, 1, 1, 'o', 1, 'A', { s: 18, hot: 0.6 });
      const g = s.between(3.6, 4.2) * (1 - s.between(7, 7.6));
      s.line([x, 4.4, 0], [x, y + 1.25, 0], 'w', g, { w: 2 });
      s.line([x - 0.62, y + 1.25, 0], [x + 0.62, y + 1.25, 0], 'w', g, { w: 2.6 });
      for (const q of [-1, 1]) s.line([x + q * 0.62, y + 1.25, 0], [x + q * 0.62, y + 0.6, 0], 'w', g, { w: 2.6 });
      [
        ['On(A,B)', 1, 'del'],
        ['Clear(C)', 1, 'del'],
        ['Clear(A)', 1, ''],
        ['On(A,C)', 0, 'add'],
        ['Clear(B)', 0, 'add'],
        ['OnTable(B)', 2, ''],
        ['OnTable(C)', 2, ''],
      ].forEach(([f, pre, k], i) => {
        const chk = pre === 1 ? s.between(1.8 + i * 0.5, 2.2 + i * 0.5) : 0,
          del = k === 'del' ? s.between(4.6 + i * 0.6, 5.2 + i * 0.6) : 0,
          add = k === 'add' ? s.between(6.8 + (i - 3) * 0.6, 7.4 + (i - 3) * 0.6) : 1,
          c = k === 'add' ? 'g' : del ? 'r' : chk && s.t < 4.4 ? 'o' : 'c';
        s.panel(3.5 + del * 1.4, 3.9 - i * 0.62, 0, 2.8, 0.52, [[f, 'w', 15]], c, add * (1 - del * 0.95), c === 'c' ? 0.1 : 0.3);
        s.text(1.9, 4.16 - i * 0.62, 0, '✓', 'o', chk * (1 - s.between(4.2, 4.6)), 16, { b: 1 });
      });
      s.text(3.5, 4.75, 0, 'facts that are true now', 'd', 1, 13);
    },
  });

  const PP = (() => {
    const r = rng(41),
      a = [...Array(1000).keys()];
    for (let i = 999; i > 0; i--) {
      const j = Math.floor(r() * (i + 1));
      [a[i], a[j]] = [a[j], a[i]];
    }
    const sick = new Set(a.slice(0, 10)),
      pos = new Map();
    a.slice(0, 9).forEach((v, i) => pos.set(v, i));
    a.slice(10, 109).forEach((v, i) => pos.set(v, 9 + i));
    return { sick, pos };
  })();
  add(13, {
    title: 'Bayes’ rule by counting people',
    seconds: 14,
    cam: { pitch: 0.72, yaw: -0.08 },
    steps: [
      [0, '1,000 people. 1% are sick: 10 of them, the bright group.'],
      [2.2, 'Test everyone. It catches 9 of the 10 sick people.'],
      [4, 'It also flags 10% of the 990 healthy people. That is 99 false alarms.'],
      [7, 'Now look only at the people who tested positive.'],
      [10, '9 out of 108 are sick, so P(sick | positive) ≈ 8.3%.'],
    ],
    draw(s) {
      const sw = lerp(-6, 6, s.between(2.2, 5.4)),
        g = s.between(7, 9),
        dim = 1 - 0.93 * s.between(6.6, 7.6);
      for (let i = 0; i < 1000; i++) {
        const x = ((i % 40) - 19.5) * 0.27,
          z = (Math.floor(i / 40) - 12) * 0.21,
          sk = PP.sick.has(i),
          p = PP.pos.get(i),
          hit = p !== undefined && x < sw;
        let X = x,
          Y = 0.1,
          Z = z;
        if (hit) {
          Y = 0.55;
          if (g) {
            X = lerp(x, ((p % 18) - 8.5) * 0.42 + (p < 9 ? -0.25 : p < 18 ? 0.25 : 0), g);
            Z = lerp(z, (Math.floor(p / 18) - 2.5) * 0.5, g);
            Y = 0.55 + g * 0.9;
          }
        }
        s.ball(X, Y, Z, hit ? 0.075 + 0.035 * g : 0.05, sk ? 'o' : hit ? 'c' : 'd', hit || (sk && dim > 0.5) ? 1 : 0.7 * dim);
      }
      if (s.t > 2.2 && s.t < 5.6)
        s.poly(
          [
            [sw, 0, -2.8],
            [sw, 0, 2.8],
            [sw, 1.4, 2.8],
            [sw, 1.4, -2.8],
          ],
          'g',
          0.14,
          0.9,
        );
      const a = s.between(9.6, 10.4);
      s.text(-2.2, 2.5, -1.8, '9 sick', 'o', a, 17, { b: 1 });
      s.text(2, 2.5, -1.8, '99 healthy', 'c', a, 17, { b: 1 });
      s.text(0, 3.4, -1.8, '9 / 108 ≈ 8.3%', 'w', s.between(10.6, 11.3), 22, { b: 1 });
    },
  });

  add(14, {
    title: 'The alarm network and three path rules',
    seconds: 21,
    cam: { pitch: 0.36, yaw: -0.08 },
    steps: [
      [0, 'Arrows point from cause to effect. Each node stores probabilities given its parents only.'],
      [3, 'Five small tables replace the full joint table of 32 entries.'],
      [6, 'Chain A → C → B: information flows, until you observe C. Then it is blocked.'],
      [11, 'Fork A ← C → B: a common cause works the same way. Observing C blocks it.'],
      [16, 'Collider A → C ← B: the opposite. Blocked at first, and observing C opens it.'],
    ],
    draw(s) {
      const f = 1 - s.between(5.4, 6);
      if (f > 0) {
        const P = { B: [-2.4, 3.6, -0.4], E: [2.4, 3.6, -0.4], A: [0, 2, 0.2], J: [-2.4, 0.4, 0.6], M: [2.4, 0.4, 0.6] };
        s.graph(
          P,
          [
            ['B', 'A'],
            ['E', 'A'],
            ['A', 'J'],
            ['A', 'M'],
          ],
          { r: 0.48, al: f, node: k => [k === 'A' ? 'o' : 'c', k === 'A' ? 0.6 : 0.1] },
        );
        for (const [k, l, al, dx, dy] of [
          ['B', 'P(B) = .001', 'center', 0, 0.85],
          ['E', 'P(E) = .002', 'center', 0, 0.85],
          ['A', 'P(A | B, E): 4 numbers', 'left', 0.8, 0],
          ['J', 'P(J | A): .90 or .05', 'center', 0, -0.95],
          ['M', 'P(M | A): .70 or .01', 'center', 0, -0.95],
        ])
          s.text(P[k][0] + dx, P[k][1] + dy, P[k][2], l, 'w', f * s.between(0.8, 1.6), 14, { al });
        if (s.t > 1) s.shot([P.B, P.A, P.J], (s.t % 2.2) / 1.6, 'o');
      }
      if (s.t > 5.8) {
        const i = Math.min(2, Math.floor((s.t - 6) / 5)),
          k = Math.max(0, i),
          u = s.t - 6 - k * 5,
          obs = u > 2.4,
          C = [
            [0, 1.6, 0],
            [0, 3, 0],
            [0, 0.6, 0],
          ][k],
          yy = [1.6, 0.8, 2.6][k],
          A = [-3.6, yy, 0],
          B = [3.6, yy, 0],
          open = k < 2 ? !obs : obs,
          a = s.between(5.9, 6.5) * ease(u / 0.4);
        const E = [
          [
            ['A', 'C'],
            ['C', 'B'],
          ],
          [
            ['C', 'A'],
            ['C', 'B'],
          ],
          [
            ['A', 'C'],
            ['B', 'C'],
          ],
        ][k];
        s.graph({ A, C, B }, E, {
          r: 0.6,
          al: a,
          s: 18,
          node: q => (q === 'C' ? [obs ? 'o' : 'c', obs ? 1 : 0] : ['g', 0.4]),
          edge: () => ['c', 0.7, 2.2],
        });
        if (obs) s.target(...C, 0.95, 'o', a);
        for (let n = 0; n < 4; n++) {
          const v = ((s.t * 0.5 + n / 4) % 1) * (open ? 1 : 0.46);
          const p = s.along([A, C, B], v);
          s.ball(...p, 0.12, open ? 'g' : 'r', a * (open ? 1 : 1 - clamp((v - 0.36) / 0.1)), '', { hot: 1 });
        }
        s.text(0, 4.6, 0, ['Chain', 'Fork', 'Collider'][k] + (obs ? ', C observed' : ', C not observed'), 'w', a, 18, { b: 1 });
        s.text(0, -1.1, 0, open ? 'information flows' : 'blocked', open ? 'g' : 'r', a, 17, { b: 1 });
      }
    },
  });

  add(15, {
    title: 'Choosing the first split',
    seconds: 14,
    cam: { pitch: 0.4 },
    steps: [
      [0, 'Ten examples: 6 positive, 4 negative. Entropy 0.971, quite mixed.'],
      [2, 'Try attribute A. One side comes out pure. Gain 0.420.'],
      [6.5, 'Try attribute B. Both sides are as mixed as before. Gain 0.'],
      [10.5, 'The tree splits on A, because it removes the most uncertainty.'],
    ],
    draw(s) {
      const pos = [1, 1, 1, 1, 1, 1, 0, 0, 0, 0],
        A = [0, 0, 0, 0, 1, 1, 1, 1, 1, 1],
        B = [0, 0, 0, 1, 1, 1, 0, 0, 1, 1],
        b = s.between(6.3, 7.2) * (1 - s.between(10.3, 11.1)),
        u = s.between(2, 3.2),
        c = [0, 0],
        d = [0, 0],
        lab = s.t < 6.4 || s.t > 10.7;
      pos.forEach((p, i) => {
        const ia = c[A[i]]++,
          ib = d[B[i]]++,
          S = (side, n) => [(side ? 2.4 : -2.4) + ((n % 3) - 1) * 0.7, 0.35, 0.2 + Math.floor(n / 3) * 0.75],
          p0 = [((i % 5) - 2) * 0.75, 3.2, i > 4 ? 0.45 : -0.35],
          pa = S(A[i], ia),
          pb = S(B[i], ib),
          q = p0.map((v, j) => lerp(v, lerp(pa[j], pb[j], b), u));
        s.ball(...q, 0.29, p ? 'c' : 'o', s.between(i * 0.08, 0.4 + i * 0.08), p ? '+' : '−', { hot: 0.5, s: 16 });
      });
      for (const x of [-2.4, 2.4]) {
        s.box(x, 0, 0.55, 2.6, 0.08, 2, 'c', 0.5 + 0.5 * u);
        s.line([0, 2.7, 0], [x, 0.6, -0.4], 'c', u * 0.8, { k: u, arr: 1 });
      }
      s.text(0, 4.1, 0, s.t < 2 ? 'H = 0.971' : lab ? 'split on A' : 'split on B', 'w', 1, 18, { b: 1 });
      const k = s.between(3.2, 3.8) * (1 - s.between(6.2, 6.6)) + s.between(10.9, 11.4),
        k2 = s.between(7.2, 7.8) * (1 - s.between(10, 10.4));
      s.text(-2.4, 0.05, 1.8, 'H = 0', 'g', k, 15, { b: 1, dy: 14 });
      s.text(2.4, 0.05, 1.8, 'H = 0.918', 'w', k, 15, { b: 1, dy: 14 });
      s.text(-2.4, 0.05, 1.8, 'H = 0.971', 'w', k2, 15, { b: 1, dy: 14 });
      s.text(2.4, 0.05, 1.8, 'H = 0.971', 'w', k2, 15, { b: 1, dy: 14 });
      s.box(5.2, 0, 0.4, 0.6, 0.42 * 6 * k, 0.6, 'g', k);
      s.text(5.2, 2.52 * k, 0.4, 'gain 0.420', 'g', k, 14, { b: 1, dy: -14 });
      s.text(5.2, 0.1, 0.4, 'gain 0', 'r', k2, 14, { b: 1, dy: -7 });
    },
  });

  add(16, {
    title: 'Naive Bayes multiplies the evidence',
    seconds: 15,
    cam: { pitch: 0.34, yaw: -0.1 },
    steps: [
      [0, 'A message says “free” and “meeting”. Spam or not? The numbers are made up.'],
      [1.2, 'Start each class with its prior: 0.4 and 0.6.'],
      [3.4, 'Multiply by P(free | class). Spam holds up much better.'],
      [6.4, 'Multiply by P(meeting | class). Now spam falls hard.'],
      [9.4, 'Compare 0.020 with 0.024. Normalized: 45% spam, 55% not spam.'],
      [12, 'A word never seen in a class would make its product 0. Laplace smoothing prevents that.'],
    ],
    draw(s) {
      [
        ['spam', [0.4, 0.5, 0.1], -2.6, 'o'],
        ['not spam', [0.6, 0.1, 0.4], 2.6, 'c'],
      ].forEach(([n, f, x, c]) => {
        let v = f[0];
        const k1 = s.between(4, 5.2),
          k2 = s.between(7, 8.2),
          z = s.between(9.4, 10.4),
          p1 = f[0] * f[1],
          p2 = p1 * f[2];
        v = lerp(lerp(f[0], p1, k1), p2, k2);
        const h = lerp(v * 6, (p2 / 0.044) * 4.2, z);
        s.box(x, 0, 0, 1.6, f[0] * 6 * s.between(1.2, 2), 1.2, 'd', 0.35 * (1 - z));
        s.box(x, 0, 0, 1.5, h * s.between(1.2, 2), 1.1, c, 1, '', { hot: 0.6 });
        s.text(x, h, 0, z > 0.5 ? Math.round((p2 / 0.044) * 100) + '%' : v.toFixed(v < 0.1 ? 3 : 2), 'w', s.between(1.6, 2), 19, { b: 1, dy: -9 });
        s.text(x, 0, 0.8, n, 'w', 1, 16, { b: 1, dy: 18 });
        const a1 = s.between(3.4, 3.9) * (1 - s.between(5.6, 6.2)),
          a2 = s.between(6.4, 6.9) * (1 - s.between(8.6, 9.2));
        s.text(x + 1.1, 2.8, 0, '× ' + f[1], 'g', a1, 18, { b: 1, al: 'left' });
        s.text(x + 1.1, 2.8, 0, '× ' + f[2], 'g', a2, 18, { b: 1, al: 'left' });
      });
      const w = s.t < 6.3 ? s.between(3.4, 3.9) : s.between(6.4, 6.9),
        t = s.t < 6.3 ? '“free”' : '“meeting”';
      s.text(0, 4.4, 0, t, 'w', w * (1 - s.between(9, 9.5)), 20, { b: 1 });
    },
  });

  add(17, {
    title: 'What one line can and can’t do',
    seconds: 16,
    cam: { pitch: 0.75, yaw: -0.25 },
    steps: [
      [0, 'A perceptron draws one line and answers 1 on one side of it.'],
      [1.6, 'AND: turn the line until only (1,1) is past it. Solved.'],
      [5, 'XOR: the 1s sit on opposite corners.'],
      [6, 'Whatever line you try, at least one corner is on the wrong side.'],
      [10.5, 'A hidden layer draws two lines. The strip between them holds exactly the 1s.'],
    ],
    draw(s) {
      const xor = s.t > 4.6,
        hid = s.between(10.5, 11.6),
        X = v => (v - 0.5) * 3.4,
        out = (a, b) => (xor ? a ^ b : a & b),
        Q = [
          [0, 0],
          [0, 1],
          [1, 0],
          [1, 1],
        ],
        line = (th, d, c, al) => {
          const n = [Math.cos(th), Math.sin(th)],
            p = [X(0.5) + n[0] * d, -(n[1] * d)],
            L = 3.1;
          s.line([p[0] - n[1] * L, 0.06, p[1] - n[0] * L], [p[0] + n[1] * L, 0.06, p[1] + n[0] * L], c, al, { w: 3.4 });
        };
      s.poly(
        [
          [-3.2, 0, -2.9],
          [3.2, 0, -2.9],
          [3.2, 0, 2.9],
          [-3.2, 0, 2.9],
        ],
        'c',
        0.06,
        0.5,
      );
      let th, d;
      if (!xor) {
        const u = s.between(1.4, 3.8);
        th = lerp(2.2, Math.PI / 4, u);
        d = lerp(-0.4, 1.15, u);
      } else {
        const u = (s.t - 6) * 1.3;
        th = Math.PI / 4 + u * 0.9;
        d = 0.9 * Math.sin(u * 1.7);
      }
      const n = [Math.cos(th), Math.sin(th)];
      let wrong = 0;
      Q.forEach(([a, b]) => {
        const x = X(a),
          z = -X(b),
          side = x * n[0] + -z * n[1] > d ? 1 : 0,
          w = side !== out(a, b) && s.t > 1.4 && !hid;
        if (w) wrong++;
        s.box(x, 0, z, 0.6, out(a, b) ? 1.1 : 0.12, 0.6, out(a, b) ? 'o' : 'c', 1, '', { hot: out(a, b) ? 0.8 : 0 });
        s.text(x, out(a, b) ? 1.25 : 0.2, z, `(${a},${b}) = ${out(a, b)}`, 'w', 1, 14, { b: 1, dy: -7 });
        if (w) s.target(x, 0.3, z, 0.75, 'r', 1);
      });
      if (!hid) line(th, d, wrong ? 'c' : 'g', s.between(0.6, 1.2));
      else {
        const e = 1.2 * hid;
        line(Math.PI / 4, -e, 'g', 1);
        line(Math.PI / 4, e, 'g', 1);
        const q = (a, b) => [(a * e - b * 2.4) * 0.7071, 0.03, -(a * e + b * 2.4) * 0.7071];
        s.poly([q(-1, -1), q(1, -1), q(1, 1), q(-1, 1)], 'g', 0.16 * hid, 0);
      }
      s.text(
        0,
        2.7,
        -2.9,
        (xor ? 'XOR' : 'AND') + (s.t < 1.4 ? '' : hid ? ': solved with two lines' : wrong ? `: ${wrong} wrong` : ': solved'),
        wrong ? 'r' : hid || (!xor && s.t > 1.4) ? 'g' : 'w',
        1,
        19,
        { b: 1 },
      );
    },
  });

  add(18, {
    title: 'Why a risk-averse person turns down a good bet',
    seconds: 14,
    cam: { pitch: 0.24 },
    steps: [
      [0, 'You have 50. A coin flip either wins 100 or loses all 50.'],
      [2.2, 'On average you would end up with 75, which is more than 50.'],
      [4.4, 'But utility is √wealth, and it flattens out. The next dollar is worth less than the last.'],
      [7, 'The bet’s utility is the average of the two ends: halfway along the straight line, 6.12.'],
      [9.8, 'Keeping 50 gives 7.07. That is higher, so refuse the bet.'],
    ],
    draw(s) {
      const A = { x0: -5, x1: 5, h: 4, X: [0, 165], Y: 13.2 },
        p = (w, u) => [s.px(A, w), s.py(A, u), 0],
        r = Math.sqrt;
      s.axis(A, 0, [0, 50, 75, 150], 1, 'wealth');
      s.path(s.plot(A, r), 'c', 1, { k: s.between(3.8, 5.6), w: 2.8 });
      s.text(4.2, 4.2, 0, 'utility √w', 'c', s.between(5, 5.6), 15, { b: 1 });
      const f = s.between(0.6, 1.8);
      for (const w of [0, 150]) {
        const a = s.arc([s.px(A, 50), 0.2, 0], [s.px(A, w), 0.2, 0], 1.4);
        s.path(a, 'o', 1 - s.between(3.8, 4.4), { k: f });
        s.ball(s.px(A, w), 0, 0, 0.14, 'o', s.between(1.6, 2));
      }
      s.ball(s.px(A, 50), 0, 0, 0.18, 'g', 1, '', { hot: 1 });
      s.text(s.px(A, 75), 1, 0, 'average 75', 'o', s.between(2.2, 2.8) * (1 - s.between(4, 4.6)), 15, { b: 1 });
      s.ball(s.px(A, 75), 0, 0, 0.16, 'o', s.between(2.2, 2.8));
      s.line(p(0, 0), p(150, r(150)), 'o', 0.8, { k: s.between(6.6, 7.8), dash: 1, w: 2 });
      const q = s.between(7.6, 8.4);
      s.line(p(75, 0), p(75, r(150) / 2), 'o', 1, { k: q });
      s.ball(...p(75, r(150) / 2), 0.18, 'o', q, '', { hot: 1 });
      s.text(s.px(A, 75) + 0.4, s.py(A, 5.2), 0, 'take the bet: 6.12', 'o', q, 15, { b: 1, al: 'left' });
      const k = s.between(9.4, 10.2);
      s.line(p(50, 0), p(50, r(50)), 'g', 1, { k });
      s.ball(...p(50, r(50)), 0.2, 'g', k, '', { hot: 1 });
      s.target(...p(50, r(50)), 0.45, 'g', s.between(10.2, 10.6));
      s.text(s.px(A, 50) - 0.4, s.py(A, 8.1), 0, 'keep 50: 7.07', 'g', k, 15, { b: 1, al: 'right' });
    },
  });

  add(19, {
    title: 'Value iteration on a two-step chain',
    seconds: 15,
    cam: { pitch: 0.42, yaw: -0.14 },
    steps: [
      [0, 'Every move costs 1. Reaching the end pays 10. γ = 0.9. All values start at 0.'],
      [2, 'Round 1: s1 can see the reward one step away: 10 − 1 = 9. s0 sees only the cost.'],
      [5.5, 'Round 2: s0 now sees s1’s value: −1 + 0.9 × 9 = 7.1.'],
      [9, 'Round 3: nothing changes. The values have converged.'],
      [11.5, 'The policy is to follow the higher value: move right, then right again.'],
    ],
    draw(s) {
      const V = [
          [0, 0],
          [-1, 9],
          [7.1, 9],
          [7.1, 9],
        ],
        k = s.t < 2 ? 0 : s.t < 5.5 ? 1 : s.t < 9 ? 2 : 3,
        u = k ? ease((s.t - [0, 3, 6.5, 9][k]) / 0.9) : 1,
        X = [-4, 0, 4];
      X.forEach((x, i) => {
        s.box(x, 0, 0, 2, 0.15, 2, i === 2 ? 'g' : 'c', 1);
        if (i < 2) {
          const v = lerp(V[Math.max(0, k - 1)][i], V[k][i], u);
          s.box(x, v < 0 ? 0.15 + v * 0.3 : 0.15, 0, 1.1, Math.abs(v) * 0.34, 1.1, v < 0 ? 'r' : 'o', 1, '', { hot: 0.5 });
          s.text(x, 0.3 + Math.max(0, v) * 0.34, 0, (Math.round(v * 10) / 10).toFixed(1).replace('-', '−'), 'w', 1, 19, { b: 1, dy: -6 });
        } else {
          s.box(x, 0.15, 0, 0.9, 3.4, 0.9, 'g', 1, '', { hot: 0.8 });
          s.text(x, 4, 0, 'pays 10', 'g', 1, 16, { b: 1 });
        }
        s.text(x, 0, 1.1, ['s0', 's1', 'end'][i], 'w', 1, 16, { b: 1, dy: 18 });
      });
      [0, 1].forEach(i =>
        s.line([X[i] + 1, 0.2, 0.6], [X[i + 1] - 1, 0.2, 0.6], s.t > 11.5 ? 'g' : 'c', s.t > 11.5 ? 1 : 0.5, { arr: 1, w: s.t > 11.5 ? 4 : 2 }),
      );
      if (k === 1 || k === 2) {
        const a = k === 1 ? 1 : 0,
          t0 = k === 1 ? 2 : 5.5;
        s.shot(s.arc([X[a + 1], 3.4, 0], [X[a], 2.6, 0], 1), (s.t - t0) / 1.1, 'g', 0.18);
      }
      s.text(0, 4.9, 0, k ? 'round ' + k : 'start', 'o', 1, 18, { b: 1 });
      if (s.t > 11.7)
        s.shot(
          [
            [-4, 0.5, 0.6],
            [4, 0.5, 0.6],
          ],
          (s.t - 11.7) / 2.2,
          'g',
          0.18,
        );
    },
  });

  add(20, {
    title: 'Where ethical risk enters',
    seconds: 15,
    cam: { pitch: 0.5, yaw: -0.1 },
    steps: [
      [0, 'Follow a system from data out to society. Each stage has its own question.'],
      [1.2, 'Data: who is missing from it, and did they agree?'],
      [3.6, 'Model: can anyone explain what it does?'],
      [6, 'Decision: who can appeal, and who is liable?'],
      [8.4, 'Society: who gains, and who loses work?'],
      [10.8, 'The outcomes become the next round of data, so an early bias comes back larger.'],
    ],
    draw(s) {
      const X = [-4.8, -1.6, 1.6, 4.8],
        N = ['Data', 'Model', 'Decision', 'Society'],
        Q = [
          ['Who is missing?', 'Did they agree?'],
          ['Can anyone', 'explain it?'],
          ['Who can appeal?', 'Who is liable?'],
          ['Who gains?', 'Who loses work?'],
        ],
        C = ['Fairness, privacy', 'Transparency', 'Accountability', 'Wider impact'],
        i = Math.min(3, s.count(1.2, 2.4)),
        lp = s.t > 10.8;
      X.forEach((x, k) => {
        const on = k === i && !lp;
        s.box(x, 0, -0.4, 2, 0.9, 1.2, on ? 'o' : 'c', 1, N[k], { s: 16, hot: on ? 0.8 : 0 });
        if (k < 3) s.line([x + 1, 0.45, -0.4], [X[k + 1] - 1, 0.45, -0.4], 'c', 0.8, { arr: 1 });
        const a = s.between(1.2 + k * 2.4, 1.8 + k * 2.4);
        s.panel(
          x,
          1.7,
          -0.4,
          2.7,
          1.5,
          [
            [C[k], on ? 'o' : 'g', 13],
            [Q[k][0], 'w', 13],
            [Q[k][1], 'w', 13],
          ],
          on ? 'o' : 'c',
          a * (on || lp ? 1 : 0.6),
        );
      });
      const F = s.arc([4.8, 0.1, 0.5], [-4.8, 0.1, 0.5], 0).map((p, j) => [p[0], 0.1, 0.5 + Math.sin((j / 24) * Math.PI) * 1.9]);
      s.path(F, 'r', s.between(10.8, 11.2), { k: s.between(10.8, 12.2), w: 2.6 });
      if (lp) {
        const u = (s.t - 11) / 1.9;
        if (u > 0) {
          const v = u % 1,
            p = s.along(F, v);
          s.ball(p[0], 0.3, p[2], 0.14 + 0.12 * Math.floor(u), 'r', 1, '', { hot: 1 });
        }
        s.text(0, 0.1, 3, 'outcomes become new data', 'r', s.between(11.4, 12), 15, { b: 1, dy: 18 });
      } else
        s.shot(
          [
            [-4.8, 1.1, -0.4],
            [4.8, 1.1, -0.4],
          ],
          (s.t - 1.2) / 9.6,
          'o',
          0.14,
        );
    },
  });
}
/* CS 161 scenes */
{
  const { add: ADD, lerp, ease, clamp } = engine,
    add = (n, o) => ADD('CS161-T' + String(n).padStart(2, '0'), o),
    INF = Infinity,
    fm = v => (v === INF ? '∞' : String(v));
  const tree = (n, W, dy, top = 4, x0 = 0) => {
    const P = [];
    for (let i = 0; i < n; i++) {
      const d = Math.floor(Math.log2(i + 1)),
        k = i + 1 - 2 ** d;
      P.push([x0 + ((k + 0.5) / 2 ** d - 0.5) * W, top - d * dy, 0]);
    }
    return P;
  };
  // a row of array blocks. o:{w,col(i),lab(i),h(i),al(i),hot(i)}
  const row = (s, a, x0, y, z, w, f) =>
    a.forEach((v, i) => {
      const q = f ? f(v, i) || {} : {};
      s.box(x0 + i * w + (q.dx || 0), y + (q.dy || 0), z + (q.dz || 0), w * 0.88, q.h ?? 0.5, 0.75, q.c || 'c', q.al ?? 1, q.l ?? v, {
        hot: q.hot || 0,
        s: q.s || 16,
      });
    });
  // distance table standing upright. rows of strings, col(r,c)->[colour,fill]
  const table = (s, rows, x, y, z, cw, ch, upto, style, al = 1) =>
    rows.forEach((r, i) => {
      const a = al * clamp(upto - i);
      if (a <= 0) return;
      r.forEach((v, j) => {
        const w = Array.isArray(cw) ? cw[j] : cw,
          X = x + (Array.isArray(cw) ? cw.slice(0, j).reduce((p, q) => p + q, 0) : cw * j) + w / 2,
          st = style?.(i, j) || [];
        s.poly(
          [
            [X - w * 0.47, y - i * ch, z],
            [X + w * 0.47, y - i * ch, z],
            [X + w * 0.47, y - i * ch + ch * 0.88, z],
            [X - w * 0.47, y - i * ch + ch * 0.88, z],
          ],
          st[0] || 'c',
          (st[0] ? 0.32 : 0.06) * a,
          0.35 * a,
        );
        s.text(X, y - i * ch + ch * 0.44, z, v, st[1] || 'w', a, st[2] || 14, { b: i === 0 || !!st[0], dy: 5 });
      });
    });

  add(1, {
    title: 'Growth rates pull apart fast',
    seconds: 14,
    cam: { pitch: 0.42, yaw: -0.35 },
    steps: [
      [0, 'Five running times start together at n = 1.'],
      [1.5, 'Raise n. For small n they are hard to tell apart.'],
      [5.3, 'By n = 7, 2ⁿ has already left the chart.'],
      [7, 'n² leaves at n = 10, where n log n is only about 33.'],
      [11.5, 'Constants shift a curve, but they never change which one wins in the end.'],
    ],
    draw(s) {
      const F = [
          ['2ⁿ', n => 2 ** n, 'r'],
          ['n²', n => n * n, 'o'],
          ['n log n', n => n * Math.log2(n), 'g'],
          ['n', n => n, 'c'],
          ['log n', n => Math.log2(n), 'd'],
        ],
        N = 1 + 19 * ease(clamp((s.t - 1.5) / 10)),
        X = n => -5 + (n - 1) * 0.5;
      F.forEach(([l, f, c], i) => {
        const z = -2.2 + i * 1.1,
          P = [];
        let e = 1;
        for (let n = 1; n <= N + 0.001; n += 0.25) {
          const v = f(n);
          if (v > 105) break;
          P.push([X(n), v * 0.043, z]);
          e = n;
        }
        const out = f(N) > 105 && N > 5;
        s.line([X(1), 0, z], [X(20), 0, z], 'd', 0.35, { w: 1 });
        if (P.length > 1) {
          s.area(P, c, 0.2);
          s.path(P, c, 1, { w: 2.8 });
        }
        const q = P[P.length - 1];
        s.ball(...q, 0.12, c, 1, '', { hot: 1 });
        s.text(
          q[0] + (out && !i ? -0.25 : 0.25),
          q[1] + 0.25,
          z,
          l + (out ? (i ? ', off the chart' : '') : ' = ' + Math.round(f(Math.floor(N)))),
          c,
          1,
          15,
          { b: 1, al: out && !i ? 'right' : 'left' },
        );
      });
      s.text(0, 0, 3, 'n = ' + Math.floor(N), 'w', 1, 18, { b: 1, dy: 16 });
    },
  });

  add(2, {
    title: 'Why 1 + 2 + … + n = n(n+1)/2',
    seconds: 12,
    cam: { pitch: 0.6, yaw: -0.25 },
    steps: [
      [0, 'Stack rows of 1, 2, 3, 4, 5 and 6 blocks. How many is that?'],
      [3, 'Make a second copy and turn it around.'],
      [5.5, 'The two staircases lock into a rectangle: n rows, n + 1 columns.'],
      [8.5, 'The rectangle has 6 × 7 = 42 blocks. Half of it is the sum: 21.'],
    ],
    draw(s) {
      const u = s.between(3.4, 5.8),
        w = 0.82;
      let k = 0;
      for (let r = 0; r < 6; r++)
        for (let c = 0; c <= r; c++) {
          const a = s.between(0.2 + k * 0.1, 0.6 + k * 0.1);
          k++;
          s.box((c - 3) * w, (1 - a) * 2, (r - 2.5) * w, 0.74, 0.5, 0.74, 'c', a, '', { hot: 0.3 });
          const X = lerp((c - 3) * w + 0, (6 - c) * w - 3 * w, u),
            Z = lerp((r - 2.5) * w, (5 - r - 2.5) * w, u);
          s.box(X, u < 1 ? Math.sin(u * Math.PI) * 2.6 + (1 - u) * 1.2 : 0, Z, 0.74, 0.5, 0.74, 'o', s.between(3, 3.5), '', { hot: 0.3 });
        }
      const a = s.between(6, 6.8);
      s.text(0, 0, 3, 'n + 1 = 7', 'w', a, 17, { b: 1, dy: 16 });
      s.text(-3.4, 0, 0, 'n = 6', 'w', a, 17, { b: 1, al: 'right' });
      s.text(3.6, 1.2, 0, '6 × 7 / 2 = 21', 'g', s.between(8.5, 9.2), 20, { b: 1, al: 'left' });
    },
  });

  add(3, {
    title: 'Three double loops, three costs',
    seconds: 14,
    cam: { pitch: 0.75, yaw: -0.12 },
    steps: [
      [0, 'Each block is one run of the inner statement. n = 12. Watch i go from 1 to 12.'],
      [3.5, 'j = 1 to n fills the whole square: 144 runs, Θ(n²).'],
      [6, 'j = 1 to i fills half of it: 78 runs. Still Θ(n²).'],
      [8.5, 'j jumps by i: 41 runs. The rows thin out as n/1, n/2, n/3 …, so Θ(n log n).'],
      [11.5, 'Count the blocks, not the loops.'],
    ],
    draw(s) {
      [
        ['j = 1 to n', (i, j) => 1, 'Θ(n²)'],
        ['j = 1 to i', (i, j) => j <= i, 'Θ(n²)'],
        ['j = 1 to n, step i', (i, j) => (j - 1) % i === 0, 'Θ(n log n)'],
      ].forEach(([t, f, o], k) => {
        const X = (k - 1) * 4.3,
          I = clamp(((s.t - 0.8) / 2.6) * 12, 0, 12);
        let n = 0;
        for (let i = 1; i <= 12; i++)
          for (let j = 1; j <= 12; j++) {
            const on = f(i, j) && I >= i - 1 + j / 12;
            if (f(i, j) && on) n++;
            const x = X + (j - 6.5) * 0.29,
              z = (i - 6.5) * 0.36,
              foc = s.t > 3.5 + k * 2.5 && s.t < 6 + k * 2.5;
            if (on) s.box(x, 0, z, 0.22, Math.ceil(I) === i && I < 12 ? 0.5 : 0.18, 0.27, Math.ceil(I) === i && I < 12 ? 'o' : foc ? 'g' : 'c', 1);
            else s.ball(x, 0, z, 0.025, 'd', 0.5);
          }
        s.text(X, 0, -2.9, t, 'w', 1, 15, { b: 1 });
        s.text(X, 0, 2.6, n + ' runs', 'o', 1, 17, { b: 1, dy: 14 });
        s.text(X, 0, 3.3, o, 'g', s.between(3.5 + k * 2.5, 4 + k * 2.5), 16, { b: 1, dy: 16 });
      });
    },
  });

  add(4, {
    title: 'Counting nodes in a full tree',
    seconds: 12,
    cam: { pitch: 0.3, yaw: -0.12 },
    steps: [
      [0, 'Start with one root.'],
      [1.4, 'Each level holds twice as many nodes as the one above.'],
      [6, 'Totals go 1, 3, 7, 15: always one less than a power of 2.'],
      [8.5, 'The bottom level alone has 8 leaves, one more than the 7 nodes above it.'],
    ],
    draw(s) {
      const P = tree(15, 9.6, 1.3, 4, -1);
      for (let i = 0; i < 15; i++) {
        const d = Math.floor(Math.log2(i + 1)),
          a = s.between(0.3 + d * 1.4, 1.1 + d * 1.4),
          p = P[(i - 1) >> 1],
          q = i ? p.map((v, j) => lerp(v, P[i][j], a)) : P[0];
        if (i) s.line(p, q, 'c', 0.6 * a);
        s.ball(...q, 0.32, s.t > 8.5 && d === 3 ? 'g' : 'c', i ? (a > 0 ? 1 : 0) : a, '', { hot: s.t > 8.5 && d === 3 ? 0.8 : 0.3 });
      }
      for (let d = 0; d < 4; d++) {
        const a = s.between(1 + d * 1.4, 1.5 + d * 1.4);
        s.text(4.4, 4 - d * 1.3, 0, 2 ** d + (d ? ' nodes' : ' node'), 'w', a, 15, { b: 1, al: 'left' });
        s.text(6.4, 4 - d * 1.3, 0, 'total ' + (2 ** (d + 1) - 1), 'o', s.between(6 + d * 0.3, 6.4 + d * 0.3), 15, { b: 1, al: 'left' });
      }
      s.text(-1, -0.8, 0, 'height 3 = ⌊log₂ 15⌋', 'g', s.between(9.5, 10), 16, { b: 1 });
    },
  });

  const BA = [2, 3, 5, 7, 11, 13, 17, 19, 23, 29, 31, 37, 41, 43, 47],
    BS = (() => {
      let l = 0,
        h = 14,
        o = [];
      for (;;) {
        const m = (l + h) >> 1;
        o.push([l, m, h]);
        if (BA[m] === 23) return o;
        BA[m] < 23 ? (l = m + 1) : (h = m - 1);
      }
    })();
  add(5, {
    title: 'Binary search for 23',
    seconds: 14,
    cam: { pitch: 0.45 },
    steps: [
      [0, 'Fifteen sorted values. Somewhere in there might be 23.'],
      [1.5, 'Check the middle: 19 is too small, so everything left of it is out.'],
      [4.3, 'Check the new middle: 37 is too big. Drop the right side.'],
      [7.1, '29 is too big as well.'],
      [9.9, 'One left, and it is 23. Four checks is the most that 15 elements can ever need.'],
    ],
    draw(s) {
      const k = clamp(s.count(1.5, 2.8), -1, 3),
        u = k >= 0 ? s.between(1.5 + k * 2.8 + 1.3, 1.5 + k * 2.8 + 2) : 0,
        [l, m, h] = BS[Math.max(0, k)],
        nx = BS[Math.min(3, k + 1)];
      BA.forEach((v, i) => {
        const x = (i - 7) * 0.86,
          inn = i >= l && i <= h,
          sti = i >= nx[0] && i <= nx[2],
          f = !inn ? 1 : k >= 0 && k < 3 && !sti ? u : 0,
          mid = k >= 0 && i === m,
          ok = mid && v === 23;
        s.box(
          x,
          -f * 1.3,
          0,
          0.76,
          0.7 + (mid ? 0.5 : 0),
          0.9,
          ok ? 'g' : mid ? 'o' : f > 0.5 ? 'd' : 'c',
          s.between(i * 0.05, 0.4 + i * 0.05) * (1 - f * 0.72),
          v,
          { hot: mid ? 1 : 0, s: 16 },
        );
        if (ok) s.target(x, 0.6, 0, 0.9, 'g', s.between(10.3, 10.8));
      });
      if (k >= 0 && k < 4) {
        const X = i => (i - 7) * 0.86;
        [
          [l, 'lo'],
          [h, 'hi'],
          [m, 'mid'],
        ].forEach(([i, t], j) => {
          const same = l === h;
          if (same && j) return;
          s.text(X(i), same ? 2.6 : j === 2 ? 2.2 : 1.35, 0, same ? 'lo = mid = hi' : t, j === 2 ? 'o' : 'w', 1, 16, { b: 1 });
        });
        s.poly(
          [
            [X(l) - 0.45, -0.05, 0.7],
            [X(h) + 0.45, -0.05, 0.7],
            [X(h) + 0.45, -0.05, -0.7],
            [X(l) - 0.45, -0.05, -0.7],
          ],
          'o',
          0.1,
          0.7,
        );
        s.line([X(m), 4.3, 0], [X(m), 2.6, 0], 'o', 1 - u, { arr: 1, w: 2.4 });
        s.text(X(m) + 0.3, 3.6, 0, k === 3 ? '23 = 23' : `${BA[m]} ${BA[m] < 23 ? '<' : '>'} 23`, k === 3 ? 'g' : 'o', 1, 18, { b: 1, al: 'left' });
      }
    },
  });

  const IS = (() => {
    const a = [3, 1, 4, 2],
      S = [[...a]],
      inf = [];
    for (let i = 1; i < 4; i++) {
      let j = i;
      while (j && a[j - 1] > a[j]) {
        [a[j - 1], a[j]] = [a[j], a[j - 1]];
        j--;
        S.push([...a]);
        inf.push(i);
      }
    }
    return { S, inf };
  })();
  add(6, {
    title: 'Insertion sort on 3, 1, 4, 2',
    seconds: 14,
    cam: { pitch: 0.36, yaw: -0.12 },
    steps: [
      [0, 'Height is value. The first bar on its own counts as sorted.'],
      [1.5, 'Insert 1: it slides left past 3. One swap.'],
      [4, 'Insert 4: it is already in place. No swaps.'],
      [6.3, 'Insert 2: it slides past 4, then past 3. Two swaps.'],
      [10.5, 'Three swaps in all, one for each inversion: (3,1), (3,2) and (4,2).'],
    ],
    draw(s) {
      const T = [2.1, 7, 8.6],
        p = s.perm(IS.S, T, 1),
        sw = T.filter(t => s.t > t + 0.5).length,
        ac = s.t < 1.5 ? 0 : s.t < 4 ? 1 : s.t < 6.3 ? 4 : s.t < 10.5 ? 2 : 0,
        done = s.t < 2 ? 1 : s.t < 4.5 ? 2 : s.t < 6.5 ? 3 : 4;
      [1, 2, 3, 4].forEach(v => {
        const q = p(v),
          x = (q.x - 1.5) * 2,
          A = v === ac;
        s.box(
          x,
          A ? q.lift * 0.7 + (A && ac ? 0.15 : 0) : 0,
          A && ac ? q.lift * 1.2 : 0,
          1.5,
          v * 0.8,
          1.2,
          A && ac ? 'o' : q.b < done ? 'g' : 'c',
          1,
          v,
          { hot: A && ac ? 0.8 : 0.2, s: 20 },
        );
      });
      s.poly(
        [
          [-4, 0, 1.1],
          [-4 + done * 2, 0, 1.1],
          [-4 + done * 2, 0, -1.1],
          [-4, 0, -1.1],
        ],
        'g',
        0.12,
        0.8,
      );
      s.text(-4 + done, 0, 1.4, 'sorted', 'g', 1, 15, { b: 1, dy: 14 });
      s.text(5, 3, 0, 'swaps: ' + sw, 'o', 1, 20, { b: 1, al: 'left' });
    },
  });

  add(7, {
    title: 'Merge sort: split down, merge up',
    seconds: 16,
    cam: { pitch: 0.42 },
    steps: [
      [0, 'Split in half again and again until every piece is a single value.'],
      [4.5, 'A single value is sorted already. Splitting compared nothing.'],
      [5.6, 'Merge pairs: compare the two fronts and take the smaller one.'],
      [8.4, 'Merge fours, then eights. Each level touches all n values.'],
      [13.5, 'log₂ n levels with n work each: Θ(n log n).'],
    ],
    draw(s) {
      const A = [9, 3, 4, 220, 1, 3.01, 10, 5],
        n = 8,
        seg = (k, i) => {
          const g = Math.floor(i / k);
          return (i - 3.5) * 1.05 + (g - (n / k - 1) / 2) * (k === 1 ? 0.32 : k === 2 ? 0.55 : 0.9);
        },
        so = k => {
          const o = [];
          for (let i = 0; i < 8; i += k) o.push(...A.slice(i, i + k).sort((a, b) => a - b));
          return o;
        },
        R = [
          [A, 8],
          [A, 4],
          [A, 2],
          [A, 1],
          [so(2), 2],
          [so(4), 4],
          [so(8), 8],
        ],
        T = [1, 2.2, 3.4, 5.6, 8.4, 11];
      A.forEach((v, i) => {
        let c = 0,
          u = 1;
        for (let q = 0; q < 6; q++)
          if (s.t > T[q]) {
            c = q + 1;
            const pos = R[q + 1][0].indexOf(v),
              k = R[q + 1][1],
              dl = q > 2 ? (pos % k) * (q === 3 ? 0.5 : q === 4 ? 0.35 : 0.2) : 0;
            u = ease((s.t - T[q] - dl) / 0.8);
          }
        const a = R[Math.max(0, c - 1)],
          b = R[c],
          i0 = a[0].indexOf(v),
          i1 = b[0].indexOf(v),
          x = lerp(seg(a[1], i0), seg(b[1], i1), u),
          Y = c => [4, 3.2, 2.4, 1.6, 2.4, 3.2, 4][c] - 1.6,
          y = lerp(Y(Math.max(0, c - 1)), Y(c), u),
          mg = c > 3 && u > 0 && u < 1;
        s.box(x, y, mg ? Math.sin(u * 3.14) * 1.1 : 0, 0.92, 0.75, 0.9, mg ? 'o' : c > 3 ? 'g' : 'c', 1, Math.floor(v), {
          hot: mg ? 1 : c === 6 ? 0.6 : 0.2,
          s: 17,
        });
      });
      s.text(
        0,
        3.9,
        0,
        s.t < 1 ? 'input' : s.t < 5.6 ? 'split' : s.t < 8.4 ? 'merge pairs' : s.t < 11 ? 'merge fours' : s.t < 13.2 ? 'merge eights' : 'sorted',
        'w',
        1,
        18,
        { b: 1 },
      );
    },
  });

  const PT = (() => {
    const a = [7, 2, 9, 4, 1, 8, 5],
      S = [[...a]],
      I = [0];
    let i = 0;
    for (let j = 0; j < 6; j++) {
      if (a[j] <= 5) {
        [a[i], a[j]] = [a[j], a[i]];
        i++;
      }
      S.push([...a]);
      I.push(i);
    }
    [a[i], a[6]] = [a[6], a[i]];
    S.push([...a]);
    I.push(i);
    return { S, I };
  })();
  add(8, {
    title: 'One partition pass',
    seconds: 14,
    cam: { pitch: 0.42 },
    steps: [
      [0, 'The last element, 5, is the pivot. The scanner reads from left to right.'],
      [1.5, 'If a value is at most 5, swap it into the left part. Otherwise leave it.'],
      [10.2, 'Last move: drop the pivot between the two parts. It is now in its final place.'],
      [12, 'This is the Lomuto version. If the lecture slides use another scheme, follow the slides.'],
    ],
    draw(s) {
      const T = [...Array(6)].map((_, j) => 1.5 + j * 1.4 + 0.5).concat(10.3),
        p = s.perm(PT.S, T, 0.8),
        j = Math.min(6, s.count(1.5, 1.4)),
        c = T.filter(t => s.t > t + 0.4).length,
        fin = s.t > 10.7;
      PT.S[0].forEach(v => {
        const q = p(v),
          i = q.b,
          piv = v === 5,
          col = piv ? 'o' : i < PT.I[c] ? 'g' : fin || i <= c - 1 ? 'r' : 'c';
        s.box(
          (q.x - 3) * 1.35,
          q.lift * 0.35,
          q.lift * (q.b < PT.S[Math.max(0, q.i - 1)].indexOf(v) ? 1.25 : -1.25), // one passes in front, the other behind
          1.15,
          0.25 + v * 0.3,
          1,
          col,
          1,
          v,
          { hot: piv ? 0.8 : 0.25, s: 19 },
        );
      });
      if (j >= 0 && j < 6) {
        const x = (j - 3) * 1.35;
        s.line([x, 4.2, 0], [x, 3.3, 0], 'w', 1, { arr: 1, w: 2.4 });
        const v = PT.S[j][j];
        s.text(x, 4.4, 0, `${v} ${v <= 5 ? '≤ 5: move it left' : '> 5: leave it'}`, v <= 5 ? 'g' : 'r', 1, 16, { b: 1 });
      }
      s.text(-2.1, 0, 1.1, '≤ 5', 'g', s.between(11, 11.6), 17, { b: 1, dy: 16 });
      s.text(2.1, 0, 1.1, '> 5', 'r', s.between(11, 11.6), 17, { b: 1, dy: 16 });
      if (fin) s.target((PT.I[7] - 3) * 1.35, 0.8, 0, 1.2, 'o', s.between(11, 11.5));
    },
  });

  add(9, {
    title: 'Inversions are crossings',
    seconds: 12,
    cam: { pitch: 0.3, yaw: -0.1 },
    steps: [
      [0, 'Send each value from its place in the array to its sorted place.'],
      [3.8, 'Two paths cross exactly when a bigger value sits before a smaller one.'],
      [4.2, 'Three crossings: (2,1), (4,1) and (4,3).'],
      [8.5, 'Merge sort counts them while it merges, without checking every pair: Θ(n log n).'],
    ],
    draw(s) {
      const A = [2, 4, 1, 3, 5],
        X = i => (i - 2) * 2.1,
        hot = v => v === 1 || v === 4;
      A.forEach((v, i) => {
        const k = s.between(0.6 + i * 0.5, 1.8 + i * 0.5),
          a = [X(i), 4, 0],
          b = [X(v - 1), 0, 0];
        s.line(a, b, hot(v) ? 'o' : 'c', 0.8, { k, gap: 0.4, w: 2.4 });
        s.ball(...a, 0.36, 'c', 1, v, { s: 17, hot: 0.2 });
        s.ball(...b, 0.36, k >= 1 ? 'g' : 'd', 1, v, { s: 17, hot: k >= 1 ? 0.5 : 0 });
        if (k > 0 && k < 1) s.ball(...a.map((q, j) => lerp(q, b[j], k)), 0.2, 'o', 1, '', { hot: 1 });
      });
      let n = 0;
      [
        [2, 1],
        [4, 1],
        [4, 3],
      ].forEach(([p, q], j) => {
        const x0 = X(A.indexOf(p)),
          x1 = X(p - 1),
          y0 = X(A.indexOf(q)),
          y1 = X(q - 1),
          u = (y0 - x0) / (x1 - x0 - (y1 - y0)),
          a = s.between(4.2 + j * 1.2, 4.7 + j * 1.2),
          x = lerp(x0, x1, u),
          y = 4 - 4 * u;
        if (a > 0.5) n++;
        s.target(x, y, 0, 0.38, 'r', a);
        s.ball(x, y, 0.05, 0.1, 'r', a, '', { hot: 1 });
        s.text(x + (j === 0 ? -0.55 : 0.55), y + 0.05, 0, `(${p},${q})`, 'w', a, 14, { b: 1, al: j === 0 ? 'right' : 'left' });
      });
      s.text(5.2, 2, 0, n + (n === 1 ? ' inversion' : ' inversions'), 'r', s.between(4, 4.4), 17, { b: 1, al: 'left' });
    },
  });

  const HP = (() => {
    const a = [],
      S = [[]],
      ev = [];
    for (const v of [4, 9, 2, 7, 10, 5]) {
      a.push(v);
      let i = a.length - 1;
      S.push([...a]);
      ev.push(['add', v]);
      while (i && a[(i - 1) >> 1] < a[i]) {
        [a[i], a[(i - 1) >> 1]] = [a[(i - 1) >> 1], a[i]];
        i = (i - 1) >> 1;
        S.push([...a]);
        ev.push(['swap', v]);
      }
    }
    return { S, ev };
  })();
  add(10, {
    title: 'A heap is a tree stored in an array',
    seconds: 17,
    cam: { pitch: 0.32, yaw: -0.1 },
    steps: [
      [0, 'Insert 4, 9, 2, 7, 10, 5 into an empty max-heap.'],
      [1, 'Each new value goes in the next free slot, then swaps up while it beats its parent.'],
      [8.5, '10 swaps past 4 and then past 9, straight to the top.'],
      [12.5, 'The array below is the same heap. The children of index i sit at 2i and 2i + 1.'],
    ],
    draw(s) {
      const P = tree(6, 8, 1.35, 4.6),
        dt = 1,
        t0 = 1,
        c = clamp(s.count(t0, dt) + 1, 0, HP.S.length - 1),
        S = HP.S[c],
        Q = HP.S[Math.max(0, c - 1)],
        u = c ? ease((s.t - t0 - (c - 1) * dt) / 0.65) : 1,
        cur = c ? HP.ev[c - 1][1] : 0,
        idle = s.t > 12;
      for (let i = 1; i < 6; i++) s.line(P[i], P[(i - 1) >> 1], 'c', i < S.length ? 0.6 : 0.15, { gap: 0.42 });
      for (let i = 0; i < 6; i++) {
        s.text(P[i][0] + 0.62, P[i][1] + 0.4, 0, i + 1, 'd', 1, 13);
        s.box((i - 2.5) * 1.3, 0, 1.4, 1.2, 0.12, 0.9, 'd', 0.6);
        s.text((i - 2.5) * 1.3, 0, 2.1, i + 1, 'd', 1, 13, { dy: 12 });
      }
      S.forEach((v, i) => {
        const j = Q.indexOf(v),
          p = j < 0 ? [P[i][0], P[i][1] + 1.5 * (1 - u), 0] : P[j].map((q, k) => lerp(q, P[i][k], u)),
          h = !idle && v === cur;
        s.ball(...p, 0.42, h ? 'o' : i === 0 && idle ? 'g' : 'c', 1, v, { hot: h ? 1 : 0.3, s: 18 });
        s.box((lerp(j < 0 ? i : j, i, u) - 2.5) * 1.3, 0.12 + (h ? Math.sin(u * 3.14) * 0.4 : 0), 1.4, 1.12, 0.5, 0.8, h ? 'o' : 'c', 1, v, {
          hot: h ? 0.8 : 0.2,
          s: 16,
        });
      });
      if (idle) {
        const i = Math.floor((s.t - 12.5) / 2) % 2;
        if (s.t > 12.5)
          [2 * i + 1, 2 * i + 2].forEach(j => {
            if (j < 6) {
              s.line(P[i], P[j], 'g', 1, { gap: 0.45, w: 3.6 });
              s.path(s.arc([(i - 2.5) * 1.3, 0.6, 1.4], [(j - 2.5) * 1.3, 0.6, 1.4], 0.7), 'g', 1, { w: 2.6 });
            }
          });
      }
    },
  });

  const BH = (() => {
    const a = [3, 1, 6, 5, 2, 4, 9, 8],
      S = [[...a]],
      ev = [];
    for (let i = 3; i >= 0; i--) {
      let k = i;
      ev.push([i, -1]);
      S.push([...a]);
      for (;;) {
        let c = 2 * k + 1;
        if (c > 7) break;
        if (c < 7 && a[c + 1] > a[c]) c++;
        if (a[c] <= a[k]) break;
        [a[c], a[k]] = [a[k], a[c]];
        ev.push([i, c]);
        S.push([...a]);
        k = c;
      }
    }
    return { S, ev };
  })();
  add(11, {
    title: 'Bottom-up build-heap',
    seconds: 13,
    cam: { pitch: 0.3, yaw: -0.1 },
    steps: [
      [0, 'Start with any array. The leaves are already tiny heaps.'],
      [1, 'Sift down each internal node, starting from the last one.'],
      [8.5, 'The root may fall all the way, but there is only one root.'],
      [10.8, 'Half the nodes never move and a quarter move at most once. The total is Θ(n), not n log n.'],
    ],
    draw(s) {
      const P = tree(8, 9.4, 1.35, 4.4),
        n = BH.S.length - 1,
        dt = 9 / n,
        c = clamp(s.count(1, dt) + 1, 0, n),
        S = BH.S[c],
        Q = BH.S[Math.max(0, c - 1)],
        u = c ? ease((s.t - 1 - (c - 1) * dt) / (dt * 0.7)) : 1,
        ev = c ? BH.ev[c - 1] : [9, -1],
        fin = s.t > 10.4;
      for (let i = 1; i < 8; i++) s.line(P[i], P[(i - 1) >> 1], 'c', 0.6, { gap: 0.45 });
      S.forEach((v, i) => {
        const j = Q.indexOf(v),
          p = P[j].map((q, k) => lerp(q, P[i][k], u)),
          at = ev[1] < 0 ? ev[0] : ev[1],
          h = !fin && c && i === at,
          d = i >= 4 || i >= ev[0] || fin;
        s.ball(p[0], p[1], p[2] + (j !== i ? Math.sin(u * 3.14) * (h ? 0.8 : -0.8) : 0), 0.46, h ? 'o' : d ? 'g' : 'c', 1, v, {
          hot: h ? 1 : d ? 0.3 : 0,
          s: 18,
        });
      });
      if (!fin && c) s.target(...P[ev[0]], 0.75, 'o');
      s.text(5.2, 4.2, 0, fin ? 'max-heap' : c ? 'sift down node ' + (ev[0] + 1) : '', 'o', 1, 17, { b: 1, al: 'left' });
    },
  });

  add(12, {
    title: 'Sorting three items as a decision tree',
    seconds: 15,
    cam: { pitch: 0.26 },
    steps: [
      [0, 'Every comparison sort is a tree of yes/no questions. Each order of a, b, c needs its own leaf.'],
      [2.6, 'One run on a = 2, b = 9, c = 5 follows one path down.'],
      [8, 'Six orders need six leaves, and a tree of height h has at most 2ʰ leaves.'],
      [11, 'So some path is at least ⌈log₂ 6⌉ = 3 long. In general that is Ω(n log n).'],
    ],
    draw(s) {
      const N = {
          r: ['a < b ?', 0, 4.2],
          y: ['b < c ?', -3, 2.8],
          n: ['a < c ?', 3, 2.8],
          yn: ['a < c ?', -1.8, 1.4],
          nn: ['b < c ?', 1.8, 1.4],
          yy: ['a b c', -4.9, 1.4],
          ny: ['b a c', 4.9, 1.4],
          l1: ['a c b', -2.9, 0],
          l2: ['c a b', -0.95, 0],
          l3: ['b c a', 0.95, 0],
          l4: ['c b a', 2.9, 0],
        },
        E = [
          ['r', 'y', 'yes'],
          ['r', 'n', 'no'],
          ['y', 'yy', 'yes'],
          ['y', 'yn', 'no'],
          ['n', 'ny', 'yes'],
          ['n', 'nn', 'no'],
          ['yn', 'l1', 'yes'],
          ['yn', 'l2', 'no'],
          ['nn', 'l3', 'yes'],
          ['nn', 'l4', 'no'],
        ],
        way = ['r', 'y', 'yn', 'l1'],
        st = s.count(2.6, 1.6);
      E.forEach(([a, b, l], i) => {
        const h = way.indexOf(b) > 0 && way.indexOf(b) <= st;
        s.line([N[a][1], N[a][2], 0], [N[b][1], N[b][2] + 0.5, 0], h ? 'o' : 'c', h ? 1 : 0.5, {
          k: s.between(0.2 + i * 0.15, 0.8 + i * 0.15),
          w: h ? 4 : 1.8,
        });
        const L = N[b][1] < N[a][1];
        s.text((N[a][1] + N[b][1]) / 2 + (L ? -0.35 : 0.35), (N[a][2] + N[b][2]) / 2 + 0.3, 0, l, h ? 'o' : 'd', s.between(1, 1.6), 13);
      });
      for (const k in N) {
        const [l, x, y] = N[k],
          leaf = !l.includes('?'),
          i = way.indexOf(k),
          h = i >= 0 && i <= st;
        s.box(x, y, 0, 1.65, 0.6, 0.35, h ? 'o' : leaf ? 'g' : 'c', s.between(0.2, 1), l, { hot: h ? 0.8 : leaf && s.t > 8 ? 0.6 : 0, s: 15 });
      }
      s.text(-5.6, 4.4, 0, st >= 0 ? 'a = 2, b = 9, c = 5' : '', 'w', 1, 16, { b: 1, al: 'left' });
      s.text(0, -1, 0, '6 leaves, height 3', 'g', s.between(8, 8.6), 17, { b: 1 });
    },
  });

  add(13, {
    title: 'LSD radix sort, one digit at a time',
    seconds: 16,
    cam: { pitch: 0.4, yaw: -0.1 },
    steps: [
      [0, 'Seven 3-digit numbers. No two of them are ever compared.'],
      [1.5, 'Sort by the ones digit only.'],
      [5.5, 'Sort by the tens digit. Ties keep the order they already had.'],
      [9.5, 'Sort by the hundreds digit, and everything is in order.'],
      [13, 'Each pass must be stable, or it would scramble the work of the pass before.'],
    ],
    draw(s) {
      const A = [329, 457, 657, 839, 436, 720, 355],
        S = [A];
      for (let k = 0; k < 3; k++) S.push([...S[k]].sort((a, b) => (Math.floor(a / 10 ** k) % 10) - (Math.floor(b / 10 ** k) % 10)));
      const T = [1.5, 5.5, 9.5],
        c = T.filter(t => s.t >= t).length,
        Q = S[Math.max(0, c - 1)],
        R = S[c];
      A.forEach(v => {
        const i = Q.indexOf(v),
          j = R.indexOf(v),
          t = c ? s.t - T[c - 1] : 9,
          d = c ? Math.floor(v / 10 ** (c - 1)) % 10 : 0,
          up = ease(t / 0.9),
          dn = ease((t - 1.6 - j * 0.12) / 0.9),
          x = c ? lerp(lerp((i - 3) * 1.6, (d - 4.5) * 1.1, up), (j - 3) * 1.6, dn) : (i - 3) * 1.6,
          same = Q.filter(q => Math.floor(q / 10 ** (c - 1)) % 10 === d).indexOf(v),
          y = c ? lerp(lerp(0, 1.8 + same * 0.62, up), 0, dn) : 0,
          D = String(v);
        s.box(x, y, 0, 1.4, 0.55, 0.8, s.t > 12 ? 'g' : up > 0 && dn < 1 ? 'o' : 'c', 1, '', { hot: 0.3 });
        for (let q = 0; q < 3; q++)
          s.text(x + (q - 1) * 0.36, y + 0.27, 0.4, D[q], c && q === 3 - c && s.t < 12.6 ? 'o' : 'w', 1, q === 3 - c ? 21 : 17, { b: 1, dy: 6 });
      });
      const bin = c && s.t < T[c - 1] + 3 ? 1 : 0;
      for (let d = 0; d < 10; d++) {
        s.poly(
          [
            [(d - 4.5) * 1.1 - 0.5, 1.7, -0.3],
            [(d - 4.5) * 1.1 + 0.5, 1.7, -0.3],
            [(d - 4.5) * 1.1 + 0.5, 3.9, -0.3],
            [(d - 4.5) * 1.1 - 0.5, 3.9, -0.3],
          ],
          'c',
          0.04 * bin,
          bin * 0.35,
        );
        s.text((d - 4.5) * 1.1, 4.1, -0.3, d, 'd', bin, 15, { b: 1 });
      }
      s.text(0, -0.9, 0, c ? ['by ones', 'by tens', 'by hundreds'][c - 1] : 'input', 'w', 1, 18, { b: 1 });
    },
  });

  const RS = (() => {
    const I = [5, 1, 7, 3, 9, 2, 8, 4, 6];
    let mem = I.slice(0, 3).map(x => [0, x]),
      rest = I.slice(3);
    const st = [],
      runs = [[], []];
    while (mem.length) {
      const b = mem.reduce((a, b) => (b[0] < a[0] || (b[0] === a[0] && b[1] < a[1]) ? b : a)),
        k = mem.indexOf(b);
      const before = mem.map(m => m && [...m]);
      runs[b[0]].push(b[1]);
      let nw = null;
      if (rest.length) {
        const v = rest.shift();
        nw = [b[0] + (v < b[1] ? 1 : 0), v];
        mem = mem.map((m, i) => (i === k ? nw : m));
      } else mem = mem.filter((_, i) => i !== k);
      st.push({ before, k, b, nw, rest: [...rest] });
    }
    return { st, I };
  })();
  add(14, {
    title: 'Replacement selection with 3 records in memory',
    seconds: 16,
    cam: { pitch: 0.42, yaw: -0.08 },
    steps: [
      [0, 'Too much data to sort in memory. Only 3 records fit at a time.'],
      [1.5, 'Send out the smallest record that can still extend this run, then read the next one in.'],
      [4.4, '2 comes in after 5 went out. It is too small for this run, so it waits, highlighted.'],
      [10.5, 'When every record is waiting, close the run and start another.'],
      [14, 'Runs of 6 and 3 from a memory of 3. On random input the average is 2M.'],
    ],
    draw(s) {
      const n = clamp(s.count(1.5, 1.4), -1, 8),
        q = RS.st[Math.max(0, n)],
        u = n < 0 ? 0 : s.t - 1.5 - n * 1.4,
        o = ease(u / 0.6),
        r = ease((u - 0.5) / 0.6),
        X = i => -1.5 + i * 1.5;
      s.box(0, -0.1, 0, 4.8, 0.1, 1.5, 'c', 0.7);
      s.text(0, -0.1, 1.2, 'memory (M = 3)', 'c', 1, 15, { b: 1, dy: 14 });
      const m = q.before,
        done = [[], []];
      for (let i = 0; i < n; i++) done[RS.st[i].b[0]].push(RS.st[i].b[1]);
      if (n === 8 && o >= 1) {
        done[q.b[0]].push(q.b[1]);
      } else if (n >= 0) {
        done[q.b[0]].push(o >= 1 ? q.b[1] : null);
      }
      m.forEach(([ru, v], i) => {
        const cur = n >= 0 ? q.b[0] : 0;
        if (n >= 0 && i === q.k) return;
        s.box(X(i), 0, 0, 1.2, 0.8, 1, ru > cur ? 'o' : 'c', 1, v, { hot: 0.4, s: 20 });
      });
      if (n >= 0 && o < 1) {
        const run = q.b[0],
          k = done[run].length - 1;
        s.box(lerp(X(q.k), -2.2 + k * 0.95, o), lerp(0, 3.4 - run * 1.1, o), lerp(0, -1.4, o), lerp(1.2, 0.85, o), 0.7, 0.9, 'g', 1, q.b[1], {
          hot: 1,
          s: 18,
        });
      }
      if (n >= 0 && q.nw && r > 0)
        s.box(lerp(-6, X(q.k), r), 0, lerp(1, 0, r), 1.2, 0.8, 1, q.nw[0] > q.b[0] ? 'o' : 'c', 1, q.nw[1], { hot: 0.8, s: 20 });
      const L = n < 0 ? RS.I.slice(3) : r > 0 ? q.rest : [...(q.nw ? [q.nw[1]] : []), ...q.rest];
      L.forEach((v, i) => s.box(-6 - i * 0.0, 0, 1 + 0, 0, 0, 0, 'c', 0));
      s.text(-6, 1.6, 0, 'to read: ' + (L.length ? L.join('  ') : 'nothing'), 'w', 1, 16, { b: 1 });
      [0, 1].forEach(k => {
        s.text(-3.2, 3.7 - k * 1.1, -1.4, 'run ' + (k + 1), 'g', 1, 16, { b: 1, al: 'right' });
        done[k].forEach((v, i) => v !== null && s.box(-2.2 + i * 0.95, 3.4 - k * 1.1, -1.4, 0.85, 0.7, 0.6, 'g', 1, v, { hot: 0.3, s: 17 }));
      });
    },
  });

  add(15, {
    title: 'The Master Method is a race between levels',
    seconds: 15,
    cam: { pitch: 0.3, yaw: -0.1 },
    steps: [
      [0, 'Each bar is the total work on one level of the recursion tree.'],
      [2, '2T(n/2) + n²: the work halves on every level. The top level wins: Θ(n²).'],
      [5.4, '2T(n/2) + n: every level costs the same. A tie, so multiply by log n: Θ(n log n).'],
      [8.8, '4T(n/2) + n: the work doubles on every level. The leaves win: Θ(n²).'],
      [12.2, 'To solve one, compare f(n) with n^(log_b a) and see which side wins.'],
    ],
    draw(s) {
      [
        ['2T(n/2) + n²', 0.5, 'Θ(n²)', 'top wins'],
        ['2T(n/2) + n', 1, 'Θ(n log n)', 'tie'],
        ['4T(n/2) + n', 2, 'Θ(n²)', 'leaves win'],
      ].forEach(([t, q, a, w], k) => {
        const X = (k - 1) * 4.4,
          t0 = 2 + k * 3.4;
        for (let i = 0; i < 6; i++) {
          const v = q ** i / Math.max(1, q ** 5),
            u = s.between(t0 - 1.5 + i * 0.3, t0 - 0.9 + i * 0.3),
            win = s.t > t0 + 1 && ((k === 0 && i === 0) || (k === 2 && i === 5) || k === 1);
          s.box(X, 3.4 - i * 0.68, 0, Math.max(0.08, 3.7 * v) * u, 0.5, 1.1, win ? 'o' : 'c', u > 0 ? 1 : 0, '', { hot: win ? 0.8 : 0.2 });
        }
        s.text(X, 4.6, 0, t, 'w', 1, 16, { b: 1 });
        s.text(X, -0.7, 0, a, 'g', s.between(t0 + 1, t0 + 1.6), 20, { b: 1 });
        s.text(X, -1.25, 0, w, 'o', s.between(t0 + 1, t0 + 1.6), 15, { b: 1 });
      });
    },
  });

  add(16, {
    title: 'Saving one multiplication',
    seconds: 15,
    cam: { pitch: 0.55, yaw: -0.2 },
    steps: [
      [0, 'Split two numbers in half: (a·2ᵏ + b)(c·2ᵏ + d). Four smaller products.'],
      [3, 'But ad and bc are only ever used as a sum.'],
      [5.2, 'One product, (a+b)(c+d), contains all four pieces.'],
      [7.4, 'Subtract ac and bd, which you need anyway. What is left is ad + bc.'],
      [10.4, '3 products instead of 4: Θ(n^1.585) instead of Θ(n²). Strassen does the same for matrices, 7 for 8.'],
    ],
    draw(s) {
      const pr = [
          ['ac', -1, -1, 'c'],
          ['ad', 1, -1, 'o'],
          ['bc', -1, 1, 'o'],
          ['bd', 1, 1, 'c'],
        ],
        m = s.between(5.2, 6.2),
        l = s.between(7.4, 8.8);
      pr.forEach(([t, x, z, c], i) => {
        const a = s.between(0.4 + i * 0.4, 1 + i * 0.4),
          edge = c === 'c',
          sp = lerp(1.28, 1, m);
        s.box(-1.6 + x * sp, edge ? l * 2.1 : 0, z * sp, 1.95, 0.6, 1.95, c, a * (edge ? 1 - l * 0.55 : 1), t, {
          hot: c === 'o' && s.t > 3 ? 0.8 : 0.2,
          s: 22,
          top: 1,
        });
      });
      [
        ['c', -1],
        ['d', 1],
      ].forEach(([t, x]) => s.text(-1.6 + x * 1.2, 0, -3.4, t, 'w', 1, 19, { b: 1 }));
      [
        ['a', -1],
        ['b', 1],
      ].forEach(([t, z]) => s.text(-4.4, 0.3, z * 1.2, t, 'w', 1, 19, { b: 1 }));
      const q = m * (1 - l);
      s.poly(
        [
          [-3.7, 0.65, -2.1],
          [0.5, 0.65, -2.1],
          [0.5, 0.65, 2.1],
          [-3.7, 0.65, 2.1],
        ],
        'g',
        0.12 * q,
        q,
      );
      s.text(-1.6, 2.5, -1, '(a+b)(c+d)', 'g', q, 18, { b: 1 });
      s.text(-1.6, 0.2, 2.6, 'ad + bc', 'o', s.between(8.6, 9.3), 19, { b: 1, dy: 14 });
      s.text(1.9, 3.6, 0, 'ordinary: 4 products', 'w', s.between(2, 2.6), 17, { b: 1, al: 'left' });
      s.text(1.9, 3, 0, '4T(n/2) + n = Θ(n²)', 'd', s.between(2, 2.6), 16, { al: 'left' });
      s.text(1.9, 1.7, 0, 'Karatsuba: 3 products', 'g', s.between(9.4, 10), 17, { b: 1, al: 'left' });
      s.text(1.9, 1.1, 0, '3T(n/2) + n = Θ(n^1.585)', 'g', s.between(9.4, 10), 16, { al: 'left' });
    },
  });

  const FB = (() => {
    const N = [],
      seen = new Set();
    const go = (n, x, y, w, p) => {
      const id = N.length;
      N.push({ n, x, y, p, dup: n > 1 && seen.has(n) });
      if (n > 1) {
        go(n - 1, x - w / 2, y - 1, w / 2, id);
        go(n - 2, x + w / 2, y - 1, w / 2, id);
      }
      seen.add(n);
    };
    go(5, 0, 4.8, 6);
    return N;
  })();
  add(17, {
    title: 'Why DP helps: the same calls repeat',
    seconds: 15,
    cam: { pitch: 0.26 },
    steps: [
      [0, 'Compute Fibonacci of 5 by plain recursion. Every ball is one call.'],
      [3.5, 'Highlighted calls solve something that was already solved.'],
      [7.8, '15 calls for n = 5. It grows exponentially.'],
      [9.4, 'A table needs each value once. Fill it from the left: each cell adds the two before it.'],
      [13, '6 cells instead of 15 calls.'],
    ],
    draw(s) {
      const f = 1 - 0.72 * s.between(9.2, 10);
      FB.forEach((q, i) => {
        const t = 0.4 + i * 0.48,
          a = s.between(t, t + 0.4);
        if (i) {
          const p = FB[q.p];
          s.line([p.x, p.y, 0], [q.x, q.y, 0], q.dup ? 'o' : 'c', 0.6 * f, { k: a, gap: 0.38 });
        }
        s.ball(q.x, q.y, 0, 0.36, q.dup ? 'o' : 'c', a * f, q.n, { hot: s.t < t + 0.6 ? 1 : q.dup ? 0.6 : 0.1, s: 17 });
      });
      s.text(4.6, 4.6, 0, Math.min(15, Math.max(0, s.count(0.4, 0.48) + 1)) + ' calls', 'w', f, 18, { b: 1, al: 'left' });
      [0, 1, 1, 2, 3, 5].forEach((v, i) => {
        const t = 9.6 + i * 0.6,
          a = s.between(t, t + 0.5),
          x = (i - 2.5) * 1.3;
        s.box(x, -1.2, 0.8, 1.15, 0.1, 0.9, 'd', s.between(9.2, 9.6));
        s.box(x, -1.1, 0.8, 1.05, 0.6, 0.8, 'g', a, v, { hot: s.t < t + 0.8 ? 1 : 0.3, s: 19 });
        s.text(x, -1.2, 1.5, i, 'd', s.between(9.2, 9.6), 14, { dy: 14 });
        if (i > 1 && s.t > t - 0.3 && s.t < t + 0.7)
          for (const d of [1, 2]) s.path(s.arc([x - 1.3 * d, -0.4, 0.8], [x, -0.4, 0.8], 0.7), 'o', 1, { k: s.between(t - 0.3, t + 0.3) });
      });
    },
  });

  const WI = (() => {
    const J = [
        [1, 4, 3],
        [3, 5, 2],
        [0, 6, 6],
        [4, 7, 4],
        [3, 9, 5],
        [5, 9, 3],
        [6, 10, 2],
        [8, 11, 4],
      ],
      O = [0],
      p = [];
    J.forEach(([a, b, v]) => {
      const q = J.filter(x => x[1] <= a).length;
      p.push(q);
      O.push(Math.max(O[O.length - 1], v + O[q]));
    });
    return { J, O, p };
  })();
  add(18, {
    title: 'Weighted intervals: take it or skip it',
    seconds: 18,
    cam: { pitch: 0.78, yaw: -0.06 },
    steps: [
      [0, 'Eight jobs sorted by finish time, with values in brackets. No two chosen jobs may overlap.'],
      [2, 'For each job, take the better of two options: skip it, or take it.'],
      [4.5, 'Taking job j adds its value to OPT(p(j)), where p(j) is the last job that ends before j starts.'],
      [12.4, 'The last cell is the answer: 11.'],
      [13.4, 'Walk back to see which jobs were taken: 8, then 4, then 1.'],
    ],
    draw(s) {
      const { J, O, p } = WI,
        X = t => -5 + t * 0.92,
        n = clamp(s.count(2, 1.25), -1, 7),
        u = n >= 0 ? s.t - 2 - n * 1.25 : 0;
      J.forEach(([a, b, v], i) => {
        const cur = i === n && s.t < 12.2,
          ch = [0, 3, 7].includes(i) && s.t > 13.4 + [1.4, 0, 0, 0.7, 0, 0, 0, 0][i],
          z = -3.6 + i * 0.78;
        s.box((X(a) + X(b)) / 2, 0, z, X(b) - X(a) - 0.06, cur ? 0.5 : 0.25, 0.42, ch ? 'g' : cur ? 'o' : 'c', s.t > 14.8 && !ch ? 0.35 : 1, '', {
          hot: ch || cur ? 0.9 : 0.15,
        });
        s.text((X(a) + X(b)) / 2, cur ? 0.5 : 0.25, z, `${i + 1}  (${v})`, 'w', 1, 13, { b: 1 });
      });
      O.forEach((v, i) => {
        const x = (i - 4) * 1.25,
          on = i === 0 ? s.t > 0.5 : n >= i - 1 && (i - 1 < n || u > 0.7),
          cur = i - 1 === n && s.t < 12.2,
          src = n >= 0 && s.t < 12.2 && i === p[n];
        s.box(x, -1.2, 3.2, 1.12, 0.1, 0.9, 'd', 1);
        if (on)
          s.box(x, -1.1, 3.2, 1.05, 0.55, 0.8, cur ? 'o' : src ? 'g' : i === 8 && s.t > 12.4 ? 'g' : 'c', 1, v, {
            hot: cur || src ? 0.9 : 0.2,
            s: 18,
          });
        s.text(x, -1.2, 3.9, i === 0 ? 'j = 0' : i, 'd', 1, 13, { dy: 14 });
      });
      if (n >= 0 && s.t < 12.2) {
        const a = [(p[n] - 3.999) * 1.25, -0.4, 3.2],
          b = [(n + 1 - 4) * 1.25, -0.4, 3.2];
        s.path(s.arc(a, b, 1), 'g', 1, { k: ease(u / 0.7), w: 2.6 });
        s.text(0, 3.2, -1.5, `skip ${O[n]}   or   take ${J[n][2]} + ${O[p[n]]} = ${J[n][2] + O[p[n]]}`, 'o', 1, 18, { b: 1 });
      }
    },
  });

  const KN = (() => {
    const I = [
        [1, 1],
        [3, 4],
        [4, 5],
        [5, 7],
      ],
      K = [Array(8).fill(0)];
    for (const [w, v] of I) K.push(K[K.length - 1].map((x, c) => (w <= c ? Math.max(x, v + K[K.length - 1][c - w]) : x)));
    const tr = [];
    let c = 7;
    for (let i = 4; i >= 0; i--) {
      tr.push([i, c]);
      if (i && K[i][c] !== K[i - 1][c]) c -= I[i - 1][0];
    }
    return { I, K, tr };
  })();
  add(19, {
    title: 'The knapsack table',
    seconds: 16,
    cam: { pitch: 0.86, yaw: -0.08 },
    steps: [
      [0, 'Capacity 7. Rows add one item at a time, columns are capacities. Height is the best value.'],
      [1, 'Each cell: skip the item (cell above), or take it (up, w to the left, plus its value).'],
      [11, 'The best value is in the corner: 9.'],
      [12, 'Trace back. Where the value changed from the row above, that item was taken: 3, then 2.'],
    ],
    draw(s) {
      const { I, K, tr } = KN,
        n = ((s.t - 1) / 9.6) * 32;
      for (let i = 0; i < 5; i++)
        for (let c = 0; c < 8; c++) {
          const k = (i - 1) * 8 + c,
            on = i === 0 || n > k,
            cur = n > k && n < k + 1 && i > 0,
            j = tr.findIndex(q => q[0] === i && q[1] === c),
            h = j >= 0 && s.t > 12 + j * 0.6,
            x = (c - 3) * 1.15,
            z = (i - 2) * 1.15;
          s.box(x, 0, z, 1.05, on ? 0.1 + K[i][c] * 0.09 : 0.05, 1, h ? 'g' : cur ? 'o' : 'c', on ? 1 : 0.3, on ? K[i][c] : '', {
            hot: h || cur ? 0.9 : 0.15,
            top: 1,
            s: 16,
          });
          if (cur && I[i - 1][0] <= c) {
            const w = I[i - 1][0];
            s.path(s.arc([x - w * 1.15, 0.3 + K[i - 1][c - w] * 0.09, z - 1.15], [x, 0.3 + K[i][c] * 0.09, z], 0.7), 'g', 1, { w: 2.6 });
            s.path(s.arc([x, 0.3 + K[i - 1][c] * 0.09, z - 1.15], [x, 0.3 + K[i][c] * 0.09, z], 0.3), 'o', 1);
          }
        }
      ['no items', ...I.map(([w, v], i) => `item ${i + 1}: w${w}, v${v}`)].forEach((t, i) => {
        const tk = (i === 3 || i === 2) && s.t > 13.6;
        s.text(-4.3, 0, (i - 2) * 1.15, t, tk ? 'g' : 'w', 1, 14, { b: tk, al: 'right' });
      });
      for (let c = 0; c < 8; c++) s.text((c - 3) * 1.15, 0, -3.1, c, 'd', 1, 14, { dy: -5 });
    },
  });

  const LC = (() => {
    const a = 'ABCBDAB',
      b = 'BDCABA',
      D = [...Array(8)].map(() => Array(7).fill(0));
    for (let i = 0; i < 7; i++) for (let j = 0; j < 6; j++) D[i + 1][j + 1] = a[i] === b[j] ? D[i][j] + 1 : Math.max(D[i][j + 1], D[i + 1][j]);
    let i = 7,
      j = 6;
    const tr = [];
    let o = '';
    while (i && j) {
      if (a[i - 1] === b[j - 1]) {
        tr.push([i, j, 1]);
        o = a[i - 1] + o;
        i--;
        j--;
      } else {
        tr.push([i, j, 0]);
        if (D[i - 1][j] >= D[i][j - 1]) i--;
        else j--;
      }
    }
    return { a, b, D, tr, o };
  })();
  add(20, {
    title: 'The LCS table',
    seconds: 17,
    cam: { pitch: 0.72, yaw: -0.16 },
    steps: [
      [0, 'Longest common subsequence of ABCBDAB and BDCABA. One letter per row and column.'],
      [1, 'If the letters match, go diagonally and add 1. If not, copy the larger of up and left.'],
      [11, 'The corner says the longest length is 4.'],
      [12, `Trace back to the start. Each match on the way is one letter: ${LC.o}.`],
    ],
    draw(s) {
      const { a, b, D, tr, o } = LC,
        n = ((s.t - 1) / 9.6) * 42,
        X = j => (j - 3) * 1.05 - 1.2,
        Z = i => (i - 3.5) * 0.86;
      for (let i = 0; i < 8; i++)
        for (let j = 0; j < 7; j++) {
          const k = (i - 1) * 6 + j - 1,
            on = !i || !j || n > k,
            cur = i && j && n > k && n < k + 1,
            q = tr.findIndex(t => t[0] === i && t[1] === j),
            h = q >= 0 && s.t > 12 + q * 0.4,
            m = i && j && a[i - 1] === b[j - 1];
          s.box(
            X(j),
            0,
            Z(i),
            0.97,
            on ? 0.08 + D[i][j] * 0.12 : 0.04,
            0.78,
            h ? (tr[q][2] ? 'g' : 'o') : cur ? 'o' : m && on ? 'g' : 'c',
            on ? 1 : 0.25,
            on ? D[i][j] : '',
            { hot: h || cur ? 0.9 : 0.1, top: 1, s: 15 },
          );
          if (cur && m) s.path(s.arc([X(j - 1), 0.4 + D[i - 1][j - 1] * 0.12, Z(i - 1)], [X(j), 0.4 + D[i][j] * 0.12, Z(i)], 0.5), 'g', 1, { w: 3 });
        }
      [...a].forEach((c, i) => s.text(X(0) - 0.8, 0, Z(i + 1), c, 'w', 1, 17, { b: 1 }));
      [...b].forEach((c, j) => s.text(X(j + 1), 0, Z(0) - 0.8, c, 'w', 1, 17, { b: 1 }));
      const L = tr
        .map((t, q) => [t, q])
        .filter(([t]) => t[2])
        .reverse();
      L.forEach(([t, q], i) =>
        s.box(3.6 + i * 0.95, 1.6, 0, 0.85, 0.75, 0.7, 'g', s.between(12 + q * 0.4, 12.5 + q * 0.4), o[i], { hot: 0.7, s: 19 }),
      );
    },
  });

  add(21, {
    title: 'Where you put the brackets matters',
    seconds: 16,
    cam: { pitch: 0.3 },
    steps: [
      [0, 'Three matrices: 10×30, 30×5 and 5×60. Which pair do you multiply first?'],
      [1.8, '(A₁A₂) first: 10·30·5 = 1,500, then 10·5·60 = 3,000. Total 4,500.'],
      [5.4, '(A₂A₃) first: 30·5·60 = 9,000, then 10·30·60 = 18,000. Total 27,000.'],
      [9, 'Same answer, six times the work.'],
      [10.5, 'The DP fills ranges of length 1, then 2, then 3. Each long range tries every split.'],
    ],
    draw(s) {
      const f = 1 - 0.0,
        a = s.between(0, 0.8);
      const M = [
        ['A₁', 10, 30],
        ['A₂', 30, 5],
        ['A₃', 5, 60],
      ];
      M.forEach(([n, r, c], i) => {
        const x = -3.6 + i * 3.4;
        s.box(x, 4.3, 0, 0.35 + c * 0.035, 0.35 + r * 0.035, 0.25, 'c', a, n, { s: 16 });
        s.text(x, 4.2, 0.2, `${r}×${c}`, 'd', a, 13, { dy: 16 });
      });
      [
        [-3.4, '(A₁A₂)A₃', 1500, 3000, 1.8, 'g'],
        [-0.4, 'A₁(A₂A₃)', 9000, 18000, 5.4, 'r'],
      ].forEach(([x, t, p, q, t0, c]) => {
        const h1 = (p / 9000) * s.between(t0 + 0.3, t0 + 1.2),
          h2 = (q / 9000) * s.between(t0 + 1.4, t0 + 2.4);
        s.box(x, 0, 0.6, 1.7, h1, 1.2, c, s.between(t0, t0 + 0.3), '', { hot: 0.3 });
        s.box(x, h1, 0.6, 1.7, h2, 1.2, c, s.between(t0 + 1.3, t0 + 1.5), '', { hot: 0.7 });
        s.text(
          x,
          h1 + h2 + 0.1,
          0.6,
          ((p * s.between(t0 + 0.3, t0 + 1.2) + q * s.between(t0 + 1.4, t0 + 2.4)) | 0).toLocaleString('en-US'),
          'w',
          s.between(t0, t0 + 0.3),
          18,
          { b: 1, dy: -10 },
        );
        s.text(x, 0, 1.4, t, c, s.between(t0, t0 + 0.3), 16, { b: 1, dy: 16 });
      });
      const L = [['0', '0', '0'], ['1,500', '9,000'], ['4,500']];
      L.forEach((r, k) =>
        r.forEach((v, i) => {
          const u = s.between(10.6 + k * 1.3 + i * 0.3, 11.2 + k * 1.3 + i * 0.3),
            x = 2.2 + k * 0.75 + i * 1.5;
          s.box(x, 0.2 + k * 1, 0.4, 1.35, 0.62, 0.5, k === 2 ? 'g' : 'c', u, v, { hot: k === 2 ? 0.9 : 0.2, s: 15 });
        }),
      );
      ['length 1', 'length 2', 'length 3'].forEach((t, k) =>
        s.text(6.3, 0.5 + k, 0.4, t, 'd', s.between(10.6 + k * 1.3, 11.2 + k * 1.3), 14, { al: 'left' }),
      );
    },
  });

  const BF = (() => {
    const E = [
      ['s', 'a', 2],
      ['s', 'b', 3],
      ['b', 'a', -2],
      ['a', 'c', 2],
    ];
    let d = { s: 0, a: INF, b: INF, c: INF };
    const R = [d];
    for (let k = 0; k < 3; k++) {
      const n = { ...d };
      for (const [u, v, w] of E) n[v] = Math.min(n[v], d[u] + w);
      R.push((d = n));
    }
    return { E, R };
  })();
  add(22, {
    title: 'Bellman-Ford round by round',
    seconds: 15,
    cam: { pitch: 0.5, yaw: -0.12 },
    steps: [
      [0, 'Shortest distances from s, with a negative edge b → a. Everything else starts at ∞.'],
      [1.8, 'Round 1: relax every edge. a gets 2, b gets 3.'],
      [5, 'Round 2: going through b improves a to 1. Dijkstra would already have locked it at 2.'],
      [8.2, 'Round 3: the better a now improves c to 3.'],
      [11.5, 'Round k is right for every shortest path with at most k edges, so |V| − 1 rounds are enough.'],
    ],
    draw(s) {
      const { E, R } = BF,
        P = { s: [-5.2, 0.4, 0.4], a: [-1.9, 0.4, -1.7], b: [-2.3, 0.4, 2.1], c: [1, 0.4, -1.4] },
        n = s.t < 1.8 ? 0 : s.t < 5 ? 1 : s.t < 8.2 ? 2 : 3,
        u = n ? s.t - [0, 1.8, 5, 8.2][n] : 9,
        D = u > 1.3 ? R[n] : R[n - 1] || R[0];
      s.graph(P, E, {
        r: 0.44,
        node: k => {
          const ch = n && u > 1.3 && R[n][k] !== R[n - 1][k] && s.t < 11.4;
          return [ch ? 'o' : D[k] < INF ? 'g' : 'c', ch ? 1 : 0.3];
        },
        edge: (a, b) => (n && u < 1.6 && R[n - 1][a] < INF ? ['o', 0.9, 2.6] : [a === 'b' ? 'r' : 'c', 0.6, 2]),
      });
      for (const k in P) s.text(P[k][0], 1.25, P[k][2], 'd = ' + fm(D[k]), 'w', 1, 15, { b: 1 });
      if (n && s.t < 11.4) for (const [a, b] of E) if (R[n - 1][a] < INF) s.shot([P[a], P[b]], u / 1.3, 'o', 0.14);
      table(
        s,
        [['round', 's', 'a', 'b', 'c'], ...R.map((d, i) => [String(i), ...'sabc'].map((k, j) => (j ? fm(d[k]) : k)))],
        2.4,
        3.6,
        0,
        [1.1, 0.85, 0.85, 0.85, 0.85],
        0.62,
        2 + n - (u < 1.3 && n ? 1 - clamp(u / 1.3 - 0.3) : 0),
        (i, j) => (i > 1 && j && R[i - 1]['sabc'[j - 1]] !== R[i - 2]['sabc'[j - 1]] ? ['o'] : i === 0 ? [null, 'd'] : []),
      );
    },
  });

  add(23, {
    title: 'Fractional knapsack: best ratio first',
    seconds: 14,
    cam: { pitch: 0.42, yaw: -0.15 },
    steps: [
      [0, 'A bag that holds 10 units. Height is value per unit, width is weight.'],
      [2, 'Sort by value per unit and pour in the best item first.'],
      [3, 'Item 5, then item 3, then item 4 all go in whole. That is 9 units.'],
      [8, 'One unit of room is left. Cut item 2 and take 1 unit of its 8.'],
      [10.5, 'Total 124. For 0/1 knapsack you can’t cut items, so this rule fails there.'],
    ],
    draw(s) {
      const I = [
          [5, 1, 50],
          [3, 2, 20],
          [4, 6, 5],
          [2, 8, 4],
          [1, 4, 3],
        ],
        W = 0.42;
      let px = -5.6,
        b = 0,
        tot = 0;
      const T = [2.2, 4, 5.8, 8, 99];
      I.forEach(([k, w, r], i) => {
        const t = Math.max(0, Math.min(w, 10 - b)),
          u = s.between(T[i], T[i] + 1.2),
          x = px + (w * W) / 2,
          h = 0.25 + r * 0.055,
          bx = -2.1 + (b + t / 2) * W;
        if (t) {
          s.box(
            lerp(px + (t * W) / 2, bx, u),
            lerp(2.6, 0, u) + Math.sin(u * 3.14) * 0.8,
            lerp(-1.2, 1.4, u),
            t * W - 0.05,
            h,
            0.9,
            u >= 1 ? 'g' : 'o',
            1,
            '',
            { hot: 0.6 },
          );
          tot += t * r * (u >= 1 ? 1 : 0);
        }
        if (t < w) s.box(px + t * W + ((w - t) * W) / 2, 2.6, -1.2, (w - t) * W - 0.05, h, 0.9, 'd', 0.6);
        s.text(x, 2.6 + h + 0.1, -1.2, r + ' per unit', 'w', 1, 13, { b: 1, dy: -8 });
        s.text(x, 2.55, -0.7, `item ${k} (${w})`, 'd', 1, 13, { dy: 14 });
        px += Math.max(w * W, 1.5) + 0.55;
        b += t;
      });
      s.poly(
        [
          [-2.15, -0.05, 0.8],
          [2.15, -0.05, 0.8],
          [2.15, -0.05, 2],
          [-2.15, -0.05, 2],
        ],
        'c',
        0.1,
        1,
      );
      for (const x of [-2.15, 2.15])
        s.poly(
          [
            [x, 0, 0.8],
            [x, 0, 2],
            [x, 1.2, 2],
            [x, 1.2, 0.8],
          ],
          'c',
          0.08,
          0.9,
        );
      s.text(0, 0, 2.2, 'bag: 10 units', 'c', 1, 15, { b: 1, dy: 16 });
      s.text(3, 0.9, 1.4, 'value ' + tot, 'g', 1, 21, { b: 1, al: 'left' });
    },
  });

  const SC = (() => {
    const J = [
        [1, 4],
        [2, 5],
        [3, 6],
        [5, 7],
        [6, 8],
      ],
      e = [],
      m = J.map(([a, b]) => {
        let i = e.findIndex(x => x <= a);
        if (i < 0) {
          i = e.length;
          e.push(b);
        } else e[i] = b;
        return i;
      }),
      P = [
        [0, 10],
        [1, 2],
        [3, 4],
        [3.5, 6],
        [5, 7],
        [6.5, 9],
        [7, 9],
      ].sort((a, b) => a[1] - b[1]);
    let l = 0;
    const ok = P.map(([a, b]) => (a >= l ? ((l = b), true) : false));
    return { J, m, P, ok };
  })();
  add(24, {
    title: 'Two scheduling questions, two sort orders',
    seconds: 17,
    cam: { pitch: 0.66, yaw: -0.04 },
    steps: [
      [0, 'Question 1: run every task. How few machines do you need?'],
      [1, 'Sort by start time. Put each task on any free machine, and open a new one only if none is free.'],
      [6, 'Three tasks overlap at time 3, so 3 machines are needed. The greedy uses exactly 3.'],
      [8.5, 'Question 2: one machine. How many tasks can you fit?'],
      [9.5, 'Sort by finish time. Take a task if it starts after the last one ended.'],
      [14.8, 'Finishing early leaves the most room. Four tasks fit.'],
    ],
    draw(s) {
      const X = t => -4.4 + t * 0.95,
        one = s.t < 8.3;
      if (one) {
        const a = 1 - s.between(7.8, 8.3);
        for (let i = 0; i < 3; i++) {
          s.box(X(5), 0, (i - 1) * 1.2, 9.5 * 0.95, 0.06, 1, 'd', a * 0.6);
          s.text(X(0) - 0.2, 0, (i - 1) * 1.2, 'machine ' + (i + 1), 'w', a * s.between([1, 2, 3][i], [1.4, 2.4, 3.4][i]), 14, { b: 1, al: 'right' });
        }
        SC.J.forEach(([p, q], i) => {
          const u = s.between(1 + i * 1, 1.8 + i * 1);
          s.box(
            X((p + q) / 2),
            0.06 + (1 - u) * 2.6,
            (SC.m[i] - 1) * 1.2,
            (q - p) * 0.95 - 0.06,
            0.5,
            0.9,
            u < 1 ? 'o' : 'c',
            a * (u > 0 ? 1 : 0.0),
            `${p} to ${q}`,
            { hot: u < 1 ? 0.9 : 0.3, s: 15 },
          );
        });
        const o = s.between(6, 6.6) * a;
        s.poly(
          [
            [X(3), 0, -1.9],
            [X(4), 0, -1.9],
            [X(4), 0, 1.9],
            [X(3), 0, 1.9],
          ].map(p => [p[0], 0.62, p[2]]),
          'o',
          0.25 * o,
          o,
        );
        s.text(X(3.5), 1.2, -1.9, '3 at once', 'o', o, 17, { b: 1 });
      } else {
        const a = s.between(8.3, 8.9),
          n = (s.t - 9.5) / 0.75;
        let l = 0;
        SC.P.forEach(([p, q], i) => {
          const d = n > i,
            k = SC.ok[i],
            z = (i - 3) * 0.92;
          s.box(
            X((p + q) / 2),
            0,
            z,
            (q - p) * 0.95 - 0.06,
            d && k ? 0.45 : 0.2,
            0.56,
            !d ? 'c' : k ? 'g' : 'r',
            a * (d && !k ? 0.4 : 1),
            `${p} to ${q}`,
            { hot: n > i && n < i + 1 ? 1 : d && k ? 0.6 : 0, top: 1, s: 13 },
          );
          if (d && k) l = q;
        });
        s.poly(
          [
            [X(l), 0, -3.3],
            [X(l), 0, 3.3],
            [X(l), 1.4, 3.3],
            [X(l), 1.4, -3.3],
          ],
          'g',
          0.1,
          l ? 0.9 : 0,
        );
        s.text(X(l), 1.5, -3.3, l ? 'free from ' + l : '', 'g', 1, 15, { b: 1 });
        s.text(X(10) + 0.4, 1.3, -1, SC.ok.filter((k, i) => k && n > i).length + ' taken', 'g', 1, 19, { b: 1, al: 'left' });
      }
    },
  });

  const HF = (() => {
    const F = { a: 5, b: 9, c: 12, d: 13, e: 16, f: 45 };
    let id = 0,
      H = Object.entries(F).map(([k, w]) => ({ w, k, id: id++ }));
    const N = [...H],
      st = [];
    while (H.length > 1) {
      H.sort((x, y) => x.w - y.w || x.id - y.id);
      const [x, y] = H,
        z = { w: x.w + y.w, id: id++, l: x, r: y };
      H = [...H.slice(2), z];
      N.push(z);
      x.p = z;
      y.p = z;
      x.b = '0';
      y.b = '1';
      st.push(z);
    }
    let leaf = 0;
    const lay = (n, d) => {
      n.d = d;
      if (n.l) {
        lay(n.l, d + 1);
        lay(n.r, d + 1);
        n.x = (n.l.x + n.r.x) / 2;
      } else n.x = leaf++;
      return n;
    };
    lay(H[0], 0);
    const mx = Math.max(...N.map(n => n.d));
    N.forEach(n => {
      n.X = (n.x - 2.5) * 1.9;
      n.Y = (mx - n.d) * 1.12;
      let c = '',
        q = n;
      while (q.p) {
        c = q.b + c;
        q = q.p;
      }
      n.c = c;
    });
    return { N, st };
  })();
  add(25, {
    title: 'Building a Huffman code',
    seconds: 16,
    cam: { pitch: 0.24 },
    steps: [
      [0, 'Six letters with their weights. Heavy letters should get short codes.'],
      [1.5, 'Take the two smallest weights and join them under a new node with their sum.'],
      [4, 'Put the sum back in the pool and repeat.'],
      [11, 'Read each code off the path from the root: left is 0, right is 1.'],
      [13.5, 'f appears 45 times and costs 1 bit. a and b are rare and cost 4. The total is 224 bits.'],
    ],
    draw(s) {
      HF.N.forEach((n, i) => {
        const j = HF.st.indexOf(n),
          t = j < 0 ? 0.2 + i * 0.15 : 1.5 + j * 1.9,
          a = s.between(t + (j < 0 ? 0 : 0.7), t + (j < 0 ? 0.5 : 1.3)),
          pi = n.p ? HF.st.indexOf(n.p) : -1,
          act = pi >= 0 && s.t > 1.5 + pi * 1.9 && s.t < 1.5 + pi * 1.9 + 1.5;
        if (n.l)
          for (const c of [n.l, n.r]) {
            s.line([c.X, c.Y + 0.3, 0], [n.X, n.Y + 0.3, 0], 'c', 0.8, { k: s.between(t + 0.2, t + 1), gap: 0.4 });
            s.text((c.X + n.X) / 2 + (c.b === '0' ? -0.25 : 0.25), (c.Y + n.Y) / 2 + 0.4, 0, c.b, 'g', s.between(11, 11.6), 16, { b: 1 });
          }
        if (n.k) {
          s.box(n.X, n.Y, 0, 1.2, 0.65, 0.7, act ? 'o' : 'c', a, `${n.k} ${n.w}`, { hot: act ? 1 : 0.3, s: 17 });
          s.text(n.X, n.Y - 0.1, 0.4, n.c, 'g', s.between(11.4, 12), 16, { b: 1, dy: 16 });
        } else s.ball(n.X, n.Y + 0.3, 0, 0.4, act || s.t < t + 1.8 ? 'o' : 'c', a, n.w, { hot: act ? 1 : 0.3, s: 16 });
      });
    },
  });

  const G26 = (() => {
    const E = ['AB', 'AC', 'BD', 'CD', 'CE', 'DF', 'EF'],
      N = {};
    for (const [a, b] of E) {
      (N[a] ??= []).push(b);
      (N[b] ??= []).push(a);
    }
    for (const k in N) N[k].sort();
    const d = { A: 0 },
      q = ['A'],
      bt = [];
    for (const u of q)
      for (const v of N[u])
        if (!(v in d)) {
          d[v] = d[u] + 1;
          bt.push(u + v);
          q.push(v);
        }
    const o = [],
      dt = [];
    const go = u => {
      o.push(u);
      for (const v of N[u])
        if (!o.includes(v)) {
          dt.push(u + v);
          go(v);
        }
    };
    go('A');
    return { E, d, q, bt, o, dt };
  })();
  add(26, {
    title: 'BFS and DFS on the same graph',
    seconds: 14,
    cam: { pitch: 0.55 },
    steps: [
      [0, 'The same graph twice. Both start at A and try neighbours in alphabetical order.'],
      [1.5, 'BFS uses a queue and spreads in rings. The ring number is the distance from A.'],
      [4, 'DFS uses a stack and follows one path until it runs out, then backs up.'],
      [9.5, 'Highlighted edges are the tree each search built. BFS trees give shortest paths, DFS trees don’t.'],
    ],
    draw(s) {
      const B = { A: [-2.4, 0.4, 0], B: [-1, 0.4, -1.8], C: [-1, 0.4, 1.8], D: [1, 0.4, -1.8], E: [1, 0.4, 1.8], F: [2.4, 0.4, 0] },
        n = s.count(1.5, 1.15);
      [
        [-3.2, G26.q, G26.bt, k => G26.d[k], 'BFS: distance'],
        [3.2, G26.o, G26.dt, k => G26.o.indexOf(k) + 1, 'DFS: visit order'],
      ].forEach(([x, o, tr, lb, t], m) => {
        const P = {};
        for (const k in B) P[k] = [B[k][0] * 1.05 + x, B[k][1], B[k][2]];
        const v = k => o.indexOf(k) <= n;
        s.graph(
          P,
          G26.E.map(e => [...e]),
          {
            dir: 0,
            r: 0.44,
            node: k => {
              const i = o.indexOf(k);
              return [i === n && n < 6 ? 'o' : v(k) ? 'g' : 'c', i === n ? 1 : v(k) ? 0.4 : 0];
            },
            edge: (a, b) => {
              const i = [tr.indexOf(a + b), tr.indexOf(b + a)].find(q => q >= 0);
              return i !== undefined && i < n ? ['o', 1, 3.4] : ['c', 0.35, 1.6];
            },
          },
        );
        for (const k in P) if (v(k)) s.text(P[k][0], 1.3, P[k][2], lb(k), 'o', 1, 17, { b: 1 });
        s.text(x, 0.2, 3.2, t, 'w', 1, 17, { b: 1, dy: 14 });
        const cu = o[Math.min(n, 5)];
        if (n > 0 && n < 6) {
          const e = tr[n - 1];
          s.shot([P[e[0]], P[e[1]]], (s.t - 1.5 - n * 1.15) / 0.6, 'o', 0.14);
        }
      });
    },
  });

  const TS = (() => {
    const E = ['ab', 'ac', 'bd', 'cd', 'ce', 'df', 'ef'],
      N = k => E.filter(e => e[0] === k).map(e => e[1]),
      D = {},
      F = {},
      ev = [];
    let t = 0;
    const go = u => {
      D[u] = ++t;
      ev.push(['d', u]);
      for (const v of N(u)) if (!D[v]) go(v);
      F[u] = ++t;
      ev.push(['f', u]);
    };
    for (const u of 'abcdef') if (!D[u]) go(u);
    return { E, D, F, ev, o: [...'abcdef'].sort((x, y) => F[y] - F[x]) };
  })();
  add(27, {
    title: 'Topological order from DFS',
    seconds: 17,
    cam: { pitch: 0.5 },
    steps: [
      [0, 'Arrows mean “must come before”. Run DFS from a, with a clock.'],
      [1.2, 'Stamp each vertex when it is discovered and again when it is finished.'],
      [5, 'A vertex finishes only after everything it points to has finished.'],
      [10.4, 'Line them up by decreasing finish time.'],
      [12.6, 'Now every arrow points forward. A back edge, meaning a cycle, would make this impossible.'],
    ],
    draw(s) {
      const { E, D, F, ev, o } = TS,
        P = { a: [-4.8, 0.4, 0], b: [-2.3, 0.4, -1.8], c: [-2.3, 0.4, 1.8], d: [1.2, 0.4, -1.8], e: [1.2, 0.4, 1.8], f: [4.4, 0.4, 0] },
        c = clamp((s.t - 1.2) / 0.75, 0, 12),
        u = s.between(10.4, 12.4),
        Q = {};
      for (const k in P) {
        const i = o.indexOf(k);
        Q[k] = [lerp(P[k][0], (i - 2.5) * 2.1, u), lerp(0.4, 1, u), lerp(P[k][2], 1.2, u)];
      }
      if (u < 0.02 || u >= 1)
        for (const e of E) {
          const [a, b] = e;
          if (u < 0.02) s.line(P[a], P[b], 'c', 0.7, { gap: 0.5, arr: 1, w: 2 });
          else {
            const d = o.indexOf(b) - o.indexOf(a),
              A = s.arc([Q[a][0], Q[a][1] + 0.35, 1.2], [Q[b][0], Q[b][1] + 0.35, 1.2], d === 1 ? 0.35 : d * 0.75);
            s.path(A, 'g', 1, { k: s.between(12.5, 13.4), w: 2.2 });
            s.shot(A, ((s.t - 13.4) / 1.6) % 1.3, 'g');
          }
        }
      else for (const e of E) s.line(Q[e[0]], Q[e[1]], 'c', 0.4, { gap: 0.5, arr: 1 });
      const st = [];
      ev.slice(0, Math.ceil(c)).forEach(([t, v]) => (t === 'd' ? st.push(v) : st.pop()));
      for (const k in Q) {
        const d = c >= D[k],
          f = c >= F[k],
          top = st[st.length - 1] === k && c < 12;
        s.ball(...Q[k], 0.46, top ? 'o' : f ? 'g' : d ? 'o' : 'c', 1, k, { hot: top ? 1 : d ? 0.4 : 0, s: 18 });
        s.text(Q[k][0], Q[k][1] + (u > 0.5 ? -0.75 : 0.85), Q[k][2], (d ? D[k] : '') + (d ? ' / ' : '') + (f ? F[k] : ''), f ? 'g' : 'o', 1, 16, {
          b: 1,
        });
      }
    },
  });

  const AP = (() => {
    const N = { a: 'bc', b: 'ac', c: 'abd', d: 'cef', e: 'df', f: 'de' },
      D = {},
      L = {},
      par = {},
      ev = [];
    let t = 0;
    const go = u => {
      D[u] = L[u] = ++t;
      ev.push(['v', u, { ...L }]);
      for (const v of N[u]) {
        if (!D[v]) {
          par[v] = u;
          go(v);
          L[u] = Math.min(L[u], L[v]);
          ev.push(['r', u, { ...L }, v]);
        } else if (v !== par[u] && D[v] < D[u]) {
          L[u] = Math.min(L[u], D[v]);
          ev.push(['b', u, { ...L }, v]);
        }
      }
    };
    go('a');
    return { D, L, ev, par };
  })();
  add(28, {
    title: 'Finding articulation points with low',
    seconds: 17,
    cam: { pitch: 0.5, yaw: -0.08 },
    steps: [
      [0, 'Which vertices would split this network if they were destroyed?'],
      [1.2, 'DFS stamps a discovery time. low is the earliest time reachable through one back edge.'],
      [5, 'A back edge (dashed) lets a vertex reach above itself, and its low drops.'],
      [10.6, 'low(d) ≥ disc(c): nothing below d can get above c. So c is an articulation point, and so is d.'],
      [13, 'Take out c and the network falls apart.'],
    ],
    draw(s) {
      const P = { a: [-4.6, 0.4, -1.6], b: [-4.6, 0.4, 1.6], c: [-1.9, 0.4, 0], d: [1.9, 0.4, 0], e: [4.6, 0.4, -1.6], f: [4.6, 0.4, 1.6] },
        E = ['ab', 'bc', 'ac', 'cd', 'de', 'ef', 'df'],
        n = clamp(s.count(1.2, 0.75), -1, AP.ev.length - 1),
        L = n < 0 ? {} : AP.ev[n][2],
        cur = n >= 0 && s.t < 10 ? AP.ev[n] : null,
        cut = s.between(13, 14),
        Q = {};
      for (const k in P) Q[k] = [P[k][0] + (k === 'a' || k === 'b' ? -cut * 0.7 : 0), P[k][1] + (k === 'c' ? cut * 2 : 0), P[k][2]];
      for (const e of E) {
        const bk = e === 'ac' || e === 'df',
          on = cur && (cur[1] + cur[3] === e || cur[3] + cur[1] === e || (AP.par[cur[1]] + cur[1] === e && cur[0] === 'v')),
          ds = e.includes('c') ? 1 - cut : 1;
        s.line(Q[e[0]], Q[e[1]], on ? 'o' : bk ? 'g' : 'c', (on ? 1 : 0.6) * ds, { gap: 0.48, dash: bk, w: on ? 3.4 : 2 });
      }
      for (const k in P) {
        const ap = (k === 'c' || k === 'd') && s.t > 10.6,
          seen = k in L;
        s.ball(...Q[k], 0.46, ap ? 'r' : cur?.[1] === k ? 'o' : seen ? 'g' : 'c', k === 'c' ? 1 - cut * 0.7 : 1, k, {
          hot: ap || cur?.[1] === k ? 1 : 0.2,
          s: 18,
        });
        if (seen) s.text(Q[k][0], Q[k][1] + 0.85, Q[k][2], `disc ${AP.D[k]}, low ${L[k]}`, ap ? 'r' : 'w', k === 'c' ? 1 - cut : 1, 14, { b: 1 });
        if (ap) s.target(...Q[k], 0.62, 'r', 1 - (k === 'c' ? cut : 0));
      }
    },
  });

  const DJ = (() => {
    const E = [
      ['s', 'a', 4],
      ['s', 'b', 1],
      ['b', 'a', 2],
      ['b', 'c', 5],
      ['a', 'c', 1],
      ['a', 'd', 5],
      ['c', 'd', 3],
    ];
    let d = { s: 0, a: INF, b: INF, c: INF, d: INF };
    const done = [],
      R = [{ u: null, d }];
    while (done.length < 5) {
      const u = Object.keys(d)
        .filter(k => !done.includes(k))
        .reduce((a, b) => (d[b] < d[a] ? b : a));
      done.push(u);
      const n = { ...d };
      for (const [a, b, w] of E) if (a === u) n[b] = Math.min(n[b], d[u] + w);
      d = n;
      R.push({ u, d });
    }
    return { E, R, done };
  })();
  add(29, {
    title: 'Dijkstra’s distance table',
    seconds: 16,
    cam: { pitch: 0.5, yaw: -0.1 },
    steps: [
      [0, 'Shortest distances from s. No edge may be negative.'],
      [1.5, 'Lock in the closest vertex that is not final yet, then relax its outgoing edges.'],
      [4, 'Going through b brings a down from 4 to 3.'],
      [7, 'A final distance never changes again, because any detour only adds length.'],
      [13.5, 'The tree of shortest paths: s, b, a, c, d with total distance 7.'],
    ],
    draw(s) {
      const { E, R, done } = DJ,
        P = { s: [-5.6, 0.4, 0.3], a: [-3, 0.4, -1.9], b: [-3, 0.4, 2], c: [-0.2, 0.4, 1.8], d: [1.8, 0.4, -1.2] },
        n = clamp(s.count(1.5, 2.4), -1, 4),
        u = n >= 0 ? s.t - 1.5 - n * 2.4 : 0,
        D = n < 0 ? R[0].d : u > 1.1 ? R[n + 1].d : R[n].d,
        fin = s.t > 13.5,
        best = ['sb', 'ba', 'ac', 'cd'];
      s.graph(P, E, {
        r: 0.44,
        node: k => {
          const i = done.indexOf(k);
          return [i === n && !fin ? 'o' : i <= n ? 'g' : 'c', i === n ? 1 : i <= n ? 0.4 : 0];
        },
        edge: (a, b) => (fin && best.includes(a + b) ? ['g', 1, 4] : !fin && n >= 0 && done[n] === a ? ['o', 1, 2.8] : ['c', 0.5, 1.8]),
      });
      for (const k in P) s.text(P[k][0], 1.3, P[k][2], fm(D[k]), done.indexOf(k) <= n ? 'g' : 'w', 1, 17, { b: 1 });
      if (n >= 0 && !fin) for (const [a, b] of E) if (a === done[n]) s.shot([P[a], P[b]], (u - 0.2) / 0.9, 'o', 0.14);
      if (fin)
        s.shot(
          ['s', 'b', 'a', 'c', 'd'].map(k => P[k]),
          (s.t - 13.6) / 2,
          'g',
          0.17,
        );
      table(
        s,
        [['final', 's', 'a', 'b', 'c', 'd'], ...R.slice(1).map(r => [r.u, ...'sabcd'].map((k, j) => (j ? fm(r.d[k]) : k)))],
        3,
        3.7,
        0,
        [0.9, 0.7, 0.7, 0.7, 0.7, 0.7],
        0.58,
        n < 0 ? 1 : 1 + n + clamp((u - 0.8) / 0.4),
        (i, j) =>
          i && j && R[i].d['sabcd'[j - 1]] !== R[i - 1].d['sabcd'[j - 1]]
            ? ['o']
            : i && j && 'sabcd'[j - 1] === R[i].u
              ? ['g']
              : i === 0
                ? [null, 'd']
                : [],
      );
    },
  });

  const KR = (() => {
    const E = [
        ['A', 'B', 1],
        ['B', 'D', 2],
        ['A', 'C', 3],
        ['B', 'C', 4],
        ['C', 'D', 5],
        ['C', 'E', 6],
        ['D', 'E', 7],
      ],
      p = {},
      f = x => (p[x] === undefined ? x : f(p[x]));
    return E.map(([a, b, w]) => {
      const ok = f(a) !== f(b);
      if (ok) p[f(a)] = f(b);
      return [a, b, w, ok];
    });
  })();
  add(30, {
    title: 'Kruskal on seven edges',
    seconds: 14,
    cam: { pitch: 0.52, yaw: -0.12 },
    steps: [
      [0, 'Connect all five vertices as cheaply as possible.'],
      [1.2, 'Go through the edges from lightest to heaviest.'],
      [2.4, 'Take an edge if it joins two separate pieces.'],
      [5.2, 'BC and CD would close a loop, so skip them.'],
      [9.8, 'Four edges join five vertices. Total weight 12.'],
      [11.5, 'Prim gets the same tree by growing outwards from one vertex.'],
    ],
    draw(s) {
      const P = { A: [-5, 0.4, -1.8], B: [-1.9, 0.4, -2.2], C: [-3.8, 0.4, 1.4], D: [0.2, 0.4, 0.2], E: [-0.4, 0.4, 2.8] },
        n = s.count(1.2, 1.25),
        u = s.t - 1.2 - n * 1.25;
      s.graph(
        P,
        KR.map(e => e.slice(0, 3)),
        {
          dir: 0,
          r: 0.44,
          node: k => {
            const c = KR.some((e, i) => i <= n && e[3] && e.includes(k));
            return [c ? 'g' : 'c', c ? 0.5 : 0.1];
          },
          edge: (a, b) => {
            const i = KR.findIndex(e => e[0] === a && e[1] === b),
              ok = KR[i][3];
            return i === n ? [ok ? 'o' : 'r', 1, 4] : i < n ? (ok ? ['g', 1, 4] : ['r', 0.25, 1.5]) : ['c', 0.4, 1.6];
          },
        },
      );
      let w = 0;
      KR.forEach(([a, b, v, ok], i) => {
        const d = i <= n;
        if (d && ok) w += v;
        s.panel(4.3, 3.6 - i * 0.62, 0, 3.4, 0.52, [['', 'w']], !d ? 'c' : ok ? 'g' : 'r', d && !ok ? 0.6 : 1, d && ok ? 0.3 : 0.06);
        s.text(2.8, 3.86 - i * 0.62, 0, `${a}${b}   ${v}`, 'w', 1, 15, { b: 1, al: 'left' });
        if (d) s.text(5.85, 3.86 - i * 0.62, 0, ok ? 'take' : i < 5 ? 'loop, skip' : 'not needed', ok ? 'g' : 'r', 1, 14, { al: 'right' });
      });
      s.text(4.3, -1, 0, 'total ' + w, 'g', 1, 20, { b: 1 });
    },
  });

  add(31, {
    title: 'Max flow equals min cut',
    seconds: 15,
    cam: { pitch: 0.5, yaw: -0.1 },
    steps: [
      [0, 'Each pipe has a capacity. How much can you push from s to t?'],
      [1.5, 'Push 5 along s, a, t. The pipe a to t is now full.'],
      [4.2, 'Push 5 along s, a, b, t. Now s to a is full.'],
      [6.9, 'Push 5 along s, b, t. Everything leaving s is full. Flow 15.'],
      [9.8, 'Cut the two pipes out of s: capacity 10 + 5 = 15. No flow can beat a cut.'],
      [12.2, 'The flow equals the cut, so both are the best possible.'],
    ],
    draw(s) {
      const P = { s: [-4.8, 0.4, 0], a: [-0.4, 0.4, -2.2], b: [-0.4, 0.4, 2.2], t: [4.8, 0.4, 0] },
        C = { sa: 10, sb: 5, ab: 15, at: 5, bt: 10 },
        A = [
          ['s', 'a', 't'],
          ['s', 'a', 'b', 't'],
          ['s', 'b', 't'],
        ],
        f = { sa: 0, sb: 0, ab: 0, at: 0, bt: 0 },
        T = [1.5, 4.2, 6.9];
      let tot = 0;
      A.forEach((p, i) => {
        const k = 5 * clamp((s.t - T[i] - 0.3) / 1.4);
        tot += k;
        for (let j = 1; j < p.length; j++) f[p[j - 1] + p[j]] += k;
      });
      for (const e in C) {
        const [a, b] = e,
          full = f[e] >= C[e] - 0.01,
          m = P[a].map((v, i) => (v + P[b][i]) / 2);
        s.line(P[a], P[b], 'c', 0.35, { gap: 0.55, w: 2 + C[e] * 0.7 });
        s.line(P[a], P[b], full ? 'o' : 'g', f[e] ? 1 : 0, { gap: 0.55, arr: 1, w: 1.5 + f[e] * 0.55 });
        s.text(m[0], m[1] + 0.45, m[2], `${Math.round(f[e])}/${C[e]}`, full ? 'o' : 'w', 1, 17, { b: 1 });
        if (f[e] > 0.5)
          for (let q = 0; q < 3; q++) {
            const u = (s.t * 0.6 + q / 3) % 1;
            s.ball(...P[a].map((v, i) => lerp(v, P[b][i], u)), 0.09, 'w', Math.sin(u * 3.14));
          }
      }
      for (const k in P) s.ball(...P[k], 0.52, k === 's' ? 'g' : k === 't' ? 'o' : 'c', 1, k, { hot: 0.5, s: 20 });
      const c = s.between(9.8, 10.6);
      s.poly(
        [
          [-3.1, 0, -2.6],
          [-3.1, 0, 2.6],
          [-3.1, 2.4, 2.6],
          [-3.1, 2.4, -2.6],
        ],
        'r',
        0.16 * c,
        c,
      );
      s.text(-3.1, 2.6, -2.6, 'min cut = 15', 'r', c, 17, { b: 1 });
      s.text(4.8, 1.6, 0, 'flow ' + Math.round(tot), 'g', 1, 20, { b: 1 });
    },
  });

  add(32, {
    title: 'Matching as a flow problem',
    seconds: 15,
    cam: { pitch: 0.45, yaw: -0.08 },
    steps: [
      [0, 'Pair up 1, 2, 3 with x, y, z along the allowed links. Each may be used once.'],
      [1.5, 'Add a source and a sink, and give every edge capacity 1. A matching is now a flow.'],
      [3.2, 'Push one unit: 1 takes x. Then 3 takes z.'],
      [6.5, '2 can only use x or z, and both are taken. Look for an augmenting path.'],
      [8, '2 takes x, and 1 gives x back and moves to y. The highlighted link was reversed.'],
      [11.5, 'Flow 3, so the largest matching has 3 pairs.'],
    ],
    draw(s) {
      const P = {
          s: [-5.4, 0.4, 0],
          1: [-2, 0.4, -2.2],
          2: [-2, 0.4, 0],
          3: [-2, 0.4, 2.2],
          x: [2, 0.4, -2.2],
          y: [2, 0.4, 0],
          z: [2, 0.4, 2.2],
          t: [5.4, 0.4, 0],
        },
        st = s.between(1.5, 2.2),
        M = [
          ['1', 'x'],
          ['1', 'y'],
          ['2', 'x'],
          ['2', 'z'],
          ['3', 'z'],
        ],
        on = e => {
          const t = s.t;
          return { '1x': t > 3.2 && t < 9.6, '3z': t > 4.8, '2x': t > 9, '1y': t > 10.2 }[e];
        },
        used = k => M.some(([a, b]) => on(a + b) && (a === k || b === k));
      for (const k of '123') s.line(P.s, P[k], used(k) ? 'g' : 'c', st * (used(k) ? 1 : 0.5), { gap: 0.5, arr: 1, w: used(k) ? 3 : 1.6 });
      for (const k of 'xyz') s.line(P[k], P.t, used(k) ? 'g' : 'c', st * (used(k) ? 1 : 0.5), { gap: 0.5, arr: 1, w: used(k) ? 3 : 1.6 });
      for (const [a, b] of M) {
        const rev = a + b === '1x' && s.t > 8.2 && s.t < 9.6;
        s.line(P[a], P[b], rev ? 'o' : on(a + b) ? 'g' : 'c', on(a + b) ? 1 : 0.45, { gap: 0.5, arr: 1, w: on(a + b) ? 4 : 1.7 });
      }
      for (const k in P)
        s.ball(...P[k], 0.46, 'st'.includes(k) ? 'd' : used(k) ? 'g' : k === '2' && s.t > 6.5 ? 'o' : 'c', 'st'.includes(k) ? st : 1, k, {
          hot: used(k) ? 0.6 : 0.1,
          s: 19,
        });
      s.shot(
        ['s', '1', 'x', 't'].map(k => P[k]),
        (s.t - 2.6) / 1.4,
        'g',
        0.16,
      );
      s.shot(
        ['s', '3', 'z', 't'].map(k => P[k]),
        (s.t - 4.2) / 1.4,
        'g',
        0.16,
      );
      s.shot(
        ['s', '2', 'x', '1', 'y', 't'].map(k => P[k]),
        (s.t - 8) / 3,
        'o',
        0.18,
      );
      if (s.t > 6.5 && s.t < 8.4) s.target(...P[2], 0.8, 'o');
      s.text(5.4, 1.5, 0, 'flow ' + [4, 5.6, 11].filter(t => s.t > t).length, 'g', st, 19, { b: 1 });
    },
  });

  add(33, {
    title: 'P, NP and the reduction chain',
    seconds: 16,
    cam: { pitch: 0.55, yaw: -0.06 },
    steps: [
      [0, 'NP: problems whose answers can be checked quickly.'],
      [1.8, 'P: the ones that can also be solved quickly. Drawn as separate, but nobody has proved that.'],
      [4, 'NP-complete: the hardest problems in NP. Solve one of them fast and you solve all of NP fast.'],
      [6.8, 'How do you show a new problem is hard? Reduce a known hard problem to it.'],
      [7.6, 'SAT reduces to 3-SAT, then to Independent Set, then to Vertex Cover and Clique.'],
      [12.5, 'Direction matters: go from the known hard problem to yours, never the other way.'],
    ],
    draw(s) {
      const el = (x, z, rx, rz, c, a, y = 0.02) => {
        const p = [];
        for (let i = 0; i <= 48; i++) {
          const q = (i / 48) * Math.PI * 2;
          p.push([x + Math.cos(q) * rx, y, z + Math.sin(q) * rz]);
        }
        s.poly(p, c, 0.12 * a, a);
      };
      el(-1.4, -1.4, 4, 1.9, 'c', s.between(0, 0.8));
      el(-3.6, -1.4, 1.3, 1.1, 'g', s.between(1.8, 2.5), 0.1);
      const hx = [];
      const h = s.between(4, 4.8);
      el(2.7, -1.4, 3.3, 1.4, 'o', h, 0.14);
      s.text(-1.6, 0.1, -1.4, 'NP', 'c', s.between(0.2, 0.8), 20, { b: 1 });
      s.text(-3.6, 0.2, -1.4, 'P', 'g', s.between(1.8, 2.5), 20, { b: 1 });
      s.text(1, 0.3, -1.4, 'NP-complete', 'o', h, 14, { b: 1 });
      s.text(4.35, 0.3, -1.4, 'NP-hard', 'o', h, 14, { b: 1 });
      const N = ['SAT', '3-SAT', 'Independent Set', 'Vertex Cover, Clique'],
        X = [-5.6, -3.3, 0, 4.4],
        W = [1.4, 1.7, 3.3, 3.9];
      N.forEach((n, i) => {
        const t = 7.4 + i * 1.2,
          a = s.between(t, t + 0.5),
          now = s.t < t + 1.2;
        s.box(X[i], 0, 2.2, W[i], 0.75, 0.8, now ? 'o' : 'c', a, n, { hot: now ? 1 : 0.3, s: 15 });
        if (i) {
          const p = [X[i - 1] + W[i - 1] / 2, 0.4, 2.2],
            q = [X[i] - W[i] / 2, 0.4, 2.2];
          s.line(p, q, 'o', 1, { k: s.between(t - 0.5, t), arr: 1, w: 3 });
        }
      });
      if (s.t > 12.5)
        s.shot(
          [
            [-5.6, 1, 2.2],
            [4.4, 1, 2.2],
          ],
          ((s.t - 12.5) / 1.6) % 1.2,
          'o',
          0.15,
        );
      ['“if I could solve the next one fast,', 'I could solve this one fast”'].forEach((q, i) =>
        s.text(0, -0.62 * i, 3.1, q, 'w', s.between(12.3, 12.9), 15, { dy: 16 }),
      );
    },
  });

  add(34, {
    title: 'Why the median of medians is a safe pivot',
    seconds: 16,
    cam: { pitch: 0.62, yaw: -0.14 },
    steps: [
      [0, '35 values in 7 groups of 5. Nobody has sorted the whole set.'],
      [2, 'Sort each group of 5. That is constant work per group.'],
      [4.6, 'Find the median of the 7 medians and order the columns around it.'],
      [7.2, 'Everything in this corner is at most the pivot: 4 columns of 3.'],
      [9.8, 'The opposite corner is at least the pivot. So about 3/10 is thrown out every time.'],
      [12.6, 'T(n) ≤ T(n/5) + T(7n/10) + O(n). Since 1/5 + 7/10 < 1, this is O(n).'],
    ],
    draw(s) {
      const sh = [
          [2, 0, 4, 1, 3],
          [3, 4, 0, 2, 1],
          [1, 3, 2, 4, 0],
          [4, 2, 1, 0, 3],
          [0, 3, 1, 4, 2],
          [2, 4, 3, 0, 1],
          [3, 1, 0, 2, 4],
        ],
        co = [4, 1, 6, 3, 0, 5, 2],
        a = s.between(2, 3.6),
        b = s.between(4.8, 6.6);
      for (let c = 0; c < 7; c++) {
        const x = lerp((co[c] - 3) * 1.5, (c - 3) * 1.5, b);
        for (let r = 0; r < 5; r++) {
          const z = (lerp(sh[c][r], r, a) - 2) * 1.05,
            piv = c === 3 && r === 2 && s.t > 6.4,
            lo = c <= 3 && r <= 2 && s.t > 7.2,
            hi = c >= 3 && r >= 2 && s.t > 9.8,
            v = (c - 3) * 0.16 + (r - 2) * 0.38;
          s.ball(
            x,
            0.9 + v * a + Math.sin(b * 3.14) * (c % 2 ? 0.8 : -0.2),
            z,
            0.34,
            piv ? 'o' : lo ? 'g' : hi ? 'r' : r === 2 && s.t > 3.6 ? 'o' : 'c',
            1,
            piv ? 'P' : '',
            { hot: piv ? 1 : lo || hi ? 0.6 : r === 2 && a > 0.9 ? 0.5 : 0.1, s: 17 },
          );
          if (r < 4 && a >= 1) s.line([x, 0.9 + v, z], [x, 0.9 + v + 0.38, z + 1.05], 'c', 0.4, { gap: 0.36, w: 1.4 });
        }
      }
      if (s.t > 6.4) s.target(0, 0.9, 0, 0.62, 'o');
      s.text(-6.3, 1, -1, '≤ pivot', 'g', s.between(7.2, 7.8), 18, { b: 1 });
      s.text(6.3, 1.4, 1, '≥ pivot', 'r', s.between(9.8, 10.4), 18, { b: 1 });
      s.text(0, 0.2, 3.2, s.t < 2 ? 'groups of 5, unsorted' : s.t < 4.6 ? 'each group sorted' : 'columns ordered by median', 'w', 1, 16, {
        b: 1,
        dy: 14,
      });
    },
  });
}
/* Scenes for single ideas inside a topic. Ids are the graph's idea ids, so 'CS161-T16.strassen' belongs to topic CS161-T16. */
{
  const { add, lerp, ease, clamp } = engine;

  add('STATS120B-T01.random-variable', {
    title: 'A random variable turns outcomes into numbers',
    seconds: 16,
    cam: { pitch: 0.5 },
    steps: [
      [0, 'Flip a coin three times. There are 8 equally likely outcomes.'],
      [3, 'Let X be the number of heads. X is a rule that sends each outcome to a number.'],
      [5, 'Drop every outcome onto its number.'],
      [10, 'Stack height ÷ 8 is the distribution: P(X = 0, 1, 2, 3) = 1/8, 3/8, 3/8, 1/8.'],
      [13, 'The mean is the balance point: E[X] = 1.5. X never equals its own mean here.'],
    ],
    draw(s) {
      const outcomes = ['TTT', 'TTH', 'THT', 'HTT', 'THH', 'HTH', 'HHT', 'HHH'],
        stacked = [0, 0, 0, 0],
        col = x => lerp(-4.2, 4.2, x / 3);
      for (let x = 0; x < 4; x++) {
        const a = s.between(3, 4);
        s.box(col(x), 0, 1.6, 1.7, 0.06, 1, 'd', a);
        s.text(col(x), 0, 2.5, `X = ${x}`, 'w', a, 15, { b: 1, dy: 10 });
      }
      outcomes.forEach((name, i) => {
        const x = [...name].filter(c => c === 'H').length,
          level = stacked[x]++,
          u = s.between(5 + i * 0.55, 6 + i * 0.55),
          from = [lerp(-5.2, 5.2, i / 7), 3.9, -1.6],
          to = [col(x), 0.1 + level * 0.62, 1.6];
        s.box(...from.map((v, k) => lerp(v, to[k], u) + (k === 1 ? Math.sin(u * Math.PI) * 0.4 : 0)), 1.15, 0.5, 0.7, u >= 1 ? 'c' : 'o', s.between(i * 0.2, i * 0.2 + 0.5), name, { s: 13 });
      });
      [1, 3, 3, 1].forEach((n, x) => s.text(col(x), 0.35 + n * 0.62, 1.6, `${n}/8`, 'o', s.between(10 + x * 0.3, 10.6 + x * 0.3), 17, { b: 1, dy: -8 }));
      const m = s.between(13, 14);
      s.line([0, 0, 1.6], [0, 2.9, 1.6], 'g', m, { w: 2.4, k: m });
      s.text(0, 2.95, 1.6, 'E[X] = 1.5', 'g', m, 16, { b: 1, dy: -6 });
    },
  });

  add('STATS120B-T15.likelihood-ratio', {
    title: 'Likelihood ratio test: how much worse is H₀?',
    seconds: 17,
    cam: { pitch: 0.2 },
    steps: [
      [0, 'Data: 8 successes in 10 trials. The curve is the likelihood of every possible p.'],
      [3.5, 'The peak is the MLE, p\u0302 = 0.8, with likelihood 0.302.'],
      [6.5, 'H₀ says p = 0.5. Its likelihood is only 0.044.'],
      [9.5, 'The ratio is 0.044 / 0.302 = 0.146. Near 1 is fine for H₀. Near 0 is bad.'],
      [12.5, 'For large n, −2 ln(ratio) is about χ² with 1 df. Here 3.85 is just above 3.84, so reject at 5%. With n = 10 this is rough.'],
    ],
    draw(s) {
      const A = { x0: -5, x1: 5, y0: 0, h: 3.8, X: [0, 1], Y: 0.33 },
        L = p => 45 * p ** 8 * (1 - p) ** 2,
        P = s.plot(A, L, 0),
        a = s.between(3.5, 4.5),
        b = s.between(6.5, 7.5),
        r = s.between(9.5, 10.5);
      s.axis(A, 0, [0, 0.2, 0.4, 0.5, 0.6, 0.8, 1], 1, 'p');
      s.path(P, 'c', 1, { k: s.between(0.3, 3), w: 2.6 });
      s.area(P, 'c', 0.12 * s.between(2, 3.5));
      for (const [p, k, colour, label] of [
        [0.8, a, 'g', 'L(0.8) = 0.302'],
        [0.5, b, 'o', 'L(0.5) = 0.044'],
      ]) {
        const x = s.px(A, p),
          y = s.py(A, L(p));
        s.line([x, 0, 0], [x, y, 0], colour, k, { w: 3, k });
        s.ball(x, y, 0, 0.12, colour, k);
        s.text(x - 0.2, y, 0, label, colour, k, 16, { b: 1, al: 'right', dy: -8 });
      }
      s.line([s.px(A, 0.5), s.py(A, L(0.5)), 0], [s.px(A, 0.5), s.py(A, L(0.8)), 0], 'r', r, { k: r, dash: 1 });
      s.line([s.px(A, 0.5), s.py(A, L(0.8)), 0], [s.px(A, 0.8), s.py(A, L(0.8)), 0], 'd', r, { k: r, dash: 1 });
      s.panel(-3.3, 1.9, 0.3, 3.1, 1.5, [['ratio = 0.146', 'w', 17], [s.t > 12.5 ? '−2 ln(ratio) = 3.85' : ' ', 'o', 15], [s.t > 13.5 ? 'cutoff 3.84' : ' ', 'd', 14]], 'o', r);
    },
  });

  add('CS161-T02.induction', {
    title: 'Induction: a line of dominoes',
    seconds: 16,
    cam: { pitch: 0.34 },
    steps: [
      [0, 'Claim P(n): 1 + 2 + ... + n = n(n+1)/2. One domino for each n.'],
      [3, 'Base case: push the first domino. P(1): 1 = 1·2/2.'],
      [5.5, 'Hypothesis: suppose domino k falls, so 1 + ... + k = k(k+1)/2.'],
      [8, 'Step: add k+1 to both sides. k(k+1)/2 + (k+1) = (k+1)(k+2)/2, so domino k+1 falls.'],
      [11, 'The step works for every k, so all of them fall. Miss either part and the line stands.'],
    ],
    draw(s) {
      const start = [3.2, 3.8, 4.4, 6.1, 8.8, 11.1, 11.6, 12.1];
      for (let i = 0; i < 8; i++) {
        const u = ease(clamp((s.t - start[i]) / 0.8)),
          angle = u * u * 1.18,
          x = -5 + i * 1.35,
          H = 1.9,
          W = 0.3,
          at = (dx, dy, z) => [x + dx * Math.cos(angle) + dy * Math.sin(angle), Math.max(0, dy * Math.cos(angle) - dx * Math.sin(angle) + W * Math.sin(angle)), z],
          colour = u > 0.02 ? (i === 0 ? 'g' : 'o') : 'c',
          front = [at(0, 0, 0.6), at(W, 0, 0.6), at(W, H, 0.6), at(0, H, 0.6)],
          back = front.map(p => [p[0], p[1], -0.6]);
        s.poly(back, colour, 0.12, 0.5);
        s.poly([back[2], back[3], front[3], front[2]], colour, 0.25, 0.9, 0.01);
        s.poly([back[0], back[3], front[3], front[0]], colour, 0.16, 0.7, 0.01);
        s.poly(front, colour, 0.22 + 0.2 * u, 1, 0.02);
        s.text(x + 0.15, 0, 1.2, ['1', '2', '...', 'k', 'k+1', '', '', '...'][i], u > 0.5 ? 'w' : 'd', 1, 16, { b: 1, dy: 14 });
      }
      s.text(0, 3.3, 0, s.t < 5.5 ? '1 + 2 + ... + n = n(n+1)/2' : s.t < 8 ? 'P(k) is true' : 'P(k) ⇒ P(k+1)', 'w', s.between(0.4, 1.2), 20, { b: 1 });
    },
  });

  add('CS161-T04.hash-table', {
    title: 'Hash table with chaining',
    seconds: 18,
    cam: { pitch: 0.5 },
    steps: [
      [0, 'Seven buckets. The hash function h(k) = k mod 7 picks one.'],
      [2.5, '15 mod 7 = 1, 31 mod 7 = 3, 12 mod 7 = 5. Each goes straight to its bucket.'],
      [7, '22 and 8 also land in bucket 1. Collisions join a chain.'],
      [11, 'Search for 8: hash once, then walk that chain only. Three comparisons.'],
      [14.5, 'With 5 keys in 7 buckets the load factor is 5/7. Expected cost is Θ(1 + load). If all keys collide it is Θ(n).'],
    ],
    draw(s) {
      const X = b => -4.8 + b * 1.6,
        keys = [
          [15, 2.6, 0],
          [31, 4, 0],
          [12, 5.4, 0],
          [22, 7.2, 1],
          [8, 9, 2],
        ];
      for (let b = 0; b < 7; b++) {
        const hot = b === 1 && s.t > 11.2 && s.t < 14.5;
        s.box(X(b), 0, -2, 1.3, 0.35, 0.9, hot ? 'o' : 'c', s.between(b * 0.12, 0.6 + b * 0.12), String(b), { s: 15, top: 1, hot: hot ? 1 : 0 });
      }
      for (const [k, t0, place] of keys) {
        const u = s.between(t0, t0 + 1.2),
          b = k % 7,
          z = -0.35 + place * 1.55,
          step = 11.6 + place * 0.9,
          looking = b === 1 && s.t > step && s.t < step + 0.9;
        if (s.t < t0 - 0.3) continue;
        if (u >= 1) s.line([X(b), 0.1, z - 1.2], [X(b), 0.1, z - 0.4], 'd', 1, { arr: 1 });
        s.box(lerp(0, X(b), u), lerp(3.2, 0.05, u), lerp(0, z, u), 1.1, 0.42, 0.7, looking || u < 1 ? 'o' : k === 8 && s.t > 14.2 ? 'g' : 'c', 1, String(k), { s: 16, hot: looking ? 1 : 0 });
        if (u < 1) s.text(0, 3.9, 0, `${k} mod 7 = ${b}`, 'o', 1, 18, { b: 1 });
      }
      s.text(0, 3.9, 0, s.t < 14.5 ? 'find 8: 8 mod 7 = 1' : 'load factor = 5/7', 'w', s.between(11, 11.6), 18, { b: 1 });
    },
  });

  add('CS161-T13.counting-sort', {
    title: 'Counting sort places each key without comparing',
    seconds: 21,
    cam: { pitch: 0.46 },
    steps: [
      [0, 'Sort 3, 1, 4, 1, 0, 3. The keys are between 0 and 4.'],
      [2, 'Count how many times each key appears.'],
      [6, 'Running totals: entry k is now the last position for key k.'],
      [9, 'Scan the input from the right. Place each key at its total, then lower the total by 1.'],
      [18, 'Sorted in Θ(n + k). Equal keys kept their order, so the sort is stable.'],
    ],
    draw(s) {
      const input = [3, 1, 4, 1, 0, 3],
        X = i => -3.75 + i * 1.5,
        C = k => -3 + k * 1.5,
        counted = s.count(2.2, 0.6, 5) + 1,
        counts = [0, 0, 0, 0, 0];
      input.slice(0, Math.max(0, counted)).forEach(k => counts[k]++);
      if (s.t >= 6) {
        const done = s.count(6.2, 0.5, 3) + 1;
        for (let k = 1; k <= done; k++) counts[k] += counts[k - 1];
      }
      const totals = [1, 3, 3, 5, 6],
        moves = [5, 4, 3, 2, 1, 0].map((i, order) => {
          const place = totals[input[i]]--;
          return { i, place, t0: 9.2 + order * 1.45 };
        });
      moves.forEach(m => s.t > m.t0 + 1 && counts[input[m.i]]--);
      const now = moves.find(m => s.t >= m.t0 && s.t < m.t0 + 1.45);
      s.text(-5.2, 2.9, -1.8, 'input', 'd', 1, 14, { al: 'right' });
      s.text(-5.2, 1.4, 0, s.t < 6 ? 'count' : 'total', 'd', s.between(1.6, 2.2), 14, { al: 'right' });
      s.text(-5.2, 0.1, 1.8, 'output', 'd', s.between(8.4, 9), 14, { al: 'right' });
      for (let p = 0; p < 6; p++) {
        s.box(X(p), 0, 1.8, 1.25, 0.05, 0.9, 'd', s.between(8.4, 9));
        s.text(X(p), 0, 2.6, p + 1, 'd', s.between(8.4, 9), 13, { dy: 12 });
      }
      for (let k = 0; k < 5; k++) {
        const hot = (now && input[now.i] === k) || (s.t < 6 && counted > 0 && s.t > 2.2 && s.t < 5.8 && input[counted - 1] === k);
        s.box(C(k), 1.1, 0, 1.2, 0.55, 0.6, hot ? 'o' : 'c', s.between(1.4, 2), String(counts[k]), { s: 17, hot: hot ? 1 : 0 });
        s.text(C(k), 1.8, -0.3, `key ${k}`, 'd', s.between(1.4, 2), 13, { dy: -7 });
      }
      input.forEach((k, i) => {
        const m = moves.find(q => q.i === i),
          u = s.between(m.t0, m.t0 + 1.1);
        s.box(lerp(X(i), X(m.place - 1), u), lerp(2.6, 0.06, u) + Math.sin(u * Math.PI) * 0.3, lerp(-1.8, 1.8, u), 0.95, 0.55, 0.6, u >= 1 ? 'g' : now === m || (s.t < 6 && counted - 1 === i && s.t > 2.2) ? 'o' : 'c', s.between(i * 0.15, 0.5 + i * 0.15), String(k), { s: 17 });
      });
    },
  });

  add('CS161-T16.strassen', {
    title: 'Strassen: 7 products instead of 8',
    seconds: 17,
    cam: { pitch: 0.36 },
    steps: [
      [0, 'Split each n × n matrix into four quarters. The plain method needs 8 products of size n/2.'],
      [3.5, 'Strassen combines quarters first, with 18 additions, and needs only 7 products.'],
      [7, 'Every product splits again, so the saving multiplies: 64 against 49.'],
      [10, 'After three levels it is 512 against 343.'],
      [13, 'T(n) = 7T(n/2) + Θ(n²) = Θ(n^2.81), against Θ(n³). Know why 7 beats 8, not the formulas.'],
    ],
    draw(s) {
      const levels = [
        [1, 1],
        [8, 7],
        [64, 49],
        [512, 343],
      ];
      for (const side of [0, 1]) {
        const cx = side ? 3.1 : -3.1,
          colour = side ? 'g' : 'c',
          start = side ? 3.5 : 0.3;
        s.text(cx, 4.6, 0, side ? 'Strassen' : 'plain', colour, s.between(start, start + 0.6), 19, { b: 1 });
        levels.forEach((n, level) => {
          const t0 = [0, start, 7, 10][level] + (level ? 0.4 : 0),
            a = level ? s.between(t0, t0 + 1) : s.between(start, start + 0.6),
            y = 3.5 - level * 1.12,
            shown = n[side],
            width = [0.5, 3.4, 4.6, 5.2][level],
            perRow = level === 3 ? 128 : [1, 8, 64][level];
          for (let i = 0; i < shown && a > 0; i++) {
            const x = cx + (shown > 1 ? lerp(-width / 2, width / 2, (i % perRow) / (perRow - 1)) + (level < 3 ? ((perRow - shown) * width) / (perRow - 1) / 2 : 0) : 0),
              row = Math.floor(i / perRow) * 0.13;
            if (level === 1) s.line([cx, y + 1.12, 0], [x, y, 0], colour, a * 0.5, { w: 1.2, gap: 0.2 });
            if (level < 2) s.ball(x, y, 0, level ? 0.17 : 0.24, colour, a);
            else s.line([x, y + 0.18 - row, 0], [x, y + (level === 3 ? 0.1 : -0.18) - row, 0], colour, a * 0.9, { w: level === 3 ? 1.1 : 2 });
          }
          if (level) s.text(cx, y - (level === 3 ? 0.36 : 0.24), 0, `${n[side]} product${n[side] > 1 ? 's' : ''}`, 'w', a, 15, { b: 1, dy: 14 });
        });
        s.text(cx, -1.05, 0, side ? 'n^2.81' : 'n³', colour, s.between(13, 13.8), 24, { b: 1 });
      }
    },
  });

  add('CS161-T27.kosaraju', {
    title: 'Strongly connected components with two searches',
    seconds: 20,
    cam: { pitch: 0.72 },
    steps: [
      [0, 'Which vertices can reach each other both ways?'],
      [2.5, 'First DFS from 1. Write down each vertex when it finishes: 5, 4, 3, 2, 1.'],
      [9, 'Reverse every edge. Cycles stay cycles, but the way out of a component is now closed.'],
      [11.5, 'Second DFS, starting with the last to finish. From 1 you reach only 3 and 2.'],
      [15, 'Next unvisited in that order is 4. It reaches 5. Components: {1, 2, 3} and {4, 5}.'],
    ],
    draw(s) {
      const P = { 1: [-4.6, 0.5, 1.4], 2: [-4.6, 0.5, -1.6], 3: [-1.6, 0.5, -0.1], 4: [1.6, 0.5, -0.1], 5: [4.8, 0.5, -0.1] },
        flip = s.t >= 9.8,
        E = [
          [1, 2],
          [2, 3],
          [3, 1],
          [3, 4],
        ].map(([u, v]) => (flip ? [v, u] : [u, v])),
        seen = s.t < 9 ? s.count(2.8, 0.55, 4) + 1 : 0,
        finished = s.t >= 2.8 ? clamp(Math.floor((s.t - 5.8) / 0.6) + 1, 0, 5) : 0,
        order = [5, 4, 3, 2, 1],
        second = { 1: 11.7, 3: 12.5, 2: 13.3, 4: 15.3, 5: 16.1 },
        fade = 1 - 0.75 * Math.sin(clamp((s.t - 9.2) / 1.2) * Math.PI);
      s.graph(P, E, {
        r: 0.46,
        node: k => {
          const n = +k;
          if (s.t >= second[n]) return [n < 4 ? 'g' : 'o', 1, 1];
          if (s.t >= 9) return ['c', 0, 1];
          return order.slice(0, finished).includes(n) ? ['d', 0, 1] : n <= seen ? ['o', 0.7, 1] : ['c', 0, 1];
        },
        edge: (u, v) => {
          const closed = s.t > 14 && flip && u === 4 && v === 3;
          return [closed ? 'r' : 'c', (closed ? 0.9 : 0.75) * fade, 2];
        },
        s: 18,
      });
      for (const [a, b, z] of [
        [4, 5, 0.32],
        [5, 4, -0.32],
      ])
        s.line([P[a][0], 0.5, P[a][2] + z], [P[b][0], 0.5, P[b][2] + z], 'c', 0.75 * fade, { arr: 1, gap: 0.55, w: 2 });
      s.text(-4.9, 2.9, -2, 'finish order', 'd', s.between(5.2, 5.8), 14, { al: 'left' });
      for (let i = 0; i < finished || (s.t >= 9 && i < 5); i++) s.box(-1.9 + i * 0.95, 2.55, -2, 0.75, 0.5, 0.4, second[order[i]] <= s.t ? (order[i] < 4 ? 'g' : 'o') : 'c', 1, String(order[i]), { s: 16 });
    },
  });

  add('CS161-T30.prim', {
    title: 'Prim-Jarnik grows one tree',
    seconds: 18,
    cam: { pitch: 0.72 },
    steps: [
      [0, 'Start anywhere, say A. Always add the lightest edge that leaves the tree.'],
      [3, 'From {A}: 1 or 3. Take A-B, weight 1.'],
      [6, 'From {A, B}: 3, 4 or 2. Take B-D, weight 2.'],
      [9, 'From {A, B, D}: 3, 4, 5 or 7. Take A-C, weight 3. Now B-C and C-D would close a cycle.'],
      [12.5, 'From {A, B, C, D}: 6 or 7. Take C-E, weight 6. Done.'],
      [15, 'Total 12, the same tree Kruskal finds. Kruskal joins many small trees, Prim grows one.'],
    ],
    draw(s) {
      const P = { A: [-4.6, 0.5, 0], B: [-1.6, 0.5, -1.9], C: [-1.6, 0.5, 1.9], D: [1.6, 0.5, 0], E: [4.6, 0.5, 1.9] },
        E = [
          ['A', 'B', 1],
          ['B', 'D', 2],
          ['A', 'C', 3],
          ['B', 'C', 4],
          ['C', 'D', 5],
          ['C', 'E', 6],
          ['D', 'E', 7],
        ],
        joined = { A: 0.6, B: 4.6, D: 7.6, C: 10.6, E: 14 },
        inTree = k => s.t >= joined[k],
        tree = { AB: 4.6, BD: 7.6, AC: 10.6, CE: 14 };
      s.graph(P, E, {
        r: 0.46,
        dir: 0,
        s: 18,
        node: k => (inTree(k) ? ['g', 1, 1] : ['c', 0, 1]),
        edge: (u, v) => {
          const since = tree[u + v];
          if (s.t >= since) return ['g', 1, 5];
          if (inTree(u) && inTree(v)) return ['d', 0.35, 1.4];
          if (inTree(u) || inTree(v)) return s.t >= since - 1.2 ? ['o', 1, 4] : ['o', 0.8, 2];
          return ['c', 0.4, 1.6];
        },
      });
      const total = [0, 1, 3, 6, 12][Object.values(tree).filter(t => s.t >= t).length];
      s.text(3.6, 2.2, -1.9, `weight ${total}`, 'w', s.between(1, 1.6), 20, { b: 1 });
    },
  });
}
/* ANIMATION VIEW: draws one playing animation in a box on a page's own canvas, with its caption, play button and step bar,
   and handles clicks and keys on it. The swarm adapter and the overlay below both build on it. */
class AnimationView {
  constructor({ reduced = false } = {}) {
    Object.assign(this, { reduced, player: null, open: 0, box: null, turn: { yaw: 0, pitch: 0 }, bottom: 0 });
  }
  useStyle(style) {
    if (style && style !== this.style) engine.setStyle((this.style = style));
  }
  load(id) {
    this.player = new Player(id);
    this.turn = { yaw: 0, pitch: 0 };
    if (this.reduced) this.player.finish();
  }
  /** size is 1 when open in full. At smaller sizes the box shrinks towards p, a point on the canvas. */
  drawBox(g, p, size, width, height) {
    const { theme, hex } = engine;
    const small = height < 300;
    const gap = small ? 4 : 14;
    const W = width - gap * 2;
    const H = height - gap - Math.max(32, this.bottom); // leaves the breadcrumb line, or the page's toolbar, free
    const foot = small ? 42 : 72;
    const x = p[0] - (W / 2) * size;
    const y = p[1] - (height / 2 - gap) * size;
    const box = (this.box = { x, y, size, W, H, foot, small });
    g.save();
    g.globalAlpha = this.open;
    g.translate(x, y);
    g.scale(size, size);
    g.fillStyle = theme.bg;
    g.fillRect(-gap, -gap, W + gap * 2, height); // the whole view, so nothing shows through
    this.corners(g, W, H);
    g.save();
    g.beginPath();
    g.rect(0, 0, W, H - foot);
    g.clip();
    this.player.draw(g, W, H - foot, { bare: true, yaw: Math.sin(this.player.clock * 0.25) * 0.16 + this.turn.yaw, pitch: this.turn.pitch });
    g.restore();
    this.drawControls(g, box, theme, hex);
    g.restore();
  }
  corners(g, W, H) {
    g.strokeStyle = engine.theme.k1;
    g.lineWidth = 2;
    for (const [cx, cy, sx, sy] of [
      [1, 1, 1, 1],
      [W - 1, 1, -1, 1],
      [W - 1, H - 1, -1, -1],
      [1, H - 1, 1, -1],
    ]) {
      g.beginPath();
      g.moveTo(cx + sx * 14, cy);
      g.lineTo(cx, cy);
      g.lineTo(cx, cy + sy * 14);
      g.stroke();
    }
  }
  drawControls(g, { W, H, foot, small }, theme, hex) {
    const { player } = this;
    const bar = this.bar({ W, H });
    // caption
    const font = small ? 11 : 14;
    g.font = `${font}px ${theme.font}`;
    g.textAlign = 'left';
    g.fillStyle = theme.w;
    this.wrap(g, player.caption, W - 48, small ? 1 : 2).forEach((line, i) => g.fillText(line, 24, H - foot + (small ? 9 : 16) + i * 18));
    // play or pause
    g.fillStyle = theme.k1;
    if (player.playing) {
      g.fillRect(24, bar.y - 5, 3.5, 10);
      g.fillRect(30, bar.y - 5, 3.5, 10);
    } else {
      g.beginPath();
      g.moveTo(24, bar.y - 6);
      g.lineTo(34, bar.y);
      g.lineTo(24, bar.y + 6);
      g.fill();
    }
    // position, with a tick where each step starts
    const at = bar.x + (player.time / player.seconds) * bar.w;
    g.fillStyle = hex('d', 0.4);
    g.fillRect(bar.x, bar.y - 1, bar.w, 2);
    g.fillStyle = theme.k1;
    g.fillRect(bar.x, bar.y - 1, at - bar.x, 2);
    g.fillStyle = theme.d;
    for (const s of player.steps.slice(1)) g.fillRect(bar.x + (s.at / player.seconds) * bar.w, bar.y - 4, 1.5, 8);
    g.save();
    g.translate(at, bar.y);
    g.rotate(Math.PI / 4);
    g.fillStyle = theme.k1;
    g.fillRect(-4, -4, 8, 8);
    g.restore();
  }
  bar({ W, H }) {
    return { x: 50, y: H - 18, w: W - 76 };
  }
  wrap(g, text, width, most) {
    const lines = [''];
    for (const word of text.split(' ')) {
      const next = (lines[lines.length - 1] + ' ' + word).trim();
      if (g.measureText(next).width <= width) lines[lines.length - 1] = next;
      else lines.push(word);
    }
    if (lines.length <= most) return lines;
    let last = lines[most - 1];
    while (g.measureText(last + '…').width > width) last = last.slice(0, -1);
    return [...lines.slice(0, most - 1), last + '…'];
  }
  /* ---- input: each returns true when it used the event ---- */
  /** Position inside the open animation, or null. */
  inside(x, y) {
    const b = this.box;
    if (!b || this.open < 0.5) return null;
    const px = (x - b.x) / b.size;
    const py = (y - b.y) / b.size;
    return px >= 0 && py >= 0 && px <= b.W && py <= b.H ? [px, py] : null;
  }
  /** Click the bar to jump, click anywhere else on the animation to play or pause. */
  click(x, y) {
    const at = this.inside(x, y);
    if (!at) return false;
    const bar = this.bar(this.box);
    if (at[1] > bar.y - 12 && at[0] > bar.x - 8) this.player.seek(((at[0] - bar.x) / bar.w) * this.player.seconds);
    else if (!this.reduced) this.player.toggle();
    return true;
  }
  /** Space plays or pauses. Up and down move one step. */
  key({ key }) {
    if (this.open < 0.5) return false;
    if (key === ' ') this.reduced ? this.player.finish() : this.player.toggle();
    else if (key === 'ArrowDown') this.player.goTo(this.player.step + 1);
    else if (key === 'ArrowUp') this.player.goTo(this.player.step - 1);
    else return false;
    return true;
  }
}
/* OVERLAY: opens an animation over any canvas view, growing out of the point that was clicked, for views that have no 3D
   world of their own. The page calls draw() after its own drawing and passes clicks and keys here first. */
class AnimationOverlay extends AnimationView {
  constructor(options) {
    super(options);
    Object.assign(this, { size: 0, closing: false, from: [0, 0] });
  }
  /** True from the moment it opens until it starts to close. */
  get active() {
    return !!this.player && !this.closing;
  }
  /** True when it hides the whole view, so the page can skip its own drawing. */
  get full() {
    return this.active && this.size >= 1;
  }
  show(id, x, y) {
    if (!engine.info(id)) return false;
    this.load(id);
    Object.assign(this, { size: 0, closing: false, from: [x, y] });
    return true;
  }
  /** Returns true if there was something to close. */
  close() {
    if (!this.active) return false;
    this.closing = true;
    return true;
  }
  /** bottom: pixels to keep free at the bottom, for a toolbar that sits over the canvas. */
  draw(g, { width, height, bottom = 0, dt = 0, style }) {
    if (!this.player) return;
    this.bottom = bottom;
    this.useStyle(style);
    this.size = engine.clamp(this.size + (this.closing ? -dt : dt) / 0.45, 0, 1);
    if (this.closing && this.size === 0) {
      this.player = this.box = null;
      return;
    }
    const size = engine.ease(this.size);
    this.open = Math.min(1, size * 2);
    if (this.size === 1) this.player.tick(dt);
    const mid = [width / 2, height / 2];
    const p = mid.map((m, i) => this.from[i] + (m - this.from[i]) * size);
    this.drawBox(g, p, Math.max(size, 0.02), width, height);
    if (this.size === 1) this.drawClose(g, width);
  }
  drawClose(g, width) {
    g.strokeStyle = engine.theme.w;
    g.lineWidth = 2;
    g.beginPath();
    g.moveTo(width - 40, 28);
    g.lineTo(width - 28, 40);
    g.moveTo(width - 28, 28);
    g.lineTo(width - 40, 40);
    g.stroke();
    this.closeAt = [width - 34, 34];
  }
  click(x, y) {
    if (!this.active) return false;
    const [cx, cy] = this.closeAt || [-99, -99];
    if (Math.hypot(x - cx, y - cy) < 26) this.close();
    else super.click(x, y);
    return true; // nothing under it should react
  }
  key(event) {
    if (!this.active) return false;
    if (event.key === 'Escape' || event.key === 'Backspace') return this.close();
    return super.key(event);
  }
}
/* Which animations belong to which Knowledge swarm node. The swarm's topics carry the course graph's ids ("T16"), so a topic
   finds its own animation by id, and renaming a topic changes nothing.
   Single ideas are matched by the subtopic's name. An idea whose subtopic isn't there goes directly under the topic. */
const SWARM_COURSES = { 'Stats 120B': 'STATS120B', 'CS 161': 'CS161', 'CS 171': 'CS171' };
const SWARM_IDEAS = {
  'STATS120B-T01.random-variable': ['Random variable'],
  'STATS120B-T15.likelihood-ratio': ['Likelihood ratio idea'],
  'CS161-T02.induction': ['Induction'],
  'CS161-T04.hash-table': ['Hash table', 'Arrays, lists, hash tables'],
  'CS161-T13.counting-sort': ['Counting sort'],
  'CS161-T16.strassen': ['Strassen'],
  'CS161-T27.kosaraju': ["Kosaraju's SCC algorithm"],
  'CS161-T30.prim': ['Prim'],
};
/* KNOWLEDGE SWARM ADAPTER: shows an animation at a swarm node. The node keeps its place in the swarm's 3D world, so the
   animation starts as a speck, unfolds as the camera flies in and folds up as it leaves.
   It reads the swarm's camera and focus and changes only one thing: lastAct, so the idle tour waits while you watch. */
class SwarmAnimations extends AnimationView {
  constructor({ reduced = false, courses = SWARM_COURSES, ideas = SWARM_IDEAS } = {}) {
    super({ reduced });
    Object.assign(this, { courses, ideas, node: null, cam: null });
  }

  /* ---- building the tree ---- */
  /** Ids of the animations for single ideas in a topic. topic is an entry of the swarm's TREE: { n, id, k }. */
  ideasIn(course, topic) {
    return Object.keys(this.ideas).filter(id => id.startsWith(`${this.courses[course]}-${topic.id}.`) && engine.info(id));
  }
  /** Extra nodes for a topic: its own animation, then ideas that have no subtopic to sit in. */
  topicNodes(course, topic) {
    const main = this.topicId(course, topic);
    const homeless = this.ideasIn(course, topic).filter(id => !(topic.k || []).some(sub => this.ideas[id].includes(sub.n)));
    return [main, ...homeless].filter(Boolean).map(id => ({ n: engine.info(id).title, k: [], anim: id }));
  }
  /** A subtopic's study materials, with its animations first. */
  materials(course, topic, subtopic, rest = []) {
    const ids = this.ideasIn(course, topic).filter(id => this.ideas[id].includes(subtopic));
    return [...ids.map(id => ['anim', 'Animation', engine.info(id).title, id]), ...rest];
  }
  /** The animation of a topic, or undefined. */
  topicId(course, topic) {
    const id = `${this.courses[course]}-${topic.id}`;
    return engine.info(id) && id;
  }
  /** The animation behind a study material: an animation itself, or a diagram, which plays its topic's animation. */
  materialId(mat) {
    if (!mat) return undefined;
    const id = mat[0] === 'anim' ? mat[3] : mat[0] === 'visual' ? (mat[2].match(/[A-Z0-9]+-T\d+/) || [])[0] : undefined;
    return engine.info(id) ? id : undefined;
  }
  /** The animation id of a swarm node, or undefined. */
  idOf(node) {
    return node && (node.anim || this.materialId(node.mat));
  }

  /* ---- every frame ---- */
  /** Returns true once the animation covers the view, so the page can leave out its own overlays. */
  draw(g, swarm, { project, width, height, panelWidth = 0, bottom = 0, dt = 0, style }) {
    this.bottom = bottom;
    this.useStyle(style);
    const id = this.idOf(swarm.focus);
    if (id && swarm.focus !== this.node) {
      this.node = swarm.focus;
      this.load(id);
    }
    this.box = null;
    this.open = 0;
    if (!this.node) return false;
    this.followDrag(swarm);
    const p = project(this.node.w);
    const size = p ? swarm.dist(this.node) / p[3] : 0; // 1 when the camera has arrived
    this.open = engine.ease((size - 0.5) / 0.4);
    if (this.open <= 0) {
      if (swarm.focus !== this.node) this.node = this.player = null;
      return false;
    }
    if (size > 0.8) this.player.tick(dt);
    if (id && this.player.playing) swarm.lastAct = performance.now() / 1000;
    this.drawBox(g, p, size, width - panelWidth, height);
    return this.open > 0.5;
  }
  /** Dragging the swarm also turns the animation. */
  followDrag({ cam, drag }) {
    if (drag && this.cam) {
      this.turn.yaw += cam.yaw - this.cam.yaw;
      this.turn.pitch = engine.clamp(this.turn.pitch + cam.pitch - this.cam.pitch, -0.4, 0.9);
    }
    this.cam = { yaw: cam.yaw, pitch: cam.pitch };
  }
  /** The steps, for the details panel. Returns false when the node has no animation. */
  drawPanel(g, node, x, y, width, bottom) {
    if (!this.idOf(node) || node !== this.node) return false;
    const { theme, hex } = engine;
    y += 14;
    this.player.steps.forEach((step, i) => {
      g.font = `12px ${theme.font}`;
      const lines = this.wrap(g, step.text, width - 12, 5);
      if (y + lines.length * 16 > bottom - 30) return;
      const now = i === this.player.step;
      g.fillStyle = now ? theme.k1 : hex('d', 0.3);
      g.fillRect(x, y - 11, 2, lines.length * 16);
      g.fillStyle = now ? theme.w : hex('w', 0.55);
      lines.forEach((line, j) => g.fillText(line, x + 10, y + j * 16));
      y += lines.length * 16 + 8;
    });
    g.font = `11px ${theme.font}`;
    g.fillStyle = hex('w', 0.5);
    g.fillText('Space plays, up and down step', x, bottom - 14);
    return true;
  }
}
/* PUBLIC API: what a page sees as CourseAnimations. */

/** One animation being watched: keeps the time and knows its steps. */
class Player {
  constructor(id, { playing = true, rate = 1, loop = true } = {}) {
    const scene = engine.info(id);
    if (!scene) throw new Error(`No animation called ${id}`);
    Object.assign(this, { id, playing, rate, loop, time: 0, clock: 0 });
    this.title = scene.title;
    this.seconds = scene.seconds;
    this.steps = scene.steps.map(([at, text]) => ({ at, text }));
  }
  /** Index of the step showing now. */
  get step() {
    return this.steps.reduce((now, s, i) => (this.time >= s.at - 0.001 ? i : now), 0);
  }
  get caption() {
    return this.steps[this.step].text;
  }
  play() {
    this.playing = true;
  }
  pause() {
    this.playing = false;
  }
  toggle() {
    this.playing = !this.playing;
  }
  /** Jump to a time in seconds. */
  seek(time) {
    this.time = engine.clamp(time, 0, this.seconds - 0.01);
  }
  /** While playing, a step starts from its beginning. While paused, it shows its finished state. */
  goTo(i) {
    i = engine.clamp(i, 0, this.steps.length - 1);
    const next = this.steps[i + 1];
    this.seek(this.playing ? this.steps[i].at + 0.02 : (next ? next.at : this.seconds - 0.4) - 0.02);
  }
  /** Show the finished picture and stop. Use it when the reader asked for reduced motion. */
  finish() {
    this.pause();
    this.seek(this.seconds - 0.5);
  }
  /** Move time on. Call once per frame with the seconds since the last frame. */
  tick(dt) {
    this.clock += dt;
    if (!this.playing) return;
    this.time += dt * this.rate;
    if (this.time < this.seconds) return;
    if (this.loop) this.time = 0;
    else this.finish();
  }
  draw(ctx, width, height, options = {}) {
    engine.draw(ctx, width, height, this.id, this.time, { clock: this.clock, ...options });
  }
}

const api = {
  version: '2.1.0',
  /** Every animation id, for example 'STATS120B-T05'. */
  ids: () => Object.keys(engine.scenes),
  /** { title, seconds, steps } or undefined. */
  info: id => engine.info(id),
  /** Draw one frame. options: yaw, pitch, zoom, bare (no background), lite (bold labels only), clock (slow idle motion). */
  draw: engine.draw,
  /** Playback for one animation: play, pause, seek, goTo, tick, draw. */
  player: (id, options) => new Player(id, options),
  /** Colour styles: ender, ultron, prometheus, matrix, dune. */
  styles: engine.styles,
  theme: engine.theme,
  setStyle: engine.setStyle,
  setTheme: engine.setTheme,
  /** Add your own scene, or replace one. */
  add: engine.add,
  /** The Knowledge swarm: which animation belongs to which node, and the adapter that shows it there. */
  swarmIdeas: SWARM_IDEAS,
  swarm: options => new SwarmAnimations(options),
  /** Shows an animation over any other canvas view: show(id, x, y), draw, click, key, close. */
  overlay: options => new AnimationOverlay(options),
  /** Lower-level parts, for pages that draw their own 3D scenes. */
  engine,
};
export default api;
