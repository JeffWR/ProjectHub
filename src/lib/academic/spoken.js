// A lecture message as words to say out loud: no Markdown, and equations read as a person would.
import { mathToText } from '../math/text.js';

const SAY = [
	[/\u0304/g, ' bar'], [/\u0302/g, ' hat'], [/\u0303/g, ' tilde'],
	[/²/g, ' squared'], [/³/g, ' cubed'], [/⁻¹/g, ' inverse'],
	[/√/g, ' square root of '], [/[∑Σ]/g, ' sum of '], [/∏/g, ' product of '], [/∫/g, ' integral of '],
	[/≤/g, ' at most '], [/≥/g, ' at least '], [/≠/g, ' is not equal to '], [/≈/g, ' is about '],
	[/[∼~]/g, ' follows '], [/→/g, ' goes to '], [/∞/g, ' infinity '], [/±/g, ' plus or minus '],
	[/[·×]/g, ' times '], [/\s=\s|=/g, ' equals '], [/∣|(?<=\w )\|(?= \w)/g, ' given '],
	[/(?<=[\w)]) ?\/ ?(?=[\w(√])/g, ' over ']
];

export function spoken(md) {
	const t = mathToText(String(md ?? '').replace(/```[\s\S]*?(```|$)/g, ' '))
		.replace(/\[([^\]]+)\]\([^)]+\)/g, '$1')
		.replace(/^\s*(#+|[-*]|>)\s+/gm, '')
		.replace(/[*_`#]/g, ' ')
		.normalize('NFD');
	return SAY.reduce((s, [a, b]) => s.replace(a, b), t)
		.normalize('NFC')
		.replace(/\s*\n\s*/g, '. ')
		.replace(/([.?!:])\s*\./g, '$1')
		.replace(/\s+/g, ' ')
		.trim();
}
