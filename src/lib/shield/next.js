// Which one thing comes next. The hardest thing goes first while the day is fresh; from late
// afternoon, what is easiest to lose (training, then the application) moves up.
const EVENING = 17;

/** Every step of the day in order. `later` lists refs sent to the back with "Not now". */
export function order(day, live, { hour = 9, later = [] } = {}) {
	const floor = Object.fromEntries(day.floor.map((f) => [f.ref, { kind: 'floor', ...f }]));
	const lessons = day.lessons.map((l) => ({ kind: 'lesson', ...l }));
	const picks = day.picks.options
		.filter((o) => live.picked.includes(o.ref))
		.map((o) => ({ kind: 'pick', ...o }));
	const choose =
		day.picks.n > live.picked.length && !later.includes('choose')
			? [{ kind: 'choose', ref: 'choose', title: `Pick ${day.picks.n} of these`, minutes: 0 }]
			: [];
	const [first, ...rest] = lessons;
	const line =
		hour >= EVENING
			? [floor.train, floor.apply, first, floor.skills, ...rest, ...choose, ...picks]
			: [
					first,
					floor.apply,
					floor.skills,
					...rest.slice(0, 1),
					floor.train,
					...choose,
					...picks,
					...rest.slice(1)
				];
	const open = line.filter((x) => x && !live.done.has(x.ref));
	const front = open.filter((x) => !later.includes(x.ref));
	const back = later.map((r) => open.find((x) => x.ref === r)).filter(Boolean);
	return [...front, ...back];
}

/** One line on why this is the thing to do now. */
export function whyNow(item, { hour = 9, later = [] } = {}) {
	if (!item) return '';
	if (later.includes(item.ref)) return 'You sent this to the back, and its turn has come.';
	if (item.kind === 'lesson') return item.why ? `${item.why}.` : 'Next lesson in the course.';
	if (item.kind === 'choose')
		return 'The fixed part is moving. These all fit in the room you have left.';
	if (item.kind === 'pick') return item.why ? `You picked this: ${item.why}.` : 'You picked this.';
	if (item.ref === 'train')
		return hour >= EVENING
			? 'It is getting late, so this comes before anything else.'
			: item.detail;
	if (item.ref === 'apply') return 'One a day, every day.';
	return 'No notes, just the problems.';
}
