// node --test tests/unit/*.test.js  (pure functions from src/lib/company.js)
import test from 'node:test';
import assert from 'node:assert/strict';
import {
	payroll, nodeStats, beatsFor, cleanBeats, pickVoice, tally, pointsFor, opener, closer, PAY,
	DEFAULT_TREE, treeRows, buildTree, packageBranch, upgradePlan
} from '../../src/lib/company.js';
import { PERSONAS, personaText, TTS_VOICES } from '../../src/lib/personas.js';

const M = (slug, extra = {}) => ({ slug, name: slug, kind: 'manager', status: 'active', ...extra });
const B = (slug, priority, managers, extra = {}) => ({ slug, priority, status: 'active', managers, ...extra });
const P = (manager_slug, decision, i, extra = {}) => ({
	manager_slug, decision, decided_at: new Date(2026, 11, 1, 0, i).toISOString(), ...extra
});
const branchSum = (pay, tree) => tree.reduce((s, b) => s + pay[b.slug].share, 0);

test('default tree: Jeff\'s branches, several managers, slugs unique, connections point at real branches', () => {
	const names = DEFAULT_TREE.map((b) => b.name);
	for (const n of ['Ironman', 'Academics', 'Career', 'Content', 'Finances']) assert.ok(names.includes(n));
	for (const id of ['ironman', 'social', 'academics']) assert.ok(DEFAULT_TREE.some((b) => b.slug === id), `matches departments.js id ${id}`);
	assert.equal(DEFAULT_TREE.find((b) => b.slug === 'ironman').managers.length, 3);
	const { branches, managers } = treeRows();
	const slugs = [...branches, ...managers].map((x) => x.slug);
	assert.equal(new Set(slugs).size, slugs.length);
	for (const b of DEFAULT_TREE) for (const c of b.connections) assert.ok(branches.some((x) => x.slug === c.to), c.to);
	assert.ok(DEFAULT_TREE.find((b) => b.slug === 'ironman').connections.some((c) => c.to === 'social'));
});

test('no votes: branch pay follows priority and sums to 100; managers split their branch', () => {
	const tree = [B('a', 5, [M('a1'), M('a2')]), B('b', 1, [M('b1')])];
	const pay = payroll(tree, []);
	assert.ok(Math.abs(branchSum(pay, tree) - 100) < 0.2);
	assert.ok(pay.a.share > pay.b.share);
	assert.ok(pay.b.share >= PAY.FLOOR);
	assert.ok(Math.abs(pay.a1.share + pay.a2.share - pay.a.share) < 0.2);
	assert.equal(pay.a1.share, pay.a2.share);
	assert.match(pay.a.note, /priority alone/);
});

test('keeps raise pay at both levels; standouts never below plain keeps', () => {
	const tree = [B('a', 3, [M('a1'), M('a2')]), B('b', 3, [M('b1')]), B('c', 3, [M('c1')])];
	const pitches = [P('a1', 'keep', 1), P('a1', 'keep', 2), P('b1', 'keep', 1, { standout: true }), P('b1', 'keep', 2, { standout: true })];
	const pay = payroll(tree, pitches);
	assert.ok(pay.a.share > pay.c.share);
	assert.ok(pay.a1.share > pay.a2.share, 'the manager with keeps earns more inside its branch');
	assert.equal(pay.b.stats.standouts, 2);
	assert.ok(pay.b.share >= pay.a.share);
});

test('plateau: three votes without a keep cuts pay; a keep ends it', () => {
	const flat = [P('a1', 'park', 1), P('a1', 'drop', 2), P('a1', 'park', 3), P('a1', 'keep', 0)];
	assert.equal(nodeStats(flat).plateau, true);
	const pay = payroll([B('a', 3, [M('a1')]), B('b', 3, [M('b1')])], flat);
	assert.ok(pay.a.share < pay.b.share);
	assert.match(pay.a.note, /flat/);
	assert.equal(nodeStats([...flat, P('a1', 'keep', 9)]).plateau, false);
});

test('locked and paused', () => {
	const tree = [B('a', 3, [M('a1')], { pay_locked: true, pay_share: 50 }), B('b', 3, [M('b1'), M('b2', { status: 'paused' })]), B('c', 5, [M('c1')], { status: 'paused' })];
	const pay = payroll(tree, []);
	assert.equal(pay.a.share, 50);
	assert.equal(pay.a1.share, 50);
	assert.equal(pay.c.share, 0);
	assert.equal(pay.c1.share, 0);
	assert.equal(pay.b2.share, 0);
	assert.ok(Math.abs(pay.b1.share - 50) < 0.2);
});

test('buildTree and packageBranch: a branch lifts out with its connection points', () => {
	const nodes = [
		{ id: '1', kind: 'branch', slug: 'ironman', name: 'Ironman', connections: [{ to: 'content', gives: 'rides' }], pay_share: 40 },
		{ id: '2', kind: 'branch', slug: 'content', name: 'Content', connections: [{ to: 'ironman', gives: 'questions' }] },
		{ id: '3', kind: 'manager', slug: 'ironman-coach', parent_id: '1', name: 'Kona', user_id: 'u' }
	];
	const tree = buildTree(nodes);
	assert.equal(tree[0].managers.length, 1);
	const pkg = packageBranch(tree[0], tree, { pages: [{ href: '/training' }], lib: 'src/lib/training.js', provides: { recentActivities: 'src/lib/training.js' } });
	assert.deepEqual(pkg.code.pages, ['/training']);
	assert.equal(pkg.code.provides.recentActivities, 'src/lib/training.js');
	assert.equal(packageBranch(tree[0], tree).code, null);
	assert.equal(pkg.format, 'projecthub-branch/1');
	assert.deepEqual(pkg.connections.gives, [{ to: 'content', gives: 'rides' }]);
	assert.deepEqual(pkg.connections.takes, [{ from: 'content', gets: 'questions' }]);
	assert.equal(pkg.managers[0].user_id, undefined, 'no account ids in a package');
	assert.deepEqual(Object.keys(pkg.plug.ports), ['orders', 'calendar', 'report', 'budget'], 'the package carries its 4-port plug');
	assert.equal(packageBranch(tree[1], tree).plug, null, 'a branch with no plug yet packages without one');
	assert.equal(pkg.branch.pay_share, undefined);
});

test('beats: given beats are cleaned, plain text becomes beats', () => {
	assert.deepEqual(cleanBeats([{ say: ' hi ', show: { kind: 'nope' } }, { say: '' }, null]), [{ say: 'hi', show: null }]);
	const b = beatsFor({ title: 'T', beats: [{ say: 'one' }], evidence_url: 'https://x/s.png' });
	assert.equal(b[0].show.kind, 'title');
	assert.equal(b.at(-1).show.kind, 'image');
	const f = beatsFor({ title: 'Plan', pitch: '# head\n- first point\n- second\n- third\n- fourth', repo: 'JeffWR/ProjectHub', pr_number: 3 });
	assert.equal(f.length, 4);
	assert.equal(f[0].show.sub, 'ProjectHub · PR #3');
	assert.equal(f[1].say, 'head');
});

test('voices: exact name, then preferred, then any English', () => {
	const vs = [{ name: 'Zed', lang: 'de-DE' }, { name: 'Samantha', lang: 'en-US' }, { name: 'Daniel', lang: 'en-GB' }];
	assert.equal(pickVoice(vs, { name: 'Daniel' }).name, 'Daniel');
	assert.equal(pickVoice(vs, { prefer: ['nope', 'saman'] }).name, 'Samantha');
	assert.equal(pickVoice(vs, {}).name, 'Samantha');
	assert.equal(pickVoice([], {}), null);
});

test('tally, points and lines', () => {
	const t = tally([P('a1', 'keep', 1, { standout: true }), P('a1', 'drop', 2), { manager_slug: 'a1', decision: 'pending' }]);
	assert.deepEqual(t.a1, { keep: 1, park: 0, drop: 1, standout: 1 });
	assert.equal(pointsFor(40, 90), 36);
	assert.match(opener({ name: 'Kona', title: 'Coach' }, [1, 2], 'Ironman'), /Kona, your coach in Ironman\. 2 things/);
	assert.match(closer({ name: 'Kona' }, 20, 30), /raise to 30/);
	assert.match(closer({ name: 'Kona' }, 20, 20.2), /Kona out/);
});

test('every manager has a full persona, a natural voice and standing workers', () => {
	const { managers, workers } = treeRows();
	for (const m of managers) {
		const p = m.profile;
		for (const k of ['personality', 'style', 'role', 'opens', 'never']) assert.ok(p[k]?.length > 20, `${m.slug} ${k}`);
		assert.ok(p.tracks.length >= 3 && p.sources.length >= 1, m.slug);
		assert.ok(TTS_VOICES.includes(m.voice.tts), `${m.slug} voice`);
		assert.match(m.voice.google, /^[A-Z][a-z]+$/);
		assert.ok(m.voice.style.length > 40, `${m.slug} delivery`);
		assert.match(m.persona, /How they talk:/);
		assert.ok(!/log|type/i.test(p.sources.join(' ')), 'data comes from tools');
	}
	assert.ok(workers.length >= managers.length * 2);
	for (const w of workers) {
		assert.ok(managers.some((m) => m.slug === w._manager), w.slug);
		assert.ok(w.profile.role && w.profile.personality && w.profile.tracks.length, w.slug);
		assert.equal(w.kind, 'worker');
	}
	// voices differ inside each branch, so managers you hear back to back sound different
	for (const b of DEFAULT_TREE) {
		const v = b.managers.map((m) => m.voice.tts);
		assert.equal(new Set(v).size, v.length, b.slug);
	}
	const slugs = [...managers, ...workers].map((x) => x.slug);
	assert.equal(new Set(slugs).size, slugs.length);
	assert.equal(Object.keys(PERSONAS).length, managers.length);
});

test('buildTree nests workers under managers; packages carry them', () => {
	const nodes = [
		{ id: 'b', kind: 'branch', slug: 'x', connections: [] },
		{ id: 'm', kind: 'manager', slug: 'x-m', parent_id: 'b' },
		{ id: 'w', kind: 'worker', slug: 'x-m-w', parent_id: 'm', user_id: 'u' }
	];
	const t = buildTree(nodes);
	assert.equal(t[0].managers.length, 1);
	assert.equal(t[0].managers[0].workers[0].slug, 'x-m-w');
	const pkg = packageBranch(t[0], t);
	assert.equal(pkg.managers[0].workers[0].slug, 'x-m-w');
	assert.equal(pkg.managers[0].workers[0].user_id, undefined);
});

test('upgradePlan fills old managers once, keeps edits, adds missing workers', () => {
	const nodes = [
		{ id: 'b1', kind: 'branch', slug: 'ironman' },
		{ id: 'm1', kind: 'manager', slug: 'ironman-coach', parent_id: 'b1', profile: {}, voice: { name: 'Daniel' } },
		{ id: 'm2', kind: 'manager', slug: 'ironman-data', parent_id: 'b1', profile: { personality: 'mine' }, voice: {} },
		{ id: 'w1', kind: 'worker', slug: 'ironman-data-sync', parent_id: 'm2' }
	];
	const { patches, workers } = upgradePlan(nodes);
	assert.deepEqual(patches.map((p) => p.id), ['m1'], 'edited profile left alone');
	assert.equal(patches[0].patch.voice.tts, 'cedar');
	assert.equal(patches[0].patch.voice.name, 'Daniel', 'chosen browser voice kept');
	assert.match(patches[0].patch.persona, /endurance coach/);
	const ws = workers.map((w) => w.slug).sort();
	assert.deepEqual(ws, ['ironman-coach-recovery', 'ironman-coach-review', 'ironman-data-charts']);
	assert.ok(workers.every((w) => w.kind === 'worker' && w.parent_id && !('_manager' in w)));
	const again = upgradePlan([...nodes.map((n) => (n.id === 'm1' ? { ...n, ...patches[0].patch } : n)), ...workers.map((w, i) => ({ ...w, id: 'n' + i }))]);
	assert.equal(again.patches.length + again.workers.length, 0, 'idempotent');
	assert.equal(personaText({}), '');
});
