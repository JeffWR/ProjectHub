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
		ok(await page.locator('.wv .col').count() === 7 && await page.locator('.wv .col.today').count() === 1, 'opens on this week, seven days');
		ok(await page.getByRole('button', { name: /^Add$/ }).count() === 0, 'no Add buttons: the grid is how you add');
		const strip = page.locator(`.cell[data-cell="${localDay()}"]`);
		ok(/Sample ride/.test(await strip.innerText()), 'the Training plan session waits in its day\'s task strip');
		await page.getByRole('button', { name: 'Mark Sample ride done' }).click(); await settle();
		ok(w('training_plan', 'PATCH')[0]?.body.done === true, 'ticking a session saves it');
		ok(await page.locator('.col.today .blk').count() === tables.hq_events.length, "today's blocks from hq_events are on the grid");

		// drag down today's column from 1:30 to 2:45 PM, name it, pick Career, press Enter
		const col = page.locator('.col.today');
		const box = await col.boundingBox();
		const y = (min) => box.y + (box.height * min) / 1440;
		const x = box.x + box.width / 2;
		await page.mouse.move(x, y(13 * 60 + 35));
		await page.mouse.down();
		await page.mouse.move(x, y(14 * 60), { steps: 4 });
		await page.mouse.move(x, y(14 * 60 + 40), { steps: 4 });
		ok(/1:30 to 2:45 PM/.test(await col.locator('.ghost').innerText()), 'the block follows the drag in quarter hours');
		await page.mouse.up();
		ok(await page.getByLabel('Block name').evaluate((el) => el === document.activeElement), 'letting go opens the name box, ready to type');
		ok(await page.locator('.editor select, .editor input[type=time]').count() === 0, 'no time to type: the drag set it');
		await page.keyboard.type('Sample deep work');
		await page.getByRole('radio', { name: 'Career' }).click();
		await page.getByLabel('Block name').press('Enter'); await settle();
		const made = w('hq_events', 'POST')[0]?.body;
		const at = (iso) => new Date(iso).getHours() * 60 + new Date(iso).getMinutes();
		ok(made?.title === 'Sample deep work' && made.kind === 'work' && made.source === 'calendar', 'it saves with its name and category');
		ok(made && at(made.start) === 810 && at(made.end) === 885 && dayOf(made.start) === localDay(), 'at the time dragged, on that day');
		const blk = col.locator('.blk', { hasText: 'Sample deep work' });
		ok(await blk.count() === 1, 'the new block is on the grid');

		// drag it an hour later, then stretch it
		const b = await blk.boundingBox();
		await page.mouse.move(b.x + b.width / 2, b.y + 8);
		await page.mouse.down();
		await page.mouse.move(b.x + b.width / 2, b.y + 8 + box.height / 24, { steps: 6 });
		await page.mouse.up(); await settle();
		const moved = w('hq_events', 'PATCH')[0];
		ok(moved && at(moved.body.start) === 870 && at(moved.body.end) === 945, 'dragging a block moves it and keeps its length');
		const b2 = await col.locator('.blk', { hasText: 'Sample deep work' }).boundingBox();
		await page.mouse.move(b2.x + b2.width / 2, b2.y + b2.height - 2);
		await page.mouse.down();
		await page.mouse.move(b2.x + b2.width / 2, b2.y + b2.height - 2 + box.height / 48, { steps: 4 });
		await page.mouse.up(); await settle();
		const grown = w('hq_events', 'PATCH')[1];
		ok(grown && at(grown.body.start) === 870 && at(grown.body.end) === 975, 'dragging its bottom edge changes how long it is');

		// a click opens it to rename or delete, with Undo
		await col.locator('.blk', { hasText: 'Sample deep work' }).click();
		await page.getByRole('button', { name: 'Delete block' }).click(); await settle();
		ok(w('hq_events', 'DELETE').length === 1 && await col.locator('.blk', { hasText: 'Sample deep work' }).count() === 0, 'delete takes it off the grid');
		await page.getByRole('button', { name: 'Undo' }).click(); await settle();
		ok(w('hq_events', 'POST').at(-1)?.body.title === 'Sample deep work', 'Undo puts it back');

		// a task from the strip gets a time with one tap, and leaves the strip
		await strip.locator('.chip.task', { hasText: 'Sample ride' }).locator('.tb').click(); await settle();
		const ride = w('hq_events', 'POST').at(-1)?.body;
		ok(ride?.source === 'training:tp1' && ride.kind === 'training' && at(ride.end) - at(ride.start) === 75, 'a tapped task takes a 75-minute block of the day');
		ok(!/Sample ride/.test(await strip.innerText()) && await col.locator('.blk', { hasText: 'Sample ride' }).count() === 1, 'it moves from the strip to the grid');

		const before = await page.locator('h1').innerText();
		await page.getByRole('button', { name: 'Next week' }).click(); await settle();
		ok(await page.locator('h1').innerText() !== before && await page.locator('.col.today').count() === 0, 'next week moves on');
		await page.getByRole('button', { name: 'Today', exact: true }).click(); await settle();
		ok(await page.locator('h1').innerText() === before, 'Today comes back');
		const contest = tables.year_items[0];
		ok(await page.locator('.stat').first().innerText().then((t) => /3 days/.test(t) && /Sample exam/.test(t)), 'the countdown names the next landmark, not a student contest');

		await page.getByRole('radio', { name: 'Year' }).click();
		const yy = Number(contest.day.slice(0, 4));
		ok(await page.locator('h1').innerText() === String(yy), 'Year opens on the year of the next landmark');
		ok(await page.locator('.d').count() === (new Date(yy, 1, 29).getMonth() === 1 ? 366 : 365), 'every day of the year is on the page');
		const cell = page.locator(`.d[data-day="${contest.day}"]`);
		ok(await cell.locator('.dots i').count() === 1 && await cell.locator('.star').count() === 1, 'a day shows its plan dot and win star');
		ok(await cell.locator('.nt').count() === 1, 'a student contest is only a small mark in the year');
		await cell.focus();
		await page.keyboard.press('ArrowRight');
		ok(await page.evaluate(() => document.activeElement?.dataset.day) !== contest.day, 'arrow keys move between days');
		await cell.click();
		ok(await page.locator(`.wv [data-day="${contest.day}"]`).count() === 1, 'a day in the year opens in its week');
		ok(await page.locator('.panel .it').count() === 4 && await page.locator('.panel').getByRole('heading', { name: 'Notes' }).count() === 1, 'the day panel lists the landmark, note, plan and win');
		ok(await page.locator(`.cell[data-cell="${contest.day}"] .note`).innerText() === 'Sample student contest', 'the week shows it as a small note');
		await page.locator('.panel').getByRole('button', { name: 'Mark Sample review done' }).click(); await settle();
		ok(w('year_items', 'PATCH')[0]?.body.done === true, 'ticking a plan saves it');
		await page.getByRole('radio', { name: 'Win' }).click();
		await page.getByLabel('Title').fill('First place');
		await page.getByRole('button', { name: 'Log this win' }).click(); await settle();
		const add = w('year_items', 'POST')[0]?.body;
		ok(add?.kind === 'win' && add.day === contest.day && add.title === 'First place', 'a win is saved on the open day');
		await page.getByRole('button', { name: 'Delete Sample review' }).click(); await settle();
		ok(w('year_items', 'DELETE').length === 1 && await page.getByText('Removed "Sample review"').count() === 1, 'delete removes it and offers Undo');
		await page.locator('.panel').getByRole('button', { name: 'Undo' }).click(); await settle();
		ok(w('year_items', 'POST').at(-1)?.body.id === 'y3', 'Undo puts the same item back');
		await page.keyboard.press('Escape');
		ok(await page.locator('.panel').count() === 0, 'Escape closes the day');
	},
	'calendar-nosetup': async ({ page, go, ok, tables }) => {
		delete tables.year_items;
		delete tables.hq_events;
		await go('/calendar');
		ok(await page.getByText('supabase-year.sql').count() === 1, 'a missing table says what to run');
		ok(await page.getByText('supabase-today.sql').count() === 1, 'missing time blocks say what to run');
		ok(await page.locator('.wv .col').count() === 7, 'the week still shows');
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
