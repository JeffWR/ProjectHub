// Agent specs are markdown. Prose says what the agent is for (a smarter agent reads it
// as its instructions); the first ```json block under "## Settings" holds the numbers a
// simple implementation reads. Editing the spec is how Jeff retunes an agent.

const BLOCK = /##\s*Settings[\s\S]*?```json\s*\n([\s\S]*?)```/i;

/** Settings object from a spec's ```json block ({} when there is none or it doesn't parse). */
export function readSettings(md) {
	const m = BLOCK.exec(md || '');
	if (!m) return {};
	try {
		const v = JSON.parse(m[1]);
		return v && typeof v === 'object' && !Array.isArray(v) ? v : {};
	} catch {
		return {};
	}
}

/** Problems that would make a spec unusable, for the editor to show before saving. */
export function checkSpec(md) {
	const problems = [];
	if (!/^#\s+\S/m.test(md || '')) problems.push('Start the spec with a "# Title" line.');
	const m = BLOCK.exec(md || '');
	if (m) {
		try {
			const v = JSON.parse(m[1]);
			if (!v || typeof v !== 'object' || Array.isArray(v))
				problems.push('The settings block must be a JSON object.');
		} catch (e) {
			problems.push(`The settings block isn't valid JSON: ${e.message}`);
		}
	}
	return problems;
}

/** Spec text with its settings block replaced (or added). */
export function writeSettings(md, settings) {
	const json = JSON.stringify(settings, null, '\t');
	if (BLOCK.test(md || '')) {
		return md.replace(BLOCK, (whole, inner) => whole.replace(inner, `${json}\n`));
	}
	return `${(md || '').trimEnd()}\n\n## Settings\n\n\`\`\`json\n${json}\n\`\`\`\n`;
}

/** Spec settings layered over the implementation's defaults. */
export const settingsFor = (md, defaults = {}) => ({ ...defaults, ...readSettings(md) });
