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
		ok(/days to /.test(await page.locator('h1').innerText()), 'race countdown is the headline');
		ok(/Sample Half in 23d/.test(await page.locator('.season').innerText()), 'next race in the plan shows');
		ok(await page.locator('.days > li').count() === 7 && await page.locator('.days .bar:not(.plan)').count() > 0, 'the week shows done sessions');
		ok(await page.locator('.scrub input').count() === 1, 'latest session opens as a flyover');
		const title = page.locator('.nums h2').first();
		await page.getByRole('button', { name: 'Later week' }).click();
		ok(/hours planned/.test(await title.innerText()) && await page.locator('.days .bar.plan').count() >= 6, 'next week shows the plan');
		await page.locator('.days li').nth(1).locator('button.what').click();
		ok(/^Tue: Middle|^Tue: 15 min/.test(await page.locator('.tell').innerText()), "tapping a day tells its session's details");
		await page.locator('.weeks button').nth(3).click();
		ok(/^Week of/.test(await title.innerText()), 'tapping a bar in the comparison opens that week');
		await page.locator('.days button.bar:not([disabled])').first().click(); await settle();
		ok(await page.getByRole('button', { name: 'Latest session' }).count() === 1, 'tapping a session flies it');
		await page.getByRole('button', { name: 'Latest session' }).click(); await settle();
		ok(await page.getByRole('button', { name: 'Latest session' }).count() === 0, 'and back to the latest');
		await page.getByRole('button', { name: 'Race settings' }).click();
		await page.locator('form.settings input').first().fill('Test Race');
		await page.getByRole('button', { name: 'Save' }).click(); await settle();
		ok(w('training_settings', 'POST')[0]?.body.race_name === 'Test Race', 'race settings save');
	},
	'training-noroute': async ({ page, go, ok, tables }) => {
		tables.__noTrack = true; // the deployed function is older, or Strava is down
		await go('/training');
		ok(await page.locator('.scrub').count() === 0 && await page.locator('.hud div').count() === 4, 'without a route the averages show');
		ok(await page.locator('.days > li').count() === 7, 'and the week still renders');
	},
	'today': async ({ page, go, ok, w, settle, tables }) => {
		await go('/today');
		ok(await page.locator('.tl-event').count() >= 1, 'calendar blocks show on the schedule');
		ok(await page.getByRole('button', { name: /Add block/ }).count() === 0, 'no hand-entry of blocks (calendar fills it)');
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
	'study-animations': async ({ page, go, ok, settle }) => {
		await go('/study');
		await page.locator('g.node[aria-label="Max Flow"] .hit').click(); await settle();
		ok(await page.locator('.anims button').count() === 2, 'the notes panel lists both Max Flow animations');
		await page.getByRole('button', { name: 'Play animation' }).click(); await settle();
		ok(await page.locator('.anim canvas').count() === 1, 'Play animation opens it over the map');
		await page.getByTitle(/Next step/).click();
		ok(await page.getByText(/Step 2 of/).count() === 1, 'next step moves on');
		await page.getByRole('button', { name: 'Next animation' }).click(); await settle();
		ok(await page.locator('.anims button.on').textContent().then((t) => /Matching/.test(t)), 'next animation moves to the second one');
		await page.keyboard.press('Escape'); await settle();
		ok(await page.locator('.anim').count() === 0 && await page.locator('aside.panel').count() === 1, 'Esc closes the animation and keeps the notes');
	},
	'study-math': async ({ page, go, ok, settle, tables }) => {
		tables.study_tree_nodes = [
			{ node_key: 'c', parent_key: null, course: 'Demo', kind: 'course', title: 'Demo', position: 0, content: {} },
			{ node_key: 'c/t', parent_key: 'c', course: 'Demo', kind: 'topic', title: 'Intervals', position: 0, content: {} },
			{ node_key: 'c/t/s', parent_key: 'c/t', course: 'Demo', kind: 'subtopic', title: 'Means', position: 0, content: {
				solves: 'An interval for $\\mu$.',
				sections: [{ heading: 'Formulas', md: '$$\\bar{X} \\pm z_{\\alpha/2}\\frac{\\sigma}{\\sqrt{n}}$$\n\nUse **SE = σ/√n**, not `σ`. Books cost $5 and $10.' }],
				traps: '| θ | $|x|$ |\n|---|---|\n| 1/λ | λe^{-λx} |' } }
		];
		await go('/study');
		await page.locator('g.node[aria-label="Means"] .hit').click(); await settle();
		await page.getByText('Formulas', { exact: true }).click(); await settle();
		const panel = page.locator('aside.panel');
		ok(await panel.locator('.katex').count() === 7, 'LaTeX and plain-symbol equations in notes are typeset');
		ok(await panel.locator('.katex-display .mfrac').count() === 1, 'the block formula has a real fraction');
		const seen = await panel.evaluate((el) => { const c = el.cloneNode(true); c.querySelectorAll('.katex').forEach((k) => k.remove()); return c.textContent; });
		ok(!/\\|\$\$|\^\{/.test(seen) && /\$5 and \$10/.test(seen), 'no LaTeX source is left, and money stays money');
	},
	'study-canvas': async ({ page, go, ok, settle, tables }) => {
		const node = (node_key, kind, title) => ({ node_key, parent_key: node_key.split('/').slice(0, -1).join('/') || null, course: 'Stats 120B', kind, title, position: 0, content: {} });
		tables.study_tree_nodes = [
			node('stats-120b', 'course', 'Stats 120B'),
			node('stats-120b/interval-estimation', 'topic', 'Interval Estimation'),
			node('stats-120b/interval-estimation/cis-for-means', 'subtopic', 'CIs for Means')
		];
		// what the animation draws, and in which font
		await page.addInitScript(() => {
			window.drawn = { math: 0, raw: 0 };
			const fill = CanvasRenderingContext2D.prototype.fillText;
			CanvasRenderingContext2D.prototype.fillText = function (s, ...rest) {
				if (/KaTeX/.test(this.font)) window.drawn.math++;
				if (/[\\{}]/.test(s)) window.drawn.raw++;
				return fill.call(this, s, ...rest);
			};
		});
		await go('/study');
		await page.locator('g.node[aria-label="CIs for Means"] .hit').click(); await settle();
		await page.getByRole('button', { name: 'Play animation' }).click(); await settle();
		await page.waitForFunction(() => window.drawn.math > 0, null, { timeout: 15000 }).catch(() => {});
		const drawn = await page.evaluate(() => window.drawn);
		ok(drawn.math > 0, 'equations in a course animation are drawn in math type');
		ok(drawn.raw === 0, 'no LaTeX source is painted on the canvas');
	},
	'today-math': async ({ page, go, ok, settle, tables }) => {
		const day = new Date().toLocaleDateString('en-CA');
		const item = (id, activity) => ({ id, module_id: 'm1', key: id, unit: 'ch1', kind: 'question', position: 1, est_seconds: 60, tags: [], activity, retired: false });
		tables.study_agents = ['analysis', 'content', 'planner', 'tutor'].map((slug) => ({ slug, name: slug, impl: 'dummy-v1', spec_md: '', version: 1 }));
		for (const t of ['study_schedule', 'study_runs', 'study_mastery', 'study_directives', 'study_attempts', 'study_modules']) tables[t] = [];
		tables.study_items = [item('i1', { type: 'mcq', prompt: 'The MLE $\\hat{\\lambda}$ for Exponential(λ) is…', choices: ['1/x̄', '$\\bar{x}$'], answer: 0, explanation: 'ℓ = n log λ − λΣxᵢ' })];
		tables.study_plans = [{ id: 'p1', date: day, notes: '', created_at: new Date().toISOString(), blocks: [{ id: 'b1', title: 'Estimate θ̂', module_title: 'Stats', minutes: 5, reason: '', steps: ['i1'] }] }];
		await go('/today');
		await page.locator('.learn .block').click(); await settle();
		const dialog = page.getByRole('dialog');
		ok(await dialog.locator('.prompt .katex').count() === 2 && await dialog.locator('.choice .katex').count() === 2, 'question and choices are typeset');
		await dialog.locator('.choice').first().click(); await settle();
		ok(await dialog.locator('.feedback .katex').count() >= 1, 'the explanation is typeset');
	},
};
