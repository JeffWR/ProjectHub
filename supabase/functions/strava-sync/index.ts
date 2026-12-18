/**
 * strava-sync Edge Function
 *
 * Exchanges or refreshes a Strava OAuth token stored in the strava_tokens table,
 * then upserts the last 60 days of activities into training_activities.
 *
 * Required Supabase secrets (set via `supabase secrets set` or the dashboard):
 *   STRAVA_CLIENT_ID      – from https://www.strava.com/settings/api
 *   STRAVA_CLIENT_SECRET  – from the same page
 *
 * One-time OAuth flow (run once to get the first token):
 *   1. The signed-in user POSTs ?action=connect (with their JWT). The function
 *      answers { url } — the Strava authorize URL with a signed `state`.
 *   2. After approving, Strava redirects to this function with ?code=...&state=...
 *      A state that wasn't signed here is refused, so nobody can attach a token to
 *      another user's account.
 *      The function exchanges the code, stores the token, and responds with "OK".
 *   3. Subsequent calls (no ?code param) refresh the token automatically and sync.
 *
 * To trigger a sync from the client side, POST to this function with the user's
 * JWT in Authorization: Bearer <token>. The function reads the user's strava_tokens
 * row, refreshes if needed, and upserts activities.
 *
 * Sport mapping (Strava type → our enum):
 *   Swim       → swim
 *   Ride, VirtualRide, EBikeRide → bike
 *   Run, VirtualRun              → run
 *   WeightTraining, Workout      → strength
 *   everything else              → other
 */

import { createClient } from 'https://esm.sh/@supabase/supabase-js@2';

const STRAVA_API = 'https://www.strava.com/api/v3';
const STRAVA_TOKEN_URL = 'https://www.strava.com/oauth/token';

const SPORT_MAP: Record<string, string> = {
  Swim: 'swim',
  Ride: 'bike',
  VirtualRide: 'bike',
  EBikeRide: 'bike',
  MountainBikeRide: 'bike',
  GravelRide: 'bike',
  Run: 'run',
  VirtualRun: 'run',
  Trail: 'run',
  WeightTraining: 'strength',
  Workout: 'strength',
  Crossfit: 'strength',
};

function mapSport(stravaType: string): string {
  return SPORT_MAP[stravaType] ?? 'other';
}

/** Estimate TSS from power data: IF^2 * hours * 100 (simplified). */
function estimateTss(movingTimeSecs: number, avgWatts: number | null, ftp: number): number | null {
  if (!avgWatts || ftp <= 0) return null;
  const hours = movingTimeSecs / 3600;
  const if_ = avgWatts / ftp;
  return Math.round(if_ * if_ * hours * 100);
}

/** Signs the OAuth `state` so a Strava redirect can only attach tokens to the
 *  user who started it. state = "<user_id>.<hex hmac(user_id)>", keyed by the client secret. */
async function sign(userId: string, secret: string): Promise<string> {
  const key = await crypto.subtle.importKey(
    'raw', new TextEncoder().encode(secret), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign'],
  );
  const mac = await crypto.subtle.sign('HMAC', key, new TextEncoder().encode(userId));
  return Array.from(new Uint8Array(mac)).map((b) => b.toString(16).padStart(2, '0')).join('');
}

async function verifyState(state: string | null, secret: string): Promise<string | null> {
  if (!state) return null;
  const [userId, mac] = state.split('.');
  if (!userId || !mac) return null;
  return (await sign(userId, secret)) === mac ? userId : null;
}

Deno.serve(async (req: Request) => {
  const url = new URL(req.url);
  const code = url.searchParams.get('code');

  const supabaseUrl = Deno.env.get('SUPABASE_URL')!;
  const serviceKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!;
  const clientId = Deno.env.get('STRAVA_CLIENT_ID')!;
  const clientSecret = Deno.env.get('STRAVA_CLIENT_SECRET')!;

  if (!clientId || !clientSecret) {
    return new Response('STRAVA_CLIENT_ID / STRAVA_CLIENT_SECRET secrets not set', { status: 500 });
  }

  // Service-role client — bypasses RLS so we can write to strava_tokens.
  const admin = createClient(supabaseUrl, serviceKey);

  // ── STEP 1: OAuth code exchange (one-time) ──────────────────────────────
  if (code) {
    // state was signed by the ?action=connect step below; reject anything else.
    const userId = await verifyState(url.searchParams.get('state'), clientSecret);
    if (!userId) {
      return new Response('Invalid or missing OAuth state. Start again from /training.', { status: 400 });
    }

    const res = await fetch(STRAVA_TOKEN_URL, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        client_id: clientId,
        client_secret: clientSecret,
        code,
        grant_type: 'authorization_code',
      }),
    });
    const tok = await res.json();
    if (!res.ok) {
      return new Response(`Strava error: ${JSON.stringify(tok)}`, { status: 502 });
    }

    await admin.from('strava_tokens').upsert({
      user_id: userId,
      athlete_id: tok.athlete?.id,
      access_token: tok.access_token,
      refresh_token: tok.refresh_token,
      expires_at: new Date(tok.expires_at * 1000).toISOString(),
      scope: tok.scope,
      updated_at: new Date().toISOString(),
    });

    return new Response('Strava connected. You can close this tab.', { status: 200 });
  }

  // ── STEP 2: Sync (called with user JWT) ─────────────────────────────────
  const authHeader = req.headers.get('Authorization');
  if (!authHeader) {
    return new Response('Authorization header required', { status: 401 });
  }

  // Identify the calling user from their JWT.
  const userClient = createClient(supabaseUrl, Deno.env.get('SUPABASE_ANON_KEY')!, {
    global: { headers: { Authorization: authHeader } },
  });
  const { data: { user }, error: userErr } = await userClient.auth.getUser();
  if (userErr || !user) {
    return new Response('Unauthorized', { status: 401 });
  }

  // ?action=connect: return the Strava authorize URL with a signed state for this user.
  if (url.searchParams.get('action') === 'connect') {
    const redirect = `${supabaseUrl}/functions/v1/strava-sync`;
    const authorize = new URL('https://www.strava.com/oauth/authorize');
    authorize.searchParams.set('client_id', clientId);
    authorize.searchParams.set('redirect_uri', redirect);
    authorize.searchParams.set('response_type', 'code');
    authorize.searchParams.set('approval_prompt', 'auto');
    authorize.searchParams.set('scope', 'read,activity:read_all');
    authorize.searchParams.set('state', `${user.id}.${await sign(user.id, clientSecret)}`);
    return new Response(JSON.stringify({ url: authorize.toString() }), {
      headers: { 'Content-Type': 'application/json' },
    });
  }

  // Load the user's token row.
  const { data: tokenRow, error: tokenErr } = await admin
    .from('strava_tokens')
    .select('*')
    .eq('user_id', user.id)
    .maybeSingle();

  if (tokenErr || !tokenRow) {
    return new Response('No Strava token found. Complete the OAuth flow first.', { status: 404 });
  }

  // Refresh if expired (with 5-minute buffer).
  let accessToken = tokenRow.access_token;
  if (new Date(tokenRow.expires_at).getTime() < Date.now() + 5 * 60 * 1000) {
    const res = await fetch(STRAVA_TOKEN_URL, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        client_id: clientId,
        client_secret: clientSecret,
        refresh_token: tokenRow.refresh_token,
        grant_type: 'refresh_token',
      }),
    });
    const tok = await res.json();
    if (!res.ok) {
      return new Response(`Strava refresh error: ${JSON.stringify(tok)}`, { status: 502 });
    }
    accessToken = tok.access_token;
    await admin.from('strava_tokens').update({
      access_token: tok.access_token,
      refresh_token: tok.refresh_token,
      expires_at: new Date(tok.expires_at * 1000).toISOString(),
      updated_at: new Date().toISOString(),
    }).eq('user_id', user.id);
  }

  // Load user's FTP for TSS estimation.
  const { data: settings } = await admin
    .from('training_settings')
    .select('ftp')
    .eq('user_id', user.id)
    .maybeSingle();
  const ftp = settings?.ftp ?? 200;

  // Fetch last 60 days of activities from Strava (paginated, max 200 per page).
  const since = Math.floor((Date.now() - 60 * 86400 * 1000) / 1000);
  let page = 1;
  let totalUpserted = 0;

  while (true) {
    const r = await fetch(
      `${STRAVA_API}/athlete/activities?after=${since}&per_page=100&page=${page}`,
      { headers: { Authorization: `Bearer ${accessToken}` } }
    );
    if (!r.ok) break;
    const acts: Array<Record<string, unknown>> = await r.json();
    if (!acts.length) break;

    const rows = acts.map((a) => ({
      user_id: user.id,
      strava_id: a.id as number,
      sport: mapSport(a.type as string),
      name: (a.name as string) ?? '',
      start: a.start_date as string,
      moving_time_s: (a.moving_time as number) ?? 0,
      distance_m: (a.distance as number) ?? 0,
      elevation_m: (a.total_elevation_gain as number) ?? 0,
      avg_hr: (a.average_heartrate as number) ?? null,
      avg_power: (a.average_watts as number) ?? null,
      tss_est: estimateTss(
        (a.moving_time as number) ?? 0,
        (a.average_watts as number) ?? null,
        ftp
      ),
    }));

    const { error } = await admin
      .from('training_activities')
      .upsert(rows, { onConflict: 'strava_id' });

    if (error) {
      return new Response(`DB upsert error: ${error.message}`, { status: 500 });
    }
    totalUpserted += rows.length;
    if (acts.length < 100) break;
    page++;
  }

  return new Response(
    JSON.stringify({ ok: true, upserted: totalUpserted }),
    { headers: { 'Content-Type': 'application/json' } }
  );
});
