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
	pitch: 1.05,
	rate: 1.05,
	prefer: ['Samantha', 'Google US English', 'Microsoft Aria']
};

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
