// The runner: the only code that connects agents to the database. It wakes due agents,
// hands each the data it asked for ("needs"), and applies the effects it returns.
// Agents never touch the database themselves, which is what makes them swappable.
//
// It takes a db adapter (src/lib/study/core.js for Supabase; tests use an in-memory
// one), so the same runner can later run on the Mac or in an edge function.
import { AGENTS, JOB_AGENTS, implFor } from './agents/index.js';
import { settingsFor } from './spec.js';
import { activityProblem } from './activities.js';

export const EFFECT_TYPES = [
	'upsert_module',
	'upsert_items',
	'upsert_mastery',
	'write_plan',
	'queue_run',
	'note'
];

/** Queue due scheduled runs, then run pending ones until the queue is empty (or max). */
export async function runPending(db, { runner = 'browser', max = 8, now = () => new Date() } = {}) {
	await db.tick();
	const done = [];
	for (let i = 0; i < max; i++) {
		const run = await db.claim(runner, JOB_AGENTS);
		if (!run) break;
		done.push(await runOne(db, run, { now: now() }));
	}
	return done;
}

export async function runOne(db, run, { now = new Date() } = {}) {
	try {
		const row = await db.agent(run.agent);
		if (!row) throw new Error(`No agent called "${run.agent}"`);
		if (row.active === false) throw new Error(`${run.agent} is switched off`);
		const impl = implFor(run.agent, row.impl);
		if (!impl?.run) throw new Error(`No code for ${run.agent} ${row.impl}`);
		const settings = settingsFor(row.spec_md, impl.defaults);
		const ctx = await db.context(impl.needs ?? [], run, now);
		ctx.run = run;
		ctx.now = now.toISOString();
		ctx.today ??= localDate(now);
		const result = (await impl.run(ctx, settings, { spec: row.spec_md })) ?? {};
		const applied = await applyEffects(db, result.effects ?? [], {
			agent: run.agent,
			impl: row.impl,
			run
		});
		const output = {
			summary: result.summary ?? '',
			applied,
			version: row.version,
			...(ctx.through ? { through: ctx.through } : {})
		};
		await db.finish(run.id, output);
		return { ...run, status: 'done', output };
	} catch (e) {
		await db.fail(run.id, e.message ?? String(e));
		return { ...run, status: 'failed', error: e.message };
	}
}

export async function applyEffects(db, effects, { agent, impl = 'dummy-v1', run }) {
	const by = `${agent}:${impl}`;
	const applied = [];
	for (const fx of effects) {
		switch (fx.type) {
			case 'upsert_module': {
				const m = await db.upsertModule(fx.module, by);
				applied.push({ type: fx.type, slug: m.slug });
				break;
			}
			case 'upsert_items': {
				const m = await db.moduleBySlug(fx.module_slug);
				if (!m) {
					applied.push({ type: fx.type, error: `no module ${fx.module_slug}` });
					break;
				}
				const ok = [];
				const bad = [];
				for (const it of fx.items ?? []) (activityProblem(it.activity) ? bad : ok).push(it);
				if (ok.length) await db.upsertItems(m.id, ok, by);
				applied.push({
					type: fx.type,
					module: m.slug,
					count: ok.length,
					rejected: bad.map((b) => `${b.key}: ${activityProblem(b.activity)}`)
				});
				break;
			}
			case 'upsert_mastery':
				if (fx.rows?.length) await db.upsertMastery(fx.rows, by);
				applied.push({ type: fx.type, count: fx.rows?.length ?? 0 });
				break;
			case 'write_plan': {
				const p = await db.writePlan(
					{ date: fx.date, blocks: fx.blocks ?? [], notes: fx.notes ?? '' },
					by,
					run?.id
				);
				applied.push({ type: fx.type, date: fx.date, blocks: (fx.blocks ?? []).length, id: p?.id });
				break;
			}
			case 'queue_run':
				if (!AGENTS[fx.agent]) {
					applied.push({ type: fx.type, error: `no agent ${fx.agent}` });
					break;
				}
				await db.queueRun(fx.agent, `agent:${agent}`, fx.input ?? {});
				applied.push({ type: fx.type, agent: fx.agent });
				break;
			case 'note':
				applied.push({ type: 'note', text: fx.text });
				break;
			default:
				applied.push({ type: fx.type, error: 'unknown effect, ignored' });
		}
	}
	return applied;
}

/** Grade one answer with the Tutor the spec says to use. */
export function gradeWith(agentRow, item, response) {
	const impl = implFor('tutor', agentRow?.impl ?? 'dummy-v1');
	const settings = settingsFor(agentRow?.spec_md ?? '', impl.defaults);
	return {
		...impl.grade(item, response, settings),
		graded_by: `tutor:${agentRow?.impl ?? 'dummy-v1'}`
	};
}

export function localDate(d = new Date()) {
	return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}
