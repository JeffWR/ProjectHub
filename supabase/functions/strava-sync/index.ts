/**
 * strava-sync Edge Function
 *
 * Exchanges or refreshes a Strava OAuth token stored in the strava_tokens table,
 * then upserts new activities into training_activities (first time: last 180 days).
 *
 * Strava app keys: entered once by an HQ admin in HQ > Integrations (stored in
 * public.integrations + Supabase Vault, read here with integration_credentials).
 * Env vars STRAVA_CLIENT_ID / STRAVA_CLIENT_SECRET still win if set.
 *   STRAVA_REDIRECT_URI   – optional, default https://project-hubs.com/strava/callback
 *                           (its domain must be the app's "Authorization Callback Domain")
 *
 * One-time OAuth flow:
 *   1. The signed-in user POSTs ?action=connect (with their JWT). The function
 *      answers { url } — the Strava authorize URL with a signed `state`.
 *   2. After approving, Strava sends the browser to /strava/callback on the site,
 *      which POSTs { code, state } here with the user's JWT. A state that wasn't
 *      signed here for this same user is refused. The function exchanges the code,
 *      stores the token, then syncs.
 *   3. Later calls refresh the token automatically and sync new activities.
 *
 * To trigger a sync from the client side, POST to this function with the user's
 * JWT in Authorization: Bearer <token>. The function reads the user's strava_tokens
 * row, refreshes if needed, and upserts activities.
 *
 * ?action=track with { strava_id } returns one of the user's own synced activities as a route
 * for the 3D view on /training. Points are metres from the start: no latitude or longitude
 * leaves this function, and nothing is stored.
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
  TrailRun: 'run',
  WeightTraining: 'strength',
  Workout: 'strength',
  Crossfit: 'strength',
};

function mapSport(stravaType: string): string {
  return SPORT_MAP[stravaType] ?? 'other';
}

/** Estimate TSS: IF^2 * hours * 100. IF from power (vs FTP) when there is power,
 *  else from heart rate (vs ~90% of max HR as threshold), else a flat moderate 0.7. */
function estimateTss(movingTimeSecs: number, avgWatts: number | null, avgHr: number | null, ftp: number, maxHr: number): number | null {
  if (!movingTimeSecs) return null;
  const hours = movingTimeSecs / 3600;
  let if_ = 0.7;
  if (avgWatts && ftp > 0) if_ = avgWatts / ftp;
  else if (avgHr && maxHr > 0) if_ = avgHr / (0.9 * maxHr);
  return Math.round(Math.min(if_, 1.2) ** 2 * hours * 100);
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

type Streams = Record<string, { data: number[] } | undefined> & { latlng?: { data: [number, number][] } };

/** Strava streams → at most `max` points, in metres from the start. null without GPS. */
function toTrack(st: Streams, max = 420) {
  const ll = st.latlng?.data ?? [];
  if (ll.length < 10) return null;
  const n = Math.min(max, ll.length);
  const idx = Array.from({ length: n }, (_, i) => Math.round((i * (ll.length - 1)) / (n - 1)));
  const [lat0, lng0] = ll[0];
  const kx = Math.cos((lat0 * Math.PI) / 180) * 111320;
  const r = Math.ceil(ll.length / n) * 2; // smooth altitude and speed over a few points
  const smooth = (a: number[] | undefined, digits: number) => idx.map((i) => {
    if (!a) return 0;
    const part = a.slice(Math.max(0, i - r), i + r + 1);
    return +(part.reduce((s, v) => s + (v || 0), 0) / part.length).toFixed(digits);
  });
  const hr = st.heartrate?.data;
  return {
    x: idx.map((i) => Math.round((ll[i][1] - lng0) * kx)),
    y: idx.map((i) => Math.round((ll[i][0] - lat0) * 110540)),
    a: smooth(st.altitude?.data, 1),
    v: smooth(st.velocity_smooth?.data, 2),
    d: idx.map((i) => Math.round(st.distance?.data[i] ?? 0)),
    h: hr ? idx.map((i) => Math.round(hr[i])) : null,
  };
}

const CORS = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
};

Deno.serve(async (req: Request) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: CORS });
  const res = await handle(req);
  for (const [k, v] of Object.entries(CORS)) res.headers.set(k, v);
  return res;
});

async function handle(req: Request): Promise<Response> {
  const url = new URL(req.url);
  const body = req.method === 'POST' ? await req.json().catch(() => ({})) : {};
  const code: string | null = body.code ?? null;
  const redirectUri = Deno.env.get('STRAVA_REDIRECT_URI') ?? 'https://project-hubs.com/strava/callback';

  const supabaseUrl = Deno.env.get('SUPABASE_URL')!;
  const serviceKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!;

  // Service-role client — bypasses RLS so we can write to strava_tokens.
  const admin = createClient(supabaseUrl, serviceKey);

  let clientId = Deno.env.get('STRAVA_CLIENT_ID') ?? '';
  let clientSecret = Deno.env.get('STRAVA_CLIENT_SECRET') ?? '';
  if (!clientId || !clientSecret) {
    const { data: creds } = await admin.rpc('integration_credentials', { p_provider: 'strava' }).maybeSingle();
    clientId = creds?.client_id ?? '';
    clientSecret = creds?.client_secret ?? '';
  }
  if (!clientId || !clientSecret) {
    return new Response(JSON.stringify({ error: 'not_configured', message: 'Add the Strava keys in HQ > Integrations first.' }), {
      status: 409, headers: { 'Content-Type': 'application/json' },
    });
  }

  // Every call is made by a signed-in user (their JWT).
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
    const authorize = new URL('https://www.strava.com/oauth/authorize');
    authorize.searchParams.set('client_id', clientId);
    authorize.searchParams.set('redirect_uri', redirectUri);
    authorize.searchParams.set('response_type', 'code');
    authorize.searchParams.set('approval_prompt', 'auto');
    authorize.searchParams.set('scope', 'read,activity:read_all');
    authorize.searchParams.set('state', `${user.id}.${await sign(user.id, clientSecret)}`);
    return new Response(JSON.stringify({ url: authorize.toString() }), {
      headers: { 'Content-Type': 'application/json' },
    });
  }

  // ?action=disconnect: revoke our access at Strava and forget the token
  // (synced workouts stay).
  if (url.searchParams.get('action') === 'disconnect') {
    const { data: row } = await admin.from('strava_tokens').select('access_token').eq('user_id', user.id).maybeSingle();
    if (row?.access_token) {
      await fetch('https://www.strava.com/oauth/deauthorize', {
        method: 'POST',
        headers: { Authorization: `Bearer ${row.access_token}` },
      }).catch(() => null);
    }
    await admin.from('strava_tokens').delete().eq('user_id', user.id);
    return new Response(JSON.stringify({ ok: true }), { headers: { 'Content-Type': 'application/json' } });
  }

  // ── OAuth code exchange (one-time, from /strava/callback) ──
  if (code) {
    // state was signed by the ?action=connect step above, for this same user.
    const userId = await verifyState(body.state ?? null, clientSecret);
    if (!userId || userId !== user.id) {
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

    const { error: saveErr } = await admin.from('strava_tokens').upsert({
      user_id: userId,
      athlete_id: tok.athlete?.id,
      athlete_name: [tok.athlete?.firstname, tok.athlete?.lastname].filter(Boolean).join(' ') || null,
      access_token: tok.access_token,
      refresh_token: tok.refresh_token,
      expires_at: new Date(tok.expires_at * 1000).toISOString(),
      scope: tok.scope,
      updated_at: new Date().toISOString(),
    });
    if (saveErr) return new Response(`Could not save token: ${saveErr.message}`, { status: 500 });

    // fall through: first sync right away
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

  // ?action=track: one activity's route. Only activities already synced for this user.
  if (url.searchParams.get('action') === 'track') {
    const json = (b: unknown, status = 200) =>
      new Response(JSON.stringify(b), { status, headers: { 'Content-Type': 'application/json' } });
    const stravaId = Number(body.strava_id);
    if (!Number.isSafeInteger(stravaId) || stravaId <= 0) return json({ error: 'strava_id required' }, 400);
    const { data: own } = await admin
      .from('training_activities')
      .select('id')
      .eq('user_id', user.id)
      .eq('strava_id', stravaId)
      .maybeSingle();
    if (!own) return json({ error: 'not_found' }, 404);
    const r = await fetch(
      `${STRAVA_API}/activities/${stravaId}/streams?keys=latlng,distance,altitude,velocity_smooth,heartrate&key_by_type=true`,
      { headers: { Authorization: `Bearer ${accessToken}` } }
    );
    if (r.status === 404) return json({ track: null }); // recorded without streams
    if (!r.ok) return json({ error: `Strava answered ${r.status}` }, 502);
    return json({ track: toTrack(await r.json()) });
  }

  // Load user's FTP for TSS estimation.
  const { data: settings } = await admin
    .from('training_settings')
    .select('ftp, max_hr')
    .eq('user_id', user.id)
    .maybeSingle();
  const ftp = settings?.ftp ?? 200;
  const maxHr = settings?.max_hr ?? 185;

  // First sync: last 180 days (enough for fitness/fatigue). Later: from the newest
  // stored Strava activity minus 2 days, so edits to recent ones are picked up.
  const { data: newest } = await admin
    .from('training_activities')
    .select('start')
    .eq('user_id', user.id)
    .not('strava_id', 'is', null)
    .order('start', { ascending: false })
    .limit(1)
    .maybeSingle();
  const fromMs = newest ? new Date(newest.start).getTime() - 2 * 86400 * 1000 : Date.now() - 180 * 86400 * 1000;
  const since = Math.floor(fromMs / 1000);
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
      sport: mapSport((a.sport_type ?? a.type) as string),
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
        (a.average_heartrate as number) ?? null,
        ftp,
        maxHr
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
}
