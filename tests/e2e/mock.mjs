// A fake Supabase for the browser: answers auth and REST calls from fixtures.mjs and
// records every write, so checks can assert what a page would have saved.
import { tables as base, user } from './fixtures.mjs';

export const MOCK_URL = 'https://mock.supabase.co';
export const session = () => ({
	access_token: 'mock',
	refresh_token: 'mock',
	token_type: 'bearer',
	expires_in: 86400,
	expires_at: Math.floor(Date.now() / 1000) + 86400,
	user
});

/** Sign the page in and route Supabase to the fixtures. Returns { writes, tables }. */
export async function mockSupabase(context) {
	const tables = structuredClone(base);
	const writes = [];
	await context.addInitScript((s) => localStorage.setItem('sb-mock-auth-token', JSON.stringify(s)), session());
	await context.route(/mock\.supabase\.co/, async (route) => {
		const req = route.request();
		const url = new URL(req.url());
		const p = url.pathname;
		const json = (b, status = 200) =>
			route.fulfill({ status, contentType: 'application/json', body: JSON.stringify(b) });
		if (p.startsWith('/auth/v1/user')) return json(user);
		if (p.startsWith('/auth/v1/')) return json(session());
		if (p.startsWith('/rest/v1/rpc/')) {
			const fn = p.slice('/rest/v1/rpc/'.length);
			if (req.method() === 'POST') {
				let b = {};
				try {
					b = JSON.parse(req.postData() || '{}');
				} catch {}
				writes.push({ method: 'RPC', table: fn, body: b, query: url.search });
			}
			// a check can answer any function via tables.__rpc[name]
			if (tables.__rpc && fn in tables.__rpc) return json(tables.__rpc[fn]);
			return json(fn === 'hq_is_owner' ? true : null);
		}
		// Edge functions: a check can answer one via tables.__fn[name] (records the call).
		if (p.startsWith('/functions/v1/')) {
			const fn = p.split('/')[3];
			if (tables.__fn && fn in tables.__fn) {
				let b = {};
				try {
					b = JSON.parse(req.postData() || '{}');
				} catch {}
				writes.push({ method: 'FN', table: fn, body: b, query: url.search });
				const a = tables.__fn[fn];
				return json(a.body ?? a, a.status ?? 200);
			}
		}
		const t = p.split('/')[3];
		const single = (req.headers()['accept'] || '').includes('vnd.pgrst.object');
		if (req.method() !== 'GET') {
			let b = {};
			try {
				b = JSON.parse(req.postData() || '{}');
			} catch {}
			writes.push({ method: req.method(), table: t, body: b, query: url.search });
			const row = { id: 'new-' + writes.length, ...(Array.isArray(b) ? b[0] : b) };
			if (req.method() === 'PATCH') {
				const id = url.searchParams.get('id')?.slice(3);
				const old = Array.isArray(tables[t]) ? tables[t].find((r) => r.id === id) : null;
				Object.assign(row, old || {}, b);
			}
			return json(single ? row : [row], req.method() === 'POST' ? 201 : 200);
		}
		let rows = tables[t];
		if (rows === undefined) return json({ message: `relation "${t}" does not exist` }, 404);
		if (!Array.isArray(rows)) return json(single ? rows : [rows]);
		for (const [k, v] of url.searchParams) {
			if (v.startsWith('eq.')) rows = rows.filter((r) => String(r[k]) === v.slice(3));
			if (v.startsWith('like.')) {
				const re = new RegExp('^' + v.slice(5).replace(/[.]/g, '\\.').replace(/\*|%/g, '.*') + '$');
				rows = rows.filter((r) => re.test(String(r[k])));
			}
		}
		const lim = url.searchParams.get('limit');
		if (lim) rows = rows.slice(0, +lim);
		if (single) return rows.length ? json(rows[0]) : json(null);
		return json(rows);
	});
	return { writes, tables };
}
