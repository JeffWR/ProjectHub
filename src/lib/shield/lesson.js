// Turns one Study map node (its saved notes) into a lesson that can be read top to bottom:
// why it matters, the video, the explanation, problems with hidden answers, the traps.
// Pure, no database: shared by the site, the morning job and the tests.

const ANSWER =
	/^\s*(?:\*\*)?\s*(?:A|Ans|Answer|Sol|Solution)\b[^\n]{0,60}?(?::\*\*|\.\*\*|\*\*:?|:)\s*/im;
const HEAD = /^\*\*(?:Q\d+[a-z]?|Problem\s+\d+[a-z]?)\b/i;

/** "**Problem 1.** … --- **Problem 2.** …" -> [{ q, a }], answers split off so they can be hidden. */
export function parseQuestions(md) {
	if (!md) return [];
	const blocks = [];
	let cur = [];
	let fence = false;
	const push = () => {
		const t = cur.join('\n').trim();
		if (t) blocks.push(t);
		cur = [];
	};
	const numbered = !/^\*\*(Q|Problem)/im.test(md); // "1. … 2. …" lists
	for (const line of md.split('\n')) {
		if (/^\s*```/.test(line)) fence = !fence;
		if (!fence && /^\s*-{3,}\s*$/.test(line)) push();
		else if (!fence && (HEAD.test(line) || (numbered && /^\d+[.)]\s/.test(line)))) {
			push();
			cur.push(line);
		} else cur.push(line);
	}
	push();
	return blocks
		.map((b) => {
			const m = ANSWER.exec(b);
			const q = (m ? b.slice(0, m.index) : b).trim();
			const a = m ? b.slice(m.index + m[0].length).trim() : null;
			return { q: cleanQuestion(q), a: a || null };
		})
		.filter((x) => x.q);
}

// "**Problem 1 [PRACTICE_BANK Q10 T06].** Map…" -> "Map…": the source tag is for the vault
function cleanQuestion(q) {
	return q
		.replace(
			/^\*\*(?:Q\d+[a-z]?|Problem\s+\d+[a-z]?)\s*(?:\[[^\]]*\])?\s*[.:]?\s*\*\*[.:]?\s*/i,
			''
		)
		.replace(/^\*\*(?:Q\d+[a-z]?|Problem\s+\d+[a-z]?)\s*(?:\[[^\]]*\])?\s*[.:—–-]*\s*/i, '**')
		.replace(/^\d+[.)]\s+/, '')
		.trim();
}

const words = (s) => (s ? String(s).split(/\s+/).filter(Boolean).length : 0);

/** Minutes to read it, watch the video and work the problems, from what is really in the notes. */
export function lessonMinutes(content) {
	if (!content) return 30;
	const read =
		(words(content.solves) +
			(content.sections ?? []).reduce((t, s) => t + words(s.md), 0) +
			words(content.traps)) /
		100;
	const work = parseQuestions(content.problems).slice(0, WORK).length * 5;
	const check = parseQuestions(content.check).length * 1;
	const video = content.video?.url ? 8 : 0;
	return Math.max(15, Math.min(60, Math.round((read + work + check + video) / 5) * 5));
}
/** How many problems count as today's; the rest stay below as extra practice. */
export const WORK = 3;

export function toLesson(node, topicTitle = '') {
	const c = node.content ?? {};
	const problems = parseQuestions(c.problems);
	return {
		key: node.node_key,
		course: node.course,
		topic: topicTitle,
		title: node.title,
		minutes: lessonMinutes(c),
		solves: c.solves ?? '',
		video: c.video?.url ? c.video : null,
		visual: c.visual?.url ? c.visual : null,
		reading: c.reading ?? '',
		lecture: c.lecture ?? '',
		sections: c.sections ?? [],
		check: parseQuestions(c.check),
		problems: problems.slice(0, WORK),
		extra: problems.slice(WORK),
		traps: c.traps ?? ''
	};
}

/** The lesson as steps, in the order you do them. Empty ones are left out. */
export function lessonSteps(l) {
	return [
		{ id: 'why', title: 'Why it matters', on: !!(l.solves || l.video || l.visual || l.reading) },
		{ id: 'learn', title: 'Learn it', on: l.sections.length > 0 },
		{ id: 'work', title: 'Work it', on: l.problems.length > 0 },
		{ id: 'traps', title: 'Traps', on: !!l.traps },
		{ id: 'check', title: 'Check yourself', on: l.check.length > 0 }
	].filter((s) => s.on);
}

/** Two problems to redo without notes: the last ones, since the day's lesson shows the first. */
export function drillFrom(from, contents) {
	if (!from) return [];
	const l = toLesson({ node_key: from.key, title: from.title, content: contents[from.key] ?? {} });
	return [...l.problems, ...l.extra].slice(-2);
}
