// Content (dummy-v1): builds the lessons and questions for each module. Today it loads
// starter packs and, when Analysis asks for more practice on a unit, makes fresh
// numeric variants from that unit's generators. A smarter Content agent would read
// lecture slides instead; the contract (it returns items) stays the same.
import { PACKS } from '../packs/index.js';
import { rng } from '../packs/mathutil.js';

export default {
	slug: 'content',
	impl: 'dummy-v1',
	kind: 'job',
	needs: ['modules', 'items'],
	defaults: {
		packs: ['stats-120b'],
		max_generated_per_unit: 30,
		default_request_count: 3
	},

	run(ctx, s, { packs = PACKS } = {}) {
		const effects = [];
		const notes = [];
		const existing = new Set(ctx.items.map((i) => `${i.module_id}|${i.key}`));
		const moduleBySlug = new Map(ctx.modules.map((m) => [m.slug, m]));

		// 1) make sure every pack named in the spec is loaded
		for (const slug of s.packs ?? []) {
			const p = packs[slug];
			if (!p) {
				notes.push(`No pack called "${slug}".`);
				continue;
			}
			const m = moduleBySlug.get(slug);
			effects.push({
				type: 'upsert_module',
				module: { slug: p.slug, title: p.title, priority: p.priority, meta: p.meta }
			});
			const missing = p.items.filter((i) => !m || !existing.has(`${m.id}|${i.key}`));
			if (missing.length) {
				effects.push({ type: 'upsert_items', module_slug: p.slug, items: missing });
				notes.push(`Added ${missing.length} items to ${p.title}.`);
			}
		}

		// 2) extra practice that Analysis asked for
		for (const req of ctx.run?.input?.requests ?? []) {
			const p = packs[req.module_slug];
			const gens = p?.generators?.[req.unit];
			if (!gens?.length) {
				notes.push(`Can't make more for ${req.module_slug} ${req.unit} yet.`);
				continue;
			}
			const m = moduleBySlug.get(req.module_slug);
			const made = ctx.items.filter(
				(i) => i.module_id === m?.id && i.unit === req.unit && i.key.startsWith('gen:')
			).length;
			const room = Math.max(0, s.max_generated_per_unit - made);
			const count = Math.min(room, req.count ?? s.default_request_count);
			const seed = `${ctx.run?.id ?? ctx.now}:${req.unit}`;
			const r = rng(seed);
			const items = [];
			for (let n = 0; n < count; n++) {
				const activity = gens[n % gens.length](r);
				items.push({
					key: `gen:${req.unit}:${made + n + 1}`,
					unit: req.unit,
					kind: 'question',
					position: 100 + made + n,
					est_seconds: 120,
					tags: ['numeric', 'generated'],
					activity
				});
			}
			if (items.length) {
				effects.push({ type: 'upsert_items', module_slug: req.module_slug, items });
				notes.push(`Made ${items.length} new ${req.unit} questions.`);
			} else notes.push(`${req.unit} already has ${made} extra questions (the cap).`);
		}

		return { effects, summary: notes.join(' ') || 'Everything is up to date.' };
	}
};
