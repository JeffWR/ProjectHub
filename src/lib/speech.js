// Speak a manager's lines.
// 1) Natural voice: the hq-voice edge function (OpenAI gpt-4o-mini-tts or Google
//    Chirp 3 HD, whichever key is set on Supabase) returns a cached mp3. Each manager's
//    voice.style (from src/lib/personas.js) shapes the delivery.
// 2) Fallback: the browser's built-in voices (Web Speech API), free, when the voice
//    service isn't set up or a line fails.
// When muted or no speech at all, lines still advance after a reading-time pause.
import { pickVoice } from '$lib/company';
import { supabase } from '$lib/supabase';

let voices = [];
export const canSpeak = () => typeof window !== 'undefined' && 'speechSynthesis' in window;

// 'unknown' until the first call answers; 'off' after a 503/404 (no key or function),
// so the rest of the meeting doesn't keep asking.
let cloud = 'unknown';
export const cloudState = () => cloud;
const cache = new Map(); // text+voice -> Promise<url|null>
let audio = null;

export function loadVoices() {
	if (!canSpeak()) return Promise.resolve([]);
	voices = speechSynthesis.getVoices();
	if (voices.length) return Promise.resolve(voices);
	return new Promise((resolve) => {
		const done = () => resolve((voices = speechSynthesis.getVoices()));
		speechSynthesis.addEventListener('voiceschanged', done, { once: true });
		setTimeout(done, 1500);
	});
}

const readingMs = (text) => Math.max(1400, text.split(/\s+/).length * 330);
const keyOf = (text, v) => [v.tts, v.google, v.style, text].join('|');

// Ask for the mp3 now so it's ready when the line comes up (call for the next beat).
export function prepare(text, voice = {}) {
	if (cloud === 'off' || typeof window === 'undefined' || !text?.trim()) return Promise.resolve(null);
	const k = keyOf(text, voice);
	if (!cache.has(k)) {
		const p = supabase.functions
			.invoke('hq-voice', { body: { text, voice: { tts: voice.tts, google: voice.google, style: voice.style } } })
			.then(({ data, error }) => {
				if (error) {
					const status = error.context?.status;
					if (status === 503 || status === 404 || status === 403 || status === 401) cloud = 'off';
					cache.delete(k);
					return null;
				}
				cloud = 'on';
				return data?.url ?? null;
			})
			.catch(() => {
				cache.delete(k);
				return null;
			});
		cache.set(k, p);
	}
	return cache.get(k);
}

function playUrl(url, { speed = 1, onWord } = {}) {
	return new Promise((resolve) => {
		audio = new Audio(url);
		audio.playbackRate = speed;
		// no word events for mp3: move the mouth on a steady beat while it plays
		const tick = setInterval(() => onWord?.(), 180);
		const end = (ok) => {
			clearInterval(tick);
			audio = null;
			resolve(ok);
		};
		audio.onended = () => end(true);
		audio.onerror = () => end(false);
		audio.play().catch(() => end(false));
	});
}

function browserSay(text, voice, { speed = 1, onWord } = {}) {
	if (!canSpeak()) return new Promise((r) => setTimeout(r, readingMs(text) / speed));
	return new Promise((resolve) => {
		const u = new SpeechSynthesisUtterance(text);
		const v = pickVoice(voices, voice);
		if (v) u.voice = v;
		u.pitch = voice.pitch ?? 1;
		u.rate = (voice.rate ?? 1) * speed;
		u.onboundary = () => onWord?.();
		u.onend = u.onerror = () => resolve();
		speechSynthesis.speak(u);
	});
}

// Resolves when the line is finished (or cancelled). onWord fires while speaking so
// the avatar's mouth can move.
export async function say(text, voice = {}, { muted = false, speed = 1, onWord, natural = true } = {}) {
	if (muted) return new Promise((r) => setTimeout(r, readingMs(text) / speed));
	if (natural && cloud !== 'off') {
		const url = await prepare(text, voice);
		if (url && (await playUrl(url, { speed, onWord }))) return;
	}
	return browserSay(text, voice, { speed, onWord });
}

export function stop() {
	if (audio) {
		audio.pause();
		audio.onended?.();
	}
	if (canSpeak()) speechSynthesis.cancel();
}

export const voiceNames = () => voices.filter((v) => /^en/i.test(v.lang)).map((v) => v.name);

// This month's voice spend from hq_voice_usage (null when the table isn't there).
// Prices: OpenAI gpt-4o-mini-tts ~US$15 per 1M characters (about 1.5 cents a minute);
// Google Chirp 3 HD: first 1M characters a month free, then US$30 per 1M.
export const VOICE_PRICE = { openai: 15, google: 30, googleFree: 1_000_000 };
export async function voiceSpend() {
	const since = new Date();
	since.setDate(1);
	since.setHours(0, 0, 0, 0);
	const { data, error } = await supabase
		.from('hq_voice_usage')
		.select('provider,chars,cached')
		.gte('created_at', since.toISOString())
		.limit(5000);
	if (error || !data) return null;
	const paid = data.filter((r) => !r.cached);
	const chars = (p) => paid.filter((r) => r.provider === p).reduce((s, r) => s + r.chars, 0);
	const o = chars('openai');
	const g = chars('google');
	const usd = (o * VOICE_PRICE.openai) / 1e6 + (Math.max(0, g - VOICE_PRICE.googleFree) * VOICE_PRICE.google) / 1e6;
	return { lines: data.length, chars: o + g, usd: Math.round(usd * 100) / 100, provider: o >= g ? (o ? 'openai' : null) : 'google' };
}
