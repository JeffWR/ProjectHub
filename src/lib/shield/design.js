// The one hook a delivery design has into Shield's morning run: what to add to the day
// Shield decided before it is saved, and how many lessons ahead to read. The site and the
// 7 AM job both go through here, so they always produce the same day.
import { schedule } from './slots.js';

export const design = {
	name: 'calendar',
	lessonsAhead: 3,
	/** @param {any} day @param {any} ctx */
	finish: (day, ctx) => schedule(day, ctx)
};
