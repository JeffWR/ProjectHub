import { test } from 'node:test';
import assert from 'node:assert/strict';
import { carrierModel, createFleet } from '../../src/lib/study/viz/fleet.js';

globalThis.localStorage = {
	s: {},
	getItem(k) {
		return this.s[k] ?? null;
	},
	setItem(k, v) {
		this.s[k] = String(v);
	}
};

test('the carrier has six engines and eight launch slots', () => {
	const m = carrierModel();
	assert.equal(m.nozzles.length, 6);
	assert.equal(m.slots.length, 8);
	assert.ok(m.lines.length > 100);
});

test('attack needs a topic, then starts a 25 minute session sized by free hours', () => {
	const topic = { key: 'stats/a', n: 'A', depth: 1, kids: [1, 2], w: [0, 0, 0] };
	const view = { byKey: new Map([[topic.key, topic]]), focus: null, lastTopic: null, flyTo() {} };
	const f = createFleet(view);
	f.attack();
	assert.equal(f.st.session, null);
	view.lastTopic = topic;
	f.st.hours = 2;
	f.attack();
	assert.equal(f.st.session.dur, 1500);
	assert.equal(f.st.session.n, Math.round(64 * 0.6));
	assert.ok(JSON.parse(localStorage.getItem('study-fleet')).session);
});
