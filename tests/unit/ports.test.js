// node --test tests/unit/*.test.js  (pure functions from src/lib/ports.js)
import test from 'node:test';
import assert from 'node:assert/strict';
import {
	PORTS,
	PORT_NAMES,
	PLUGS,
	checkPlug,
	scoreRatio,
	plugForPackage
} from '../../src/lib/ports.js';
import { DEFAULT_TREE } from '../../src/lib/company.js';

test('the core has exactly 4 ports', () => {
	assert.deepEqual(PORT_NAMES, ['orders', 'calendar', 'report', 'budget']);
	for (const p of PORT_NAMES) assert.ok(['in', 'out', 'both'].includes(PORTS[p].direction));
});

test('every plug is valid and matches a branch on the company board', () => {
	const slugs = DEFAULT_TREE.map((b) => b.slug);
	for (const id of Object.keys(PLUGS)) {
		assert.deepEqual(checkPlug(id), [], id);
		assert.ok(slugs.includes(id), `${id} is a branch in DEFAULT_TREE`);
	}
});

test('checkPlug catches missing ports, extra ports and typed-in scores', () => {
	const ok = {
		orders: 'a',
		calendar: 'b',
		report: 'c',
		budget: 'd',
		score: { name: 'x', source: 'strava', target: 1 }
	};
	assert.deepEqual(checkPlug('t', ok), []);
	assert.match(checkPlug('t', { ...ok, budget: undefined }).join(), /budget port/);
	assert.match(checkPlug('t', { ...ok, memos: 'side door' }).join(), /not one of the 4 ports/);
	assert.match(
		checkPlug('t', { ...ok, score: { name: 'x', source: 'manual', target: 1 } }).join(),
		/from a tool/
	);
	assert.match(
		checkPlug('t', { ...ok, score: { name: 'x', source: 'strava', target: 0 } }).join(),
		/target/
	);
	assert.match(checkPlug('nobody').join(), /no plug/);
});

test('scoreRatio: value over target, capped, null without data', () => {
	assert.equal(scoreRatio(3, 4), 0.75);
	assert.equal(scoreRatio(10, 4), 1.5);
	assert.equal(scoreRatio(-1, 4), 0);
	assert.equal(scoreRatio(null, 4), null);
	assert.equal(scoreRatio(1, 0), null);
});

test('plugForPackage lists all 4 ports with their tables', () => {
	const pkg = plugForPackage('ironman');
	assert.deepEqual(Object.keys(pkg.ports), PORT_NAMES);
	assert.deepEqual(pkg.ports.calendar.tables, ['cal_items']);
	assert.equal(pkg.score.source, 'strava');
	assert.equal(plugForPackage('nobody'), null);
});
