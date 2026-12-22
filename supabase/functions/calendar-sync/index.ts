/**
 * calendar-sync Edge Function
 *
 * Reads the Canvas calendar feed (pasted once on the Calendar page, kept in Supabase
 * Vault) and copies deadlines, exams and course events into cal_items through
 * cal_ingest. Apple Calendar comes in separately, from the Mac (scripts/mac).
 *
 * Calls:
 *   - POST with the signed-in user's JWT ("Sync now" on the Calendar page): that user's feed.
 *   - POST with the service-role key (nightly schedule): every saved feed.
 *
 * Nightly schedule (Supabase dashboard > Integrations > Cron, or SQL with pg_cron + pg_net):
 *   select cron.schedule('calendar-sync', '15 3 * * *', $$ select net.http_post(
 *     url := '<project url>/functions/v1/calendar-sync',
 *     headers := jsonb_build_object('Authorization', 'Bearer ' || <service role key from vault>)) $$);
 *
 * Canvas sends events 30 days back to 366 days ahead; anything in that window that is no
 * longer in the feed is removed, so a deleted assignment disappears here too.
 */

import { createClient } from 'https://esm.sh/@supabase/supabase-js@2';
import { parseIcs, canvasItems } from '../_shared/ics.js';

const CORS = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
};
const MAX_BYTES = 5_000_000;
const DAY = 86_400_000;

function json(body: unknown, status = 200) {
  return new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } });
}

async function fetchFeed(url: string): Promise<string> {
  const u = new URL(url);
  if (u.protocol !== 'https:') throw new Error('feed link must be https');
  const res = await fetch(u, { signal: AbortSignal.timeout(20_000), redirect: 'follow' });
  if (!res.ok) throw new Error(`Canvas answered ${res.status}`);
  const text = await res.text();
  if (text.length > MAX_BYTES) throw new Error('feed is too large');
  if (!text.includes('BEGIN:VCALENDAR')) throw new Error('that link did not return a calendar');
  return text;
}

async function syncOne(admin: ReturnType<typeof createClient>, userId: string, feedUrl: string) {
  try {
    const events = parseIcs(await fetchFeed(feedUrl));
    const items = canvasItems(events);
    const now = Date.now();
    const { data, error } = await admin.rpc('cal_ingest', {
      p_user: userId,
      p_provider: 'canvas',
      p_from: new Date(now - 30 * DAY).toISOString(),
      p_to: new Date(now + 367 * DAY).toISOString(),
      p_items: items,
    });
    if (error) throw new Error(error.message);
    return { user: userId, ok: true, ...(data as object) };
  } catch (e) {
    const message = e instanceof Error ? e.message : String(e);
    await admin.rpc('cal_source_error', { p_user: userId, p_provider: 'canvas', p_error: message });
    return { user: userId, ok: false, error: message };
  }
}

Deno.serve(async (req: Request) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: CORS });
  const res = await handle(req);
  for (const [k, v] of Object.entries(CORS)) res.headers.set(k, v);
  return res;
});

async function handle(req: Request): Promise<Response> {
  if (req.method !== 'POST') return json({ error: 'POST only' }, 405);
  const supabaseUrl = Deno.env.get('SUPABASE_URL')!;
  const serviceKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!;
  const admin = createClient(supabaseUrl, serviceKey);

  const auth = req.headers.get('Authorization') ?? '';
  if (!auth) return json({ error: 'Authorization header required' }, 401);

  // Nightly run with the service-role key: every saved feed.
  if (auth === `Bearer ${serviceKey}`) {
    const { data: feeds, error } = await admin.rpc('cal_canvas_feeds', { p_user: null });
    if (error) return json({ error: error.message }, 500);
    const results = [];
    for (const f of feeds ?? []) results.push(await syncOne(admin, f.user_id, f.feed_url));
    return json({ ok: true, results: results.map(({ user: _u, ...r }) => r) });
  }

  // "Sync now" from the Calendar page: the signed-in user's own feed.
  const userClient = createClient(supabaseUrl, Deno.env.get('SUPABASE_ANON_KEY')!, {
    global: { headers: { Authorization: auth } },
  });
  const { data: { user }, error: userErr } = await userClient.auth.getUser();
  if (userErr || !user) return json({ error: 'Unauthorized' }, 401);
  const { data: isOwner } = await userClient.rpc('hq_is_owner');
  if (!isOwner) return json({ error: 'HQ members only' }, 403);

  const { data: feeds, error } = await admin.rpc('cal_canvas_feeds', { p_user: user.id });
  if (error) return json({ error: error.message }, 500);
  if (!feeds?.length) return json({ error: 'not_configured', message: 'Paste your Canvas calendar feed link first.' }, 409);
  const r = await syncOne(admin, user.id, feeds[0].feed_url);
  const { user: _u, ...out } = r;
  return json(out, r.ok ? 200 : 502);
}
