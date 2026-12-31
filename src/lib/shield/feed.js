// What the calendar feed serves for one person: the last week and today. If the morning job
// hasn't run (or isn't set up), the first read after 7 AM makes the day.
import { loadContents, TZ } from './context.js';
import { addDays, zoned } from './engine.js';
import { runMorning } from './morning.js';
import { buildIcs } from './ics.js';
import { sha256 } from './sha.js';

/** The feed for a token, or null when no feed has it. */
export async function serveFeed(sb, token, now = new Date()) {
	if (!/^[A-Za-z0-9_-]{40,}$/.test(token ?? '')) return null;
	const { data: feed, error } = await sb
		.from('shield_feeds')
		.select('user_id')
		.eq('token_hash', await sha256(token))
		.maybeSingle();
	if (error) throw new Error(error.message);
	if (!feed) return null;
	const userId = feed.user_id;
	const { date, hour } = zoned(now, TZ);
	if (hour >= 7) await runMorning(sb, userId, now);
	const from = addDays(date, -7);
	const q = (t, cols) => sb.from(t).select(cols).eq('user_id', userId).gte('date', from);
	const [days, marks] = await Promise.all([
		q('shield_days', 'date,plan,created_at').order('date'),
		q('shield_marks', 'date,ref,mark')
	]);
	for (const r of [days, marks]) if (r.error) throw new Error(r.error.message);
	const keys = [
		...new Set(
			days.data.flatMap((d) =>
				[...d.plan.lessons, ...d.plan.floor.map((f) => f.from).filter(Boolean)].map((l) => l.key)
			)
		)
	];
	const contents = await loadContents(sb, keys, userId);
	await sb.from('shield_feeds').update({ last_read_at: now.toISOString() }).eq('user_id', userId);
	return buildIcs(
		days.data.map((d) => ({
			plan: d.plan,
			contents,
			updated: d.plan.moved ?? d.created_at,
			done: new Set(
				marks.data.filter((m) => m.date === d.date && m.mark === 'done').map((m) => m.ref)
			)
		}))
	);
}
