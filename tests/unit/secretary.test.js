// node --test tests/unit/*.test.js  (pure helpers from src/lib/secretary.js)
import { test } from 'node:test';
import assert from 'node:assert/strict';

import { trim, toWire, sentences, isEcho, isGoodbye } from '../../src/lib/secretary.js';

test('trim keeps the newest messages and starts on a user message', () => {
	const list = [
		{ role: 'assistant', text: 'a0' },
		{ role: 'user', text: 'u1' },
		{ role: 'assistant', text: 'a1' },
		{ role: 'user', text: 'u2' }
	];
	assert.deepEqual(
		trim(list, 2).map((m) => m.text),
		['u2']
	);
	assert.deepEqual(
		trim(list, 10).map((m) => m.text),
		['u1', 'a1', 'u2']
	);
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

test('sentences splits a reply so speech can start sooner', () => {
	assert.deepEqual(sentences('Sure. You have 3 tasks! Want me to start one?'), [
		'Sure.',
		'You have 3 tasks!',
		'Want me to start one?'
	]);
	assert.deepEqual(sentences('No full stop at the end'), ['No full stop at the end']);
});

test('isEcho tells its own voice from Jeff cutting in', () => {
	const saying = 'You have three tasks today, and the first is your CS 121 quiz.';
	assert.equal(isEcho('you have three tasks today', saying), true);
	assert.equal(isEcho('wait stop', saying), false);
	assert.equal(isEcho('hold on what about my ride', saying), false);
	assert.equal(isEcho('', saying), true);
});

test('isGoodbye ends a voice session only on a clear sign-off', () => {
	for (const t of [
		"That's all.",
		'okay goodbye',
		'stop listening',
		'thanks, that’s all'.replace('’', "'")
	])
		assert.equal(isGoodbye(t), true, t);
	for (const t of ["that's all my tasks?", 'goodbye email to Kristen', 'bye the way'])
		assert.equal(isGoodbye(t), false, t);
});
