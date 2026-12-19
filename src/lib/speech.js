// Speak a manager's lines with the browser's built-in voices (Web Speech API).
// Free and offline-capable on macOS/iOS; no tokens spent. When speech is missing
// or muted, lines still advance after a reading-time pause, captions only.
import { pickVoice } from '$lib/company';

let voices = [];
export const canSpeak = () => typeof window !== 'undefined' && 'speechSynthesis' in window;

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

// Resolves when the line is finished (or cancelled). onWord fires on word boundaries
// so the avatar's mouth can move with the speech.
export function say(text, voice = {}, { muted = false, speed = 1, onWord } = {}) {
	if (muted || !canSpeak()) {
		return new Promise((r) => setTimeout(r, readingMs(text) / speed));
	}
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

export function stop() {
	if (canSpeak()) speechSynthesis.cancel();
}

export const voiceNames = () => voices.filter((v) => /^en/i.test(v.lang)).map((v) => v.name);
