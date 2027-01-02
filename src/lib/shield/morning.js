// What the morning job runs for one person. Bundled for the Edge Function by
// scripts/bundle-shield.mjs, so the job and the site can't drift apart.
import { loadContext, decide, TZ } from './context.js';
import { shouldRecompose, zoned } from './engine.js';
import { design } from './design.js';

export { zoned, TZ };

export async function runMorning(sb, userId, now = new Date()) {
	const ctx = await loadContext(sb, { now, userId, timeZone: TZ });
	if (!ctx.setUp) throw new Error('run supabase-shield.sql first');
	if (!shouldRecompose(ctx.saved, ctx)) return { date: ctx.date, made: false, day: ctx.saved, ctx };
	const day = await decide(sb, ctx, { userId, design });
	const { error } = await sb
		.from('shield_days')
		.upsert(
			{ user_id: userId, date: day.date, plan: day, made_by: 'morning' },
			{ onConflict: 'user_id,date' }
		);
	if (error) throw new Error(`save the day: ${error.message}`);
	return { date: day.date, made: true, day, ctx };
}
