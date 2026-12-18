// Click checks for the main action on each page. Each one gets a fresh signed-in page
// with the fake Supabase; `w(table, method)` lists what the page tried to save.
export const localDay = () => {
	const d = new Date();
	return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
};
const dayOf = (iso) => {
	const d = new Date(iso);
	return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
};

export const checks = {
	'hq': async ({ page, go, ok, w, settle, tables }) => {
		await go('/hq');
		const cards = page.locator('article.pitch');
		ok(await cards.count() === 3, '3 pending pitches shown');
		await cards.nth(0).locator('input.note').fill('Add a weekly TSS goal');
		await cards.nth(0).getByRole('button', { name: 'Keep' }).click(); await settle();
		const o = w('hq_orders', 'POST')[0]?.body; const pk = w('hq_pitches', 'PATCH')[0]?.body;
		ok(o && o.skill === 'code' && /ready to merge/.test(o.title) && /weekly TSS goal/.test(o.instructions), 'Keep queues a code order with the note');
		ok(o && new Date(o.run_after) > new Date(), 'order runs tonight, not now');
		ok(pk && pk.decision === 'keep' && pk.order_id && pk.note === 'Add a weekly TSS goal', 'pitch marked keep with order id + note');
		ok(await page.locator('article.pitch').count() === 2, 'kept card leaves the strip');
		await page.locator('article.pitch').nth(0).getByRole('button', { name: 'Park' }).click(); await settle();
		ok(w('hq_orders', 'POST').length === 1 && w('hq_pitches', 'PATCH')[1]?.body.decision === 'park', 'Park records verdict, no order');
		await page.getByRole('button', { name: /Show decided/ }).click(); await settle();
		ok(await page.locator('ul.decided li').count() === 3, 'decided list shows 3 (incl. earlier keep)');
		await page.locator('ul.decided li').first().getByTitle('Undo').click(); await settle();
		ok(w('hq_pitches', 'PATCH').at(-1)?.body.decision === 'pending', 'Undo puts it back to pending');
		ok(w('hq_orders', 'PATCH').some((w) => w.body.status === 'cancelled' && /status=eq.queued/.test(w.query)), 'Undo of a Keep cancels its still-queued order');
	},
	'hq-missing': async ({ page, go, ok, w, settle, tables }) => {
		delete tables.hq_pitches;
		await go('/hq');
		ok(await page.getByText('Pitch desk is off').count() === 1, 'missing table shows hint');
		ok(await page.getByText('New order').count() >= 1, 'rest of HQ still renders');
	},
	'training': async ({ page, go, ok, w, settle, tables }) => {
		await go('/training');
		const f = page.locator('form.log-form');
		await f.getByLabel('Name').fill('Brick run');
		await f.locator('label.mini', { hasText: 'min' }).locator('input').fill('60');
		await f.locator('label.mini', { hasText: 'km' }).locator('input').fill('10.5');
		await f.locator('label.mini', { hasText: 'RPE' }).locator('input').fill('7');
		await f.locator('button[type=submit]').click(); await settle();
		const a = w('training_activities', 'POST')[0]?.body;
		ok(a && a.moving_time_s === 3600 && a.distance_m === 10500 && a.tss_est === 72 && a.name === 'Brick run', 'logged workout payload (TSS 72)');
		ok(a && dayOf(a.start) === localDay(), 'logged on local today');
		await page.locator('li.plan-row').nth(3).locator('button.done-btn').click(); await settle();
		ok(w('training_plan', 'PATCH')[0]?.body.done === true, 'tick plan session done');
	},
	'today': async ({ page, go, ok, w, settle, tables }) => {
		// 8:30 PM in California is already tomorrow in UTC: the old bug saved blocks a day late.
		const evening = new Date();
		evening.setHours(20, 30, 0, 0);
		await page.clock.setFixedTime(evening);
		await go('/today');
		await page.getByRole('button', { name: /Add block/ }).click(); await settle();
		await page.getByPlaceholder('What are you doing?').fill('Bike trainer');
		const times = page.locator('input[type=time]'); await times.nth(0).fill('20:00'); await times.nth(1).fill('21:00');
		await page.getByRole('button', { name: 'Save' }).click(); await settle();
		const e = w('hq_events', 'POST')[0]?.body;
		ok(e && e.title === 'Bike trainer', 'block saved');
		ok(e && new Date(e.start).getHours() === 20 && dayOf(e.start) === dayOf(evening.toISOString()), 'at 8:30 PM, a block lands on today, not tomorrow');
	},
	'today-plan': async ({ page, go, ok, w, settle }) => {
		await go('/today');
		const row = page.locator('.plan-row').first();
		ok(await row.count() === 1, "today's Training-plan session shows on Today");
		await row.locator('.plan-check').click();
		await settle();
		ok(w('training_plan', 'PATCH')[0]?.body.done === true, 'ticking it marks the plan session done');
	},
	'content': async ({ page, go, ok, w, settle, tables }) => {
		await go('/content');
		await page.getByRole('button', { name: /New item/ }).click(); await settle();
		await page.getByPlaceholder('Content title…').fill('Race-week vlog');
		await page.getByRole('button', { name: 'Add', exact: true }).click(); await settle();
		ok(w('content_items', 'POST')[0]?.body.title === 'Race-week vlog', 'new item saved');
		await page.getByRole('button', { name: /Script/ }).first().click(); await settle();
		ok(w('hq_orders', 'POST').length === 1, 'Script sends an HQ order');
	},
	'study': async ({ page, go, ok, w, settle, tables }) => {
		await go('/study');
		await page.getByRole('button', { name: /Prep/ }).first().click(); await settle();
		const btn = page.getByRole('button', { name: /order|send|plan/i }).last();
		if (await btn.count()) { await btn.click(); await settle(); }
		ok(w('hq_orders', 'POST').length === 1, 'Prep sends an exam-prep order to HQ');
		await page.locator('.deadline-item .check-btn').first().click(); await settle();
		ok(w('study_deadlines', 'PATCH')[0]?.body.done === true, 'tick a deadline done');
	},
};
