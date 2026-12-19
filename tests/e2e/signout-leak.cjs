const { chromium } = require('playwright');
const { install } = require('./mock-supabase.cjs');
(async () => {
  const browser = await chromium.launch();
  for (const [label, port] of [['before', 5174], ['after', 5173]]) {
    const ctx = await browser.newContext({ viewport: { width: 1280, height: 800 }, deviceScaleFactor: 2 });
    const page = await ctx.newPage();
    await install(page, 'jeff', { member: true });
    await page.goto(`http://localhost:${port}/tasks`);
    await page.waitForSelector('text=Film build-log', {timeout: 20000}); await page.waitForTimeout(1200);
    await page.screenshot({ path: `./shots/${label}-1-jeff-signed-in.png` });
    // sign out from the profile menu
    await page.click('.profile-btn');
    await page.waitForTimeout(500);
    await page.click('.btn-signout');
    await page.waitForTimeout(2000);
    await page.screenshot({ path: `./shots/${label}-2-after-signout.png` });
    const text = await page.innerText('main');
    console.log(label, 'jeff task visible after sign-out:', text.includes('Film build-log'));
    await ctx.close();
  }
  await browser.close();
})();
