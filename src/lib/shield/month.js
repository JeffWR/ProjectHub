// The month beside Today as two rows of dots: the 1st to the 16th, then the rest. A dot is
// coloured when the Calendar page has a landmark or a plan on that day. Pure, no database.
import { areaOf } from '../year/core.js';

const pad = (n) => String(n).padStart(2, '0');

/** Items from the year calendar (year_items) on each day of the month holding `date`. */
export function monthDots(items, date) {
	const [y, m] = date.split('-').map(Number);
	const last = new Date(Date.UTC(y, m, 0)).getUTCDate();
	const days = Array.from({ length: last }, (_, i) => {
		const day = `${y}-${pad(m)}-${pad(i + 1)}`;
		const on = (items ?? [])
			.filter((x) => x.day <= day && (x.end_day || x.day) >= day)
			.sort((a, b) => (a.kind === 'landmark' ? -1 : 0) - (b.kind === 'landmark' ? -1 : 0));
		const top = on[0];
		return {
			day,
			n: i + 1,
			today: day === date,
			past: day < date,
			items: on.map((x) => ({ title: x.title, kind: x.kind, area: areaOf(x.area) })),
			color: top ? areaOf(top.area).color : null,
			big: on.some((x) => x.kind === 'landmark')
		};
	});
	return [days.slice(0, 16), days.slice(16)];
}

/** The next few days after `date` this month with something on them. */
export function nextDates(rows, date, n = 3) {
	return rows
		.flat()
		.filter((d) => d.day > date && d.items.length)
		.slice(0, n);
}
