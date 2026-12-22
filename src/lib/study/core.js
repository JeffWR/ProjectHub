// The study core's data layer (Supabase). It stores, wakes and shows; it holds no study
// rules. `db` is the adapter the runner uses; the rest is what the pages call.
import { supabase } from '$lib/supabase';
import { DEFAULT_SPECS } from './defaults.js';
import { AGENT_INFO, DEFAULT_SCHEDULE } from './agents/index.js';
import { runPending, gradeWith, localDate } from './runner.js';
import { checkSpec } from './spec.js';

async function q(promise) {
	const { data, error } = await promise;
	if (error) throw new Error(error.message);
	return data;
}

const ITEM_COLS = 'id,module_id,key,unit,kind,activity,tags,est_seconds,position,retired';

// ── the runner's adapter ──────────────────────────────────────────────────────
export const db = {
	tick: () => q(supabase.rpc('study_tick')),
	async claim(runner, agents) {
		const r = await q(supabase.rpc('study_claim_run', { p_runner: runner, p_agents: agents }));
		return r?.id ? r : null;
	},
	finish: (id, output) =>
		q(
			supabase
				.from('study_runs')
				.update({ status: 'done', output, finished_at: new Date().toISOString() })
				.eq('id', id)
		),
	fail: (id, error) =>
		q(
			supabase
				.from('study_runs')
				.update({ status: 'failed', error, finished_at: new Date().toISOString() })
				.eq('id', id)
		),
	agent: (slug) => q(supabase.from('study_agents').select('*').eq('slug', slug).maybeSingle()),

	async context(needs, run, now) {
		const ctx = { today: localDate(now) };
		const want = new Set(needs);
		const jobs = [];
		if (want.has('modules'))
			jobs.push(
				q(supabase.from('study_modules').select('*').order('created_at')).then(
					(v) => (ctx.modules = v)
				)
			);
		if (want.has('items'))
			jobs.push(
				q(supabase.from('study_items').select(ITEM_COLS).limit(5000)).then((v) => (ctx.items = v))
			);
		if (want.has('mastery'))
			jobs.push(
				q(supabase.from('study_mastery').select('item_id,state,due_at,strength').limit(5000)).then(
					(v) => (ctx.mastery = Object.fromEntries(v.map((m) => [m.item_id, m])))
				)
			);
		if (want.has('directives'))
			jobs.push(
				q(supabase.from('study_directives').select('*').eq('active', true)).then(
					(v) => (ctx.directives = v)
				)
			);
		if (want.has('calendar'))
			jobs.push(busyToday(now).then((events) => (ctx.calendar = { events })));
		if (want.has('attempts')) {
			jobs.push(
				(async () => {
					const last = await q(
						supabase
							.from('study_runs')
							.select('output')
							.eq('agent', run.agent)
							.eq('status', 'done')
							.not('output->through', 'is', null)
							.order('finished_at', { ascending: false })
							.limit(1)
							.maybeSingle()
					);
					let query = supabase
						.from('study_attempts')
						.select('item_id,correct,score,response,created_at')
						.order('created_at')
						.limit(1000);
					if (last?.output?.through) query = query.gt('created_at', last.output.through);
					ctx.attempts = await q(query);
					ctx.through = ctx.attempts.at(-1)?.created_at ?? last?.output?.through ?? null;
				})()
			);
		}
		await Promise.all(jobs);
		return ctx;
	},

	async upsertModule(m, by) {
		return q(
			supabase
				.from('study_modules')
				.upsert(
					{
						slug: m.slug,
						title: m.title,
						priority: m.priority ?? 3,
						meta: m.meta ?? {},
						created_by: by
					},
					{ onConflict: 'user_id,slug' }
				)
				.select()
				.single()
		);
	},
	moduleBySlug: (slug) =>
		q(supabase.from('study_modules').select('*').eq('slug', slug).maybeSingle()),
	upsertItems: (moduleId, items, by) =>
		q(
			supabase.from('study_items').upsert(
				items.map((i) => ({
					module_id: moduleId,
					key: i.key,
					unit: i.unit ?? '',
					kind: i.kind ?? 'question',
					activity: i.activity,
					tags: i.tags ?? [],
					est_seconds: i.est_seconds ?? 60,
					position: i.position ?? 0,
					created_by: by
				})),
				{ onConflict: 'user_id,module_id,key' }
			)
		),
	upsertMastery: (rows, by) =>
		q(
			supabase.from('study_mastery').upsert(
				rows.map((r) => ({ ...r, updated_by: by, updated_at: new Date().toISOString() })),
				{ onConflict: 'user_id,item_id' }
			)
		),
	writePlan: (p, by, runId) =>
		q(
			supabase
				.from('study_plans')
				.insert({ date: p.date, blocks: p.blocks, notes: p.notes, made_by: by, run_id: runId })
				.select()
				.single()
		),
	queueRun: (agent, reason, input = {}) =>
		q(supabase.from('study_runs').insert({ agent, reason, input }))
};

// Today's busy time for the Planner. Reads the Calendar department's cal_items when it
// exists (PR 25: Apple Calendar + Canvas), else the older hq_events. Deadlines, all-day
// items and skipped or proposed blocks don't take up time.
async function busyToday(now) {
	const start = new Date(now.getFullYear(), now.getMonth(), now.getDate());
	const end = new Date(start.getTime() + 86400000);
	const cal = await supabase
		.from('cal_items')
		.select('title,starts_at,ends_at,kind,all_day,status')
		.lt('starts_at', end.toISOString())
		.gt('ends_at', start.toISOString())
		.in('status', ['planned', 'done'])
		.eq('all_day', false);
	if (!cal.error)
		return (cal.data ?? [])
			.filter((e) => !['deadline', 'milestone'].includes(e.kind))
			.map((e) => ({ title: e.title, start: e.starts_at, end: e.ends_at, kind: e.kind }));
	const { data } = await supabase
		.from('hq_events')
		.select('title,start,end,kind')
		.gte('start', start.toISOString())
		.lt('start', end.toISOString());
	return data ?? [];
}

// ── setup ─────────────────────────────────────────────────────────────────────
/** First visit: copy the default specs and schedule in, and ask Content then Planner to run. */
export async function ensureSetup() {
	const have = await q(supabase.from('study_agents').select('slug'));
	const missing = Object.keys(AGENT_INFO).filter((s) => !have.some((h) => h.slug === s));
	if (!missing.length) return false;
	const inserted = await q(
		supabase
			.from('study_agents')
			.upsert(
				missing.map((slug) => ({
					slug,
					name: AGENT_INFO[slug].name,
					impl: 'dummy-v1',
					spec_md: DEFAULT_SPECS[slug] ?? `# ${AGENT_INFO[slug].name}\n`
				})),
				{ onConflict: 'user_id,slug', ignoreDuplicates: true }
			)
			.select('slug')
	);
	if (!inserted?.length) return false; // another tab got there first
	await q(
		supabase
			.from('study_schedule')
			.upsert(DEFAULT_SCHEDULE, { onConflict: 'user_id,agent,trigger', ignoreDuplicates: true })
	);
	if (!have.length) {
		await db.queueRun('content', 'setup');
		await db.queueRun('planner', 'setup');
	}
	return true;
}

/** Set up if needed, then run whatever is due. Safe to call on every page load. */
export async function wake() {
	await ensureSetup();
	return runPending(db, { runner: 'browser' });
}

// ── Today ─────────────────────────────────────────────────────────────────────
export async function loadToday() {
	const today = localDate();
	const plan = await q(
		supabase
			.from('study_plans')
			.select('*')
			.eq('date', today)
			.order('created_at', { ascending: false })
			.limit(1)
			.maybeSingle()
	);
	const ids = [...new Set((plan?.blocks ?? []).flatMap((b) => b.steps))];
	const [items, attempts, tutor] = await Promise.all([
		ids.length ? q(supabase.from('study_items').select(ITEM_COLS).in('id', ids)) : [],
		plan
			? q(supabase.from('study_attempts').select('item_id,block_id,correct').eq('plan_id', plan.id))
			: [],
		q(supabase.from('study_agents').select('slug,impl,spec_md').eq('slug', 'tutor').maybeSingle())
	]);
	const byId = Object.fromEntries(items.map((i) => [i.id, i]));
	const blocks = (plan?.blocks ?? []).map((b) => {
		const doneIds = new Set(attempts.filter((a) => a.block_id === b.id).map((a) => a.item_id));
		const steps = b.steps.map((id) => byId[id]).filter(Boolean);
		return {
			...b,
			items: steps,
			doneIds: [...doneIds],
			done: steps.filter((s) => doneIds.has(s.id)).length,
			total: steps.length
		};
	});
	return { plan, blocks, tutor };
}

export const grade = gradeWith;

export function saveAttempt({ item, plan, block, response, feedback, seconds }) {
	return q(
		supabase.from('study_attempts').insert({
			item_id: item.id,
			plan_id: plan?.id ?? null,
			block_id: block?.id ?? null,
			response,
			correct: feedback.correct,
			score: feedback.score,
			seconds,
			feedback: { message: feedback.message, answer: feedback.answer ?? null },
			graded_by: feedback.graded_by
		})
	);
}

// ── the system page ───────────────────────────────────────────────────────────
export async function loadSystem() {
	const [agents, schedule, runs, directives, modules, items, mastery] = await Promise.all([
		q(supabase.from('study_agents').select('*').order('slug')),
		q(supabase.from('study_schedule').select('*').order('agent')),
		q(supabase.from('study_runs').select('*').order('created_at', { ascending: false }).limit(25)),
		q(
			supabase
				.from('study_directives')
				.select('*')
				.eq('active', true)
				.order('created_at', { ascending: false })
		),
		q(supabase.from('study_modules').select('*').order('created_at')),
		q(supabase.from('study_items').select('id,module_id,unit,kind,retired').limit(5000)),
		q(supabase.from('study_mastery').select('item_id,due_at,strength').limit(5000))
	]);
	const mem = Object.fromEntries(mastery.map((m) => [m.item_id, m]));
	const endOfDay = new Date();
	endOfDay.setHours(24, 0, 0, 0);
	const moduleStats = modules.map((m) => {
		const mine = items.filter((i) => i.module_id === m.id && !i.retired);
		const units = (m.meta?.units ?? []).map((u) => {
			const ui = mine.filter((i) => i.unit === u.key);
			const seen = ui.filter((i) => mem[i.id]);
			return {
				...u,
				items: ui.length,
				seen: seen.length,
				strength: seen.length
					? seen.reduce((t, i) => t + Number(mem[i.id].strength), 0) / seen.length
					: null
			};
		});
		return {
			...m,
			items: mine.length,
			seen: mine.filter((i) => mem[i.id]).length,
			due: mine.filter((i) => mem[i.id]?.due_at && new Date(mem[i.id].due_at) <= endOfDay).length,
			units
		};
	});
	return { agents, schedule, runs, directives, modules: moduleStats };
}

export async function saveSpec(agent, spec_md, note = '') {
	const problems = checkSpec(spec_md);
	if (problems.length) throw new Error(problems.join(' '));
	const version = (agent.version ?? 1) + 1;
	await q(
		supabase.from('study_agent_versions').insert({
			slug: agent.slug,
			version: agent.version ?? 1,
			spec_md: agent.spec_md,
			note: 'before edit'
		})
	);
	return q(
		supabase
			.from('study_agents')
			.update({ spec_md, version, updated_at: new Date().toISOString() })
			.eq('slug', agent.slug)
			.select()
			.single()
	);
}

export const specVersions = (slug) =>
	q(
		supabase
			.from('study_agent_versions')
			.select('*')
			.eq('slug', slug)
			.order('version', { ascending: false })
			.limit(10)
	);

export const updateSchedule = (id, patch) =>
	q(supabase.from('study_schedule').update(patch).eq('id', id).select().single());
export const runNow = (agent) => db.queueRun(agent, 'manual');

export async function addDirective(text, interpret) {
	const params = interpret ? interpret(text) : {};
	return q(
		supabase
			.from('study_directives')
			.insert({ text, params, until_date: params.until ?? null })
			.select()
			.single()
	);
}
export const dropDirective = (id) =>
	q(supabase.from('study_directives').update({ active: false }).eq('id', id));
