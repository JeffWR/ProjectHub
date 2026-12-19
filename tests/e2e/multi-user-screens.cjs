const { chromium } = require('playwright');
const { install, USERS } = require('./mock-supabase.cjs');
const quiet = (p) => p.addInitScript(() => sessionStorage.setItem('ph_guest_banner', 'closed'));
(async () => {
  const browser = await chromium.launch();
  const ctx = async () => (await browser.newContext({ viewport: { width: 1280, height: 800 }, deviceScaleFactor: 2 })).newPage();
  let page, calls;

  // account modal before / after
  for (const [label, port] of [['before', 5174], ['after', 5173]]) {
    page = await ctx(); await install(page, 'maya', {});
    await page.goto(`http://localhost:${port}/tasks`); await page.waitForSelector('text=Chem 101', { timeout: 20000 });
    await page.click('.profile-btn'); await page.waitForTimeout(700);
    if (label === 'after') { await page.click('text=Delete account'); await page.waitForTimeout(300); }
    await page.screenshot({ path: `./shots/${label}-3-account.png` });
    console.log(label, 'nav has HQ:', (await page.innerText('nav.top-nav')).includes('HQ'));
    await page.context().close();
  }

  // sign-in modal (signed out)
  page = await ctx(); await install(page, null, {});
  await page.goto('http://localhost:5173/tasks'); await page.waitForTimeout(2500);
  await page.screenshot({ path: './shots/after-4-guest.png' });
  await page.click('.guest-cta'); await page.waitForTimeout(700);
  await page.screenshot({ path: './shots/after-5-signin.png' });
  await page.context().close();

  // guest tasks follow you into a new account
  page = await ctx();
  const guestTasks = JSON.stringify([{ id: 'aaaaaaaa-0000-4000-8000-000000000001', title: 'Guest: stretch 10 min', status: 'todo', priority: 'Low', estTime: 10, timeSpent: 0, position: 0 }]);
  calls = await install(page, 'maya', { local: { tasks: guestTasks, ph_cache_owner: 'guest' } });
  await page.goto('http://localhost:5173/tasks'); await page.waitForSelector('text=Chem 101', { timeout: 20000 }); await page.waitForTimeout(800);
  console.log('guest import calls:', calls.filter((c) => c.startsWith('POST /rest/v1/tasks')));
  await page.context().close();

  // other account's cache on this browser is dropped, not shown
  page = await ctx();
  const jeffCache = JSON.stringify([{ id: 'bbbbbbbb-0000-4000-8000-000000000001', title: 'JEFF PRIVATE TASK', status: 'todo', priority: 'High', estTime: 25, timeSpent: 0, position: 0 }]);
  calls = await install(page, 'maya', { local: { tasks: jeffCache, ph_cache_owner: USERS.jeff.id, syncQueue: JSON.stringify([{ id: 'q1', type: 'add', data: { id: 'bbbbbbbb-0000-4000-8000-000000000001', title: 'JEFF PRIVATE TASK' } }]) } });
  await page.goto('http://localhost:5173/tasks'); await page.waitForSelector('text=Chem 101', { timeout: 20000 }); await page.waitForTimeout(800);
  console.log('jeff cache visible to maya:', (await page.innerText('main')).includes('JEFF PRIVATE'), 'posts:', calls.filter((c) => c.startsWith('POST /rest/v1/tasks')).length);
  await page.context().close();

  // HQ as non-member: request form, then pending
  page = await ctx(); await quiet(page); await install(page, 'maya', {});
  await page.goto('http://localhost:5173/hq'); await page.waitForSelector('text=Request access', { timeout: 20000 }); await page.waitForTimeout(500);
  await page.fill('textarea', 'Training for my first 70.3 and want an overnight coach agent.');
  await page.screenshot({ path: './shots/after-6-hq-request.png' });
  await page.context().close();

  // HQ as Jeff (admin) with a waiting request
  page = await ctx(); await quiet(page);
  await install(page, 'jeff', { member: true, admin: true, requests: [{ user_id: USERS.maya.id, email: USERS.maya.email, note: 'Training for my first 70.3 and want an overnight coach agent.', status: 'pending', created_at: new Date(Date.now() - 2 * 3600e3).toISOString() }] });
  await page.goto('http://localhost:5173/hq'); await page.waitForSelector('text=HQ access', { timeout: 20000 }); await page.waitForTimeout(600);
  await page.locator('section.access').scrollIntoViewIfNeeded();
  await page.locator('section.access').screenshot({ path: './shots/after-7-hq-admin.png' });
  console.log('jeff nav has HQ:', (await page.innerText('nav.top-nav')).includes('HQ'));
  await page.context().close();

  // reset page
  page = await ctx(); await quiet(page); await install(page, 'maya', {});
  await page.goto('http://localhost:5173/reset'); await page.waitForSelector('text=Choose a new password'); await page.waitForTimeout(800);
  await page.screenshot({ path: './shots/after-8-reset.png' });
  await browser.close();
})();
