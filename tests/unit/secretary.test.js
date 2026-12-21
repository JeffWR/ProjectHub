// node --test tests/unit/*.test.js  (pure helpers from src/lib/secretary.js)
import { test } from 'node:test';
import assert from 'node:assert/strict';

import { trim, toWire } from '../../src/lib/secretary.js';

test('trim keeps the newest messages and starts on a user message', () => {
	const list = [
		{ role: 'assistant', text: 'a0' },
		{ role: 'user', text: 'u1' },
		{ role: 'assistant', text: 'a1' },
		{ role: 'user', text: 'u2' }
	];
	assert.deepEqual(trim(list, 2).map((m) => m.text), ['u2']);
	assert.deepEqual(trim(list, 10).map((m) => m.text), ['u1', 'a1', 'u2']);
});

test('toWire drops errors and empty text, and notes attachments', () => {
	const list = [
		{ role: 'user', text: 'hi' },
		{ role: 'assistant', text: 'key missing', error: true },
		{ role: 'user', text: 'read this', files: ['menu.jpg'] },
		{ role: 'assistant', text: '  ' }
	];
	assert.deepEqual(toWire(list), [
		{ role: 'user', text: 'hi' },
		{ role: 'user', text: 'read this\n[menu.jpg attached]' }
	]);
});
