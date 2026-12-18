// Playwright helpers: a fake Supabase backend so the site runs without the real DB.
const b64 = (o) => Buffer.from(JSON.stringify(o)).toString('base64url');
const USERS = {
  jeff: { id: '11111111-1111-1111-1111-111111111111', email: 'jeff@project-hubs.com' },
  maya: { id: '22222222-2222-2222-2222-222222222222', email: 'maya.runs@example.com' },
};
function session(u) {
  const exp = Math.floor(Date.now() / 1000) + 3600 * 24;
  const at = `${b64({ alg: 'HS256', typ: 'JWT' })}.${b64({ sub: u.id, email: u.email, exp, role: 'authenticated', aud: 'authenticated' })}.sig`;
  return { access_token: at, refresh_token: 'r', expires_at: exp, expires_in: 86400, token_type: 'bearer',
    user: { id: u.id, email: u.email, aud: 'authenticated', role: 'authenticated', app_metadata: {}, user_metadata: {}, created_at: '2026-12-01T00:00:00Z' } };
}
const task = (uid, title, status, i, extra = {}) => ({ id: `${uid.slice(0, 8)}-0000-4000-8000-${String(i).padStart(12, '0')}`, user_id: uid, title, status, priority: 'Medium', description: '', est_time: 25, time_spent: 10, created_at: '2026-12-17T10:00:00Z', completed_at: null, position: i, ...extra });
const DATA = {
  [USERS.jeff.id]: { tasks: [task(USERS.jeff.id, 'Brick: 90 min bike + 20 min run', 'todo', 0), task(USERS.jeff.id, 'Film build-log episode 3', 'todo', 1), task(USERS.jeff.id, 'Review overnight branches', 'inprogress', 2)] },
  [USERS.maya.id]: { tasks: [task(USERS.maya.id, 'Chem 101 problem set', 'todo', 0), task(USERS.maya.id, 'Easy 5k run', 'todo', 1)] },
};
async function install(page, who, opts = {}) {
  const u = who ? USERS[who] : null;
  const calls = [];
  await page.route('https://mock.supabase.co/**', async (route) => {
    const req = route.request(); const url = new URL(req.url()); const path = url.pathname;
    calls.push(`${req.method()} ${path}${url.search}`);
    const json = (body, status = 200) => route.fulfill({ status, contentType: 'application/json', body: JSON.stringify(body) });
    const one = (req.headers()['accept'] || '').includes('vnd.pgrst.object');
    if (path.startsWith('/auth/v1/user')) return u ? json(session(u).user) : json({}, 401);
    if (path.startsWith('/auth/v1/logout')) return route.fulfill({ status: 204 });
    if (path.startsWith('/auth/v1/')) return json({});
    const rpc = path.match(/\/rest\/v1\/rpc\/(\w+)/);
    if (rpc) {
      const r = rpc[1];
      if (r === 'hq_is_owner') return json(!!opts.member);
      if (r === 'hq_is_admin') return json(!!opts.admin);
      if (r === 'hq_members') return json([{ user_id: USERS.jeff.id, email: USERS.jeff.email, role: 'admin', added_at: '2026-12-14T08:00:00Z' }, ...(opts.members || [])]);
      return json(null);
    }
    const tbl = path.replace('/rest/v1/', '');
    if (req.method() !== 'GET') return json(one ? {} : [], 201);
    if (tbl === 'tasks') return json(u ? DATA[u.id].tasks : []);
    if (tbl === 'hq_access_requests') { const rows = opts.requests || []; return one ? (rows[0] ? json(rows[0]) : json(null)) : json(rows); }
    if (tbl === 'hq_settings') return json(one ? { user_id: u.id, paused: false, share: 50, ceiling: 95, night_at: '23:30:00', tz: 'America/Los_Angeles' } : [{ user_id: u.id, paused: false, share: 50, ceiling: 95, night_at: '23:30:00', tz: 'America/Los_Angeles' }]);
    return json(one ? null : []);
  });
  await page.addInitScript(([s, extra]) => {
    if (!sessionStorage.getItem('__seeded')) {
      sessionStorage.setItem('__seeded', '1');
      if (s) localStorage.setItem('sb-mock-auth-token', JSON.stringify(s));
      for (const [k, v] of Object.entries(extra || {})) localStorage.setItem(k, v);
    }
  }, [u ? session(u) : null, opts.local || {}]);
  return calls;
}
module.exports = { install, USERS, DATA, task };
