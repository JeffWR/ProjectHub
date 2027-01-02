// Shield's numbers, all in one place. Change one here and every screen, the morning job and
// the tests that read it follow. Minutes unless said otherwise.
export const RULES = {
	// room for work on a normal day, on top of classes, meals and life
	base: { weekday: 240, weekend: 300 },
	// the fixed floor: these are on every day, however small the day gets
	floor: { apply: 20, skills: 20, train: 30 },
	// one lesson always arrives; the 2nd and 3rd only when they fit
	lessons: { max: 3, min: 1 },
	picks: { max: 3, offered: 6, smallest: 10 },
	// sleep last night -> share of the normal day. First match wins.
	sleep: [
		{ under: 5, keep: 0.5 },
		{ under: 6, keep: 0.65 },
		{ under: 7, keep: 0.85 }
	],
	// body signals against your own last two weeks (needs at least 5 nights)
	recovery: { hrvBelow: 0.85, rhrAbove: 5, keep: 0.85, nights: 5 },
	// calendar: of the hours left free between these times, at most this share is work
	awake: { from: 8, to: 22, share: 0.5 },
	race: { day: 0.25, dayBefore: 0.6 },
	// an exam this close takes the lessons for its course
	examSoonDays: 3,
	recallDays: [1, 3, 7, 14, 30],
	recallMax: 2,
	apply: { more: 20, followUp: 10 },
	taskMinutes: 30
};
