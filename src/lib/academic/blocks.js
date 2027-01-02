// What Claude writes in a lecture, cut into pieces the page can show: text, questions with
// their own answer boxes, graphs, and the topic's animation or video. Claude marks them as
// fenced blocks (supabase/functions/academic-tutor/page.js tells it how):
//
//   ```ask choice        also: many, order, number, equation, code, text
//   What is $E[\bar X]$?
//   - $\mu$
//   - $\mu / n$
//   ```
//   ```graph             first line the kind, then its settings
//   sampling
//   n: 5
//   ```
//   ```show              animation, or video and its number
//   animation
//   ```
//   ---                  a new screen, when one thing is shown at a time
//
// Lines rather than JSON, because LaTeX is full of backslashes.

import { shuffled, symbols } from './typing.js';

export const ASK = ['choice', 'many', 'order', 'number', 'equation', 'code', 'text'];
const LISTED = ['choice', 'many', 'order'];

function ask(kind, lines) {
	const options = [];
	while (LISTED.includes(kind) && lines.length) {
		const m = /^\s*(?:[-*]|\(?[A-Ha-h][.)])\s+(.*\S)/.exec(lines.at(-1));
		if (m) options.unshift(m[1]);
		else if (lines.at(-1).trim()) break;
		lines = lines.slice(0, -1);
	}
	// a choice without choices can still be answered, in words
	const q = lines.join('\n').trim();
	// Claude writes steps in the right order, so the page mixes them
	return { type: 'ask', kind: options.length > 1 || !LISTED.includes(kind) ? kind : 'text', q, options: kind === 'order' ? shuffled(options, q) : options };
}

/** Claude is told not to use emoji. If one slips in, marks become words and the rest goes. */
export const noEmoji = (s) =>
	String(s ?? '')
		.replace(/[✅✔☑]\uFE0F?/gu, 'Right')
		.replace(/[❌✖❎]\uFE0F?/gu, 'Wrong')
		.replace(/(\p{Emoji_Presentation}|\p{Extended_Pictographic}\uFE0F)[\u{1F3FB}-\u{1F3FF}\u200D\uFE0F]*[ ]?/gu, '');

/** @param {boolean} [open] still being written: a block without its end is held back */
export function parse(text, open = false) {
	const out = [];
	let md = [];
	const flush = () => {
		if (md.join('').trim()) out.push({ type: 'md', text: md.join('\n').trim() });
		md = [];
	};
	const lines = noEmoji(text).split('\n');
	let code = false;
	for (let i = 0; i < lines.length; i++) {
		const m = /^\s*```\s*(ask|graph|show)\b[ :]*(.*)$/i.exec(lines[i]);
		if (!m) {
			if (/^\s*(```|~~~)/.test(lines[i])) code = !code;
			if (!code && /^\s*-{3,}\s*$/.test(lines[i])) {
				flush();
				out.push({ type: 'break' });
			} else md.push(lines[i]);
			continue;
		}
		let j = i + 1;
		// a question can have code of its own in it
		for (let inside = false; j < lines.length; j++) {
			if (/^\s*```\s*\w/.test(lines[j])) inside = true;
			else if (/^\s*```\s*$/.test(lines[j])) {
				if (!inside) break;
				inside = false;
			}
		}
		const body = lines.slice(i + 1, j);
		flush();
		if (j === lines.length && open) return [...out, { type: 'wait' }];
		const word = m[2].trim().toLowerCase();
		const type = m[1].toLowerCase();
		if (type === 'ask') out.push(ask(ASK.includes(word) ? word : 'text', body));
		else {
			const [first = '', ...rest] = [m[2].trim(), ...body.map((l) => l.trim())].filter(Boolean);
			if (type === 'graph')
				out.push({
					type,
					kind: first.toLowerCase(),
					set: Object.fromEntries(rest.map((l) => l.split(/:\s*/, 2)).filter((p) => p.length === 2).map(([k, v]) => [k.trim().toLowerCase(), v.trim()]))
				});
			else out.push({ type, what: /video/i.test(first) ? 'video' : 'animation', n: Number(/\d+/.exec(first)?.[0] ?? 1) });
		}
		i = j;
	}
	flush();
	return out;
}

/** The same as screens, for showing one thing at a time. Each question gets its own. */
export function screens(parts) {
	const out = [];
	let cur = [];
	const push = () => {
		if (cur.length) out.push({ parts: cur });
		cur = [];
	};
	for (const p of parts) {
		if (p.type === 'ask') {
			// a short line before a question belongs with it, a lesson doesn't
			const intro = cur.length === 1 && cur[0].type === 'md' && cur[0].text.length < 160 ? cur : [];
			if (!intro.length) push();
			cur = [];
			out.push({ parts: intro, ask: p });
		} else if (p.type === 'break') push();
		else cur.push(p);
	}
	push();
	return out;
}

// A question to Claude in the middle of a round starts with this, so the round can stay open.
const ASIDE = /^Question(?: about (?:screen )?\d+)?: /;
export const aside = (text, about = '') => `Question${about && ` about ${about}`}: ${text}`;
/** A student's message as it is shown. */
export const shown = (text) => text.replace(ASIDE, '');

/**
 * Where the lecture is: `round` is the message being worked on, `before` what came earlier, and
 * `asides` the questions asked about it and their answers. `at` names the round.
 */
export function place(messages, writing = false) {
	let at = -1;
	messages.forEach((m, i) => {
		if (m.role !== 'assistant') return;
		const answers = ASIDE.test(messages[i - 1]?.text ?? '') && at >= 0;
		// Claude may still start a new round in answer to a question
		if (!answers || parse(m.text, writing && i === messages.length - 1).some((p) => p.type === 'ask')) at = i;
	});
	const rest = messages.slice(at + 1);
	// answered, and Claude hasn't said anything yet
	const waiting = rest.length > 0 && rest.at(-1).role === 'user' && !ASIDE.test(rest.at(-1).text);
	return {
		at: waiting ? messages.length : at,
		round: waiting ? '' : (messages[at]?.text ?? ''),
		writing: writing && at === messages.length - 1,
		before: waiting ? messages : messages.slice(0, Math.max(0, at)),
		asides: waiting ? [] : rest
	};
}

export const letter = (i) => String.fromCharCode(65 + i);

/** An answer that hasn't been given yet. `why` is the working or the reason. */
export const blank = () => ({ pick: [], text: '', why: '', guess: false, skip: false });
export const answered = (v) => !!v && (v.skip || v.pick.length > 0 || !!v.text.trim());

/** The student's answers as one message. An option is sent in full, so the history reads on its own. */
export function answerText(asks, values) {
	const one = (a, v) => {
		if (v?.skip) return "I don't know";
		if (!answered(v)) return '(no answer)';
		if (a.kind === 'code') return `\n\`\`\`\n${v.text.replace(/\s+$/, '')}\n\`\`\`${v.guess ? '\n(a guess)' : ''}`;
		const typed = a.kind === 'equation' ? symbols(v.text, true) : v.text;
		const said = a.kind === 'order' ? `In this order: ${v.pick.map((i) => a.options[i]).join(' → ')}` : a.options.length
			? v.pick.map((i) => `${letter(i)}. ${a.options[i]}`).join('; ')
			: typed.trim();
		const why = v.why.trim();
		return said + (v.guess ? ' (a guess)' : '') + (why ? `\n${a.options.length ? 'Because' : 'Working'}: ${why}` : '');
	};
	if (asks.length === 1) return one(asks[0], values[0]);
	return asks.map((a, i) => `${i + 1}) ${one(a, values[i])}`).join('\n');
}

/** A YouTube link as something that plays on the page, or null. */
export function embed(url, timestamp) {
	let u;
	try {
		u = new URL(url);
	} catch {
		return null;
	}
	const host = u.hostname.replace(/^(www|m)\./, '');
	const id = host === 'youtu.be' ? u.pathname.slice(1) : host === 'youtube.com' ? u.searchParams.get('v') : null;
	const list = host === 'youtube.com' ? u.searchParams.get('list') : null;
	const ok = (s) => /^[\w-]+$/.test(s ?? '');
	const t = /(?:(\d+):)?(\d+):(\d\d)/.exec(timestamp ?? '');
	const start = t ? (Number(t[1] ?? 0) * 60 + Number(t[2])) * 60 + Number(t[3]) : 0;
	const base = 'https://www.youtube-nocookie.com/embed/';
	if (ok(id)) return `${base}${id}?rel=0${start ? `&start=${start}` : ''}`;
	return ok(list) ? `${base}videoseries?list=${list}` : null;
}
