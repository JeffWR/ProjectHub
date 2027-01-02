// The one hook a delivery design has into Shield's morning run: what to add to the day
// Shield decided before it is saved, and how many lessons ahead to read. The site and the
// 7 AM job both go through here, so they always produce the same day.
// Today: the level week shares lessons over seven days, then today's part gets times.
import { levelWeek, WEEK } from './week.js';
import { schedule } from './slots.js';

export const design = {
	name: 'today',
	lessonsAhead: WEEK.lessons,
	/** @param {any} _day @param {any} ctx */
	finish: (_day, ctx) => schedule(levelWeek(ctx), ctx)
};
