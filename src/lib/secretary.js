// The Secretary: the one agent Jeff talks to on Today (his Daily screen).
// Talks to the hq-secretary edge function (supabase/functions/hq-secretary), which reads
// his hub and acts on it as him. This file keeps the conversation on this device, turns
// the page's photos and PDFs into attachments, and carries out what the Secretary asks
// the screen to do (start a focus timer, open a page).
//
// Node on the tree: CEO office (src/lib/departments.js ORG.ceo.staff). It reads every
// branch's tables through the edge function and writes only orders and memos to managers,
// so a branch lifted out of the hub keeps working without it.

const KEY = 'secretary:v1';
export const MAX_KEEP = 60; // messages kept on this device
const SEND_LAST = 30; // messages sent with each turn

// The Secretary's voice for hq-voice (OpenAI voice, Google Chirp voice, delivery notes)
// and for the browser fallback.
export const SECRETARY_VOICE = {
	tts: 'marin',
	google: 'Aoede',
	style:
		'Warm, calm and quick, like a trusted chief of staff giving a short spoken update. Natural pace, no drama.',
	pitch: 1,
	rate: 1.05,
	// Until a voice key is set, the most natural free voice the browser has. Edge's
	// "Online (Natural)" voices and Apple's Premium/Enhanced voices sound close to real.
	prefer: [
		'Ava Online (Natural)',
		'Jenny Online (Natural)',
		'Aria Online (Natural)',
		'Emma Online (Natural)',
		'Ava (Premium)',
		'Zoe (Premium)',
		'Ava (Enhanced)',
		'Zoe (Enhanced)',
		'Samantha (Enhanced)',
		'Google US English',
		'Samantha'
	]
};

// ── conversation helpers (pure, for tests) ──────────────────────────────────
const words = (t) =>
	String(t ?? '')
		.toLowerCase()
		.replace(/[^a-z0-9' ]+/g, ' ')
		.split(/\s+/)
		.filter(Boolean);

/** Split a reply into sentences so speech can start sooner and stop between them. */
export function sentences(text) {
	return (String(text ?? '').match(/[^.!?\n]+(?:[.!?]+["')\]]*|\n|$)/g) ?? [])
		.map((s) => s.trim())
		.filter(Boolean);
}

/**
 * True when what the mic heard is most likely the Secretary's own voice coming back
 * out of the speakers (most of the heard words are in what it is saying).
 */
export function isEcho(heard, spoken) {
	const h = words(heard);
	if (!h.length) return true;
	const s = new Set(words(spoken));
	const hits = h.filter((w) => s.has(w)).length;
	return h.length <= 2 ? hits === h.length : hits / h.length >= 0.6;
}

/** "That's all", "goodbye", "stop listening": he's done with the voice session. */
export const isGoodbye = (t) =>
	/^(ok(ay)?[, ]+)?(that'?s (all|it)|good ?bye|bye|stop listening|end (the )?(session|call)|thanks,? that'?s all)[.! ]*$/i.test(
		String(t ?? '').trim()
	);

/** Keep the newest messages, dropping a dangling assistant opener. Pure, for tests. */
export function trim(list, max = MAX_KEEP) {
	const out = list.slice(-max);
	while (out.length && out[0].role !== 'user') out.shift();
	return out;
}

/** The wire shape the edge function wants: [{ role, text }]. Pure, for tests. */
export function toWire(list, max = SEND_LAST) {
	return trim(
		list
			.filter((m) => (m.role === 'user' || m.role === 'assistant') && !m.error && m.text?.trim())
			.map((m) => ({
				role: m.role,
				text: m.files?.length ? `${m.text}\n[${m.files.join(', ')} attached]` : m.text
			})),
		max
	);
}

export function loadHistory() {
	if (typeof localStorage === 'undefined') return [];
	try {
		const v = JSON.parse(localStorage.getItem(KEY) || '[]');
		return Array.isArray(v) ? v : [];
	} catch {
		return [];
	}
}

export function saveHistory(list) {
	if (typeof localStorage === 'undefined') return;
	try {
		localStorage.setItem(KEY, JSON.stringify(trim(list)));
	} catch {
		/* storage full: the chat still works, it just isn't kept */
	}
}

export const clearHistory = () =>
	typeof localStorage !== 'undefined' && localStorage.removeItem(KEY);

/**
 * Send the conversation (newest message last) and get { reply, actions, changed }.
 * Throws an Error whose .code is 'setup' when the Claude key isn't set on Supabase,
 * or 'deploy' when the edge function isn't deployed yet.
 */
export async function ask(list, attachments = []) {
	const { supabase } = await import('$lib/supabase'); // loaded here so tests can import the pure helpers
	const { data, error } = await supabase.functions.invoke('hq-secretary', {
		body: {
			messages: toWire(list),
			attachments,
			tz: Intl.DateTimeFormat().resolvedOptions().timeZone,
			offset_min: -new Date().getTimezoneOffset()
		}
	});
	if (error) {
		const status = error.context?.status;
		let msg = '';
		try {
			msg = (await error.context?.json?.())?.error ?? '';
		} catch {
			/* no body */
		}
		const e = new Error(msg || 'The Secretary could not answer just now.');
		if (status === 503 && msg === 'not configured') e.code = 'setup';
		else if (status === 404) e.code = 'deploy';
		else if (status === 403) e.code = 'private';
		throw e;
	}
	return { reply: data?.reply ?? '', actions: data?.actions ?? [], changed: data?.changed ?? [] };
}

// ── attachments ─────────────────────────────────────────────────────────────
const MAX_SIDE = 1568; // Claude reads images up to about this size; bigger only costs more
const MAX_PDF = 4 * 1024 * 1024;

const toBase64 = (buf) => {
	let s = '';
	const bytes = new Uint8Array(buf);
	for (let i = 0; i < bytes.length; i += 0x8000)
		s += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
	return btoa(s);
};

/** A File from the picker or camera -> { media_type, data, name }. Photos are shrunk to JPEG. */
export async function fileToAttachment(file) {
	if (file.type === 'application/pdf') {
		if (file.size > MAX_PDF) throw new Error(`${file.name} is over 4 MB.`);
		return {
			media_type: 'application/pdf',
			data: toBase64(await file.arrayBuffer()),
			name: file.name
		};
	}
	if (!file.type.startsWith('image/')) throw new Error(`${file.name}: send a photo or a PDF.`);
	const bmp = await createImageBitmap(file);
	const scale = Math.min(1, MAX_SIDE / Math.max(bmp.width, bmp.height));
	const canvas = document.createElement('canvas');
	canvas.width = Math.round(bmp.width * scale);
	canvas.height = Math.round(bmp.height * scale);
	canvas.getContext('2d').drawImage(bmp, 0, 0, canvas.width, canvas.height);
	const blob = await new Promise((r) => canvas.toBlob(r, 'image/jpeg', 0.85));
	return { media_type: 'image/jpeg', data: toBase64(await blob.arrayBuffer()), name: file.name };
}

// ── listening (browser speech recognition, free) ─────────────────────────────
export const canListen = () =>
	typeof window !== 'undefined' && !!(window.SpeechRecognition || window.webkitSpeechRecognition);

/**
 * Listen for one thing he says. onPartial gets the words as he speaks; resolves with the
 * final text ('' if nothing was heard). Returns { done, stop }.
 */
export function listenOnce({ onPartial } = {}) {
	const SR = window.SpeechRecognition || window.webkitSpeechRecognition;
	const r = new SR();
	r.lang = navigator.language || 'en-US';
	r.interimResults = true;
	r.continuous = false;
	let text = '';
	const done = new Promise((resolve) => {
		r.onresult = (e) => {
			text = Array.from(e.results)
				.map((x) => x[0].transcript)
				.join('');
			onPartial?.(text);
		};
		r.onerror = () => resolve(text.trim());
		r.onend = () => resolve(text.trim());
	});
	r.start();
	return { done, stop: () => r.stop() };
}

/**
 * A voice session's ears: listens the whole time (the browser stops recognition now and
 * then, so it restarts itself) and hands over each thing he says once he pauses.
 *   onSpeech(partialText)  as soon as he's talking (used to cut the Secretary off)
 *   onUtterance(text)      what he said, after a short pause
 * Returns { stop, setPaused }.
 */
export function startEars({ onSpeech, onUtterance, pauseMs = 900 } = {}) {
	const SR = window.SpeechRecognition || window.webkitSpeechRecognition;
	let r = null;
	let on = true;
	let said = ''; // finished phrases not yet handed over
	let timer = null;
	const flush = () => {
		clearTimeout(timer);
		const t = said.trim();
		said = '';
		if (t) onUtterance?.(t);
	};
	const begin = () => {
		if (!on) return;
		r = new SR();
		r.lang = navigator.language || 'en-US';
		r.continuous = true;
		r.interimResults = true;
		r.onresult = (e) => {
			let interim = '';
			for (let i = e.resultIndex; i < e.results.length; i++) {
				const x = e.results[i];
				if (x.isFinal) said += ' ' + x[0].transcript;
				else interim += x[0].transcript;
			}
			const now = (said + ' ' + interim).trim();
			if (now) onSpeech?.(now);
			clearTimeout(timer);
			if (!interim.trim()) timer = setTimeout(flush, pauseMs);
		};
		r.onerror = (e) => {
			if (e.error === 'not-allowed' || e.error === 'service-not-allowed') on = false;
		};
		r.onend = () => {
			flush();
			if (on) setTimeout(begin, 150);
		};
		try {
			r.start();
		} catch {
			/* already started */
		}
	};
	begin();
	return {
		stop() {
			on = false;
			clearTimeout(timer);
			said = '';
			try {
				r?.abort();
			} catch {
				/* already stopped */
			}
		},
		get alive() {
			return on;
		}
	};
}
