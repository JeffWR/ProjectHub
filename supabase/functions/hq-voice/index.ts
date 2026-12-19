/**
 * hq-voice Edge Function: turns one manager line into natural speech (mp3) for the
 * HQ morning meeting, and caches it so the same line is never paid for twice.
 *
 * POST { text, voice: { tts, google, style } } with the signed-in user's JWT.
 * Answers { url } (a signed link to the mp3, 1 hour) or 503 { error: 'not configured' }
 * when no voice key is set, so the page falls back to the browser's built-in voices.
 *
 * Provider (first key found wins; set with `supabase secrets set` or the dashboard):
 *   OPENAI_API_KEY      gpt-4o-mini-tts. Follows voice.style as delivery instructions,
 *                       so each manager sounds like their persona. ~US$0.015 a minute.
 *   GOOGLE_TTS_API_KEY  Google Chirp 3 HD (voice.google). 1M characters a month free,
 *                       then US$30 per 1M. No style instructions.
 *   HQ_VOICE_PROVIDER   optional: 'openai' or 'google' to force one when both are set.
 *
 * Only HQ owners/members (hq_is_owner) may use it. Lines are capped at 1,000 characters.
 * Audio lands in the private bucket hq-voice at <user>/<sha256>.mp3; each call is
 * counted in hq_voice_usage (cached hits too, with cached = true) for the cost readout.
 * Tables and bucket: supabase-hq-company-2.sql.
 */

import { createClient } from 'https://esm.sh/@supabase/supabase-js@2';

const CORS = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
};
const BUCKET = 'hq-voice';
const MAX_CHARS = 1000;
const OPENAI_VOICES = ['alloy', 'ash', 'ballad', 'cedar', 'coral', 'echo', 'fable', 'marin', 'nova', 'onyx', 'sage', 'shimmer', 'verse'];

const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { ...CORS, 'Content-Type': 'application/json' } });

async function sha256(s: string) {
  const buf = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(s));
  return [...new Uint8Array(buf)].map((b) => b.toString(16).padStart(2, '0')).join('');
}

function provider(): 'openai' | 'google' | null {
  const forced = Deno.env.get('HQ_VOICE_PROVIDER');
  const hasO = !!Deno.env.get('OPENAI_API_KEY');
  const hasG = !!Deno.env.get('GOOGLE_TTS_API_KEY');
  if (forced === 'openai' && hasO) return 'openai';
  if (forced === 'google' && hasG) return 'google';
  return hasO ? 'openai' : hasG ? 'google' : null;
}

async function openai(text: string, voice: string, style: string): Promise<Uint8Array> {
  const r = await fetch('https://api.openai.com/v1/audio/speech', {
    method: 'POST',
    headers: { Authorization: `Bearer ${Deno.env.get('OPENAI_API_KEY')}`, 'Content-Type': 'application/json' },
    body: JSON.stringify({
      model: Deno.env.get('HQ_VOICE_MODEL') ?? 'gpt-4o-mini-tts',
      voice: OPENAI_VOICES.includes(voice) ? voice : 'alloy',
      input: text,
      ...(style ? { instructions: style.slice(0, 600) } : {}),
      response_format: 'mp3',
    }),
  });
  if (!r.ok) throw new Error(`openai ${r.status}: ${(await r.text()).slice(0, 200)}`);
  return new Uint8Array(await r.arrayBuffer());
}

async function google(text: string, voice: string): Promise<Uint8Array> {
  const name = `en-US-Chirp3-HD-${/^[A-Z][a-z]+$/.test(voice) ? voice : 'Charon'}`;
  const r = await fetch(
    `https://texttospeech.googleapis.com/v1/text:synthesize?key=${Deno.env.get('GOOGLE_TTS_API_KEY')}`,
    {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        input: { text },
        voice: { languageCode: 'en-US', name },
        audioConfig: { audioEncoding: 'MP3' },
      }),
    },
  );
  if (!r.ok) throw new Error(`google ${r.status}: ${(await r.text()).slice(0, 200)}`);
  const { audioContent } = await r.json();
  return Uint8Array.from(atob(audioContent), (c) => c.charCodeAt(0));
}

Deno.serve(async (req: Request) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: CORS });
  if (req.method !== 'POST') return json({ error: 'POST only' }, 405);

  const url = Deno.env.get('SUPABASE_URL')!;
  const anon = Deno.env.get('SUPABASE_ANON_KEY')!;
  const service = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!;
  const auth = req.headers.get('Authorization') ?? '';

  const userClient = createClient(url, anon, { global: { headers: { Authorization: auth } } });
  const { data: { user } } = await userClient.auth.getUser();
  if (!user) return json({ error: 'sign in' }, 401);
  const { data: owner } = await userClient.rpc('hq_is_owner');
  if (owner !== true) return json({ error: 'HQ only' }, 403);

  const which = provider();
  if (!which) return json({ error: 'not configured' }, 503);

  let body: { text?: string; voice?: { tts?: string; google?: string; style?: string } } = {};
  try {
    body = await req.json();
  } catch {
    return json({ error: 'bad json' }, 400);
  }
  const text = (body.text ?? '').trim().slice(0, MAX_CHARS);
  if (!text) return json({ error: 'empty text' }, 400);
  const v = body.voice ?? {};
  const voice = which === 'openai' ? (v.tts ?? 'alloy') : (v.google ?? 'Charon');
  const style = which === 'openai' ? (v.style ?? '') : '';

  const admin = createClient(url, service);
  const key = await sha256([which, voice, style, text].join('\n'));
  const path = `${user.id}/${key}.mp3`;
  const log = (cached: boolean) =>
    admin.from('hq_voice_usage').insert({ user_id: user.id, provider: which, voice, chars: text.length, cached });

  const { data: hit } = await admin.storage.from(BUCKET).list(user.id, { search: `${key}.mp3`, limit: 1 });
  if (!hit?.length) {
    try {
      const audio = which === 'openai' ? await openai(text, voice, style) : await google(text, voice);
      const { error } = await admin.storage.from(BUCKET).upload(path, audio, { contentType: 'audio/mpeg', upsert: true });
      if (error) throw new Error(error.message);
    } catch (e) {
      return json({ error: String((e as Error).message ?? e) }, 502);
    }
  }
  await log(!!hit?.length);
  const { data: signed, error } = await admin.storage.from(BUCKET).createSignedUrl(path, 3600);
  if (error || !signed) return json({ error: error?.message ?? 'sign failed' }, 500);
  return json({ url: signed.signedUrl, provider: which, cached: !!hit?.length });
});
