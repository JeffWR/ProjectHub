import { test } from 'node:test';
import assert from 'node:assert/strict';
import * as c from '../../src/lib/career/plan.js';
import { PLAN_ROLES } from '../../src/lib/career/planRoles.js';

const app = (o) => ({ id: Math.random().toString(36), status: 'to_apply', applied_on: null, follow_up: null, ...o });

test('daily targets follow the plan doc', () => {
	assert.equal(c.targetFor('2026-12-30'), 0); // before the plan starts
	assert.equal(c.targetFor('2027-01-03'), 5); // Sunday, named on its own
	assert.equal(c.targetFor('2027-01-04'), 3);
	assert.equal(c.targetFor('2027-01-05'), 5);
	assert.equal(c.targetFor('2027-01-09'), 0); // Saturday: USACO class
	assert.equal(c.targetFor('2027-01-18'), 10); // MLK Day
	assert.equal(c.targetFor('2027-02-10'), 3); // midterm week, 15 a week
	assert.equal(c.targetFor('2027-03-16'), 0); // finals
	assert.equal(c.sumTargets('2027-01-04', '2027-01-10'), 23);
	assert.equal(c.sumTargets('2027-02-01', '2027-02-07'), 20);
});

test('weeks run Monday to Sunday', () => {
	assert.deepEqual(c.weekOf('2027-01-03'), { from: '2026-12-28', to: '2027-01-03' });
	assert.deepEqual(c.weekOf('2027-01-06'), { from: '2027-01-04', to: '2027-01-10' });
});

test('progress counts what went out today, this week and since Jan 3', () => {
	const apps = [
		app({ status: 'applied', applied_on: '2027-01-03' }),
		app({ status: 'applied', applied_on: '2027-01-03' }),
		app({ status: 'oa', applied_on: '2027-01-05' }),
		app({ status: 'rejected', applied_on: '2027-01-05' }),
		app({})
	];
	const p = c.progress(apps, '2027-01-05');
	assert.deepEqual(p.today, { done: 2, target: 5 });
	assert.deepEqual(p.week, { done: 2, target: 23 });
	assert.deepEqual(p.pace, { done: 4, due: 13, behind: 9 });
	const before = c.progress(apps, '2026-12-30');
	assert.equal(before.pace, null);
	assert.deepEqual(before.next, { day: '2027-01-03', n: 5 });
	assert.equal(c.progress([], '2027-04-01').next, null);
});

test('marking applied sets today and a follow-up a week out; going back clears them', () => {
	const a = app({});
	assert.deepEqual(c.patchForStatus(a, 'applied', '2027-01-04'), { status: 'applied', applied_on: '2027-01-04', follow_up: '2027-01-11' });
	const sent = app({ status: 'applied', applied_on: '2027-01-04', follow_up: '2027-01-11' });
	assert.deepEqual(c.patchForStatus(sent, 'oa', '2027-01-06'), { status: 'oa' });
	assert.deepEqual(c.patchForStatus(sent, 'rejected', '2027-01-06'), { status: 'rejected', follow_up: null });
	assert.deepEqual(c.patchForStatus(sent, 'to_apply', '2027-01-06'), { status: 'to_apply', applied_on: null, follow_up: null });
	assert.deepEqual(c.patchForStatus(a, 'skipped', '2027-01-06'), { status: 'skipped', follow_up: null });
	// a role that skipped straight to interview still gets a date and a follow-up
	assert.deepEqual(c.patchForStatus(a, 'interview', '2027-01-06'), { status: 'interview', applied_on: '2027-01-06', follow_up: '2027-01-13' });
});

test('follow-ups due: only roles still waiting on the company', () => {
	const apps = [
		app({ company: 'A', status: 'applied', follow_up: '2027-01-11' }),
		app({ company: 'B', status: 'interview', follow_up: '2027-01-09' }),
		app({ company: 'C', status: 'rejected', follow_up: '2027-01-01' }),
		app({ company: 'D', status: 'applied', follow_up: '2027-01-20' })
	];
	assert.deepEqual(c.followUpsDue(apps, '2027-01-11').map((a) => a.company), ['B', 'A']);
	assert.deepEqual(c.counts(apps), { to_apply: 0, applied: 2, oa: 0, interview: 1, offer: 0, rejected: 1, skipped: 0 });
});

test('only web links get into an href', () => {
	assert.equal(c.cleanUrl('jobs.lever.co/zoox/1'), 'https://jobs.lever.co/zoox/1');
	assert.equal(c.cleanUrl('https://a.com/x?y=1'), 'https://a.com/x?y=1');
	assert.equal(c.cleanUrl('javascript:alert(1)'), null);
	assert.equal(c.cleanUrl('data:text/html,hi'), null);
	assert.equal(c.cleanUrl('  '), null);
});

test('the seed list is the plan doc’s 40 roles, each with its own key and a job link', () => {
	assert.equal(PLAN_ROLES.length, 40);
	assert.equal(new Set(PLAN_ROLES.map((r) => r.source_key)).size, 40);
	assert.ok(PLAN_ROLES.every((r) => r.url.startsWith('https://') && r.company && r.role && r.category));
	assert.ok(PLAN_ROLES.every((r) => r.fit.length > 20 && r.fit.length <= 500 && r.talking_points.length >= 2 && r.talking_points.length <= 6));
	assert.deepEqual(PLAN_ROLES.slice(0, 5).map((r) => r.company), ['Rubrik', 'Microsoft', 'Amazon', 'Tinder', 'Zoox']);
});

test('morning list: deadlines and new postings first, then plan roles up to the target, no fixed count', () => {
	const plan = Array.from({ length: 10 }, (_, i) => app({ company: 'P' + i, position: i, created_at: '2026-12-28T10:00:00Z', source: 'plan' }));
	const closing = app({ company: 'Closing', closes_on: '2027-01-07', created_at: '2026-12-29T10:00:00Z' });
	const closingLater = app({ company: 'Later', closes_on: '2027-01-14', created_at: '2026-12-29T10:00:00Z' });
	const closed = app({ company: 'Closed', closes_on: '2027-01-02', created_at: '2026-12-29T10:00:00Z' });
	const fresh = app({ company: 'Fresh', source: 'simplify', created_at: '2027-01-04T18:00:00Z' });
	const apps = [...plan, closing, closingLater, closed, fresh];
	// Tue Jan 5: target 5 = 2 urgent + 3 plan roles
	let m = c.morningList(apps, '2027-01-05');
	assert.deepEqual(m.todo.map((a) => a.company), ['Closing', 'Fresh', 'P0', 'P1', 'P2']);
	assert.deepEqual(m.todo.map((a) => a.why), ['closing', 'new', null, null, null]);
	// a busy day: 7 urgent roles all show even though the target is 5
	const busy = Array.from({ length: 7 }, (_, i) => app({ company: 'U' + i, closes_on: '2027-01-08', created_at: '2026-12-28T10:00:00Z' }));
	m = c.morningList([...plan, ...busy], '2027-01-05');
	assert.equal(m.todo.length, 7);
	// a Saturday: no target, only what can't wait
	m = c.morningList(apps, '2027-01-09');
	assert.deepEqual(m.todo.map((a) => a.company), ['Later']);
	// sent today stay listed as done and count toward the target; skipped today show apart
	const sent = [{ ...plan[0], status: 'applied', applied_on: '2027-01-05' }, { ...plan[1], status: 'skipped', updated_at: new Date(2027, 0, 5, 9).toISOString() }];
	m = c.morningList([...sent, ...plan.slice(2)], '2027-01-05');
	assert.deepEqual(m.sent.map((a) => a.company), ['P0']);
	assert.deepEqual(m.skipped.map((a) => a.company), ['P1']);
	assert.deepEqual(m.todo.map((a) => a.company), ['P2', 'P3', 'P4', 'P5']);
	// before the plan starts, the first day's 5 are ready
	assert.equal(c.morningList(plan, '2026-12-30').todo.length, 5);
});
