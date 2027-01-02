// Reads everything Shield looks at, with any Supabase client: the signed-in browser's, or
// the morning job's service client (which passes `userId`, because it skips row security).
// A table that isn't set up yet reads as empty, so Shield works with whatever is live.
import { addDays, zoned, nextLessons, composeDay } from './engine.js';
import { activePlans, unplanned } from '../academic/plan.js';

export const TZ = 'America/Los_Angeles';
const MISSING = new Set(['PGRST205', 'PGRST204', '42P01']);
export const isMissing = (e) =>
	!!e && (MISSING.has(e.code) || /does not exist|schema cache/i.test(e.message ?? ''));

async function rows(query, name) {
	const { data, error } = await query;
	if (!error) return data ?? [];
	if (isMissing(error)) return null;
	throw new Error(`${name}: ${error.message}`);
}

/**
 * @param sb a Supabase client
 * @param {{ now?: Date, date?: string, userId?: string|null, timeZone?: string, extraMarks?: any[] }} o
 */
export async function loadContext(sb, o = {}) {
	const timeZone = o.timeZone ?? TZ;
	const date = o.date ?? zoned(o.now ?? new Date(), timeZone).date;
	const mine = (q) => (o.userId ? q.eq('user_id', o.userId) : q);
	// a day either side, so the time zone can't cut an evening off
	const from = `${addDays(date, -1)}T00:00:00Z`;
	const to = `${addDays(date, 9)}T00:00:00Z`;
	const [sleep, training, acts, landmarks, apps, tasks, nodes, hqEvents, cal, marks, asks, saved, coursePlans, sessions] =
		await Promise.all([
			rows(
				sb
					.from('wellness_daily')
					.select('date,sleep_hours,sleep_score,resting_hr,hrv')
					.lte('date', date)
					.order('date', { ascending: false })
					.limit(15),
				'sleep'
			),
			rows(
				mine(sb.from('training_plan').select('id,date,sport,title,target_minutes,notes,done'))
					.gte('date', date)
					.lte('date', addDays(date, 8))
					.order('created_at'),
				'training plan'
			),
			rows(
				mine(sb.from('training_activities').select('id,sport,name,start,moving_time_s'))
					.gte('start', from)
					.lt('start', to),
				'activities'
			),
			rows(
				mine(sb.from('year_items').select('id,kind,day,end_day,area,title,detail,done'))
					.in('kind', ['landmark', 'plan'])
					.gte('day', addDays(date, -30))
					.order('day'),
				'calendar'
			),
			rows(mine(sb.from('career_applications').select('*')).order('position'), 'career'),
			rows(
				mine(sb.from('tasks').select('id,title,status,priority,est_time,is_hero,created_at')).in(
					'status',
					['todo', 'inprogress', 'review', 'archived']
				),
				'tasks'
			),
			rows(
				mine(
					sb
						.from('study_tree_nodes')
						.select('node_key,parent_key,course,kind,title,position,solves:content->>solves')
				),
				'study notes'
			),
			rows(
				mine(sb.from('hq_events').select('title,start,end,kind'))
					.gte('start', from)
					.lt('start', to),
				'schedule'
			),
			rows(
				mine(sb.from('cal_items').select('title,starts_at,ends_at,kind,all_day,status'))
					.gte('starts_at', from)
					.lt('starts_at', to),
				'calendar items'
			),
			rows(mine(sb.from('shield_marks').select('date,ref,mark')), 'Shield marks'),
			rows(mine(sb.from('shield_asks').select('*')).eq('open', true), 'Shield asks'),
			rows(
				mine(sb.from('shield_days').select('date,plan,made_by,created_at')).eq('date', date),
				'Shield day'
			),
			// one person's tables, without a user_id: only the HQ admin can read them
			rows(sb.from('academic_plan').select('course_id,published_at,plan'), 'course plans'),
			rows(
				sb.from('academic_sessions').select('topic_id,day,status').eq('day', date),
				'study sessions'
			)
		]);
	const plans = activePlans(coursePlans, nodes, date);
	const events = cal
		? cal
				.filter(
					(e) =>
						!e.all_day &&
						['planned', 'done'].includes(e.status) &&
						!['deadline', 'milestone'].includes(e.kind)
				)
				.map((e) => ({ title: e.title, start: e.starts_at, end: e.ends_at, kind: e.kind }))
		: (hqEvents ?? []);
	return {
		date,
		timeZone,
		// the time now, so nothing is placed in the past
		hour: zoned(o.now ?? new Date(), timeZone).hour,
		sleep: sleep ?? [],
		training: training ?? [],
		activities: (acts ?? []).map((a) => ({
			...a,
			date: zoned(new Date(a.start), timeZone).date,
			minutes: a.moving_time_s / 60
		})),
		landmarks: landmarks ?? [],
		apps: apps ?? [],
		tasks: tasks ?? [],
		nodes: unplanned(nodes, plans),
		plans,
		sessions: sessions ?? [],
		events,
		marks: [...(marks ?? []), ...(o.extraMarks ?? [])],
		asks: asks ?? [],
		saved: saved?.[0]?.plan ?? null,
		setUp: marks !== null && saved !== null, // false until supabase-shield.sql has been run
		contents: {}
	};
}

/** Notes for some lessons: { key: content }. */
export async function loadContents(sb, keys, userId = null) {
	if (!keys.length) return {};
	let q = sb.from('study_tree_nodes').select('node_key,content').in('node_key', keys);
	if (userId) q = q.eq('user_id', userId);
	const list = await rows(q, 'study notes');
	return Object.fromEntries((list ?? []).map((r) => [r.node_key, r.content ?? {}]));
}

/** Load, look at the notes of the lessons in line, and decide the day. */
export async function decide(sb, ctx, { userId = null, design }) {
	const keys = nextLessons(ctx, design.lessonsAhead).map((l) => l.key);
	ctx.contents = { ...ctx.contents, ...(await loadContents(sb, keys, userId)) };
	return design.finish(composeDay(ctx), ctx);
}
