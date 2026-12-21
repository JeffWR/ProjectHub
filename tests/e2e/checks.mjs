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
	'hq': async ({ page, go, ok }) => {
		await go('/hq');
		ok(await page.getByText('2 pitches waiting').count() === 1, 'HQ banner counts waiting pitches');
		ok(await page.locator('a[href="/hq/meeting"]').count() >= 1, 'banner links to the morning meeting');
		ok(await page.locator('a[href="/hq/company"]').count() >= 1, 'banner links to the company');
	},
	'hq-missing': async ({ page, go, ok, tables }) => {
		delete tables.hq_pitches;
		await go('/hq');
		ok(await page.getByText('Company mode is off').count() === 1, 'missing company tables show a hint');
		ok(await page.getByText('New order').count() >= 1, 'rest of HQ still renders');
	},
	'hq/company': async ({ page, go, ok, w, settle }) => {
		await go('/hq/company');
		ok(await page.locator('g.node').count() === 2, 'two branches around the core');
		ok(await page.locator('g.mgr').count() === 3, 'three managers on the first ring');
		ok(await page.locator('text.ceo').textContent() === 'JEFF', 'Jeff at the core');
		ok(await page.locator('aside.panel').count() === 0, 'no side panel: the board stays clean');
		ok(w('hq_agents', 'PATCH').some((x) => x.body.profile?.personality && /analyst/.test(x.body.persona)), 'old manager gets its full persona once');
		ok(w('hq_agents', 'POST').some((x) => (Array.isArray(x.body) ? x.body : [x.body]).some((r) => r.slug === 'ironman-data-sync' && r.kind === 'worker')), 'missing standing workers are hired');
		ok(!w('hq_agents', 'PATCH').some((x) => x.query.includes('m1')), 'a manager that already has a profile is left alone');
		await page.locator('g.node').first().click();
		await page.waitForURL('**/hq/company/ironman');
		ok(true, 'clicking a branch opens its own page');
		await page.goBack();
		await page.waitForTimeout(900);
		await page.locator('g.mgr .mdot').nth(1).click();
		await page.waitForURL('**/hq/company/ironman#ironman-data');
		ok(true, 'clicking a manager opens the branch at that manager');
	},
	'hq/company/ironman': async ({ page, go, ok, w, settle }) => {
		await go('/hq/company/ironman');
		ok((await page.locator('h1').textContent()).includes('Ironman'), 'branch page title');
		ok(await page.locator('.switcher a.on').textContent() === 'Ironman', 'branch switcher marks this branch');
		ok(await page.locator('article.mgr').count() === 2, 'both Ironman managers');
		ok(await page.getByText('Calm, patient endurance coach', { exact: false }).count() === 1, 'manager persona shown');
		ok(await page.locator('#ironman-coach .tags li').count() >= 3, 'what the manager tracks');
		ok(await page.getByText('Brick').count() >= 1 && await page.getByText('Grade Saturday long ride').count() === 1, 'standing worker and what it is doing');
		ok(await page.getByText('Check recovery vs. load').count() === 1, 'manager jobs listed');
		ok(await page.locator('a.chip[href="/training"]').count() === 1, 'links to the department page');
		ok(await page.locator('select, input[type=number], input[type=range]').count() === 0, 'no native dropdowns, spinners or sliders');
		await page.locator('.seg button', { hasText: '3' }).click(); await settle();
		ok(w('hq_agents', 'PATCH').some((x) => x.body.priority === 3), 'priority chip saves');
		await page.locator('#ironman-coach button[title="Edit persona and voice"]').click();
		await page.locator('#ironman-coach .chip', { hasText: 'onyx' }).click(); await settle();
		ok(w('hq_agents', 'PATCH').some((x) => x.body.voice?.tts === 'onyx' && x.body.voice?.style), 'voice chip saves, keeps delivery style');
		await page.locator('#ironman-coach textarea').first().fill('Gruff but kind.');
		await page.locator('#ironman-coach textarea').first().blur(); await settle();
		ok(w('hq_agents', 'PATCH').some((x) => x.body.profile?.personality === 'Gruff but kind.' && x.body.persona.startsWith('Gruff')), 'persona edit saves profile and prose');
		await page.locator('#ironman-coach .stepper button[aria-label="More"]').click(); await settle();
		ok(w('hq_agents', 'PATCH').some((x) => x.body.max_workers === 4), 'workers stepper saves');
		const [dl] = await Promise.all([page.waitForEvent('download'), page.getByRole('button', { name: /Package branch/ }).click()]);
		const pkg = JSON.parse(await (await import('node:fs')).promises.readFile(await dl.path(), 'utf8'));
		ok(pkg.format === 'projecthub-branch/1' && pkg.managers.length === 2, 'package has the branch and its managers');
		ok(pkg.managers.find((m) => m.slug === 'ironman-coach')?.workers?.[0]?.name === 'Brick', 'package carries standing workers');
		ok(pkg.connections.gives[0]?.to === 'social' && pkg.code?.pages.includes('/training'), 'package carries connection points and code');
		ok(!JSON.stringify(pkg).includes('user_id'), 'no account ids in the package');
		await page.locator('.switcher a', { hasText: 'Content' }).click();
		await page.waitForURL('**/hq/company/social'); await settle();
		ok((await page.locator('h1').textContent()).includes('Content'), 'switcher moves to another branch');
		await go('/hq/company/ironman#ironman-data');
		ok(await page.locator('#ironman-data.focus').count() === 1, 'a manager link highlights that manager');
	},
	'hq/meeting': async ({ page, go, ok, w, settle }) => {
		await go('/hq/meeting');
		ok(await page.locator('label.seat').count() === 3, 'every manager has a seat');
		ok(await page.locator('label.seat.on').count() === 2, 'managers with pitches are called in by default');
		await page.getByRole('button', { name: /Voices on/ }).click();
		await page.getByRole('button', { name: 'Start meeting' }).click();
		await page.waitForSelector('.vote', { timeout: 30000 });
		ok(await page.locator('.screen li').count() === 2, 'last beat shows its picture (a 2-item list)');
		await page.locator('.vote input').fill('More climbs');
		await page.locator('.vote .star').click();
		await page.locator('.vote .keep').click();
		await page.waitForSelector('.vote', { timeout: 30000 });
		const k = w('hq_pitches', 'PATCH')[0]?.body;
		ok(k && k.decision === 'keep' && k.standout === true && k.note === 'More climbs', 'Keep saves standout + note');
		ok(w('hq_orders', 'POST').length === 0, 'non-code keep queues no merge order');
		await page.locator('.vote .keep').click();
		await page.waitForSelector('.wrap', { timeout: 30000 }); await settle();
		ok(w('hq_orders', 'POST').some((o) => /ready to merge/.test(o.body.title) && o.body.agent_id === 'm3'), 'code keep queues a merge-prep order for its manager');
		ok(w('hq_meetings', 'POST')[0]?.body.managers?.length === 2, 'meeting saved with who was called in');
		ok(w('hq_agents', 'PATCH').filter((x) => 'pay_share' in x.body).length === 5, 'pay recomputed for 2 branches + 3 managers');
		ok(await page.getByText('Pay for tonight').count() === 1, 'wrap-up shows the new pay');
	},
	'hq-integrations': async ({ page, go, ok, w, settle, tables }) => {
		tables.__rpc = { hq_is_admin: true, hq_members: [], integration_status: [] };
		tables.hq_access_requests = [];
		await go('/hq');
		const panel = page.locator('#integrations');
		ok(await panel.count() === 0, 'Integrations and access start folded away');
		await page.getByRole('button', { name: /Integrations & HQ access/ }).click(); await settle();
		ok(await panel.count() === 1, 'admin sees Integrations');
		ok(await panel.getByText('Not set up').count() === 1, 'Strava shows Not set up');
		await panel.getByLabel('Client ID').fill('123456');
		await panel.getByLabel('Client Secret').fill('top-secret-value');
		// after saving, the server reports keys saved (never the secret)
		tables.__rpc.integration_status = [{ provider: 'strava', client_id: '123456', has_secret: true, updated_at: new Date().toISOString() }];
		await panel.getByRole('button', { name: /Save keys/ }).click(); await settle();
		const set = w('integration_set', 'RPC')[0]?.body;
		ok(set && set.p_provider === 'strava' && set.p_client_id === '123456' && set.p_client_secret === 'top-secret-value', 'keys sent to integration_set');
		ok(!(await page.content()).includes('top-secret-value'), 'secret is gone from the page after saving');
		ok(await panel.getByRole('button', { name: 'Connect Strava' }).count() === 1, 'Connect Strava offered once keys are saved');
		ok(await panel.getByRole('button', { name: 'Replace keys' }).count() === 1, 'Replace keys offered');
	},
	'training': async ({ page, go, ok, w, settle, tables }) => {
		await go('/training');
		ok(await page.locator('form.log-form').count() === 0, 'no hand-logging form (activities come from Strava)');
		ok(await page.locator('form.add-plan-form').count() === 0, 'no hand-entry plan form (the coach agent writes it)');
		ok(await page.getByRole('button', { name: /Connect Strava|Sync now/ }).count() === 1, 'Strava connect / sync shown');
		await page.locator('li.plan-row').nth(3).locator('button.done-btn').click(); await settle();
		ok(w('training_plan', 'PATCH')[0]?.body.done === true, 'tick plan session done');
	},
	'today': async ({ page, go, ok, w, settle, tables }) => {
		await go('/today');
		ok(await page.locator('.tl-event').count() >= 1, 'calendar blocks show on the schedule');
		ok(await page.getByRole('button', { name: /Add block/ }).count() === 0, 'no hand-entry of blocks (calendar fills it)');
	},
	'today-secretary': async ({ page, go, ok, w, settle, tables }) => {
		tables.__fn = {
			'hq-secretary': { reply: 'Added "Call the bike shop" to your tasks.', actions: [], changed: ['tasks'] }
		};
		await go('/today');
		const box = page.locator('section.secretary');
		ok(await box.count() === 1, 'the Secretary is on Today');
		ok(await page.locator('.capture-card').count() === 0, 'Quick Capture is gone (the Secretary takes orders and tasks)');
		await box.locator('textarea').fill('Add a task to call the bike shop');
		await box.locator('button.send').click();
		await page.waitForTimeout(800);
		const call = w('hq-secretary', 'FN')[0];
		ok(call?.body.messages?.at(-1)?.text === 'Add a task to call the bike shop', 'sends what he typed');
		ok(typeof call?.body.offset_min === 'number', 'sends his time zone offset');
		ok((await box.locator('.msg.assistant').last().textContent())?.includes('bike shop'), 'shows the reply');
		await go('/today');
		ok(await page.locator('section.secretary .msg').count() === 2, 'keeps the conversation after a reload');
		tables.__fn['hq-secretary'] = { status: 503, body: { error: 'not configured' } };
		await box.locator('textarea').fill('hello');
		await box.locator('button.send').click();
		await page.waitForTimeout(800);
		ok(await box.locator('.notice').count() === 1, 'no Claude key yet: says where to add it, without asking for it');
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
		await page.getByRole('button', { name: 'Linked workout' }).click();
		ok(await page.getByRole('option').count() > 1, 'workouts from Training offered as links');
		await page.getByRole('option').nth(1).click(); await settle();
		await page.getByRole('button', { name: 'Add', exact: true }).click(); await settle();
		ok(w('content_items', 'POST')[0]?.body.title === 'Race-week vlog', 'new item saved');
		ok(!!w('content_items', 'POST')[0]?.body.training_activity_id, 'picked workout saved with it');
		await page.getByTitle('Draft script').first().click(); await settle();
		ok(w('hq_orders', 'POST').length === 1, 'Script sends an HQ order');
	},
};
