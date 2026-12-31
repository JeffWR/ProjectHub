// Option 2: which one thing comes next.
import test from 'node:test';
import assert from 'node:assert/strict';
import { order, whyNow } from '../../src/lib/shield/next.js';

const day = {
	floor: ['apply', 'skills', 'train'].map((ref) => ({ ref, title: ref, minutes: 20, detail: 'x' })),
	lessons: ['study:a', 'study:b', 'study:c'].map((ref) => ({ ref, title: ref, minutes: 25, why: 'w' })),
	picks: { n: 2, options: [{ ref: 'p', title: 'p', minutes: 10 }, { ref: 'q', title: 'q', minutes: 10 }] }
};
const live = (done = [], picked = []) => ({ done: new Set(done), picked });
const refs = (...a) => order(day, ...a).map((x) => x.ref);

test('mornings start with a lesson; evenings with what is easiest to lose', () => {
	assert.deepEqual(refs(live(), { hour: 8 }), ['study:a', 'apply', 'skills', 'study:b', 'train', 'choose', 'study:c']);
	assert.deepEqual(refs(live(), { hour: 19 }).slice(0, 3), ['train', 'apply', 'study:a']);
	assert.match(whyNow(order(day, live(), { hour: 19 })[0], { hour: 19 }), /getting late/);
});
test('not now sends it to the back, never away', () => {
	const l = refs(live(), { later: ['study:a'] });
	assert.equal(l[0], 'apply');
	assert.equal(l.at(-1), 'study:a');
	assert.equal(l.length, 7);
	assert.deepEqual(refs(live(['apply', 'skills', 'train', 'study:b', 'study:c']), { later: ['choose', 'study:a'] }), ['study:a']);
});
test('done things leave the line, picks join it, and choosing stops when enough are picked', () => {
	const l = refs(live(['study:a', 'p'], ['p', 'q']));
	assert.ok(!l.includes('study:a') && !l.includes('p') && !l.includes('choose') && l.includes('q'));
	const all = ['apply', 'skills', 'train', 'study:a', 'study:b', 'study:c', 'p', 'q'];
	assert.deepEqual(refs(live(all, ['p', 'q'])), []);
});
