// Turns one course's research notes (Obsidian vault: <Course>/Research/00 Plan.md plus one
// note per subtopic) into study tree nodes: course > topic > subtopic. Pure: no file
// system, so the import script and the tests share it. The page never parses notes.
//
// A node is { node_key, parent_key, course, kind, title, position, content }.
// content for a subtopic: { solves, video, visual, reading, intro, lecture, sections, check,
// problems, traps, sessions }; for a topic: { summary, weight, sections }.

export const slug = (s) =>
	s
		.toLowerCase()
		.replace(/&/g, ' and ')
		.replace(/[^a-z0-9]+/g, '-')
		.replace(/^-+|-+$/g, '');

// "05 CIs for Means.md" -> "CIs for Means"; "T04 Quicksort.md" -> "Quicksort"
export const titleFromFile = (f) =>
	f
		.replace(/\.md$/i, '')
		.replace(/^(T?\d{1,2})\s+/i, '')
		.trim();

const SKIP_HEADINGS = /^(status key|sources?|exam[- ]weight|practice bank|exam sources|notes?)\b/i;

// Reads the plan: headings that hold .md items become topics. Items under a heading that
// is neither numbered ("1. ...", "T01 ...") nor has an overview hang off the course.
export function parsePlan(md) {
	const groups = [];
	let cur = null;
	for (const raw of md.split('\n')) {
		const line = raw.trim();
		const h = line.match(/^#{2,4}\s+(.*)$/);
		if (h) {
			const text = h[1].trim();
			cur = SKIP_HEADINGS.test(text) ? null : { heading: text, overview: null, items: [] };
			if (cur) groups.push(cur);
			continue;
		}
		if (!cur || !/^[-*]\s/.test(line)) continue;
		const file = line.match(/`([^`]+\.md)`/)?.[1];
		if (!file) continue;
		if (/overview/i.test(file)) {
			cur.overview = file;
			continue;
		}
		// label before the arrow, minus the checkbox, "T01 —" code and "(L01)" refs
		let label = line.includes('→') ? line.split('→')[0] : '';
		label = label
			.replace(/^[-*]\s*(\[[ x~]\]\s*)?/i, '')
			.replace(/^T?\d{1,2}\s*[—–-]\s*/i, '')
			.replace(/\((overview|L[\d–\-+ ,L&]+[^)]*)\)/gi, '')
			.replace(/\s+/g, ' ')
			.trim();
		cur.items.push({ file, title: label || titleFromFile(file) });
	}
	return groups
		.filter((g) => g.items.length)
		.map((g) => {
			const numbered = /^(\d+\.\s+|T\d{1,2}\s+)/i.test(g.heading);
			return {
				title: g.heading.replace(/^(\d+\.\s+|T\d{1,2}\s+)/i, '').trim(),
				flat: !numbered && !g.overview,
				overview: g.overview,
				items: g.items
			};
		});
}

// "## Heading" sections, in order. Text before the first one is the preamble.
export function sections(md) {
	const out = [];
	let cur = { heading: '', body: [] };
	let fence = false;
	for (const line of md.split('\n')) {
		if (/^```/.test(line.trim())) fence = !fence;
		const h = !fence && line.match(/^##\s+(.*)$/);
		if (h) {
			out.push(cur);
			cur = { heading: h[1].trim(), body: [] };
		} else cur.body.push(line);
	}
	out.push(cur);
	return out
		.map((s) => ({ heading: s.heading, md: tidy(s.body.join('\n')) }))
		.filter((s) => s.heading || s.md);
}

// trailing horizontal rules and blank lines are noise in a panel
const tidy = (s) =>
	s
		.replace(/^\s*(---\s*)+/, '')
		.replace(/(\n\s*---\s*)+\s*$/, '')
		.trim();

const URL_RE = /https?:\/\/[^\s)>\]"']+/;

// The first video link in the note, with the title, channel and timestamp written beside it.
export function findVideo(md) {
	const lines = md.split('\n');
	const i = lines.findIndex((l) => /youtube\.com|youtu\.be|vimeo\.com/i.test(l));
	if (i < 0) return null;
	const url = lines[i].match(URL_RE)?.[0];
	if (!url) return null;
	// title and channel sit on the link's own line, or on the line above it
	// ("**"Title" — Channel**" then "URL: ...")
	const titleRe = /[“"]([^”"]{3,140})[”"]/;
	const near = titleRe.test(lines[i]) ? lines[i] : (lines[i - 1] ?? '');
	const title = near.match(titleRe)?.[1] ?? null;
	let channel =
		near.match(/[”"]\s*(?:—|–|-|by)\s*([^*(\n]{2,60}?)\s*(?:\*\*|\(|$)/)?.[1] ??
		near.match(/—\s*([A-Z][^"“(*\n]{1,40}?)\s+[“"]/)?.[1] ??
		null;
	if (channel && /^https?:/.test(channel)) channel = null;
	const timestamp =
		lines[i].match(/\(timestamps?\s*([^)]*)\)/i)?.[1]?.trim() ||
		near.match(/\(timestamps?\s*([^)]*)\)/i)?.[1]?.trim() ||
		null;
	// a sentence on the next line that says what to watch
	const next = (lines[i + 1] ?? '').trim();
	const note = next && !/^(#|\*\*|URL:|---)/.test(next) ? next : null;
	return {
		url: url.replace(/[.,;]+$/, ''),
		title,
		channel: channel?.replace(/\s+playlist$/i, '').trim() || null,
		timestamp,
		note
	};
}

function linkIn(md) {
	const url = md.match(URL_RE)?.[0]?.replace(/[.,;]+$/, '');
	if (!url) return null;
	const name =
		md.match(/\*\*([^*]+?)\*\*/)?.[1]?.replace(/[:\s—–-]+$/, '') ?? url.replace(/^https?:\/\//, '');
	return { url, name, md };
}

const is = (h, re) => re.test(h);

export function parseNote(md) {
	const all = sections(md);
	const pre = all.find((s) => !s.heading)?.md ?? '';
	const out = {
		solves: null,
		video: findVideo(md),
		visual: null,
		reading: null,
		intro: null,
		lecture:
			pre
				.match(/\*\*([^*]*lecture[^*]*)\*\*\s*(.+)/i)
				?.slice(1, 3)
				.join(' ') ?? null,
		sections: [],
		check: null,
		problems: null,
		traps: null
	};
	for (const s of all) {
		const h = s.heading;
		if (!h) continue;
		if (is(h, /^what it solves/i)) out.solves = s.md;
		else if (is(h, /^visual/i)) out.visual = linkIn(s.md);
		else if (is(h, /^(article|reading)/i)) out.reading = s.md;
		else if (is(h, /^intro (video|resource)/i)) {
			// the video is picked up above; keep the words too, since some notes only
			// name a video to search for or point to a book chapter
			out.intro = s.md;
			const article = s.md.match(/\*\*Article:?\*\*:?\s*(.+)/i)?.[1];
			if (article && !out.reading) out.reading = article.trim();
			if (!out.video) {
				const l = linkIn(s.md);
				if (l && !out.visual) out.visual = l;
			}
		} else if (is(h, /^check questions?/i)) out.check = s.md;
		else if (is(h, /^exam[- ]style/i)) out.problems = s.md;
		else if (is(h, /^(common )?traps?/i)) out.traps = s.md;
		else out.sections.push(s);
	}
	return out;
}

export function parseOverview(md) {
	const out = { summary: null, weight: null, sections: [] };
	for (const s of sections(md)) {
		if (!s.heading) continue;
		if (/summary/i.test(s.heading)) out.summary = s.md;
		else if (/weight/i.test(s.heading)) out.weight = s.md;
		else if (/subtopic index/i.test(s.heading)) continue;
		else out.sections.push(s);
	}
	return out;
}

/**
 * @param {string} course  display name, e.g. "Stats 120B"
 * @param {{ plan: string, notes: Record<string,string>, sessions?: Record<string, {name:string, md:string}[]> }} input
 *   notes: file name -> markdown, from <Course>/Research/.
 *   sessions: subtopic file name (no .md) -> files of a ready-made study session folder.
 * @param {{ outline?: boolean }} opts  outline: titles only, no note text
 */
export function buildCourse(course, { plan, notes, sessions = {} }, opts = {}) {
	const ck = slug(course);
	const nodes = [
		{
			node_key: ck,
			parent_key: null,
			course,
			kind: 'course',
			title: course,
			position: 0,
			content: {}
		}
	];
	const missing = [];
	const read = (file) => {
		if (notes[file] == null) missing.push(file);
		return notes[file] ?? '';
	};
	parsePlan(plan).forEach((g, gi) => {
		let parent = ck;
		if (!g.flat) {
			parent = `${ck}/${slug(g.title)}`;
			nodes.push({
				node_key: parent,
				parent_key: ck,
				course,
				kind: 'topic',
				title: g.title,
				position: gi,
				content: opts.outline || !g.overview ? {} : parseOverview(read(g.overview))
			});
		}
		g.items.forEach((it, ii) => {
			const content = opts.outline ? {} : parseNote(read(it.file));
			const s = sessions[it.file.replace(/\.md$/i, '')];
			if (!opts.outline && s?.length) content.sessions = s;
			nodes.push({
				node_key: `${parent}/${slug(it.title)}`,
				parent_key: parent,
				course,
				kind: g.flat ? 'topic' : 'subtopic',
				title: it.title,
				position: g.flat ? gi * 100 + ii : ii,
				content
			});
		});
	});
	return { nodes, missing };
}
