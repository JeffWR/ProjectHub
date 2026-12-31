// The day as a calendar feed: one event per block, with the whole lesson in its notes, so it
// reads on a phone with no app and no signal. A calendar can't typeset equations, so they
// are written in symbols (the same rule as canvas labels).
import { mathToText } from '../math/text.js';
import { toLesson, drillFrom } from './lesson.js';

const LIMIT = 7500; // Google cuts notes near 8,000 characters

export const plain = (md) =>
	mathToText(String(md ?? ''))
		.replace(/^```\w*\s*$/gm, '')
		.replace(/^\s*#{1,6}\s+(.*)$/gm, (_, h) => h.toUpperCase())
		.replace(/\*\*([^*]+)\*\*/g, '$1')
		.replace(/(^|[^*\w])\*([^*\n]+)\*(?!\w)/g, '$1$2')
		.replace(/`([^`]+)`/g, '$1')
		.replace(/\[([^\]]+)\]\((https?:[^)\s]+)\)/g, '$1 $2')
		.replace(/^\s*[-*]\s+/gm, '• ')
		.replace(/^\s*\|?[\s:|-]+\|[\s:|-]*$/gm, '')
		.replace(/\n{3,}/g, '\n\n')
		.trim();

const questions = (qs) => qs.map((q, i) => `${i + 1}. ${plain(q.q)}`).join('\n\n');
const answers = (qs) =>
	qs
		.map((q, i) => q.a && `${i + 1}. ${plain(q.a)}`)
		.filter(Boolean)
		.join('\n\n');

export function lessonText(l, link) {
	const parts = [];
	const add = (h, t) => t && parts.push(h ? `${h}\n${t}` : t);
	add('', plain(l.solves));
	if (l.video) add('WATCH', [l.video.title, l.video.url].filter(Boolean).join('\n'));
	for (const s of l.sections) add(plain(s.heading).toUpperCase(), plain(s.md));
	const qs = [...l.problems, ...l.check];
	add('WORK THESE', questions(qs));
	add('TRAPS', plain(l.traps));
	add('SOLUTIONS', answers(qs));
	const text = parts.join('\n\n');
	const end = `\n\nTypeset version: ${link}`;
	if (text.length + end.length <= LIMIT) return text + end;
	return `${text.slice(0, LIMIT - end.length - 30).replace(/\s+\S*$/, '')}…\n(cut here to fit a calendar)${end}`;
}

function blockText(day, slot, contents, link) {
	const lesson = day.lessons.find((l) => l.ref === slot.ref);
	if (lesson)
		return lessonText(
			toLesson(
				{
					node_key: lesson.key,
					course: lesson.course,
					title: lesson.title,
					content: contents[lesson.key] ?? {}
				},
				lesson.topic
			),
			link
		);
	if (slot.ref === 'picks')
		return [
			`Pick ${day.picks.n} of these:`,
			...day.picks.options.map((o) => `• ${plain(o.title)} (${o.minutes} min)`),
			'',
			link
		].join('\n');
	const f = day.floor.find((x) => x.ref === slot.ref);
	if (f?.app)
		return [
			f.app.role,
			f.app.url,
			f.app.fit,
			f.app.say?.length && `Mention:\n${f.app.say.map((s) => `• ${s}`).join('\n')}`,
			f.app.note
		]
			.filter(Boolean)
			.map(plain)
			.join('\n\n');
	const drill = drillFrom(f?.from, contents);
	if (drill.length)
		return [
			plain(f.detail),
			questions(drill),
			answers(drill) && `SOLUTIONS\n${answers(drill)}`,
			link
		]
			.filter(Boolean)
			.join('\n\n');
	return [plain(f?.detail), link].filter(Boolean).join('\n\n');
}

// ── the file format (RFC 5545) ──
const esc = (s) =>
	String(s)
		.replace(/\\/g, '\\\\')
		.replace(/;/g, '\\;')
		.replace(/,/g, '\\,')
		.replace(/\r?\n/g, '\\n');
const bytes = new TextEncoder();
/** Lines are at most 75 bytes, cut between characters, never inside one. */
export function fold(line) {
	const out = [];
	let cur = '';
	let n = 0;
	for (const ch of line) {
		const b = bytes.encode(ch).length;
		if (n + b > 75) {
			out.push(cur);
			cur = ' ';
			n = 1;
		}
		cur += ch;
		n += b;
	}
	out.push(cur);
	return out.join('\r\n');
}
const stamp = (iso) => new Date(iso).toISOString().replace(/[-:]|\.\d{3}/g, '');

/** days: [{ plan, contents, done: Set, updated }] */
export function buildIcs(days, { site = 'https://project-hubs.com' } = {}) {
	const L = [
		'BEGIN:VCALENDAR',
		'VERSION:2.0',
		'PRODID:-//ProjectHub//Shield//EN',
		'CALSCALE:GREGORIAN',
		'METHOD:PUBLISH',
		'X-WR-CALNAME:Shield',
		'REFRESH-INTERVAL;VALUE=DURATION:PT1H',
		'X-PUBLISHED-TTL:PT1H'
	];
	for (const { plan, contents, done, updated } of days)
		for (const s of plan.slots ?? []) {
			const lesson = plan.lessons.find((l) => l.ref === s.ref);
			const over = done.has(s.ref);
			L.push(
				'BEGIN:VEVENT',
				`UID:${plan.date}-${s.ref.replace(/[^a-z0-9]+/gi, '-')}@shield.project-hubs.com`,
				`DTSTAMP:${stamp(updated)}`,
				`DTSTART:${stamp(s.start)}`,
				`DTEND:${stamp(s.end)}`,
				`SUMMARY:${esc((over ? '✓ ' : '') + plain(s.title) + (lesson ? ` (${lesson.course})` : ''))}`,
				`DESCRIPTION:${esc(blockText(plan, s, contents, `${site}/today`))}`,
				`URL:${site}/today`
			);
			if (!over)
				L.push(
					'BEGIN:VALARM',
					'ACTION:DISPLAY',
					`DESCRIPTION:${esc(plain(s.title))}`,
					'TRIGGER:PT0M',
					'END:VALARM'
				);
			L.push('END:VEVENT');
		}
	L.push('END:VCALENDAR');
	return L.map(fold).join('\r\n') + '\r\n';
}
