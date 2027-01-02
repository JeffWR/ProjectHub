// npm run e2e: start the dev server against a fake Supabase, click through each page's
// main action, and save screenshots (desktop + phone) to tests/e2e/out/.
// No real database or account is touched. First time on a computer:
//   npx playwright install chromium
// Options: --only training,hq   --no-shots   --tz America/Los_Angeles (default)
import { spawn } from 'node:child_process';
import { mkdirSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import path from 'node:path';
import { chromium } from 'playwright';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const OUT = path.join(ROOT, 'tests/e2e/out');
const arg = (k, d) => {
	const i = process.argv.indexOf(k);
	return i > 0 ? process.argv[i + 1] : d;
};
const only = arg('--only', '')?.split(',').filter(Boolean);
const tz = arg('--tz', 'America/Los_Angeles');
process.env.TZ = tz; // fixtures and checks use the same zone as the browser
// Imported after TZ is set: the sample data is built from local times.
const { mockSupabase, MOCK_URL } = await import('./mock.mjs');
const { checks } = await import('./checks.mjs');
const shots = !process.argv.includes('--no-shots');
const PORT = Number(process.env.E2E_PORT || 5199);
const PAGES = ['/today', '/calendar', '/tasks', '/timer', '/stats', '/training', '/career', '/content', '/hq', '/hq/company', '/hq/company/ironman', '/hq/meeting'];

// 1. dev server with the fake Supabase
const vite = spawn(process.execPath, [path.join(ROOT, 'node_modules/vite/bin/vite.js'), 'dev', '--port', String(PORT), '--strictPort'], {
	cwd: ROOT,
	env: { ...process.env, VITE_SUPABASE_URL: MOCK_URL, VITE_SUPABASE_ANON_KEY: 'eyJmock' },
	stdio: ['ignore', 'pipe', 'pipe']
});
await new Promise((ok, fail) => {
	const t = setTimeout(() => fail(new Error('vite did not start in 60s')), 60000);
	vite.stdout.on('data', (b) => /localhost:/.test(String(b)) && (clearTimeout(t), ok()));
	vite.on('exit', (c) => fail(new Error('vite exited ' + c)));
});
const BASE = `http://localhost:${PORT}`;

let failed = 0;
if (shots) mkdirSync(OUT, { recursive: true });
const browser = await chromium.launch();
try {
	// 2. click checks
	for (const [name, fn] of Object.entries(checks)) {
		if (only?.length && !only.some((o) => name.startsWith(o))) continue;
		const route = '/' + name.split('-')[0];
		if ((await fetch(BASE + route)).status === 404) {
			console.log(`SKIP ${name}: no ${route} page on this branch`);
			continue;
		}
		const context = await browser.newContext({ viewport: { width: 1440, height: 900 }, timezoneId: tz });
		await context.route(/va\.vercel-scripts\.com/, (r) => r.abort());
		const { writes, tables } = await mockSupabase(context);
		const page = await context.newPage();
		const errs = [];
		page.on('pageerror', (e) => errs.push(e.message));
		const ok = (cond, msg) => {
			console.log(`${cond ? 'PASS' : 'FAIL'} ${name}: ${msg}`);
			if (!cond) failed++;
		};
		const go = async (r) => {
			await page.goto(BASE + r, { waitUntil: 'networkidle' });
			await page.waitForTimeout(1200);
		};
		const w = (table, method) => writes.filter((x) => x.table === table && (!method || x.method === method));
		const settle = () => page.waitForTimeout(700);
		// a picture of a state the page list below can't reach
		const shot = (n) => shots && page.screenshot({ path: path.join(OUT, `${name}-${n}.png`) });
		try {
			await fn({ page, go, ok, w, settle, tables, shot });
		} catch (e) {
			ok(false, 'threw ' + (process.env.E2E_DEBUG ? e.message : e.message.split('\n')[0]));
		}
		ok(errs.length === 0, 'no page errors' + (errs.length ? ': ' + errs.join(' | ') : ''));
		await context.close();
	}

	// 3. screenshots
	if (shots) {
		for (const [w, h, dpr] of [[1440, 900, 1], [390, 844, 2]]) {
			const context = await browser.newContext({ viewport: { width: w, height: h }, deviceScaleFactor: dpr, timezoneId: tz });
			await context.route(/va\.vercel-scripts\.com/, (r) => r.abort());
			await mockSupabase(context);
			const page = await context.newPage();
			for (const r of PAGES) {
				if (only?.length && !only.some((o) => r.slice(1).startsWith(o))) continue;
				const res = await page.goto(BASE + r, { waitUntil: 'networkidle' });
				if (!res || res.status() >= 400) continue; // page not on this branch
				await page.waitForTimeout(1000);
				if (w === 1440) {
					// Jeff's rule: no native pop-out controls (select, number spinners, date/time pickers)
					const native = await page.locator('select, input[type=number], input[type=date], input[type=time], input[type=datetime-local]').count();
					console.log(`${native ? 'FAIL' : 'PASS'} ${r}: no native dropdowns or spinners${native ? ` (${native} found)` : ''}`);
					if (native) failed++;
					// Desktop pages must never be wider than the window
					const wide = await page.evaluate(() => document.documentElement.scrollWidth > innerWidth + 1);
					console.log(`${wide ? 'FAIL' : 'PASS'} ${r}: no sideways scroll at ${w}px`);
					if (wide) failed++;
				}
				await page.screenshot({ path: path.join(OUT, `${r.slice(1).replace(/\//g, '-')}-${w}.png`) });
			}
			await context.close();
		}
		console.log(`screenshots: ${path.relative(ROOT, OUT)}/`);
	}
} finally {
	await browser.close();
	vite.kill();
}
console.log(failed ? `${failed} check(s) failed` : 'all checks passed');
process.exit(failed ? 1 : 0);
