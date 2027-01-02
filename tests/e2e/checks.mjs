import { morningList } from '../../src/lib/career/plan.js';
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
		ok(/Goal sub 5:30\s+19\.5 mph bike/.test(await page.locator('.goals').innerText()), 'race goals show with their speeds');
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
		ok(await page.locator('.delivery .ev.event').count() >= 1, 'calendar events show on the schedule');
		ok(await page.getByRole('button', { name: /Add block/ }).count() === 0, 'no hand-entry of blocks (calendar fills it)');
	},
	'today-plan': async ({ page, go, ok, w, settle, tables }) => {
		tables.training_activities = []; // nothing from Strava yet, so it waits for a tap
		await go('/today');
		const run = tables.training_plan.find((t) => t.date === localDay());
		const tick = page.getByRole('button', { name: `Mark done: ${run.title.replace(/^Key: /, '')}` }).first();
		ok(await tick.count() === 1, "today's Training-plan session shows on Today");
		await tick.click();
		await settle();
		ok(w('training_plan', 'PATCH')[0]?.body.done === true, 'ticking it marks the plan session done');
	},
	'today-week': async ({ page, go, ok, w, settle, tables }) => {
		tables.hq_events = [];
		tables.training_activities = [];
		await go('/today');
		const tp = page.locator('.delivery');
		const plan = w('shield_days', 'POST')[0]?.body.plan;
		ok(plan?.week.length === 7 && plan.week.every((d) => d.lessons.length <= 4) && Array.isArray(plan.slots), 'the week and the times are saved with the day');
		ok(await tp.locator('.next h2').count() === 1 && /^(Now|Next)/.test(await tp.locator('.next .when').innerText()), 'one next thing at the top');
		const go_ = await tp.locator('.next a.go').getAttribute('href');
		ok(!go_ || /^\/(study\?node=|career|training|tasks|calendar)/.test(go_) || /^https?:/.test(go_), 'it opens where the work is done');
		ok(await tp.locator('article').count() === 0, 'no whole lessons on Today');
		ok(await tp.locator('.sched .ev:not(.event)').count() + await tp.locator('.sched .row').count() >= plan.floor.length + plan.lessons.length, 'every part of today has a time, or is listed as having none');
		ok(await tp.locator('.sched a[href^="/study?node="]').count() >= 1 || await tp.locator('.next a[href^="/study?node="]').count() >= 1, 'lessons link to the Learning page');
		ok(/planned of/.test(await tp.locator('.budget').getAttribute('aria-label')) && (await tp.locator('.budget').innerText()).trim() === '', 'the day budget is one line with no text');
		ok(await tp.locator('.wd').count() === 7 && /^Today/.test(await tp.locator('.wd').first().innerText()), 'seven days beside it, today first, one row each');
		ok(/in parts: .* today/.test(await tp.locator('.held').innerText()), 'work too big for one day is split over the week');
		const part = tp.locator('.picks .prow', { hasText: 'a part of 3 h 20 min' }).first();
		await part.getByRole('button', { name: 'Pick', exact: true }).click(); await settle();
		ok(w('shield_marks', 'POST').some((x) => /^part:\d+:ask:ask2$/.test(x.body.ref) && x.body.mark === 'picked'), "today's part can be picked");
		const next = plan.week.findIndex((d, i) => i && d.lessons.length);
		await tp.locator('.wd').nth(next).click(); await settle();
		ok(await tp.locator('.dl a[href^="/study?node="]').count() === plan.week[next].lessons.length, "a later day's lessons open from its row");
		ok(await tp.locator('.month .pace').count() >= 1, 'the pace of each course shows under the month');
		ok(await tp.locator('.month .mrow').count() === 2 && await tp.locator('.month .md').count() >= 28, 'the month is two rows of dots');
		ok(await tp.locator('.board > section').count() === 7, 'three columns of even cards: week, agents, month | today | next, picks, moved');
	},
	'today-nosetup': async ({ page, go, ok, w, settle, tables }) => {
		for (const t of ['shield_days', 'shield_marks', 'shield_asks', 'wellness_daily']) delete tables[t];
		await go('/today');
		ok(await page.locator('.delivery .wd').count() === 7, 'works before the SQL is run');
		await page.getByRole('button', { name: /^Mark done: 20 min of skills/ }).first().click(); await settle();
		ok(w('shield_marks').length === 0, 'nothing is written to a missing table');
		await go('/today');
		ok(await page.getByRole('button', { name: /^Mark not done: 20 min of skills/ }).count() >= 1, 'the tick survives a reload in this tab');
	},
	'calendar': async ({ page, go, ok, w, settle, tables }) => {
		tables.training_plan = [{ id: 'tp1', date: localDay(), sport: 'bike', title: 'Sample ride', target_minutes: 75, done: false }];
		await go('/calendar');
		ok(await page.locator('.week .col').count() === 7 && await page.locator('.week .col.today').count() === 1, 'opens on this week, seven days');
		ok(/bike · 1h 15m/.test(await page.locator('.col.today').innerText()), 'the Training plan session shows on its day');
		await page.getByRole('button', { name: 'Mark Sample ride done' }).click(); await settle();
		ok(w('training_plan', 'PATCH')[0]?.body.done === true, 'ticking a session saves it');
		const before = await page.locator('h1').innerText();
		await page.getByRole('button', { name: 'Next week' }).click(); await settle();
		ok(await page.locator('h1').innerText() !== before && await page.locator('.col.today').count() === 0, 'next week moves on');
		await page.getByRole('button', { name: 'Today', exact: true }).click(); await settle();
		ok(await page.locator('h1').innerText() === before, 'Today comes back');
		const contest = tables.year_items[0];
		ok(await page.locator('.stat').first().innerText().then((t) => /3 days/.test(t) && /Sample exam/.test(t)), 'the countdown names the next landmark, not a student contest');

		await page.getByRole('radio', { name: 'Year' }).click();
		const y = Number(contest.day.slice(0, 4));
		ok(await page.locator('h1').innerText() === String(y), 'Year opens on the year of the next landmark');
		ok(await page.locator('.d').count() === (new Date(y, 1, 29).getMonth() === 1 ? 366 : 365), 'every day of the year is on the page');
		const cell = page.locator(`.d[data-day="${contest.day}"]`);
		ok(await cell.locator('.dots i').count() === 1 && await cell.locator('.star').count() === 1, 'a day shows its plan dot and win star');
		ok(await cell.locator('.nt').count() === 1, 'a student contest is only a small mark in the year');
		await cell.focus();
		await page.keyboard.press('ArrowRight');
		ok(await page.evaluate(() => document.activeElement?.dataset.day) !== contest.day, 'arrow keys move between days');
		await cell.click();
		ok(await page.locator(`.week [data-day="${contest.day}"]`).count() === 1, 'a day in the year opens in its week');
		ok(await page.locator('.panel .it').count() === 4 && await page.locator('.panel').getByRole('heading', { name: 'Notes' }).count() === 1, 'the day panel lists the landmark, note, plan and win');
		ok(await page.locator(`.col:has([data-day="${contest.day}"]) .note`).innerText() === 'Sample student contest', 'the week shows it as a small note');
		await page.locator('.panel').getByRole('button', { name: 'Mark Sample review done' }).click(); await settle();
		ok(w('year_items', 'PATCH')[0]?.body.done === true, 'ticking a plan saves it');
		await page.getByRole('radio', { name: 'Win' }).click();
		await page.getByLabel('Title').fill('First place');
		await page.getByRole('button', { name: 'Log this win' }).click(); await settle();
		const add = w('year_items', 'POST')[0]?.body;
		ok(add?.kind === 'win' && add.day === contest.day && add.title === 'First place', 'a win is saved on the open day');
		await page.getByRole('button', { name: 'Delete Sample review' }).click(); await settle();
		ok(w('year_items', 'DELETE').length === 1 && await page.getByText('Removed "Sample review"').count() === 1, 'delete removes it and offers Undo');
		await page.getByRole('button', { name: 'Undo' }).click(); await settle();
		ok(w('year_items', 'POST').at(-1)?.body.id === 'y3', 'Undo puts the same item back');
		await page.keyboard.press('Escape');
		ok(await page.locator('.panel').count() === 0, 'Escape closes the day');
	},
	'calendar-nosetup': async ({ page, go, ok, tables }) => {
		delete tables.year_items;
		await go('/calendar');
		ok(await page.getByText('supabase-year.sql').count() === 1, 'a missing table says what to run');
		ok(await page.locator('.week .col').count() === 7, 'the week still shows');
	},
	'career': async ({ page, go, ok, w, settle, tables }) => {
		await go('/career');
		ok(w('career_applications', 'POST').length === 0, 'no seeding or refresh when the log already matches the plan');
		ok(/sent today|ready for/.test(await page.locator('h1').innerText()), 'today vs target is the headline');
		ok(await page.locator('aside.side').count() === 0, 'no side panel: the cards take the page');
		ok(await page.locator('.apps').count() === 0, 'the log starts folded away');
		await page.getByRole('button', { name: /Application log/ }).click(); await settle();
		ok(await page.locator('.group').count() >= 4, 'roles to apply to are grouped like the plan doc');
		const toApply = tables.career_applications.filter((a) => a.status === 'to_apply').length;
		ok(await page.locator('.apps > li').count() === toApply, `the ${toApply} roles still to apply to are listed`);
		ok(await page.getByRole('heading', { name: '1 follow-up due' }).count() === 1, 'the due follow-up shows in the side panel');
		ok(await page.locator('select, input[type=number], input[type=date]').count() === 0, 'no native dropdowns, spinners or date pickers');
		const morning = morningList(tables.career_applications, localDay());
		ok(await page.locator('.cards > li').count() === morning.todo.length, `Morning applications lists today's ${morning.todo.length} roles`);
		ok(await page.locator('.done-list li').count() === morning.sent.length, 'roles sent today show as done under the cards');
		if (morning.todo.length) {
			const first = page.locator('.cards > li').first();
			ok(await first.locator('.fit').count() === 1 && await first.locator('.say li').count() >= 2 && await first.locator('.visa').count() === 1, 'each card shows why it fits, what to mention and the visa note with no click');
			ok(await page.locator('.cards button.more').count() === 0, 'no extra clicks to open a card');
			ok(await page.evaluate(() => { const r = [...document.querySelectorAll('.cards > li')].map((li) => li.getBoundingClientRect().top); return new Set(r.map(Math.round)).size === 1; }), 'the cards sit in one row');
			ok(await first.getByRole('link', { name: /Open posting/ }).getAttribute('href') === morning.todo[0].url, 'Open posting goes to the job page');
			await first.getByRole('button', { name: 'Skip' }).click(); await settle();
			ok(w('career_applications', 'PATCH').at(-1)?.body.status === 'skipped', 'Skip saves skipped');
			ok(await page.locator('.done-list li.skip').count() === 1, 'the skipped role shows with an Undo');
			await page.locator('.done-list li.skip').getByRole('button', { name: 'Undo' }).click(); await settle();
			ok(w('career_applications', 'PATCH').at(-1)?.body.status === 'to_apply', 'Undo puts it back');
			await page.locator('.cards > li').first().getByRole('button', { name: 'Applied' }).click(); await settle();
			ok(w('career_applications', 'PATCH').at(-1)?.body.status === 'applied', 'Applied on a card saves applied');
		}
		await page.getByRole('button', { name: 'Mark applied' }).first().click(); await settle();
		const p1 = w('career_applications', 'PATCH').at(-1);
		ok(p1?.body.status === 'applied' && p1.body.applied_on === localDay() && /^\d{4}-\d\d-\d\d$/.test(p1.body.follow_up), 'Mark applied saves today and a follow-up date');
		ok(await page.locator('.apps > li').count() === toApply - (morning.todo.length ? 2 : 1), 'the role leaves the To apply list');
		await page.locator('.seg button', { hasText: /^Applied/ }).first().click(); await settle();
		ok(await page.locator('.apps > li').count() === (morning.todo.length ? 4 : 3), 'the Applied filter shows the sent roles');
		ok(await page.locator('.apps > li.due').first().getByRole('button', { name: 'Followed up' }).count() === 1, 'the due one sorts first with a Followed up button');
		await page.locator('.apps > li.due button.main').click();
		await page.getByRole('radiogroup', { name: /Status for/ }).getByRole('radio', { name: 'OA' }).click(); await settle();
		ok(w('career_applications', 'PATCH').some((x) => x.body.status === 'oa'), 'a status chip moves the role along');
		await page.getByRole('button', { name: /Add a role/ }).click();
		await page.getByLabel('Company').fill('Acme');
		await page.getByLabel('Role').fill('SWE Intern');
		await page.getByLabel('Link to the posting').fill('javascript:alert(1)');
		await page.getByRole('button', { name: 'Add', exact: true }).click(); await settle();
		ok(w('career_applications', 'POST').length === 0, 'a non-web link is refused');
		await page.getByLabel('Link to the posting').fill('jobs.example.com/acme/1');
		await page.getByRole('button', { name: 'Add', exact: true }).click(); await settle();
		const add = w('career_applications', 'POST')[0]?.body;
		ok(add?.company === 'Acme' && add.url === 'https://jobs.example.com/acme/1' && add.source === 'manual', 'a found role is added with a clean link');
	},
	'career-seed': async ({ page, go, ok, w, tables }) => {
		tables.career_applications = [];
		await go('/career');
		const seed = w('career_applications', 'POST')[0];
		ok(Array.isArray(seed?.body) && seed.body.length === 40, 'an empty log gets the plan doc’s 40 roles');
		ok(/on_conflict=user_id%2Csource_key|on_conflict=user_id,source_key/.test(seed?.query ?? ''), 'seeding can never double a role');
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
	'study-animations': async ({ page, go, ok, settle, tables }) => {
		delete tables.study_tree_nodes; // the committed outline draws the map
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
	'today-academic': async ({ page, go, ok, settle, tables, shot }) => {
		const day = localDay();
		const item = (topic_id, title) => ({ day, topic_id, activity: 'learn', title, minutes: 30, why: 'next in order' });
		tables.academic_plan = [{ course_id: 'stats120b', plan: { date: day, week: [item('stats120b-T01', 'Estimate $\\hat{\\theta}$'), item('stats120b-T02', 'Second topic')],
			pace: { flag: 'behind', days_remaining: 30, topics_remaining: 19, projected_finish_date: null }, warnings: ['A sample warning.'] } }];
		tables.academic_sessions = [{ topic_id: 'stats120b-T02', day, status: 'finished' }];
		await go('/today');
		await page.locator('.delivery a[href="/study/session"]').first().click(); await settle();
		const list = page.locator('.list');
		ok(new URL(page.url()).pathname === '/study/session' && await list.count() === 1, "a lecture in the day opens the Lecture page");
		ok(/Behind/.test(await list.innerText()) && /A sample warning/.test(await list.innerText()), 'which shows the pace and warnings');
		ok(await list.locator('a').count() === 2 && await list.locator('a .katex').count() === 1 && await list.locator('a.over').count() === 1, "and what is planned, with a finished one ticked");
		await shot('lectures');
		await list.locator('a').first().click(); await settle();
		ok(/course=stats120b&topic=stats120b-T01/.test(page.url()), 'clicking one opens its session');
		await go('/today');
		ok(await page.getByText('Study plan').count() === 0, 'Today has no study card of its own');
	},
	'study-session': async ({ page, go, ok, settle, tables, shot }) => {
		const B = '```';
		const LESSON = `**Maximum likelihood** picks the parameter that makes your data least surprising.

Think of a detective: which suspect would most likely leave exactly these clues?
---
Ten light bulbs lasted $\\bar{x} = 2$ years on average, with lifetimes $X_i \\sim \\text{Exp}(\\lambda)$. **Before you touch it**, guess: where is the peak? Then drag the guess slider to find it.

${B}graph
likelihood
model: exponential
mean: 2
n: 10
${B}
---
**The recipe**

1. Write the likelihood $L(\\lambda) = \\prod_i f(x_i; \\lambda)$.
2. Take logs: products become sums.
3. Set the derivative to zero and check it is a maximum.

$$\\ell(\\lambda) = n \\ln \\lambda - \\lambda \\sum_{i=1}^n x_i$$

${B}show
video 1
${B}

${B}ask choice
Where was the peak of the likelihood?
- At $\\lambda = 2$
- At $\\lambda = 1/2$
- It depends on $n$
${B}

${B}ask many
Which of these are true about $\\hat{\\lambda} = 1/\\bar{X}$?
- It is the MLE of $\\lambda$
- It is unbiased
- It is consistent
${B}

${B}ask number
If $\\bar{x} = 0.8$, what is $\\hat{\\lambda}$? Two decimals.
${B}

${B}ask text
Set up only: write $\\ell(p)$ for $n$ Bernoulli trials with $k$ successes.
${B}`;
		const ROUND2 = `**3 of 4.** 1 right, 2 wrong, 3 right, 4 right.

**2.** $1/\\bar{X}$ is biased: $E[1/\\bar{X}] \\ne 1/E[\\bar{X}]$. One rule: a function of an unbiased estimator is usually biased.

${B}ask choice
True or false: $\\hat{\\sigma}^2 = \\frac1n \\sum (X_i - \\bar{X})^2$ is unbiased.
- True
- False
${B}`;
		const KINDS = `${B}ask order
Put the derivation of $\\hat{\\lambda}$ in order.
- Write $L(\\lambda) = \\lambda^n e^{-\\lambda \\sum x_i}$
- Take logs: $n \\ln \\lambda - \\lambda \\sum x_i$
- Set $n/\\lambda - \\sum x_i = 0$
- Solve: $\\hat{\\lambda} = 1/\\bar{x}$
${B}

${B}ask equation
Write $\\hat{\\lambda}$ in terms of $n$ and the $x_i$.
${B}

${B}ask code
Finish this in Python. It returns the estimate.
${B}python
def mle(xs):
${B}
${B}`;
		tables.study_tree_nodes = [
			{ node_key: 'stats-120b/point-estimation/maximum-likelihood', course: 'Demo', title: 'Sample notes', content: { solves: 'Why $\\hat{\\theta}$ matters.', video: { url: 'https://www.youtube.com/watch?v=sampleVideo', title: 'Sample video', channel: 'Sample channel' }, sections: [{ heading: 'Idea', md: 'The mean is $\\bar{x}$.' }] } }
		];
		await page.route(/youtube/, (r) => r.fulfill({ contentType: 'text/html', body: '<body style="background:#222;color:#999;font:20px sans-serif">video</body>' }));
		// stand-ins for the browser's voice and microphone
		await page.addInitScript(() => {
			window.said = [];
			Object.defineProperty(window, 'speechSynthesis', { value: { getVoices: () => [{ name: 'Test', lang: 'en-US' }], cancel() {}, addEventListener() {}, speak(u) { window.said.push(u.text); setTimeout(() => u.onend?.(), 5); } } });
			window.SpeechSynthesisUtterance = class { constructor(t) { this.text = t; } };
			window.SpeechRecognition = class { start() { window.mic = this; } stop() { window.mic = null; this.onend?.(); } };
			window.hear = (t) => window.mic?.onresult({ results: [[{ transcript: t }]] });
		});
		const asked = [];
		let s = null; // what the server has saved
		let drop = false;
		let first = LESSON;
		await page.route(/functions\/v1\/academic-tutor/, async (route) => {
			const b = JSON.parse(route.request().postData() || '{}');
			asked.push(b);
			const json = (x, status = 200) => route.fulfill({ status, contentType: 'application/json', headers: { 'Access-Control-Allow-Origin': '*' }, body: JSON.stringify(x) });
			const lines = (...x) => route.fulfill({ status: 200, contentType: 'application/x-ndjson', headers: { 'Access-Control-Allow-Origin': '*' }, body: x.map((e) => JSON.stringify(e) + '\n').join('') });
			if (b.action === 'open') return json({ item: { title: 'Maximum likelihood $\\hat{\\theta}$', activity: 'learn', content_type: 'lecture' }, session: s });
			if (b.action === 'stop') return json({ ok: true });
			if (/busy/.test(b.text ?? '')) return lines({ t: 'error', message: 'Claude is busy right now. Send it again in a moment.' });
			const turn = (s?.turn ?? 0) + 1;
			const messages = [...(s?.messages ?? []), ...(s ? [{ role: 'user', text: b.text || 'Please wrap up now.' }] : []), { role: 'assistant', text: /^Question/.test(b.text ?? '') ? 'Think about what $n$ does to the **width** of the curve, not its peak.' : turn === 1 ? first : ROUND2 }];
			s = { session_id: 's1', status: 'open', turn, messages, result: null };
			if (b.wrap_up) s = { ...s, status: 'finished', result: { questions: [{ question: 'Mean of $x$', first_try: 'wrong', final: 'right' }, { question: 'Variance', first_try: 'right', final: 'right' }], feedback: 'Review $s^2$.' } };
			if (drop) return lines({ t: 'text', v: 'half a rep' });
			return lines({ t: 'text', v: 'x' }, { t: 'wait' }, { t: 'done', ...s });
		});
		const open = () => go('/study/session?course=stats120b&topic=stats120b-T09');
		const fits = () => page.evaluate(() => document.documentElement.scrollWidth <= innerWidth);
		const button = (name) => page.getByRole('button', { name, exact: true });
		const view = (name) => page.getByRole('radio', { name, exact: true }).click();
		await open();
		await page.locator('iframe').waitFor();
		ok(/youtube-nocookie\.com\/embed\/sampleVideo/.test(await page.locator('iframe').getAttribute('src')), "the topic's video plays on the page");
		await shot('1-start');
		ok(await page.locator('.words .katex').count() > 0, 'with the notes beside it');
		await view('Animation'); await page.locator('.anim canvas').waitFor(); await page.waitForTimeout(2500);
		await shot('2-animation');
		await view('Graph');
		ok(await page.locator('.graph svg path.line').count() > 0, 'there is an animation and a graph to try before starting');
		ok(asked.every((b) => b.action === 'open'), 'nothing is sent to Claude before Start');

		// one thing at a time
		await button('Start').click(); await settle();
		ok(asked.at(-1).topic_id === 'stats120b-T09' && asked.at(-1).day === localDay() && asked.at(-1).media.videos[0] === 'Sample video' && asked.at(-1).media.animation.length > 3, 'Claude is told what the page can show');
		ok(await page.locator('.graph').count() === 0 && /detective/.test(await page.locator('.screen').innerText()), 'the lecture opens on one idea');
		await shot('3-idea');
		await button('Next').click(); await settle();
		const graph = page.locator('.side .graph');
		await graph.getByLabel('your guess for λ').fill('0.5'); await settle();
		ok(/That's the peak/.test(await graph.innerText()), 'the peak can be found by hand');
		await shot('4-graph');
		await button('Next').click(); await settle();
		await shot('5-recipe');
		await button('Next').click(); await settle();
		ok(/Question 1 of 4/.test(await page.locator('.screen').innerText()) && await button('Next').isVisible(), 'questions come one at a time');
		await page.keyboard.press('b');
		ok(await page.getByRole('radio', { name: /^B/ }).getAttribute('aria-checked') === 'true', 'a choice can be picked with its letter');
		await shot('6-choice');
		await button('Give me a hint').click(); await settle();
		ok(asked.at(-1).text === 'Question about 1: Give me a hint' && /width/.test(await page.locator('.chat').innerText()), 'a hint can be asked for beside the problem');
		ok(/Question 1 of 4/.test(await page.locator('.screen').innerText()) && await page.getByRole('radio', { name: /^B/ }).getAttribute('aria-checked') === 'true', 'and the problem and the answer stay where they are');
		await shot('6b-hint');
		await button('Next').click(); await settle();
		await page.getByRole('checkbox').nth(0).click(); await page.getByRole('checkbox').nth(2).click(); await button("I'm guessing").click();
		await button('Next').click(); await settle();
		await page.getByLabel('Answer', { exact: true }).fill('1.25'); await page.getByLabel('Answer', { exact: true }).press('Enter'); await settle();
		const box = page.getByLabel('Answer', { exact: true });
		await box.fill('k ln p + (n-k) ln(1-p) '); await button('σ²').click(); await settle();
		ok(/σ²$/.test(await box.inputValue()), 'symbols can be tapped in');
		await box.fill('k ln p + $(n-k) \\ln(1-p)$'); await settle();
		ok(await page.locator('.preview .katex').count() > 0, 'and typed maths shows as it will be read');
		await shot('7-text');
		await open();
		for (let i = 0; i < 6; i++) await button('Next').click();
		ok(/ln p/.test(await box.inputValue()), 'answers not sent yet survive a reload');
		await button('Send my answers').click(); await settle();
		ok(asked.at(-1).text === '1) B. At $\\lambda = 1/2$\n2) A. It is the MLE of $\\lambda$; C. It is consistent (a guess)\n3) 1.25\n4) k ln p + $(n-k) \\ln(1-p)$', 'all the answers go together, numbered');
		ok(/3 of 4/.test(await page.locator('.screen').innerText()), 'and the marks come back');
		await shot('8-marked');
		await button('Earlier in this lecture').click(); await settle();
		ok(await page.locator('.mine').count() === 2, 'what was said before is one tap away');

		// asking something, and failures
		const own = page.getByLabel('Your question');
		await own.fill('busy'); await own.press('Enter'); await settle();
		ok(/busy/.test(await page.getByRole('alert').innerText()) && await own.inputValue() === 'busy', 'a failed message says why and keeps what was typed');
		drop = true;
		await own.fill('lost'); await own.press('Enter');
		await page.waitForTimeout(3500); await settle();
		drop = false;
		ok(s.turn === 4 && await page.getByRole('alert').count() === 0 && /width/.test(await page.locator('.chat').innerText()) && /3 of 4/.test(await page.locator('.screen').innerText()), 'a reply saved after the connection dropped is picked up');

		// side by side
		await view('Side by side'); await settle();
		ok(await page.locator('aside .katex').count() > 0 && await page.locator('section .ask').count() === 1 && await page.locator('.mine').count() === 3, 'the same session, with the notes beside it');
		await shot('9-side');
		await page.locator('section .sbtn', { hasText: 'Watch' }).first().click(); await settle();
		ok(await page.locator('aside iframe').count() === 1, 'a video Claude mentions opens beside the chat');

		// out loud
		await view('Talk'); await settle(); await page.waitForTimeout(300);
		ok(/3 of 4/.test(await page.evaluate(() => window.said.join(' '))), 'Talk reads the screen out loud');
		await button('Next').click(); await settle(); await page.waitForTimeout(400);
		const said = await page.evaluate(() => window.said.join(' '));
		ok(/σ hat/.test(said) && /B: False/.test(said) && !/[$\\]/.test(said), 'with equations and choices in words');
		await page.evaluate(() => window.hear('b')); await settle();
		ok(await page.getByRole('radio', { name: /^B/ }).getAttribute('aria-checked') === 'true', 'and takes a spoken answer');
		await shot('10-talk');

		// a phone
		await page.setViewportSize({ width: 390, height: 844 }); await settle();
		ok(await fits(), 'nothing runs off the side of a phone');
		await shot('11-phone-talk');
		await button('Back').click(); await settle(); await shot('11b-phone-chat');
		await view('Side by side'); await settle();
		ok(await page.locator('aside').isHidden() && await page.locator('section .ask').isVisible() && await fits(), 'a phone shows the session first');
		await shot('12-phone-side');
		await view('Watch and read'); await settle();
		ok(await page.locator('aside').isVisible() && await page.locator('section .ask').isHidden() && await fits(), 'with the rest one tap away');
		await view('Session');
		await page.setViewportSize({ width: 1440, height: 900 });
		await button('Wrap up').click(); await settle();
		ok(asked.at(-1).wrap_up === true && asked.at(-1).text === 'B. False' && /1 of 2 right the first time, 2 by\s+the end/.test(await page.locator('.result').innerText()), 'wrapping up sends what was answered and shows the result');
		ok(await page.locator('.result .katex').count() === 2 && await page.locator('.ask').count() === 0, 'and ends the conversation');
		await shot('13-result');

		// answers that take no typing skill
		s = null;
		first = KINDS;
		await page.evaluate(() => localStorage.removeItem('lecture-draft'));
		await open(); await button('Start').click(); await settle(); await view('One at a time'); await settle();
		const steps = page.getByRole('group', { name: 'Steps' }).getByRole('button');
		ok(await steps.count() === 4 && !/Write/.test(await steps.first().innerText()), 'steps come mixed up');
		for (const t of ['Write', 'Take logs', 'Set', 'Solve']) await steps.filter({ hasText: t }).click();
		ok(/^\s*1/.test(await steps.filter({ hasText: 'Write' }).innerText()), 'and are put in order by tapping them');
		await shot('14-order');
		await button('Next').click(); await settle();
		await box.pressSequentially('lambda hat = n/sum x_i'); await settle();
		ok(await box.inputValue() === 'λ̂ = n/Σ x_i'.normalize('NFC'), 'words turn into symbols while typing');
		ok(await page.locator('.typeset .katex .mfrac').count() === 1, 'and the equation shows as it will be read');
		await shot('15-equation');
		await box.fill('2'); await box.press('ControlOrMeta+a'); await button('Fraction').click(); await settle();
		ok(await box.inputValue() === '(2)/()', 'a template goes around what is selected');
		await box.fill('n/Σ x_i');
		await page.setViewportSize({ width: 390, height: 844 }); await settle();
		ok(await fits(), 'the equation box fits a phone');
		await shot('15b-equation-phone');
		await page.setViewportSize({ width: 1440, height: 900 }); await settle();
		await button('Next').click(); await settle();
		await box.pressSequentially('def mle(xs):\nreturn 1 / mean(xs)'); await settle();
		ok(await box.inputValue() === 'def mle(xs):\n    return 1 / mean(xs)', 'code indents itself and Enter does not send it');
		await shot('16-code');
		await button('Send my answers').click(); await settle();
		ok(/^1\) In this order: Write .* → Take logs.* → Set .* → Solve/.test(asked.at(-1).text) && /2\) n\/Σ x_i\n3\) \n```\ndef mle/.test(asked.at(-1).text), 'and it all goes to Claude as written');
		ok(await page.evaluate(() => [...document.querySelectorAll('*')].every((e) => getComputedStyle(e).scrollbarWidth === 'none')), 'nothing on the page has a scroll bar');
	},
};
