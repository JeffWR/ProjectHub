// The day as a budget of minutes. Shield sets the size and pays for the floor; everything
// after that is a trade Jeff can see: put a lesson back to afford a bigger ask, or take a
// lighter day. Choices are ordinary marks on today, so they save like every other tap.
export const SIZES = [
	{ value: 'lighter', label: 'Lighter', factor: 0.75 },
	{ value: 'shield', label: "Shield's call", factor: 1 },
	{ value: 'fuller', label: 'Fuller', factor: 1.25 }
];
export const backRef = (ref) => `back:${ref}`;
export const sizeRef = (v) => `size:${v}`;

export function budget(day, marks = []) {
	const on = new Set(
		marks.filter((m) => m.date === day.date && m.mark === 'picked').map((m) => m.ref)
	);
	const gone = new Set(marks.filter((m) => m.mark === 'dropped').map((m) => m.ref));
	const size = SIZES.find((s) => s.value !== 'shield' && on.has(sizeRef(s.value))) ?? SIZES[1];
	const room = Math.round((day.room * size.factor) / 5) * 5;
	// a longer session than the floor's 30 min was taken out of the room already
	const floor = day.floor.map((f) => ({
		...f,
		minutes: f.ref === 'train' ? Math.min(30, f.minutes) : f.minutes
	}));
	const lessons = day.lessons.map((l) => ({ ...l, back: on.has(backRef(l.ref)) }));
	const asks = [...day.picks.options, ...day.held]
		.sort((a, b) => a.priority - b.priority || a.minutes - b.minutes)
		.map((a) => ({ ...a, on: on.has(a.ref) && !gone.has(a.ref), dropped: gone.has(a.ref) }));
	const sum = (list) => list.reduce((t, x) => t + x.minutes, 0);
	const used = sum(floor) + sum(lessons.filter((l) => !l.back)) + sum(asks.filter((a) => a.on));
	const free = room - used;
	return {
		size: size.value,
		base: day.base,
		room,
		used,
		free,
		floor,
		lessons,
		asks: asks.map((a) => ({ ...a, short: a.on ? 0 : Math.max(0, a.minutes - Math.max(0, free)) })),
		/** the bar, left to right */
		segments: [
			{ id: 'floor', label: 'Every day', minutes: sum(floor), kind: 'floor' },
			...lessons
				.filter((l) => !l.back)
				.map((l) => ({ id: l.ref, label: l.title, minutes: l.minutes, kind: 'lesson' })),
			...asks
				.filter((a) => a.on)
				.map((a) => ({ id: a.ref, label: a.title, minutes: a.minutes, kind: 'ask' })),
			...(free > 0 ? [{ id: 'free', label: 'Free', minutes: free, kind: 'free' }] : [])
		],
		/** full width of the bar: the normal day, or more if today goes past it */
		scale: Math.max(day.base, room, used)
	};
}

/** The smallest lesson to put back so this ask fits, or null when none would do. */
export function tradeFor(b, ask) {
	if (!ask.short) return null;
	const out = b.lessons.filter((l) => !l.back);
	if (out.length < 2) return null; // one lesson always stays
	return out.filter((l) => l.minutes >= ask.short).sort((x, y) => x.minutes - y.minutes)[0] ?? null;
}
