// Gives every part of the day a time, in the gaps the calendar leaves. Hours are local
// ("14.5" = 2:30 PM) while placing and real timestamps once saved.
import { zoned, busyMinutes } from './engine.js';

export const SLOTS = { from: 8, to: 22, gap: 10, lunch: [12, 13], step: 5, picksMax: 60 };

/** The instant when it is `hour` on `date` in a time zone (daylight saving included). */
export function instant(date, hour, timeZone) {
	const guess = Date.parse(`${date}T00:00:00Z`) + hour * 36e5;
	let t = guess;
	for (let i = 0; i < 2; i++) {
		const z = zoned(new Date(t), timeZone);
		const seen = Date.parse(`${z.date}T00:00:00Z`) + z.hour * 36e5;
		t += guess - seen;
	}
	return new Date(Math.round(t / 6e4) * 6e4).toISOString();
}

/** Busy spans of the day in local hours, sorted, merged. */
export function busySpans(events, date, timeZone, extra = []) {
	const spans = (events ?? [])
		.map((e) => {
			const a = zoned(new Date(e.start), timeZone);
			const b = zoned(new Date(e.end), timeZone);
			if (a.date > date || b.date < date) return null;
			return [a.date < date ? 0 : a.hour, b.date > date ? 24 : b.hour];
		})
		.filter(Boolean)
		.concat(extra)
		.sort((x, y) => x[0] - y[0]);
	const out = [];
	for (const s of spans) {
		const last = out.at(-1);
		if (last && s[0] <= last[1]) last[1] = Math.max(last[1], s[1]);
		else out.push([...s]);
	}
	return out;
}

const up = (h) => Math.ceil((h * 60) / SLOTS.step - 1e-6) * (SLOTS.step / 60);

/** First start at or after `from` where `minutes` fit before the end of the day, or null. */
export function firstGap(spans, minutes, from) {
	const len = minutes / 60;
	const pad = SLOTS.gap / 60;
	let t = up(Math.max(SLOTS.from, from));
	for (const [a, b] of spans) {
		if (t + len + pad <= a + 1e-6) break;
		if (b + pad > t) t = up(b + pad);
	}
	return t + len <= SLOTS.to + 1e-6 ? t : null;
}

/** What the day has to place, each with the hour it would like. */
export function toPlace(day) {
	const [first, second, third] = day.lessons;
	const f = Object.fromEntries(day.floor.map((x) => [x.ref, x]));
	const weekend = [0, 6].includes(new Date(`${day.date}T12:00:00Z`).getUTCDay());
	const it = (x, want) => x && { ref: x.ref, title: x.title, minutes: x.minutes, want };
	return [
		it(first, weekend && f.train?.minutes > 60 ? 13 : 8.5),
		it(f.train, weekend && f.train?.minutes > 60 ? 8 : 16),
		it(f.apply, 9.5),
		it(f.skills, 10),
		it(second, 13),
		it(third, 18),
		day.picks.n
			? {
					ref: 'picks',
					title: 'Your picks',
					minutes: Math.min(SLOTS.picksMax, day.picks.minutes),
					want: 19
				}
			: null
	].filter(Boolean);
}

/**
 * Place `items` around the calendar and around `kept` slots. From `hour` on, never in the past.
 * A training session already on the calendar is used as is.
 */
export function place(items, { date, events = [], hour = 0, timeZone, kept = [] }) {
	const slots = [];
	const missed = [];
	const spans = [
		...kept.map((k) => [
			zoned(new Date(k.start), timeZone).hour,
			zoned(new Date(k.end), timeZone).hour
		])
	];
	const training = events.find(
		(e) => e.kind === 'training' && zoned(new Date(e.start), timeZone).date === date
	);
	const add = (x, a, b) => {
		slots.push({
			ref: x.ref,
			title: x.title,
			start: instant(date, a, timeZone),
			end: instant(date, b, timeZone)
		});
		spans.push([a, b]);
	};
	for (const x of items) {
		if (x.ref === 'train' && training && zoned(new Date(training.end), timeZone).hour > hour) {
			slots.push({
				ref: x.ref,
				title: x.title,
				start: new Date(training.start).toISOString(),
				end: new Date(training.end).toISOString(),
				fixed: true
			});
			continue;
		}
		const busy = busySpans(events, date, timeZone, [...spans, SLOTS.lunch]);
		const t =
			firstGap(busy, x.minutes, Math.max(hour, x.want ?? 0)) ?? firstGap(busy, x.minutes, hour);
		if (t == null) missed.push(x.ref);
		else add(x, t, t + x.minutes / 60);
	}
	return {
		slots: [...kept, ...slots].sort((a, b) => a.start.localeCompare(b.start)),
		noSlot: missed
	};
}

/** Adds `slots` and `noSlot` to a decided day. */
export function schedule(day, ctx) {
	return {
		...day,
		...place(toPlace(day), {
			date: day.date,
			events: ctx.events,
			hour: ctx.hour ?? 0,
			timeZone: ctx.timeZone
		}),
		slotsNote: busyMinutes(ctx.events, day.date, ctx.timeZone)
			? ''
			: 'No calendar events are coming in yet, so every hour looks free.'
	};
}

/** Fit everything unfinished into what is left of today. `only` moves a single block later. */
export function refit(day, ctx, done, { hour, only = null }) {
	const all = toPlace(day);
	const moving = all.filter((x) =>
		only ? x.ref === only : !done.has(x.ref) && !day.slots.some((s) => s.ref === x.ref && s.fixed)
	);
	const names = new Set(moving.map((x) => x.ref));
	const old = only && day.slots.find((s) => s.ref === only);
	const from = old ? Math.max(hour, zoned(new Date(old.end), ctx.timeZone).hour) : hour;
	const kept = day.slots.filter((s) => !names.has(s.ref));
	const r = place(
		moving.map((x) => ({ ...x, want: from })),
		{ date: day.date, events: ctx.events, hour: from, timeZone: ctx.timeZone, kept }
	);
	const still = (day.noSlot ?? []).filter((x) => !names.has(x));
	return {
		...day,
		moved: new Date().toISOString(),
		slots: r.slots,
		noSlot: [...still, ...r.noSlot]
	};
}
