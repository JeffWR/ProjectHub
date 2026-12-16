// Edge function: email due reminders via Resend.
// Deploy:  supabase functions deploy send-reminders
// Secrets: supabase secrets set RESEND_API_KEY=re_<your_key>
//          SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY are injected automatically.
// Trigger: pg_cron every 15 min — see supabase-reminders.sql (commented out until enabled).

import { createClient } from 'https://esm.sh/@supabase/supabase-js@2';

const SUPABASE_URL     = Deno.env.get('SUPABASE_URL')!;
const SERVICE_ROLE_KEY = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!;
const RESEND_API_KEY   = Deno.env.get('RESEND_API_KEY');   // placeholder; set before enabling cron
const FROM_ADDRESS     = 'ProjectHub <reminders@projecthub.email>';

Deno.serve(async (_req) => {
    if (!RESEND_API_KEY) {
        return new Response(JSON.stringify({ error: 'RESEND_API_KEY not set' }), { status: 500 });
    }

    const sb  = createClient(SUPABASE_URL, SERVICE_ROLE_KEY);
    const now = new Date().toISOString();

    // Fetch email reminders that are due, not done, not snoozed
    const { data: due, error: qErr } = await sb
        .from('reminders')
        .select('id, title, due, user_id')
        .eq('channel', 'email')
        .eq('done', false)
        .lte('due', now)
        .or(`snoozed_until.is.null,snoozed_until.lte.${now}`);

    if (qErr) {
        return new Response(JSON.stringify({ error: qErr.message }), { status: 500 });
    }
    if (!due || due.length === 0) {
        return new Response(JSON.stringify({ sent: 0 }), { status: 200 });
    }

    // Resolve user emails via admin API (service role only)
    const userIds = [...new Set(due.map((r) => r.user_id))];
    const { data: listData } = await sb.auth.admin.listUsers({ perPage: 500 });
    const emailById: Record<string, string> = {};
    for (const u of listData?.users ?? []) {
        if (userIds.includes(u.id) && u.email) emailById[u.id] = u.email;
    }

    let sent = 0;
    for (const r of due) {
        const to = emailById[r.user_id];
        if (!to) continue;

        const dueStr = new Date(r.due).toLocaleString('en-US', {
            month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit',
        });

        const res = await fetch('https://api.resend.com/emails', {
            method: 'POST',
            headers: {
                Authorization: `Bearer ${RESEND_API_KEY}`,
                'Content-Type': 'application/json',
            },
            body: JSON.stringify({
                from: FROM_ADDRESS,
                to,
                subject: `Reminder: ${r.title}`,
                text: `Your reminder "${r.title}" was due ${dueStr}.\n\nManage your reminders at https://project-hubs.com/reminders`,
            }),
        });

        if (res.ok) {
            // Snooze for 24 h so the cron doesn't re-send on the next tick
            await sb.from('reminders').update({
                snoozed_until: new Date(Date.now() + 86_400_000).toISOString(),
            }).eq('id', r.id);
            sent++;
        }
    }

    return new Response(JSON.stringify({ sent }), { status: 200 });
});
