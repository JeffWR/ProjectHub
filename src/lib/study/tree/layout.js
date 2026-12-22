// Tree helpers for the Study map: build the tree from flat nodes, lay it out as a radial
// mind map (leaves on the outer ring, each parent centred over its children), and find
// the path from any node back to the root. Pure, so it is unit tested.

export const ROOT = '__root__';

/** Flat rows (node_key, parent_key, position, title, ...) -> nested tree under one root. */
export function buildTree(rows, rootTitle = 'Study') {
	const byKey = new Map();
	const root = { node_key: ROOT, parent_key: null, kind: 'root', title: rootTitle, children: [] };
	byKey.set(ROOT, root);
	for (const r of rows) byKey.set(r.node_key, { ...r, children: [] });
	for (const r of rows) {
		const n = byKey.get(r.node_key);
		const p = byKey.get(r.parent_key ?? ROOT) ?? root;
		n.parent_key = p.node_key;
		p.children.push(n);
	}
	const sort = (n) => {
		n.children.sort(
			(a, b) => (a.position ?? 0) - (b.position ?? 0) || a.title.localeCompare(b.title)
		);
		n.children.forEach(sort);
	};
	sort(root);
	return { root, byKey };
}

/** Keys from the node up to (and including) the root. */
export function pathTo(byKey, key) {
	const out = [];
	let n = byKey.get(key);
	while (n) {
		out.push(n.node_key);
		n = n.parent_key ? byKey.get(n.parent_key) : null;
	}
	return out;
}

/**
 * Radial layout. Every leaf gets an equal slice of the circle, in tree order; a parent
 * sits at the middle angle of its first and last leaf. Rings: depth d sits at rings[d];
 * leaves always go on the outer ring so labels line up like a dendrogram. `gap` is the
 * empty space between top-level branches, in leaf slots.
 * Returns Map key -> { x, y, angle (radians, 0 = 12 o'clock, clockwise), r, depth, leaf }.
 */
export function radialLayout(root, { rings = [0, 120, 250, 380], gap = 2 } = {}) {
	const pos = new Map();
	const leaves = [];
	const walk = (n, depth) => {
		n._depth = depth;
		if (!n.children.length) leaves.push(n);
		else n.children.forEach((c) => walk(c, depth + 1));
	};
	walk(root, 0);
	// a little extra space between top-level branches so courses read as groups
	root.children.forEach((c, i) => {
		const mark = (n) => {
			n._branch = i;
			n.children.forEach(mark);
		};
		mark(c);
	});
	const many = root.children.length > 1;
	const breaks =
		leaves.filter((l, i) => i && l._branch !== leaves[i - 1]._branch).length + (many ? 1 : 0);
	const step = (2 * Math.PI) / Math.max(leaves.length + breaks * gap, 1);
	let a = many ? (gap * step) / 2 : 0;
	leaves.forEach((l, i) => {
		if (i && l._branch !== leaves[i - 1]._branch) a += gap * step;
		l._angle = a;
		a += step;
	});
	const maxDepth = Math.max(...leaves.map((l) => l._depth), 1);
	const ringAt = (d, leaf) =>
		leaf ? rings[Math.min(maxDepth, rings.length - 1)] : rings[Math.min(d, rings.length - 1)];
	const place = (n) => {
		n.children.forEach(place);
		if (n.children.length) {
			n._angle = (n.children[0]._angle + n.children[n.children.length - 1]._angle) / 2;
		}
		const leaf = !n.children.length;
		const r = n._depth === 0 ? 0 : ringAt(n._depth, leaf);
		pos.set(n.node_key, {
			x: r * Math.sin(n._angle),
			y: -r * Math.cos(n._angle),
			angle: n._angle,
			r,
			depth: n._depth,
			leaf
		});
	};
	place(root);
	return pos;
}

/** SVG path for a curved link from parent p to child c (both from radialLayout). */
export function linkPath(p, c) {
	if (p.r === 0) return `M0,0L${c.x.toFixed(1)},${c.y.toFixed(1)}`;
	const mid = (p.r + c.r) / 2;
	const pt = (ang, r) => `${(r * Math.sin(ang)).toFixed(1)},${(-r * Math.cos(ang)).toFixed(1)}`;
	return `M${pt(p.angle, p.r)}C${pt(p.angle, mid)} ${pt(c.angle, mid)} ${pt(c.angle, c.r)}`;
}

/** Leaf label placement: rotate along the spoke, flipped on the left half so it reads left to right. */
export function labelTransform(p, offset = 10) {
	const deg = (p.angle * 180) / Math.PI - 90;
	const left = p.angle > Math.PI;
	const r = p.r + offset;
	const x = r * Math.sin(p.angle);
	const y = -r * Math.cos(p.angle);
	return {
		transform: `translate(${x.toFixed(1)},${y.toFixed(1)}) rotate(${(left ? deg + 180 : deg).toFixed(2)})`,
		anchor: left ? 'end' : 'start'
	};
}
