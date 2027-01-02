// The lecture read out loud, and the student's voice as text. Both are the browser's own and
// free. Listening isn't in every browser (Firefox has none), and some browsers send the sound
// to their maker to turn it into text, so the page says so next to the microphone.
import { loadVoices, say, stop, canSpeak } from '$lib/speech';

export const canTalk = canSpeak;
const Recognition = () => (typeof window === 'undefined' ? null : (window.SpeechRecognition ?? window.webkitSpeechRecognition));
export const canListen = () => !!Recognition();

let line = 0; // whatever is said last wins
/** Read text aloud. Resolves true when it got to the end, false when something else took over. */
export async function readAloud(text) {
	const mine = ++line;
	stop();
	await loadVoices();
	// a sentence at a time: Chrome goes quiet in the middle of a long one
	for (const s of text.match(/[^.?!]+[.?!]*\s*/g) ?? []) {
		if (mine !== line) return false;
		await say(s, {}, { natural: false });
	}
	return mine === line;
}
export function hush() {
	line++;
	stop();
}

/**
 * Listen until stop() or a long silence. onText gets everything heard so far.
 * onEnd gets a problem in plain words, or nothing.
 */
export function listen(onText, onEnd) {
	hush();
	const r = new (Recognition())();
	r.lang = 'en-US';
	r.continuous = true;
	r.interimResults = true;
	let problem = '';
	r.onresult = (e) => onText([...e.results].map((x) => x[0].transcript.trim()).join(' '));
	r.onerror = (e) => {
		if (e.error === 'not-allowed' || e.error === 'service-not-allowed')
			problem = 'The microphone is blocked. Allow it in your browser, or type instead.';
		else if (e.error === 'audio-capture') problem = 'No microphone was found.';
		else if (e.error === 'network') problem = "Your browser couldn't reach its speech service. Type instead.";
	};
	r.onend = () => onEnd(problem);
	r.start();
	return () => r.stop();
}

/** "B", "option b", "the second one" -> 1. Null when it names no option. */
export function heardOption(said, count) {
	const s = said.toLowerCase().replace(/[^a-z0-9 ]/g, ' ').trim();
	const words = { a: 0, b: 1, be: 1, bee: 1, c: 2, see: 2, sea: 2, d: 3, dee: 3, e: 4, f: 5 };
	const nth = { first: 0, second: 1, third: 2, fourth: 3, fifth: 4, sixth: 5 };
	const m = /^(?:(?:i think |it s |its |maybe )*(?:option|answer|letter|choice) )?([a-z]+)$/.exec(s);
	const n = /\b(first|second|third|fourth|fifth|sixth)\b/.exec(s);
	const named = /\b(?:option|answer|letter|choice)(?: is)? ([a-z]+)\b/.exec(s);
	const i = words[m?.[1]] ?? words[named?.[1]] ?? (n ? nth[n[1]] : undefined);
	return i !== undefined && i < count ? i : null;
}
