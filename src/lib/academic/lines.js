/** Reads a stream of JSON objects, one per line, however the network cuts it up. */
export async function* readLines(stream) {
	const reader = stream.getReader();
	const decoder = new TextDecoder();
	let rest = '';
	for (;;) {
		const { done, value } = await reader.read();
		rest += done ? decoder.decode() : decoder.decode(value, { stream: true });
		const lines = rest.split('\n');
		rest = done ? '' : lines.pop();
		for (const l of lines) if (l.trim()) yield JSON.parse(l);
		if (done) return;
	}
}
