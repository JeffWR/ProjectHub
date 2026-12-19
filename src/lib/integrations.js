// Integrations: outside tools the departments pull data from (no hand entry).
// An HQ admin pastes an app's keys once in HQ > Integrations. The secret goes to
// integration_set (Postgres, stored in Supabase Vault) and is never sent back to
// the browser: the page only learns "saved" and the Client ID.
//
// To add an integration: add an entry to INTEGRATIONS, its keys go through the
// same integration_* functions, and its edge function reads them with
// integration_credentials (service role only). See supabase-integrations.sql.
import { supabase } from '$lib/supabase';
import { connectStravaUrl } from '$lib/training';

async function q(promise) {
	const { data, error } = await promise;
	if (error) throw new Error(error.message);
	return data;
}

export const INTEGRATIONS = [
	{
		id: 'strava',
		name: 'Strava',
		department: 'ironman',
		feeds: 'Training (workouts, training load), Today, Content links',
		setupUrl: 'https://www.strava.com/settings/api',
		setupHint: 'Create an API app at strava.com/settings/api with Authorization Callback Domain project-hubs.com, then paste its Client ID and Client Secret here.',
		connectable: true
	}
	// Next: { id: 'garmin', ... }, { id: 'calendar', ... }
];

/** Admin only: { strava: { client_id, has_secret, updated_at } }. */
export async function loadStatus() {
	const rows = await q(supabase.rpc('integration_status'));
	return Object.fromEntries((rows ?? []).map((r) => [r.provider, r]));
}

/** Save keys. Leave secret blank to keep the stored one. The secret is write-only. */
export const saveKeys = (provider, clientId, secret) =>
	q(supabase.rpc('integration_set', { p_provider: provider, p_client_id: clientId, p_client_secret: secret || null }));

export const removeKeys = (provider) => q(supabase.rpc('integration_remove', { p_provider: provider }));

// ── per-user connection (Strava account linked to this ProjectHub user) ──
export async function stravaStatus() {
	const { data, error } = await supabase.rpc('strava_status');
	if (error || !data?.length) return { connected: false };
	return data[0];
}

export async function connect(provider) {
	if (provider === 'strava') window.location.href = await connectStravaUrl();
}

export async function disconnect(provider) {
	if (provider !== 'strava') return;
	const { error } = await supabase.functions.invoke('strava-sync?action=disconnect', { method: 'POST', body: {} });
	if (error) throw new Error('Could not disconnect Strava.');
}
