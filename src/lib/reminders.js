// Reminders data layer — thin wrappers over the reminders table (see supabase-reminders.sql).
import { supabase } from '$lib/supabase';

export const REPEAT  = /** @type {const} */ (['none', 'daily', 'weekly']);
export const CHANNEL = /** @type {const} */ (['app', 'email']);
export const SOURCE  = /** @type {const} */ (['task', 'deadline', 'training', 'order']);

async function q(promise) {
    const { data, error } = await promise;
    if (error) throw new Error(error.message);
    return data;
}

export async function loadAll() {
    const { data: owner, error: ownerErr } = await supabase.rpc('hq_is_owner');
    if (ownerErr) throw new Error(ownerErr.message);
    if (!owner) return { private: true };
    const rows = await q(supabase.from('reminders').select('*').order('due'));
    return { rows };
}

export async function loadDue() {
    const now = new Date().toISOString();
    const { data, error } = await supabase
        .from('reminders')
        .select('*')
        .eq('done', false)
        .lte('due', now)
        .or(`snoozed_until.is.null,snoozed_until.lte.${now}`)
        .order('due');
    if (error) return [];
    return data ?? [];
}

export const addReminder = (r) =>
    q(supabase.from('reminders').insert(r).select().single());

export const deleteReminder = (id) =>
    q(supabase.from('reminders').delete().eq('id', id));

export async function markDone(id) {
    const { data: r } = await supabase
        .from('reminders').select('repeat,due').eq('id', id).single();

    if (!r || r.repeat === 'none') {
        return q(supabase.from('reminders').update({ done: true }).eq('id', id).select().single());
    }

    // Advance due date to next future occurrence
    const ms  = r.repeat === 'daily' ? 86_400_000 : 7 * 86_400_000;
    const due = new Date(r.due);
    while (due.getTime() <= Date.now()) due.setTime(due.getTime() + ms);
    return q(supabase.from('reminders')
        .update({ due: due.toISOString(), snoozed_until: null })
        .eq('id', id).select().single());
}

export const snooze = (id, hours) =>
    q(supabase.from('reminders').update({
        snoozed_until: new Date(Date.now() + hours * 3_600_000).toISOString(),
    }).eq('id', id).select().single());

export function ago(ts) {
    if (!ts) return '';
    const s = Math.round((Date.now() - new Date(ts).getTime()) / 1000);
    if (s < 0) {
        const m = Math.round(-s / 60);
        return m < 60 ? `in ${m}m` : `in ${Math.round(m / 60)}h`;
    }
    if (s < 60) return 'just now';
    if (s < 3600) return `${Math.round(s / 60)}m ago`;
    if (s < 86400) return `${Math.round(s / 3600)}h ago`;
    return `${Math.round(s / 86400)}d ago`;
}

export const fmtDue = (ts) =>
    new Date(ts).toLocaleString([], {
        month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit',
    });
