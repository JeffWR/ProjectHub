/* Copied from the course knowledge graph's website pack, as a module. Change it there too, so the study hub stays the same. */
/* KNOWLEDGE GRAPH VIEW: every topic, idea and relationship of the three courses on one canvas.
   What you already know is the centre. Each course is a sector, and topics sit further out the later they are taught.

   const graph = KnowledgeGraph.create({ data: COURSE_GRAPH });      // see create() for the options
   each frame:  graph.draw(ctx, width, height, seconds, dt, reduceMotion)
   input:       graph.move(x, y), graph.click(x, y), graph.wheel(dy, x, y), graph.key(event)
   from the page: graph.setSelected('CS161-T29'), graph.showCourse('CS161'), graph.back(), graph.play()

   No dependencies and no globals of the page. */
const TAU = Math.PI * 2;
const clamp = (x, a, b) => (x < a ? a : x > b ? b : x);
const lerp = (a, b, u) => a + (b - a) * u;
const hex = (c, a) => c + Math.round(clamp(a, 0, 1) * 255).toString(16).padStart(2, '0');
const angleBetween = (a, b) => Math.atan2(Math.sin(a - b), Math.cos(a - b));
const FONT = "'IBM Plex Sans',sans-serif";
const INK = '#f2f6f8';
const RED = '#ff4a3a';

/* How each kind of relationship reads, from either end, and how it is drawn. */
const KINDS = {
  needed_for: { wide: 2.6, name: 'Needed for', out: 'Leads to', into: 'Builds on', dash: [] },
  uses: { name: 'Uses', out: 'Uses', into: 'Used by', dash: [] },
  explains: { name: 'Explains', out: 'Explains', into: 'Explained by', dash: [7, 3] },
  same_idea_as: { name: 'Same idea', out: 'Same idea as', into: 'Same idea as', dash: [4, 4] },
  contrasts_with: { name: 'Contrast', out: 'Contrast with', into: 'Contrast with', dash: [1.5, 4] },
  case_of: { name: 'Special case', out: 'Special case of', into: 'Special case', dash: [10, 3, 2, 3] },
};

/* ---- layout: positions inside a rounded rectangle, worked out once ---- */
const ASPECT = 1.55;
const ROUND = 2.7; // 2 would be an ellipse, more fills the corners
const stretch = a => Math.pow(Math.pow(Math.abs(Math.cos(a)), ROUND) + Math.pow(Math.abs(Math.sin(a)), ROUND), -1 / ROUND);
const place = (r, a) => [r * stretch(a) * Math.cos(a), r * stretch(a) * Math.sin(a)];
const weekRadius = w => 0.33 + 0.6 * (w / 10);

function layout(courses, topics, links) {
  const total = topics.length;
  const order = [courses[0], ...courses.slice(1).sort((a, b) => b.topics.length - a.topics.length)]; // clockwise from the top
  let from = -Math.PI / 2 - (order[0].topics.length / total) * Math.PI;
  for (const c of order) {
    const span = (c.topics.length / total) * TAU;
    c.a0 = from;
    c.a1 = from + span;
    c.angle = from + span / 2;
    from += span;
    const weeks = {};
    c.topics.forEach(t => (weeks[t.week] = weeks[t.week] || []).push(t));
    for (const row of Object.values(weeks)) row.forEach((t, i) => (t.a = c.a0 + (span * (i + 0.5 + (t.week % 2 ? 0.2 : -0.2))) / row.length));
    [c.x, c.y] = place(0.19, c.angle);
  }
  for (const t of topics) {
    t.r = t.r0 = weekRadius(t.week);
    [t.x, t.y] = place(t.r, t.a);
  }
  const needs = links.filter(l => l.kind === 'needed_for' && l.a.kind === 'topic' && l.b.kind === 'topic' && l.a.course === l.b.course);
  const gap = 0.262;
  for (let step = 0; step < 600; step++) {
    const pull = step < 250 ? 0.012 * (1 - step / 250) : 0;
    for (const { a, b } of needs) {
      const d = angleBetween(b.a, a.a) * pull;
      a.a += d;
      b.a -= d;
    }
    for (const t of topics) [t.x, t.y] = place(t.r, t.a);
    for (let i = 0; i < topics.length; i++)
      for (let j = i + 1; j < topics.length; j++) {
        const p = topics[i], q = topics[j];
        const dx = (q.x - p.x) * ASPECT, dy = q.y - p.y;
        const d = Math.hypot(dx, dy) || 1e-3;
        if (d >= gap) continue;
        const push = ((gap - d) / d) * 0.3;
        p.x -= (dx * push) / ASPECT; p.y -= dy * push;
        q.x += (dx * push) / ASPECT; q.y += dy * push;
      }
    for (const t of topics) {
      const c = t.course, edge = 0.07 / Math.max(t.r, 0.3);
      t.a = c.angle + clamp(angleBetween(Math.atan2(t.y, t.x), c.angle), (c.a0 - c.a1) / 2 + edge, (c.a1 - c.a0) / 2 - edge);
      t.r = clamp(lerp(Math.hypot(t.x, t.y) / stretch(t.a), t.r0, step < 400 ? 0.03 : 0), 0.31, 0.95);
    }
  }
  for (const t of topics) [t.x, t.y] = place(t.r, t.a);
  // ideas face what they are related to
  for (const t of topics) {
    const wish = t.ideas.map((idea, i) => {
      let x = 0, y = 0;
      for (const l of idea.links) {
        const o = l.a === idea ? l.b : l.a, at = o.topic || o;
        if (at === t) continue;
        const d = Math.hypot(at.x - t.x, at.y - t.y);
        x += (at.x - t.x) / d;
        y += (at.y - t.y) / d;
      }
      return { idea, a: x || y ? Math.atan2(y, x) : (i / t.ideas.length) * TAU - Math.PI };
    }).sort((p, q) => p.a - q.a);
    const n = wish.length;
    let sx = 0, sy = 0;
    wish.forEach((w, i) => { const e = w.a - (i / n) * TAU; sx += Math.cos(e); sy += Math.sin(e); });
    const turn = Math.atan2(sy, sx);
    wish.forEach((w, i) => (w.idea.a = turn + (i / n) * TAU));
  }
}

class Graph {
  /** options:
      data        { courses:[{id,name}], topics:[{id,name,full,week,weight,practice}], ideas:[{id,name,about}], links:[[from, kind, to, why]] }
                  A topic's id starts with its course's id ("CS161-T29"), an idea's with its topic's ("CS161-T29.relaxation").
      colors()    { main, second, courses:[...] }, one colour per course in data order
      week()      the week being shown, setWeek(w) to change it. Without them the graph keeps its own week.
      state(id)   { ready: 0 to 1, taught: week } for a topic, or null when there is no review data
      animationOf(id)  the animation for a topic or idea, or undefined. playAnimation(id, x, y) opens it
      onSelect(topicId)   called when a topic is opened
      target()    id of the topic marked as target
      before      [{ name, topic }] what you know already, and the topic it feeds
      bottom()    pixels to keep free at the bottom, for a toolbar over the canvas */
  constructor(options) {
    const own = { week: 10 };
    this.o = {
      colors: () => ({ main: '#ff8a3a', second: '#5fd0ff', courses: ['#ff8a3a', '#5fd0ff', '#c9a6ff'] }),
      week: () => own.week, setWeek: w => (own.week = w), state: () => null,
      animationOf: () => undefined, playAnimation() {}, onSelect() {}, target: () => null, before: [], bottom: () => 0,
      ...options,
    };
    const { data } = this.o;
    this.byId = {};
    this.courses = data.courses.map((c, i) => (this.byId[c.id] = { ...c, kind: 'course', index: i, topics: [] }));
    this.topics = data.topics.map(t => {
      const course = this.byId[t.id.split('-')[0]];
      const n = (this.byId[t.id] = { ...t, kind: 'topic', course, ideas: [], links: [], open: 0 });
      n.number = course.topics.push(n);
      return n;
    });
    this.ideas = data.ideas.map(i => {
      const topic = this.byId[i.id.split('.')[0]];
      const n = (this.byId[i.id] = { ...i, kind: 'idea', topic, course: topic.course, links: [] });
      topic.ideas.push(n);
      return n;
    });
    this.links = data.links.map(([from, kind, to, why]) => {
      const l = { a: this.byId[from], b: this.byId[to], kind, why };
      l.across = l.a.course !== l.b.course;
      l.a.links.push(l);
      l.b.links.push(l);
      return l;
    });
    layout(this.courses, this.topics, this.links);
    // tie the topics nothing leads to straight to their course
    this.roots = this.topics.filter(t => !t.links.some(l => l.kind === 'needed_for' && l.b === t && !l.across));
    this.priors = this.o.before.map((p, i) => ({ name: p.name, kind: 'prior', to: this.byId[p.topic] })).filter(p => p.to);
    this.facts = this.links.filter(l => l.why && (l.across || l.kind !== 'needed_for'));
    this.busiest = this.ideas.slice().sort((p, q) => q.links.length - p.links.length).slice(0, 24);
    Object.assign(this, { cam: { x: 0, y: 0, s: 1 }, goal: { x: 0, y: 0, s: 1 }, sel: null, hover: null, kind: null, hits: [], rows: [], page: 0, flashes: [], fact: 0, factAt: 0, playing: false, playAt: 0, clock: 0, born: 0, size: '' });
  }

  /* ---- moving around ---- */
  get topic() {
    return this.sel && (this.sel.kind === 'idea' ? this.sel.topic : this.sel.kind === 'topic' ? this.sel : null);
  }
  /** Open a course, topic or idea by id. null goes back to everything. */
  setSelected(id) {
    const n = (id && this.byId[id]) || null;
    if (n === this.sel) return;
    this.sel = n;
    this.page = 0;
    this.born = this.clock;
    if (!n) this.goal = { x: 0, y: 0, s: 1 };
    else if (n.kind === 'course') {
      const xs = n.topics.map(t => t.x), ys = n.topics.map(t => t.y), pad = 0.28;
      const x0 = Math.min(...xs), x1 = Math.max(...xs), y0 = Math.min(...ys), y1 = Math.max(...ys);
      this.goal = { x: (x0 + x1) / 2, y: (y0 + y1) / 2 + 0.03, s: clamp(Math.min(2 / (x1 - x0 + pad), 2 / (y1 - y0 + pad)), 1, 2) };
    } else {
      const t = this.topic;
      this.goal = { x: t.x, y: t.y, s: n.kind === 'idea' ? 2.9 : 2.5 };
      this.o.onSelect(t.id);
    }
  }
  showCourse(id) {
    this.setSelected(id);
  }
  back() {
    if (this.kind) { this.kind = null; return true; }
    if (!this.sel) {
      const moved = this.goal.s !== 1;
      this.goal = { x: 0, y: 0, s: 1 };
      return moved;
    }
    this.setSelected(this.sel.kind === 'idea' ? this.sel.topic.id : null);
    return true;
  }
  /** Next or previous topic in teaching order. */
  step(by) {
    const now = this.topic ? this.topics.indexOf(this.topic) : by > 0 ? -1 : 0;
    this.setSelected(this.topics[(now + by + this.topics.length) % this.topics.length].id);
  }
  play() {
    this.playing = !this.playing;
    if (this.playing) { this.setSelected(null); this.o.setWeek(1); this.playAt = this.clock; }
  }

  /* ---- what is known, and what belongs together ---- */
  state(t) {
    return this.o.state(t.id) || { ready: null, taught: Math.max(1, t.week) };
  }
  look(t) {
    const s = this.state(t);
    return { ...s, learned: s.taught <= this.o.week(), shaky: s.ready !== null && s.ready > 0 && s.ready < 0.4 };
  }
  /** Everything a topic rests on (down) and everything that rests on it (up). */
  chain(t) {
    if (!t.chain) {
      const walk = (n, end, set) => {
        for (const l of n.links) if (l.kind === 'needed_for' && l[end === 'a' ? 'b' : 'a'] === n && l[end].kind === 'topic' && !set.has(l[end])) { set.add(l[end]); walk(l[end], end, set); }
        return set;
      };
      t.chain = { down: walk(t, 'a', new Set()), up: walk(t, 'b', new Set()) };
    }
    return t.chain;
  }

  /* ---- drawing ---- */
  draw(g, w, h, t, dt = 0, reduce = false) {
    this.clock += dt;
    this.reduce = reduce;
    this.c = this.o.colors();
    const foot = this.o.bottom();
    const H = h - foot;
    this.u = clamp(Math.min(w / 1180, H / 590), 1, 2); // text and marks grow with big monitors
    const u = this.u;
    this.side = w >= 820 && H >= 380 ? Math.round(300 * u) : 0;
    this.sheet = !this.side && H >= 520 ? Math.round(H * 0.42) : 0;
    const W = w - this.side, V = H - this.sheet;
    Object.assign(this, { w, h, W, V, H });
    const legend = this.side || this.sheet ? (this.sheet ? 60 : 34) * u : 0;
    this.V = V - legend; // the graph ends where the legend starts
    this.ax = (W / 2) * 0.955;
    this.ay = ((V - legend) / 2) * 0.89;
    this.cx = W / 2;
    this.cy = (V - legend) / 2 - 4 * u;
    this.rp = Math.min(this.ax / ASPECT, this.ay) * 0.074; // radius of a topic's ring of ideas, before zoom
    const { cam, goal } = this;
    const k = reduce ? 1 : 1 - Math.exp(-dt * 3);
    cam.x = lerp(cam.x, goal.x, k);
    cam.y = lerp(cam.y, goal.y, k);
    cam.s = Math.exp(lerp(Math.log(cam.s), Math.log(goal.s), k));
    this.runQuarter();
    this.hits = [];
    this.rows = [];
    this.settle(t, dt);
    const lit = this.lighting();
    g.save();
    g.beginPath();
    g.rect(0, 0, W, this.V);
    g.clip();
    this.drawRings(g);
    this.drawLinks(g, t, lit);
    this.drawCentre(g, t);
    this.drawTopics(g, t, lit);
    this.drawFlashes(g);
    this.drawLabels(g, lit);
    this.drawPlay(g);
    g.restore();
    if (legend) this.drawLegend(g, V);
    if (this.side) this.drawPanel(g, W, 0, this.side, H);
    else if (this.sheet) this.drawPanel(g, 0, V, w, this.sheet);
    this.drawTip(g);
    g.globalAlpha = 1;
    g.textAlign = 'start';
  }
  at(x, y) {
    return [this.cx + (x - this.cam.x) * this.ax * this.cam.s, this.cy + (y - this.cam.y) * this.ay * this.cam.s];
  }
  text(g, s, x, y, col, size, { bold = false, align = 'start', alpha = 1, font = FONT } = {}) {
    g.font = (bold ? '600 ' : '') + size + 'px ' + font;
    g.fillStyle = alpha === 1 ? col : hex(col, alpha);
    g.textAlign = align;
    g.fillText(s, x, y);
  }
  runQuarter() {
    const week = this.o.week();
    if (this.playing && this.clock - this.playAt > 1.1) {
      this.playAt = this.clock;
      if (week >= 10) this.playing = false;
      else this.o.setWeek(week + 1);
    }
    if (this.lastWeek !== undefined && week > this.lastWeek)
      for (const t of this.topics) { const s = this.state(t).taught; if (s > this.lastWeek && s <= week) this.flashes.push({ t, at: this.clock }); }
    this.lastWeek = week;
  }
  /** Where every node is on the canvas in this frame. */
  settle(t, dt) {
    const { cam, rp } = this;
    const zoomed = clamp((cam.s - 1.3) / 1.2, 0, 1);
    for (const c of this.courses) c.p = this.at(c.x, c.y);
    for (const n of this.topics) {
      n.p = this.at(n.x, n.y);
      const want = n === this.topic ? 1 : 0;
      n.open = this.reduce ? want : lerp(n.open, want, 1 - Math.exp(-dt * 4));
      const r = rp * cam.s * (1 + 0.05 * (n.weight - 2));
      n.ring = lerp(r, Math.max(r * 1.25, Math.min(this.W * 0.2, this.V * 0.27)), n.open);
    }
    // the open topic makes room: its neighbours slide out from under it
    for (const o of this.topics) if (o.open > 0.02) {
      const rx = (o.ring * 1.35 + 34 * this.u), ry = o.ring + 34 * this.u;
      for (const n of this.topics) {
        if (n === o) continue;
        const dx = (n.p[0] - o.p[0]) / rx, dy = (n.p[1] - o.p[1]) / ry, d = Math.hypot(dx, dy) || 0.01;
        const need = 1 + (n.ring / ry) * 0.8;
        if (d >= need * 1.6) continue;
        const to = lerp(d, need + (d / (need * 1.6)) * need * 0.6, o.open) / d;
        n.p = [o.p[0] + dx * rx * to, o.p[1] + dy * ry * to];
      }
    }
    for (const n of this.topics) {
      const sway = this.reduce ? 0 : Math.sin(t * 0.25 + n.number * 1.7) * 0.12;
      const wide = 1 + 0.35 * n.open;
      for (const i of n.ideas) i.p = [n.p[0] + Math.cos(i.a + sway) * n.ring * wide, n.p[1] + Math.sin(i.a + sway) * n.ring];
    }
    this.zoomed = zoomed;
  }
  /** Which nodes and links stand out: the hovered or selected one with its neighbours, a kind of link, or a fact being shown. */
  lighting() {
    const focus = (this.hover && this.hover.links && this.hover) || (this.sel && this.sel.links ? this.sel : null);
    const nodes = new Map(); // node -> 'self' | 'down' | 'up' | 'near'
    const links = new Set();
    if (focus) {
      if (focus.kind === 'topic') {
        const { down, up } = this.chain(focus);
        down.forEach(n => nodes.set(n, 'down'));
        up.forEach(n => nodes.set(n, 'up'));
        for (const l of this.links) if (l.kind === 'needed_for' && (nodes.get(l.a) === 'down' && (nodes.get(l.b) === 'down' || l.b === focus) || nodes.get(l.b) === 'up' && (nodes.get(l.a) === 'up' || l.a === focus))) links.add(l);
        for (const i of focus.ideas) { nodes.set(i, 'near'); if (focus === this.sel) i.links.forEach(l => links.add(l)); }
      } else nodes.set(focus.topic, 'near');
      focus.links.forEach(l => { links.add(l); const o = l.a === focus ? l.b : l.a; if (!nodes.has(o)) nodes.set(o, 'near'); });
      nodes.set(focus, 'self');
    } else if (this.kind) {
      for (const l of this.links) if (l.kind === this.kind) { links.add(l); nodes.set(l.a, 'near'); nodes.set(l.b, 'near'); }
    } else if (!this.sel) {
      const fact = this.currentFact();
      if (fact) { links.add(fact); this.factNodes = [fact.a, fact.b]; }
      return { focus: null, nodes, links, fact, dim: false };
    }
    return { focus, nodes, links, fact: null, dim: true };
  }
  /** With nothing selected, a different relationship is explained every few seconds. */
  currentFact() {
    if (this.playing || (!this.side && !this.sheet)) return null;
    if (this.clock - this.factAt > 6 && !this.reduce) { this.factAt = this.clock; this.fact++; }
    return this.facts[(this.fact * 97 + 11) % this.facts.length];
  }
  color(n) {
    return this.c.courses[n.course ? n.course.index : n.index];
  }

  drawRings(g) {
    const week = this.o.week(), { main } = this.c;
    const ring = r => {
      g.beginPath();
      for (let i = 0; i <= 96; i++) { const p = this.at(...place(r, (i / 96) * TAU)); i ? g.lineTo(p[0], p[1]) : g.moveTo(p[0], p[1]); }
    };
    // sectors
    for (const c of this.courses) {
      g.beginPath();
      const o = this.at(0, 0);
      g.moveTo(o[0], o[1]);
      for (let i = 0; i <= 40; i++) { const p = this.at(...place(1.03, lerp(c.a0, c.a1, i / 40))); g.lineTo(p[0], p[1]); }
      g.closePath();
      const far = Math.max(this.ax, this.ay) * this.cam.s * 1.1;
      const shade = g.createRadialGradient(o[0], o[1], 0, o[0], o[1], far);
      shade.addColorStop(0, hex(this.color(c), 0.02));
      shade.addColorStop(1, hex(this.color(c), 0.1));
      g.fillStyle = shade;
      g.fill();
      const a = this.at(...place(0.12, c.a0)), b = this.at(...place(1.03, c.a0));
      g.strokeStyle = hex(this.c.second, 0.16);
      g.lineWidth = 1;
      g.setLineDash([3, 7]);
      g.beginPath(); g.moveTo(...a); g.lineTo(...b); g.stroke();
      g.setLineDash([]);
    }
    for (let wk = 0; wk <= 10; wk += 2) {
      const now = wk === week || wk === week - 1;
      ring(weekRadius(wk) + 0.03);
      g.strokeStyle = hex(main, now ? 0.4 : 0.13);
      g.lineWidth = now ? 1.4 : 1;
      g.stroke();
    }
    const north = this.courses[0].a1; // the week numbers run along the first border
    for (let wk = 2; wk <= 10; wk += 2) {
      const p = this.at(...place(weekRadius(wk) + 0.03, north));
      this.text(g, 'W' + wk, p[0], p[1] - 4, main, 10 * this.u, { align: 'center', alpha: wk === week || wk === week - 1 ? 0.95 : 0.5 });
    }
  }
  curve(g, l) {
    const [x0, y0] = l.a.p, [x1, y1] = l.b.p;
    const bend = l.kind === 'needed_for' ? 0.1 : l.across ? 0.2 : 0.16;
    l.m = [(x0 + x1) / 2 - (y1 - y0) * bend, (y0 + y1) / 2 + (x1 - x0) * bend];
    g.moveTo(x0, y0);
    g.quadraticCurveTo(l.m[0], l.m[1], x1, y1);
  }
  spark(g, l, k, r, col = '#ffffff') {
    const j = 1 - k, [x0, y0] = l.a.p, [x1, y1] = l.b.p;
    g.fillStyle = col;
    g.beginPath();
    g.arc(j * j * x0 + 2 * j * k * l.m[0] + k * k * x1, j * j * y0 + 2 * j * k * l.m[1] + k * k * y1, r, 0, TAU);
    g.fill();
  }
  drawLinks(g, t, lit) {
    const { u } = this;
    // spokes from the centre to each course, and on to the topics that start a chain
    const o = this.at(0, 0);
    for (const c of this.courses) {
      const col = this.color(c), dim = lit.dim ? 0.4 : 1;
      g.strokeStyle = hex(col, 0.5 * dim);
      g.lineWidth = 1.6 * u;
      g.beginPath(); g.moveTo(...o); g.lineTo(...c.p); g.stroke();
      g.strokeStyle = hex(col, 0.2 * dim);
      g.lineWidth = u;
      g.beginPath();
      for (const n of this.roots) if (n.course === c) { g.moveTo(...c.p); g.lineTo(...n.p); }
      g.stroke();
    }
    // everything, quietly
    for (const c of this.courses)
      for (const [strong, alpha, width] of [[true, 0.34, 1.2], [false, 0.2, 0.8]]) {
        g.beginPath();
        for (const l of this.links) if (!l.across && l.a.course === c && (l.kind === 'needed_for') === strong) this.curve(g, l);
        g.strokeStyle = hex(this.color(c), lit.dim ? alpha * 0.28 : alpha);
        g.lineWidth = width * u;
        g.stroke();
      }
    g.beginPath();
    for (const l of this.links) if (l.across) this.curve(g, l);
    g.strokeStyle = hex(INK, lit.dim ? 0.08 : 0.34);
    g.lineWidth = u;
    g.setLineDash([4, 5]);
    g.stroke();
    g.setLineDash([]);
    if (!this.reduce && !lit.dim) this.links.forEach((l, i) => { if (l.across || i % 9 === 0) this.spark(g, l, (t * 0.09 + i * 0.377) % 1, 1.3 * u, hex('#ffffff', 0.7)); });
    // what matters now
    let i = 0;
    for (const l of lit.links) {
      const down = lit.nodes.get(l.a) === 'down' && l.kind === 'needed_for';
      const direct = !lit.focus || l.a === lit.focus || l.b === lit.focus;
      const col = lit.focus ? (l.across ? this.c.main : down ? INK : this.c.second) : lit.fact ? INK : l.across ? INK : this.color(l.a);
      g.strokeStyle = hex(col, direct ? 0.85 : 0.4);
      g.lineWidth = (direct ? 1.7 : 1.1) * u;
      g.setLineDash(KINDS[l.kind].dash.map(d => d * u));
      g.beginPath();
      this.curve(g, l);
      g.stroke();
      g.setLineDash([]);
      if (!this.reduce && (direct || i % 3 === 0) && i < 90) this.spark(g, l, (t * 0.3 + i * 0.29) % 1, 2 * u);
      i++;
    }
    for (const p of this.priors) {
      const a = Math.atan2(p.to.p[1] - o[1], p.to.p[0] - o[0]);
      p.p = [o[0] + Math.cos(a + 1.1) * 0.11 * this.ax * this.cam.s, o[1] + Math.sin(a + 1.1) * 0.16 * this.ay * this.cam.s];
      g.strokeStyle = hex(this.c.main, lit.dim ? 0.1 : 0.35);
      g.lineWidth = u;
      g.beginPath(); g.moveTo(...o); g.lineTo(...p.p); g.lineTo(...p.to.p); g.stroke();
    }
  }
  drawCentre(g, t) {
    const { u } = this, { main } = this.c, o = this.at(0, 0);
    const rx = this.ax * 0.075 * this.cam.s, ry = this.ay * 0.09 * this.cam.s;
    const glow = g.createRadialGradient(o[0], o[1], 0, o[0], o[1], rx * 1.8);
    glow.addColorStop(0, hex(main, 0.45));
    glow.addColorStop(1, hex(main, 0));
    g.fillStyle = glow;
    g.beginPath(); g.arc(o[0], o[1], rx * 1.8, 0, TAU); g.fill();
    g.strokeStyle = main;
    g.lineWidth = 1.5 * u;
    g.beginPath(); g.ellipse(o[0], o[1], rx * 0.6, ry * 0.6, 0, 0, TAU); g.stroke();
    g.fillStyle = main;
    g.beginPath(); g.arc(o[0], o[1], (4 + (this.reduce ? 0 : Math.sin(t * 2))) * u, 0, TAU); g.fill();
    this.hits.push({ x: o[0], y: o[1], r: Math.max(16, ry * 0.6), n: { kind: 'core', name: 'What you already know' } });
    for (const p of this.priors) {
      g.fillStyle = main;
      g.beginPath(); g.arc(p.p[0], p.p[1], 3.5 * u, 0, TAU); g.fill();
      this.hits.push({ x: p.p[0], y: p.p[1], r: 13 * u, n: p });
    }
  }
  drawTopics(g, t, lit) {
    const { u } = this, sel = this.topic, course = this.sel && this.sel.kind === 'course' ? this.sel : null;
    for (const n of this.topics) {
      const [x, y] = n.p;
      if (x < -n.ring * 2 || x > this.W + n.ring * 2 || y < -n.ring * 2 || y > this.V + n.ring * 2) continue;
      const look = this.look(n), role = lit.nodes.get(n), on = !!role;
      n.seen = look;
      const faint = course ? (n.course === course ? 1 : 0.25) : lit.dim && !on ? 0.3 : 1;
      const col = look.shaky ? RED : this.color(n);
      n.faint = faint;
      // ring, filled as far as the topic is ready
      g.fillStyle = hex(col, (look.learned ? 0.11 : 0.045) * faint);
      const rx = n.ring * (1 + 0.35 * n.open);
      g.beginPath(); g.ellipse(x, y, rx, n.ring, 0, 0, TAU); g.fill();
      g.strokeStyle = hex(role === 'down' ? INK : col, (on ? 0.8 : look.learned ? 0.42 : 0.24) * faint);
      g.lineWidth = (on ? 1.4 : 1) * u;
      g.stroke();
      if (look.ready) {
        g.strokeStyle = hex(col, 0.95 * faint);
        g.lineWidth = 2 * u;
        g.beginPath(); g.ellipse(x, y, rx, n.ring, 0, -Math.PI / 2, -Math.PI / 2 + TAU * look.ready); g.stroke();
      }
      if (look.shaky && !lit.dim) {
        g.strokeStyle = hex(RED, 0.3 + (this.reduce ? 0.2 : 0.3 * Math.sin(t * 4 + n.number)));
        g.lineWidth = u;
        g.beginPath(); g.ellipse(x, y, rx + 5 * u, n.ring + 5 * u, 0, 0, TAU); g.stroke();
      }
      // ideas, bigger when more is connected to them
      for (const i of n.ideas) {
        const near = lit.nodes.get(i), self = near === 'self' || this.hover === i || this.sel === i;
        const f = near || n === sel ? 1 : faint;
        const s = (1.3 + Math.min(i.links.length, 6) * 0.22 + n.open * 1.6 + this.zoomed * 0.6 + (self ? 1.6 : 0)) * u;
        if (n.open > 0.05) { g.strokeStyle = hex(col, 0.3 * n.open); g.lineWidth = u; g.beginPath(); g.moveTo(x, y); g.lineTo(...i.p); g.stroke(); }
        const twinkle = this.reduce ? 0.8 : 0.72 + 0.28 * Math.sin(t * 1.7 + i.a * 5 + n.number);
        if (look.learned) { g.fillStyle = hex(self ? INK : col, (near ? 1 : 0.95 * twinkle) * f); g.fillRect(i.p[0] - s, i.p[1] - s, 2 * s, 2 * s); }
        else { g.fillStyle = hex(col, 0.18 * f); g.strokeStyle = hex(self ? INK : col, (near ? 1 : 0.7) * f); g.lineWidth = u; g.beginPath(); g.rect(i.p[0] - s, i.p[1] - s, 2 * s, 2 * s); g.fill(); g.stroke(); }
        if (n.open > 0.3 || this.cam.s > 1.6 || near) this.hits.push({ x: i.p[0], y: i.p[1], r: Math.max(9, s + 6), n: i });
      }
      // the topic itself
      const s = (2 + n.weight * 0.5) * u * (1 + this.zoomed * 0.4);
      g.fillStyle = hex(on ? INK : col, (look.learned ? 1 : 0.65) * faint);
      g.fillRect(x - s, y - s, 2 * s, 2 * s);
      this.hits.push({ x, y, r: Math.max(s + 8, n.ring * (n.open > 0.3 ? 0.35 : 0.8)), n });
    }
    for (const c of this.courses) {
      const s = 5 * u;
      g.fillStyle = this.color(c);
      g.fillRect(c.p[0] - s, c.p[1] - s, 2 * s, 2 * s);
      this.hits.push({ x: c.p[0], y: c.p[1], r: 17 * u, n: c });
    }
    const target = this.byId[this.o.target()];
    if (target && target !== sel) this.brackets(g, target.p, target.ring + 6 * u + (this.reduce ? 0 : 2 * Math.sin(t * 4)));
    if (lit.fact) for (const n of this.factNodes) { g.strokeStyle = INK; g.lineWidth = 1.4 * u; g.beginPath(); g.arc(n.p[0], n.p[1], (7 + (this.reduce ? 0 : 1.5 * Math.sin(t * 3))) * u, 0, TAU); g.stroke(); }
  }
  brackets(g, [x, y], b) {
    g.strokeStyle = this.c.main;
    g.lineWidth = 2 * this.u;
    const k = 5 * this.u;
    for (const [i, j] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) { g.beginPath(); g.moveTo(x + i * b, y + j * (b - k)); g.lineTo(x + i * b, y + j * b); g.lineTo(x + i * (b - k), y + j * b); g.stroke(); }
  }
  drawFlashes(g) {
    this.flashes = this.flashes.filter(f => this.clock - f.at < 1.4);
    for (const f of this.flashes) {
      const k = (this.clock - f.at) / 1.4;
      g.strokeStyle = hex('#ffffff', 1 - k);
      g.lineWidth = 1.5;
      g.beginPath(); g.arc(f.t.p[0], f.t.p[1], f.t.ring + k * 30, 0, TAU); g.stroke();
    }
  }
  /** Names on two lines at most, the important ones first, and never over each other. */
  drawLabels(g, lit) {
    const { u, cam } = this, list = [], boxes = [];
    const size = Math.round(10.5 * u * clamp(Math.sqrt(cam.s), 1, 1.25) * 2) / 2;
    const inView = p => p[0] > 0 && p[0] < this.W && p[1] > 0 && p[1] < this.V;
    const add = (n, x, y, o) => list.push({ n, x, y, align: 'center', size, bold: false, col: '#dfe7ec', alpha: 0.9, ...o });
    for (const c of this.courses) {
      if (!inView(c.p)) continue;
      const up = Math.sin(c.angle) < -0.3;
      add(c, c.p[0], c.p[1] + (up ? -10 : 20) * u, { rank: 9, bold: true, size: 13 * u, col: this.color(c), one: c.name.toUpperCase(), alpha: 1 });
    }
    for (const p of this.priors) if (inView(p.p)) add(p, p.p[0], p.p[1] - 8 * u, { rank: 8, size: 10 * u, one: p.name, col: this.c.main });
    for (const n of this.topics) {
      if (!n.seen || !inView(n.p)) continue;
      const role = lit.nodes.get(n), strong = n === this.topic || n === this.hover || (lit.fact && this.factNodes.includes(n));
      if (n.faint < 0.5 && !strong) { add(n, n.p[0], n.p[1] + n.ring + size, { rank: 0.5, alpha: cam.s > 1.6 ? 0.45 : 0.28 }); continue; }
      add(n, n.p[0], n.p[1] + n.ring + size + 1, { rank: strong ? 10 : role ? 6 : 2 + n.weight / 3, bold: strong || role === 'self', col: strong ? '#ffffff' : n.seen.shaky ? '#ff8a80' : '#dfe7ec', alpha: strong || role ? 1 : n.seen.learned ? 0.88 : 0.6 });
    }
    for (const i of this.ideas) {
      const strong = i === this.hover || i === this.sel, open = i.topic.open > 0.4, near = lit.nodes.get(i) || (lit.fact && this.factNodes.includes(i));
      if (!inView(i.p) || !strong && !open && !near && (cam.s < 2 || i.topic.faint < 0.5)) continue;
      if (this.kind && !strong && !open) continue;
      const right = i.p[0] >= i.topic.p[0], gap = 9 * u;
      add(i, i.p[0] + (right ? gap : -gap), i.p[1] + size * 0.35, { rank: strong ? 11 : open ? 7 : near ? (lit.fact ? 8 : 5) : 1, align: right ? 'left' : 'right', bold: strong, col: strong ? '#ffffff' : '#dfe7ec', alpha: strong || open || near ? 1 : 0.6, one: i.name });
    }
    list.sort((a, b) => b.rank - a.rank);
    const hit = q => boxes.some(b => q[0] < b[0] + b[2] && q[0] + q[2] > b[0] && q[1] < b[1] + b[3] && q[1] + q[3] > b[1]);
    for (const L of list) {
      g.font = (L.bold ? '600 ' : '') + L.size + 'px ' + FONT;
      const lines = L.one ? [L.one] : this.twoLines(L.n.name);
      const width = Math.max(...lines.map(s => g.measureText(s).width));
      let x = L.x, y = L.y;
      if (L.align === 'center') x = clamp(x, width / 2 + 4, this.W - width / 2 - 4);
      if (L.rank >= 7 && L.align !== 'center' && (L.align === 'left' ? x + width > this.W - 4 : x - width < 4)) {
        // no room beside it, so put the name under or over it
        L.align = 'center';
        x = clamp(L.n.p[0], width / 2 + 4, this.W - width / 2 - 4);
        y = L.n.p[1] + (L.n.p[1] > L.n.topic.p[1] ? L.size * 1.7 : -L.size * 0.9);
      }
      const left = L.align === 'center' ? x - width / 2 : L.align === 'left' ? x : x - width;
      if (L.rank >= 7 && y > this.V - 4 && L.n.p[1] < this.V) y = this.V - 6 - (lines.length - 1) * L.size;
      const box = [left - 2, y - L.size, width + 4, lines.length * L.size * 1.08 + 3];
      if (box[0] > this.W || box[0] + box[2] < 0 || box[1] > this.V || y < 0) continue;
      if (L.rank < 10 && hit(box)) continue;
      boxes.push(box);
      g.lineJoin = 'round';
      g.strokeStyle = hex('#06080b', 0.75);
      g.lineWidth = 3 * u;
      g.textAlign = L.align;
      lines.forEach((s, i) => g.strokeText(s, x, y + i * L.size * 1.08));
      g.fillStyle = hex(L.col, L.alpha);
      lines.forEach((s, i) => g.fillText(s, x, y + i * L.size * 1.08));
    }
  }
  twoLines(name) {
    const words = name.split(' ');
    if (name.length <= 13 || words.length === 1) return [name];
    let best = [name];
    for (let i = 1; i < words.length; i++) {
      const cut = [words.slice(0, i).join(' '), words.slice(i).join(' ')];
      if (Math.max(cut[0].length, cut[1].length) < Math.max(...best.map(s => s.length))) best = cut;
    }
    return best;
  }
  /** Without a panel, the open topic's animation button sits on the graph. */
  drawPlay(g) {
    const n = this.sel && this.sel.links ? this.sel : null;
    if (!n || this.side || this.sheet || !this.animation(n)) return;
    const x = this.W / 2;
    this.button(g, x - 62, 8, 124, 28, 'Play animation', this.animation(n));
  }
  animation(n) {
    return this.o.animationOf(n.id) || (n.topic && this.o.animationOf(n.topic.id));
  }
  button(g, x, y, w, h, label, animation) {
    const on = this.over && this.over.animation === animation, { u } = this, { main } = this.c;
    g.fillStyle = on ? main : 'rgba(6,10,14,.92)';
    g.strokeStyle = main;
    g.lineWidth = 1;
    g.beginPath(); g.rect(x, y, w, h); g.fill(); g.stroke();
    const ink = on ? '#0a0a0a' : '#ffffff', s = h * 0.2;
    g.fillStyle = ink;
    g.beginPath(); g.moveTo(x + h * 0.4, y + h / 2 - s); g.lineTo(x + h * 0.4 + s * 1.6, y + h / 2); g.lineTo(x + h * 0.4, y + h / 2 + s); g.fill();
    this.text(g, label, x + h, y + h / 2 + 4 * u, ink, 11 * u, { bold: true });
    this.rows.push({ x, y: y - 4, w, h: h + 8, animation });
  }

  /* ---- legend: press a kind of relationship to see only that kind ---- */
  drawLegend(g, bottom) {
    const { u } = this, size = 11 * u, left = 14 * u;
    let x = left, y = bottom - (this.sheet ? 38 : 12) * u; // two rows on a phone
    const kinds = Object.keys(KINDS);
    g.font = size + 'px ' + FONT;
    const full = kinds.reduce((s, k) => s + g.measureText(`${KINDS[k].name} ${this.count(k)}`).width + 44 * u, 0) < this.W - 20;
    for (const k of kinds) {
      const label = full ? `${KINDS[k].name} ${this.count(k)}` : KINDS[k].name, on = this.kind === k, over = this.over && this.over.kindOfLink === k;
      g.font = (on ? '600 ' : '') + size + 'px ' + FONT;
      const width = g.measureText(label).width;
      if (this.sheet && k === 'same_idea_as') { x = left; y += 26 * u; }
      g.strokeStyle = on ? this.c.main : hex(INK, over ? 1 : 0.65);
      g.lineWidth = (KINDS[k].wide || 1.3) * u;
      g.setLineDash(KINDS[k].dash.map(d => d * u));
      g.beginPath(); g.moveTo(x, y - 4 * u); g.lineTo(x + 18 * u, y - 4 * u); g.stroke();
      g.setLineDash([]);
      this.text(g, label, x + 23 * u, y, on ? this.c.main : '#ffffff', size, { bold: on, alpha: on || over ? 1 : 0.72 });
      this.rows.push({ x: x - 5, y: y - 20 * u, w: width + 33 * u, h: 30 * u, kindOfLink: k });
      x += width + 44 * u;
    }
  }
  count(kind) {
    this.counts = this.counts || {};
    return (this.counts[kind] = this.counts[kind] || this.links.filter(l => l.kind === kind).length);
  }

  /* ---- panel: what you are looking at, and everything it connects to ---- */
  drawPanel(g, x0, y0, w, h) {
    const { u } = this, pad = 16 * u, x = x0 + pad, inner = w - pad * 2, end = y0 + h - 14 * u;
    const { main, second } = this.c;
    g.fillStyle = 'rgba(4,8,12,.78)';
    g.fillRect(x0, y0, w, h);
    g.strokeStyle = hex(second, 0.3);
    g.lineWidth = 1;
    g.beginPath();
    if (this.side) { g.moveTo(x0, y0); g.lineTo(x0, y0 + h); } else { g.moveTo(x0, y0); g.lineTo(x0 + w, y0); }
    g.stroke();
    let y = y0 + 26 * u;
    const head = s => { this.text(g, s.toUpperCase(), x, y, second, 10 * u, { bold: true }); y += 17 * u; };
    const say = (s, size, col, alpha, most, bold) => {
      const lines = this.wrap(g, s, inner, size * u, most, bold);
      lines.forEach((line, i) => this.text(g, line, x, y + i * size * 1.32 * u, col, size * u, { alpha, bold }));
      y += lines.length * size * 1.32 * u;
    };
    const row = (n, sub, col = this.color(n), tag = '') => {
      const lines = sub ? this.wrap(g, sub, inner - 12 * u, 11 * u, 2) : [];
      const tall = (17 + lines.length * 14 + (sub ? 4 : 0)) * u, over = this.over && this.over.go === n && Math.abs(this.over.y - (y - 13 * u)) < 2;
      if (y + tall - 12 * u > end) return false;
      if (over) { g.fillStyle = hex(second, 0.13); g.fillRect(x - 6 * u, y - 13 * u, inner + 12 * u, tall); }
      g.fillStyle = col;
      g.fillRect(x, y - 8 * u, 5 * u, 5 * u);
      this.text(g, this.clip(g, (tag ? tag + '  ' : '') + (n.name), inner - 12 * u, 12.5 * u), x + 12 * u, y - 1 * u, '#ffffff', 12.5 * u, { alpha: over ? 1 : 0.92 });
      lines.forEach((s, i) => this.text(g, s, x + 12 * u, y + (14 + i * 14) * u, '#ffffff', 11 * u, { alpha: 0.62 }));
      this.rows.push({ x: x - 6 * u, y: y - 13 * u, w: inner + 12 * u, h: tall, go: n });
      y += tall;
      return true;
    };
    const n = this.sel;
    const items = []; // [node, sub-line, heading]
    if (!n) {
      const fact = this.currentFact();
      if (this.kind) {
        head('Relationship');
        say(KINDS[this.kind].name, 17, '#ffffff', 1, 1, true);
        y += 10 * u;
        for (const l of this.links) if (l.kind === this.kind) items.push([l.a, `${KINDS[l.kind].out} ${l.b.name}. ${l.why}`, 'All ' + this.count(this.kind)]);
      } else {
        head('Everything');
        say(`${this.topics.length} topics, ${this.ideas.length} ideas, ${this.links.length} relationships`, 15, '#ffffff', 1, 2, true);
        y += 12 * u;
        if (fact) {
          head('Did you connect these?');
          row(fact.a);
          say(KINDS[fact.kind].out.toLowerCase(), 11, main, 1, 1);
          y += 4 * u;
          row(fact.b);
          say(fact.why, 12, '#ffffff', 0.75, 3);
          y = Math.max(y + 10 * u, y0 + (this.side ? 232 : 168) * u); // keeps the lists still while the facts change
        }
        const week = this.o.week();
        this.topics.filter(t => this.state(t).taught === week).slice(0, 6).forEach(t => items.push([t, '', 'Taught in week ' + week]));
        this.busiest.forEach(i => items.push([i, '', 'Most connected ideas', String(i.links.length)]));
      }
    } else if (n.kind === 'course') {
      head('Course');
      say(n.name, 17, this.color(n), 1, 1, true);
      const done = n.topics.filter(t => this.look(t).learned).length;
      say(`${n.topics.length} topics, ${done} taught by week ${this.o.week()}`, 12, '#ffffff', 0.7, 2);
      y += 10 * u;
      n.topics.forEach(t => items.push([t, '', 'Topics in order', String(t.number).padStart(2, '0')]));
    } else {
      const isTopic = n.kind === 'topic';
      head(isTopic ? `${n.course.name}, topic ${n.number}` : `Idea in ${n.topic.name}`);
      say(n.full || n.name, 15.5, '#ffffff', 1, 3, true);
      y += 3 * u;
      if (isTopic) {
        const s = this.look(n);
        say(`${n.week ? 'Week ' + n.week : 'Review before week 1'}, exam weight ${n.weight} of 3${s.ready === null ? '' : !s.learned ? ', not taught yet' : `, ${Math.round(s.ready * 100)}% ready`}`, 12, '#ffffff', 0.7, 2);
      } else say(n.about, 12.5, '#ffffff', 0.85, 5);
      const practice = (isTopic ? n : n.topic).practice || [];
      if (practice.length) say('Practice: ' + practice.join(', '), 11.5, second, 0.9, 2);
      y += 6 * u;
      const animation = this.animation(n);
      if (animation) { this.button(g, x, y - 6 * u, 126 * u, 28 * u, 'Play animation', animation); y += 44 * u; } else y += 8 * u;
      const groups = {};
      for (const l of n.links) {
        const out = l.a === n, o = out ? l.b : l.a, k = KINDS[l.kind][out ? 'out' : 'into'];
        (groups[k] = groups[k] || []).push([o, l.why, k]);
      }
      const rel = [].concat(...Object.values(groups));
      const ideas = isTopic ? n.ideas.map(i => [i, '', 'Ideas']) : [];
      const wide = rel.map(([o, why, k]) => [o, o.course !== n.course ? `${o.course.name}. ${why}` : why, k]);
      items.push(...ideas, ...wide);
    }
    // the list, a page at a time
    if (this.page >= items.length) this.page = 0;
    let title = '', i = this.page;
    for (; i < items.length; i++) {
      const [node, sub, group, tag] = items[i];
      const room = y + (group !== title ? 40 : 18) * u;
      if (room > end - (items.length - i > 1 ? 14 * u : 0)) break;
      if (group !== title) { if (title) y += 8 * u; head(group); title = group; }
      if (!row(node, sub, undefined, tag)) break;
    }
    if (i < items.length || this.page) {
      const next = i < items.length ? Math.max(i, this.page + 1) : 0, label = i < items.length ? `${items.length - i} more` : 'Back to the start';
      this.text(g, label, x0 + w - pad, y0 + h - 9 * u, second, 11 * u, { bold: true, align: 'right' });
      this.rows.push({ x: x0 + w - pad - 120 * u, y: y0 + h - 26 * u, w: 124 * u, h: 26 * u, page: next });
    }
  }
  wrap(g, s, width, size, most = 9, bold = false) {
    g.font = (bold ? '600 ' : '') + size + 'px ' + FONT;
    const lines = [''];
    for (const word of String(s).split(' ')) {
      const next = (lines[lines.length - 1] + ' ' + word).trim();
      if (g.measureText(next).width <= width) lines[lines.length - 1] = next;
      else lines.push(word);
    }
    if (lines.length <= most) return lines;
    return [...lines.slice(0, most - 1), this.clip(g, lines.slice(most - 1).join(' '), width, size, bold)];
  }
  clip(g, s, width, size, bold = false) {
    g.font = (bold ? '600 ' : '') + size + 'px ' + FONT;
    if (g.measureText(s).width <= width) return s;
    while (s && g.measureText(s + '…').width > width) s = s.slice(0, -1);
    return s.trimEnd() + '…';
  }

  drawTip(g) {
    const n = this.hover;
    if (!n || !n.p && n.kind !== 'core') return;
    if (n === this.sel) return;
    const { u } = this, p = n.p || this.at(0, 0), lines = [];
    if (n.kind === 'topic') {
      const s = this.look(n), c = this.chain(n);
      lines.push(`${n.course.name}, week ${n.week}${s.ready ? `, ${Math.round(s.ready * 100)}% ready` : ''}${s.shaky ? ', shaky' : ''}`);
      lines.push(`Rests on ${c.down.size}, leads to ${c.up.size}, holds ${n.ideas.length} ideas`);
    } else if (n.kind === 'idea') lines.push(...this.wrap(g, n.about, 250 * u, 11 * u, 3), `${n.links.length} relationship${n.links.length === 1 ? '' : 's'}, in ${n.topic.name}`);
    else if (n.kind === 'course') lines.push(`${n.topics.length} topics. Click to fly in`);
    else if (n.kind === 'prior') lines.push(`Your past course. It feeds ${n.to.name}`);
    else lines.push('Every course grows out from here');
    g.font = `600 ${13 * u}px ${FONT}`;
    let width = g.measureText(n.name).width;
    g.font = `${11 * u}px ${FONT}`;
    for (const s of lines) width = Math.max(width, g.measureText(s).width);
    width += 22 * u;
    const height = (26 + lines.length * 15) * u;
    let x = p[0] + 16 * u, y = p[1] - height - 10 * u;
    if (x + width > this.W - 6) x = Math.max(6, p[0] - width - 16 * u);
    if (y < 6) y = p[1] + 16 * u;
    g.fillStyle = 'rgba(6,10,14,.94)';
    g.fillRect(x, y, width, height);
    g.strokeStyle = hex(this.c.main, 0.6);
    g.lineWidth = 1;
    g.strokeRect(x, y, width, height);
    this.text(g, n.name, x + 11 * u, y + 18 * u, '#ffffff', 13 * u, { bold: true });
    lines.forEach((s, i) => this.text(g, s, x + 11 * u, y + (34 + i * 15) * u, '#ffffff', 11 * u, { alpha: 0.78 }));
  }

  /* ---- input ---- */
  rowAt(x, y) {
    return this.rows.find(r => x >= r.x && x <= r.x + r.w && y >= r.y && y <= r.y + r.h) || null;
  }
  onGraph(x, y) {
    return x < this.W && y < this.V;
  }
  move(x, y) {
    this.over = this.rowAt(x, y);
    this.hover = null;
    if (this.over) { if (this.over.go && this.over.go !== this.sel) this.hover = this.over.go; return; }
    if (!this.onGraph(x, y)) return;
    let best = 1e9;
    for (const h of this.hits) {
      const d = Math.hypot(h.x - x, h.y - y);
      if (d < h.r && d - (h.n.kind === 'idea' ? 6 : 0) < best) { best = d - (h.n.kind === 'idea' ? 6 : 0); this.hover = h.n; }
    }
  }
  click(x, y) {
    this.move(x, y);
    const row = this.over, n = this.hover;
    if (row) {
      if (row.animation) this.o.playAnimation(row.animation, x, y);
      else if (row.kindOfLink) { this.setSelected(null); this.page = 0; this.kind = this.kind === row.kindOfLink ? null : row.kindOfLink; }
      else if (row.page !== undefined) this.page = row.page;
      else { this.kind = null; this.setSelected(row.go.id); this.hover = null; }
      return;
    }
    if (!this.onGraph(x, y)) return;
    if (!n || n === this.sel) { this.back(); return; }
    this.kind = null;
    if (n.kind === 'core') { this.setSelected(null); this.goal = { x: 0, y: 0, s: 1 }; }
    else this.setSelected(n.kind === 'prior' ? n.to.id : n.id);
    this.hover = null;
  }
  wheel(dy, x, y) {
    const s = clamp(this.goal.s * Math.exp(-dy * 0.0015), 0.9, 6);
    if (x !== undefined && this.onGraph(x, y)) {
      const wx = this.cam.x + (x - this.cx) / (this.ax * this.cam.s), wy = this.cam.y + (y - this.cy) / (this.ay * this.cam.s), k = 1 - this.goal.s / s;
      if (dy < 0) { this.goal.x = clamp(lerp(this.goal.x, wx, k), -1, 1); this.goal.y = clamp(lerp(this.goal.y, wy, k), -1, 1); }
    }
    if (dy > 0 && s < 1.6) { this.goal.x *= 0.7; this.goal.y *= 0.7; }
    this.goal.s = s;
  }
  /** Left and right walk the topics in teaching order, Enter plays the animation, Escape goes back. True when it used the key. */
  key({ key }) {
    if (key === 'ArrowRight') this.step(1);
    else if (key === 'ArrowLeft') this.step(-1);
    else if (key === 'Enter' && this.sel && this.sel.links && this.animation(this.sel)) this.o.playAnimation(this.animation(this.sel), this.W / 2, this.V / 2);
    else if (key === 'Escape' || key === 'Backspace') return this.back();
    else return false;
    return true;
  }
}

export const KnowledgeGraph = { create: options => new Graph(options), KINDS };
