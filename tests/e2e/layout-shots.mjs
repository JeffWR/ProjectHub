// node tests/e2e/layout-shots.mjs <outDir>  (needs `vite dev --port 5199` with the mock env running)
// Full-page screenshots of every page at wide desktop, laptop and phone widths, plus a
// per-page report of how much of the screen the content actually uses.
import { mkdirSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { chromium } from 'playwright';
process.env.TZ ||= 'America/Los_Angeles';
const { mockSupabase } = await import('./mock.mjs');
const out = process.argv[2] || 'tests/e2e/out/layout';
mkdirSync(out, { recursive: true });
const BASE = 'http://localhost:5199';
const PAGES = (process.env.PAGES || '/today,/tasks,/timer,/stats,/training,/content,/hq,/hq/company,/hq/meeting,/settings,/reset').split(',');
const SIZES = (process.env.SIZES || '1920x1080x1,1440x820x1,1180x760x1,390x844x2').split(',').map((s) => s.split('x').map(Number));
const browser = await chromium.launch();
const report = [];
for (const [w, h, dpr] of SIZES) {
	const ctx = await browser.newContext({ viewport: { width: w, height: h }, deviceScaleFactor: dpr, timezoneId: process.env.TZ });
	await ctx.route(/va\.vercel-scripts\.com/, (r) => r.abort());
	await mockSupabase(ctx);
	const page = await ctx.newPage();
	for (const r of PAGES) {
		const res = await page.goto(BASE + r, { waitUntil: 'networkidle' });
		if (!res || res.status() >= 400) continue;
		await page.waitForTimeout(1200);
		const m = await page.evaluate(() => {
			const main = document.querySelector('main') || document.body;
			let maxR = 0, minL = 1e9;
			for (const el of main.querySelectorAll('*')) {
				const b = el.getBoundingClientRect();
				if (b.width < 2 || b.height < 2) continue;
				maxR = Math.max(maxR, b.right); minL = Math.min(minL, b.left);
			}
			return { used: Math.round(maxR - minL), scrollH: document.documentElement.scrollHeight, overflowX: document.documentElement.scrollWidth > innerWidth };
		});
		report.push({ page: r, width: w, ...m });
		const name = (r.slice(1).replace(/\//g, '-') || 'home') + `-${w}.png`;
		await page.screenshot({ path: path.join(out, name), fullPage: true });
	}
	await ctx.close();
}
await browser.close();
writeFileSync(path.join(out, 'report.json'), JSON.stringify(report, null, 1));
for (const x of report) console.log(`${x.page.padEnd(12)} ${String(x.width).padStart(5)}  content ${String(x.used).padStart(5)}px  height ${x.scrollH}${x.overflowX ? '  OVERFLOW-X' : ''}`);
