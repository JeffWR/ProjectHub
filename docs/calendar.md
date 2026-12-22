# Calendar (Phase 1: calendar core)

The Calendar is the foundation module: one table of time items (`cal_items`) that every
department writes into, shown at /calendar and in the day strip on Today. Plan: the Claude
Doc "Project Hub: Calendar and study cycle plan".

## What fills it (no typing)

| Source | What | How |
| --- | --- | --- |
| Apple Calendar (your Mac) | Classes, shifts, personal events | `scripts/mac/apple-calendar-sync.swift`, every 15 min |
| Canvas calendar feed | Assignment due dates, exams, course events | `calendar-sync` edge function: Sync now on /calendar, plus nightly |
| Departments and agents | Flexible blocks and proposals | `place()` and `propose()` in `src/lib/calendar.js` |
| You | Drag, resize, click empty time to add | /calendar |

Three kinds of time: **fixed** (Apple, Canvas, events you add; agents never move them),
**flexible** (blocks agents may move), **locked** (a flexible block you dragged; it stays).
Agent changes arrive as **proposals** (dotted) that you accept or skip.

## Turning it on

1. **Tables.** Paste `supabase-calendar.sql` into the Supabase SQL editor and run it (safe to
   run twice). It copies any `hq_events` rows into `cal_items` and leaves `hq_events` in place.
2. **Canvas sync.** Deploy the function: `supabase functions deploy calendar-sync`. Then on
   /calendar press **Sources**, paste the link from Canvas > Calendar > Calendar Feed, and
   press **Save and sync**. The link carries a private token, so it is stored in Supabase
   Vault and never shown again.
3. **Nightly Canvas sync (optional).** In the Supabase dashboard, schedule a cron job that
   POSTs to `/functions/v1/calendar-sync` with the service-role key (example in the
   function's header comment).
4. **Apple Calendar from your Mac.**
   ```bash
   mkdir -p ~/.projecthub
   cat > ~/.projecthub/calendar.env <<'ENV'
   SUPABASE_URL=https://<project>.supabase.co
   SUPABASE_ANON_KEY=<public anon key>
   HQ_DEVICE_TOKEN=<the same device token the overnight agent uses>
   CALENDARS=Courses,Study,Work,LIFE
   ENV
   cd scripts/mac
   sudo swiftc -O apple-calendar-sync.swift -o /usr/local/bin/projecthub-calendar-sync
   projecthub-calendar-sync          # first run: allow Calendar access when macOS asks
   cp com.projecthub.calendar-sync.plist ~/Library/LaunchAgents/
   launchctl load ~/Library/LaunchAgents/com.projecthub.calendar-sync.plist
   ```
   The log is `/tmp/projecthub-calendar-sync.log`. If it says there is no Calendar access when
   launchd runs it, add `/usr/local/bin/projecthub-calendar-sync` under System Settings >
   Privacy & Security > Calendars.

Which Apple calendar maps to which department is stored in `cal_sources.department_map`
(default: Courses and Study go to Academics, Work to Career; Courses events are classes and
Work events are shifts).

## Connection points (for other departments)

```js
import { items, freeSlots, place, propose } from '$lib/calendar';
await freeSlots(from, to, 45);                         // [{ start, end }] in 8 AM to 10 PM
await place({ title, starts_at, ends_at, department: 'academics' });   // its own block
await propose({ title, starts_at, ends_at, department: 'ironman',
                replaces_id, reason: 'Class ran late', by: 'ironman-planner' });
```

## Files

`supabase-calendar.sql`, `src/lib/calendar-core.js` (pure), `src/lib/calendar.js` (data),
`src/routes/calendar/+page.svelte`, `supabase/functions/calendar-sync`,
`supabase/functions/_shared/ics.js`, `scripts/mac/`, tests in `tests/unit/calendar.test.js`
and `tests/sql/calendar.test.sql` (`bash tests/sql/run-calendar.sh`).

## Next phases

2. Study core (separate build). 3. Smart scheduling: the Coordinator places flexible blocks,
write-back to a "Project Hub" calendar in Apple Calendar, Focus mode records actual time.
4. Coach and tests, course timelines.
