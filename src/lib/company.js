// HQ Company model: a tree of branches and managers (CEO > branch > manager > worker), paid in tokens.
// Pure functions only (no Supabase), so `node --test tests/company.test.js` covers them.
// Design notes: docs/company-model.md.
import { PERSONAS, personaText } from './personas.js';
import { plugForPackage } from './ports.js';

// ── The starting tree. Every field is editable on /hq/company. ──
// CEO (Jeff) > branch (a field of his life) > managers he talks to > workers they hire.
// Managers pull their data from tools (Strava, Calendar, GitHub...): nothing here asks
// Jeff to type data in. Connections are the only links between branches, so any
// branch can be exported on its own (see packageBranch).
// Personality, speaking style, what each tracks, voice and standing workers live in
// src/lib/personas.js; M() joins them onto the manager.
const M = (slug, name, title, extra = {}) => {
	const who = PERSONAS[slug] ?? {};
	return {
		slug,
		name,
		title,
		persona: personaText(who.profile),
		profile: who.profile ?? {},
		voice: who.voice ?? {},
		skill: 'research',
		workers: (who.workers ?? []).map((w) => ({ ...w, persona: personaText(w.profile), skill: extra.skill ?? 'research' })),
		...extra
	};
};
export const DEFAULT_TREE = [
	{
		slug: 'ironman',
		name: 'Ironman',
		icon: 'bike',
		color: '#f97316',
		priority: 5,
		description: 'Training, data and planning for the Ironman.',
		connections: [{ to: 'social', gives: 'ride and race schedule, session highlights, numbers worth showing' }],
		managers: [
			M('ironman-coach', 'Kona', 'Coach'),
			M('ironman-data', 'Vector', 'Data analyst'),
			M('ironman-planner', 'Tempo', 'Personal planner')
		]
	},
	{
		slug: 'academics',
		name: 'Academics',
		icon: 'graduation-cap',
		color: '#38bdf8',
		priority: 4,
		description: 'Classes, deadlines, review and exam prep.',
		connections: [],
		managers: [
			M('academics-study', 'Ada', 'Study lead')
		]
	},
	{
		slug: 'career',
		name: 'Career',
		icon: 'briefcase',
		color: '#facc15',
		priority: 3,
		description: 'Internships, projects to show, applications.',
		connections: [{ to: 'social', gives: 'projects worth posting about' }],
		managers: [
			M('career-strategist', 'Atlas', 'Career strategist')
		]
	},
	{
		slug: 'social', // same id as the Social media department in src/lib/departments.js
		name: 'Content',
		icon: 'camera',
		color: '#ec4899',
		priority: 4,
		description: 'Build-in-public videos and posts.',
		connections: [{ to: 'ironman', gives: 'what viewers ask about, filming slots' }],
		managers: [
			M('content-ideas', 'Echo', 'Idea generation', { skill: 'produce' }),
			M('content-brand', 'Prism', 'Art style & branding', { skill: 'produce' })
		]
	},
	{
		slug: 'finances',
		name: 'Finances',
		icon: 'wallet',
		color: '#22c55e',
		priority: 2,
		description: 'Money: analysis, investing ideas, day-to-day suggestions.',
		connections: [],
		managers: [
			M('finances-analyst', 'Ledger', 'Financial analyst'),
			M('finances-assistant', 'Penny', 'Personal finance assistant')
		]
	},
	{
		slug: 'workshop',
		name: 'Workshop',
		icon: 'hammer',
		color: '#a3e635',
		priority: 2,
		description: 'The hub and the agents themselves, each change on its own branch.',
		connections: [],
		managers: [
			M('workshop-builder', 'Forge', 'Builder', { skill: 'code' })
		]
	}
];

// Rows for hq_agents: branches first (so managers can point at them).
export function treeRows(tree = DEFAULT_TREE) {
	const branches = tree.map(({ managers, ...b }) => ({ ...b, kind: 'branch' }));
	const managers = tree.flatMap((b) =>
		b.managers.map(({ workers, ...m }) => ({ ...m, kind: 'manager', color: b.color, icon: b.icon, _branch: b.slug }))
	);
	const workers = tree.flatMap((b) =>
		b.managers.flatMap((m) => (m.workers ?? []).map((w) => workerRow(w, m, b)))
	);
	return { branches, managers, workers };
}

const workerRow = (w, m, b) => ({
	...w,
	kind: 'worker',
	color: b.color,
	icon: b.icon,
	skill: w.skill ?? m.skill ?? 'research',
	_manager: m.slug
});

// The team was hired before personas and workers existed: what to change so it matches
// DEFAULT_TREE. Only touches people still on their default slug whose profile is empty
// (so anything Jeff edited stays), and adds standing workers a manager doesn't have yet.
// Returns { patches: [{id, patch}], workers: [{...row, parent_id}] }.
export function upgradePlan(nodes, tree = DEFAULT_TREE) {
	const bySlug = Object.fromEntries(nodes.map((n) => [n.slug, n]));
	const patches = [];
	const workers = [];
	for (const b of tree)
		for (const m of b.managers) {
			const row = bySlug[m.slug];
			if (!row || row.kind !== 'manager') continue;
			if (!row.profile || !Object.keys(row.profile).length)
				patches.push({
					id: row.id,
					patch: { profile: m.profile, persona: m.persona, voice: { ...m.voice, ...pickKeys(row.voice, ['name']) } }
				});
			for (const w of m.workers ?? [])
				if (!bySlug[w.slug]) {
					const { _manager, ...r } = workerRow(w, m, b);
					workers.push({ ...r, parent_id: row.id });
				}
		}
	return { patches, workers };
}
const pickKeys = (o, ks) => Object.fromEntries(ks.filter((k) => o?.[k]).map((k) => [k, o[k]]));

// Nodes (hq_agents rows) -> [{...branch, managers: [...]}], plus anything orphaned.
export function buildTree(nodes) {
	const branches = nodes.filter((n) => n.kind === 'branch');
	return branches.map((b) => ({
		...b,
		managers: nodes
			.filter((n) => n.kind === 'manager' && n.parent_id === b.id)
			.map((m) => ({ ...m, workers: nodes.filter((n) => n.kind === 'worker' && n.parent_id === m.id) }))
	}));
}

// A branch as a standalone package: the branch, its managers and its connection
// points (what it gives, what it takes). Import it into another HQ or run it alone.
// dept: the matching entry from src/lib/departments.js ORG, if any (its pages, lib file,
// SQL file, workers and provides/uses become the package's code section).
export function packageBranch(branch, allBranches, dept = null) {
	const takes = allBranches
		.filter((o) => o.slug !== branch.slug)
		.flatMap((o) => (o.connections ?? []).filter((c) => c.to === branch.slug).map((c) => ({ from: o.slug, gets: c.gives })));
	const strip = ({ id, user_id, parent_id, created_at, pay_share, pay_note, pay_locked, ...r }) => r;
	return {
		format: 'projecthub-branch/1',
		branch: strip({ ...branch, managers: undefined }),
		managers: (branch.managers ?? []).map((m) => ({ ...strip(m), workers: (m.workers ?? []).map(strip) })),
		connections: { gives: branch.connections ?? [], takes },
		// How the branch plugs into a core: its 4 ports and its score (src/lib/ports.js).
		plug: plugForPackage(branch.slug),
		code: dept
			? {
					pages: (dept.pages ?? []).map((p) => p.href),
					lib: dept.lib ?? null,
					sql: dept.sql ?? null,
					workers: dept.workers ?? [],
					provides: dept.provides ?? {},
					uses: dept.uses ?? {}
				}
			: null
	};
}

// ── Pay: tokens are pay ──────────────────────────────────────────────────────
// Two levels, like the tree.
// 1) Branch pay = its % of the nightly budget (the HQ share):
//      score = priority x impact x plateau, over all its managers' pitches
//      impact  = 0.6 + 0.8 x keepRate   (0.6 .. 1.4; no votes yet counts as 0.5 -> 1.0)
//                keepRate weights the last WINDOW votes: keep 1, standout keep 1.5,
//                park 0.4, drop 0 (capped at 1)
//      plateau = 0.6 when the last PLATEAU_VOTES votes had no keep (progress stalled)
//    normalised to 100, with a FLOOR per active branch so none is starved. A locked
//    branch keeps its hand-set %.
// 2) Inside a branch, managers split its pay by impact x plateau (their own votes).
export const PAY = { WINDOW: 10, PLATEAU_VOTES: 3, PLATEAU_FACTOR: 0.6, FLOOR: 5 };
const VOTE_VALUE = { keep: 1, park: 0.4, drop: 0 };

export function voteValue(p) {
	if (p.decision === 'keep' && p.standout) return 1.5;
	return VOTE_VALUE[p.decision] ?? 0;
}

export function nodeStats(pitches) {
	const decided = pitches
		.filter((p) => p.decision && p.decision !== 'pending')
		.sort((a, b) => new Date(b.decided_at ?? 0) - new Date(a.decided_at ?? 0));
	const recent = decided.slice(0, PAY.WINDOW);
	const keepRate = recent.length
		? Math.min(1, recent.reduce((s, p) => s + voteValue(p), 0) / recent.length)
		: 0.5;
	const last = decided.slice(0, PAY.PLATEAU_VOTES);
	const plateau = last.length >= PAY.PLATEAU_VOTES && !last.some((p) => p.decision === 'keep');
	return {
		votes: decided.length,
		keeps: decided.filter((p) => p.decision === 'keep').length,
		standouts: decided.filter((p) => p.standout).length,
		keepRate,
		plateau,
		impact: 0.6 + 0.8 * keepRate
	};
}

const growth = (s) => s.impact * (s.plateau ? PAY.PLATEAU_FACTOR : 1);

// tree: buildTree() output; pitches: all pitches (manager_slug).
// Returns {slug: {share, note, stats}} for every branch AND manager. Active branch
// shares sum to 100; each branch's managers sum to their branch's share.
export function payroll(tree, pitches) {
	const out = {};
	const of = (slugs) => pitches.filter((p) => slugs.includes(p.manager_slug));
	const active = tree.filter((b) => b.status !== 'paused');
	const locked = active.filter((b) => b.pay_locked && b.pay_share != null);
	const free = active.filter((b) => !(b.pay_locked && b.pay_share != null));
	const pool = Math.max(0, 100 - locked.reduce((s, b) => s + Number(b.pay_share), 0));
	for (const b of tree) if (b.status === 'paused') out[b.slug] = { share: 0, note: 'On leave: no pay.' };
	for (const b of locked) out[b.slug] = { share: Number(b.pay_share), note: 'Pay set by hand.' };
	const scored = free.map((b) => {
		const stats = nodeStats(of((b.managers ?? []).map((m) => m.slug)));
		const score = Math.max(1, Math.min(5, Number(b.priority) || 3)) * growth(stats);
		return { b, stats, score };
	});
	const floor = Math.min(PAY.FLOOR, scored.length ? pool / scored.length : 0);
	const rest = pool - floor * scored.length;
	const total = scored.reduce((s, x) => s + x.score, 0) || 1;
	for (const { b, stats, score } of scored)
		out[b.slug] = { share: round1(floor + (rest * score) / total), stats, note: payNote(stats) };
	// managers split their branch's pay
	for (const b of tree) {
		const ms = (b.managers ?? []).filter((m) => m.status !== 'paused');
		const parts = ms.map((m) => ({ m, stats: nodeStats(of([m.slug])) }));
		const sum = parts.reduce((s, x) => s + growth(x.stats), 0) || 1;
		for (const { m, stats } of parts)
			out[m.slug] = { share: round1(((out[b.slug]?.share ?? 0) * growth(stats)) / sum), stats, note: payNote(stats) };
		for (const m of (b.managers ?? []).filter((m) => m.status === 'paused'))
			out[m.slug] = { share: 0, note: 'On leave: no pay.' };
	}
	return out;
}

function payNote(s) {
	if (s.plateau) return `No keeps in the last ${PAY.PLATEAU_VOTES} votes, so pay is cut while progress is flat.`;
	if (!s.votes) return 'No votes yet: paid on priority alone.';
	const pct = Math.round(s.keepRate * 100);
	const star = s.standouts ? `, ${s.standouts} standout${s.standouts > 1 ? 's' : ''}` : '';
	return `${s.keeps} of ${s.votes} kept${star}: impact score ${pct}%.`;
}

const round1 = (x) => Math.round(x * 10) / 10;

// Window points a branch or manager gets tonight from the HQ budget share.
export const pointsFor = (payShare, budgetShare) =>
	round1(((Number(payShare) || 0) * (Number(budgetShare) || 0)) / 100);

// ── Pitches as spoken beats ─────────────────────────────────────────────────
// A beat = one spoken line + one picture: {say, show: {kind, ...}}
//   kind 'title' {text, sub}   'stat' {value, label, delta}   'list' {items}
//   'bars' {items:[{label, value}], unit}   'image' {url, caption}   'quote' {text}
// Agents send beats; older pitches (plain text) are turned into beats here.
export const BEAT_KINDS = ['title', 'stat', 'list', 'bars', 'image', 'quote'];

export function cleanBeats(beats) {
	if (!Array.isArray(beats)) return [];
	return beats
		.filter((b) => b && typeof b.say === 'string' && b.say.trim())
		.map((b) => ({
			say: b.say.trim().slice(0, 600),
			show: b.show && BEAT_KINDS.includes(b.show.kind) ? b.show : null
		}))
		.slice(0, 8);
}

export function beatsFor(p) {
	const given = cleanBeats(p.beats);
	if (given.length) {
		if (!given[0].show) given[0].show = { kind: 'title', text: p.title };
		if (p.evidence_url && !given.some((b) => b.show?.kind === 'image') && isImage(p.evidence_url)) {
			given.push({ say: 'Here is what it looks like.', show: { kind: 'image', url: p.evidence_url } });
		}
		return given;
	}
	// Fallback: one beat per sentence group of the plain-text pitch, max 4.
	const lines = (p.pitch || '')
		.split(/\n+/)
		.map((l) => l.replace(/^[-*#>\s]+/, '').trim())
		.filter(Boolean);
	const out = [{ say: p.title + '.', show: { kind: 'title', text: p.title, sub: where(p) } }];
	for (const l of lines.slice(0, 3)) out.push({ say: l, show: { kind: 'quote', text: l } });
	if (p.evidence_url && isImage(p.evidence_url))
		out.push({ say: 'Here is what it looks like.', show: { kind: 'image', url: p.evidence_url } });
	return out;
}

const isImage = (u) => /\.(png|jpe?g|gif|webp|svg)(\?|$)/i.test(u);
const where = (p) =>
	p.repo ? `${p.repo.split('/').pop()}${p.pr_number ? ' · PR #' + p.pr_number : ''}` : '';

// What a manager says when called in.
export function opener(m, pending, branchName = '') {
	const n = pending.length;
	const who = `${m.name}, your ${(m.title ?? '').toLowerCase()}${branchName ? ` in ${branchName}` : ''}`;
	if (!n) return `Morning Jeff, ${who}. Nothing new to pitch today; I'll keep working on what you kept.`;
	return `Morning Jeff, ${who}. ${n === 1 ? 'One thing' : `${n} things`} from last night.`;
}

export function closer(m, before, after) {
	if (before == null || after == null || Math.abs(after - before) < 0.5)
		return `Thanks Jeff. ${m.name} out.`;
	return after > before
		? `Thanks Jeff. With the raise to ${Math.round(after)} percent I'll push harder tonight.`
		: `Understood. Pay drops to ${Math.round(after)} percent; I'll focus on what you kept.`;
}

// ── Voices (Web Speech API; free, runs in the browser) ──────────────────────
export function pickVoice(voices, voice = {}) {
	if (!voices?.length) return null;
	if (voice.name) {
		const exact = voices.find((v) => v.name === voice.name);
		if (exact) return exact;
	}
	for (const want of voice.prefer ?? []) {
		const v = voices.find((x) => x.name.toLowerCase().includes(want.toLowerCase()));
		if (v) return v;
	}
	return voices.find((v) => /^en(-|_)/i.test(v.lang)) ?? voices[0];
}

// Tally of a meeting's votes per manager.
export function tally(pitches) {
	const t = {};
	for (const p of pitches) {
		if (!p.manager_slug || p.decision === 'pending') continue;
		const x = (t[p.manager_slug] ??= { keep: 0, park: 0, drop: 0, standout: 0 });
		x[p.decision] += 1;
		if (p.standout) x.standout += 1;
	}
	return t;
}
