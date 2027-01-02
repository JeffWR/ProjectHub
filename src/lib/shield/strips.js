// The week beside Today: each day as thin bars on one line, 6 AM to 10 PM. Calendar events keep
// their times; the day's lessons, training and booked work are placed around them the same way
// today is, so a future day shows roughly when its work would land. Pure, no database.
import { zoned } from './engine.js';
import { place } from './slots.js';

export const SPAN = [6, 22];

const hourOf = (iso, date, timeZone) => {
	const z = zoned(new Date(iso), timeZone);
	return z.date < date ? 0 : z.date > date ? 24 : z.hour;
};

/** Calendar events on `date` as bars in local hours. */
export function eventBars(events, date, timeZone) {
	return (events ?? [])
		.map((e) => ({
			a: hourOf(e.start, date, timeZone),
			b: hourOf(e.end, date, timeZone),
			kind: e.kind === 'training' ? 'train' : 'event',
			title: e.title
		}))
		.filter((x) => x.b > x.a && x.a < 24 && x.b > 0);
}

/** Slots (start/end timestamps) as bars in local hours. */
export function slotBars(slots, date, timeZone, kindOf = () => 'block') {
	return (slots ?? []).map((s) => ({
		a: hourOf(s.start, date, timeZone),
		b: hourOf(s.end, date, timeZone),
		kind: kindOf(s),
		title: s.title
	}));
}

/**
 * Bars for one day of the level week. Today passes its live plan; any other day has its
 * lessons, training and booked parts placed around that day's calendar.
 */
export function dayBars(d, ctx, plan = null, kindOf = () => 'block') {
	const tz = ctx.timeZone;
	const events = eventBars(ctx.events, d.date, tz);
	if (plan) {
		const fixed = new Set(plan.slots.filter((s) => s.fixed).map((s) => s.start));
		const own = (ctx.events ?? []).filter(
			(e) => !(e.kind === 'training' && fixed.has(new Date(e.start).toISOString()))
		);
		return sort([...eventBars(own, d.date, tz), ...slotBars(plan.slots, d.date, tz, kindOf)]);
	}
	const weekend = [0, 6].includes(new Date(`${d.date}T12:00:00Z`).getUTCDay());
	const wants = [8.5, 13, 18, 20];
	const items = [
		...(d.training ?? []).map((t, i) => ({
			ref: `train:${i}`,
			title: t.title,
			minutes: t.minutes,
			want: weekend && t.minutes > 60 ? 8 : 16,
			kind: 'train'
		})),
		...(d.lessons ?? []).map((l, i) => ({
			ref: l.ref,
			title: l.title,
			minutes: l.minutes,
			want: wants[Math.min(i, wants.length - 1)],
			kind: 'lesson'
		})),
		...(d.booked ?? []).map((b) => ({
			ref: `booked:${b.ref}`,
			title: b.title,
			minutes: b.minutes,
			want: 19,
			kind: 'booked'
		}))
	].filter((x) => x.minutes > 0);
	const kinds = Object.fromEntries(items.map((x) => [x.ref, x.kind]));
	const onCal = (ctx.events ?? []).some(
		(e) => e.kind === 'training' && zoned(new Date(e.start), tz).date === d.date
	);
	const { slots } = place(
		items.filter((x) => !(onCal && x.kind === 'train')),
		{ date: d.date, events: ctx.events, hour: 0, timeZone: tz }
	);
	return sort([...events, ...slotBars(slots, d.date, tz, (s) => kinds[s.ref] ?? 'block')]);
}

const sort = (bars) => bars.sort((x, y) => x.a - y.a);

/** Left and width in percent of the strip for a bar. */
export function barBox(bar, [h0, h1] = SPAN) {
	const a = Math.max(h0, Math.min(h1, bar.a));
	const b = Math.max(h0, Math.min(h1, bar.b));
	return { left: ((a - h0) / (h1 - h0)) * 100, width: Math.max(0.6, ((b - a) / (h1 - h0)) * 100) };
}
