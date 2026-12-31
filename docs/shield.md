# Shield and the daily delivery

Shield is the node between every department and Jeff's day. Departments ask for time; Shield
measures how much the day can hold, puts the right amount on it, and holds the rest with a
reason. Study lessons arrive the same way, whole, every morning.

```
wellness_daily (sleep, HRV, resting HR) ─┐
training_plan, Strava activities ────────┤
calendar (cal_items or hq_events) ───────┼─> capacity() ─> composeDay() ─> shield_days ─> Today
year_items (exams, races, plans) ────────┤        ^
career_applications, tasks, shield_asks ─┘   study_tree_nodes (the lessons)
```

## What is always true

- **The floor is on every day:** 1 application, 20 minutes of skills, 30 easy minutes of
  training (or the session on the training plan).
- **At least one lesson arrives every day,** three when the day has room, with the whole note:
  why, video, explanation, problems with hidden solutions, traps.
- **Holding is about room, never importance.** A held item keeps its priority, says why it is
  waiting and which day it fits. Only Jeff drops one.
- **Nothing is typed in.** Applying ticks itself from Career, training from the plan or Strava,
  tasks from Tasks. Lessons and skills take one tap.
- **The day is decided once.** It is remade only if it was made before last night's sleep
  arrived and nothing on it has been touched.

The numbers are in `src/lib/shield/rules.js`. They are starting guesses, meant to be changed.

## Files

| Part                             | Where                                                                       |
| -------------------------------- | --------------------------------------------------------------------------- |
| Rules, engine, lessons (pure)    | `src/lib/shield/rules.js`, `engine.js`, `lesson.js`                         |
| Reads the tables, any client     | `src/lib/shield/context.js`                                                 |
| The site's store                 | `src/lib/shield/index.js`                                                   |
| What this design adds to the day | `src/lib/shield/design.js`                                                  |
| 7:10 AM job                      | `supabase/functions/shield-daily/` (bundled by `scripts/bundle-shield.mjs`) |
| Tables                           | `supabase-shield.sql`                                                       |

## Turning it on

1. Merge. Today works right away: the day is decided when Today opens, and taps last for that
   browser tab.
2. Run `supabase-shield.sql` and deploy `shield-daily` (steps at the top of its `index.ts`).
   Now taps are saved and the day is ready at 7:10 AM.
3. For sleep, `supabase-wellness.sql` and `intervals-sync` need to be live too. Until then
   Shield plans every night as a normal one and says so.

## An agent asking for time

```sql
insert into shield_asks (user_id, title, minutes, priority, source, why)
values ('<Jeff>', 'Review the coach report', 20, 1, 'Coach', 'new block starts Monday');
```

Shield offers it on the first day it fits. `not_before` keeps it off until a date.

## Tests

`npm run test:unit` (engine, lessons, the bundle), `tests/sql/run-shield.sh` (tables, access,
the cron job on a local Postgres), `npm run e2e -- --only today`.

## This design: into your calendar

**Philosophy: work without a time isn't planned.** Shield doesn't only choose the day, it places it:
each lesson, the application, skills, training and picks gets a slot in the gaps the calendar
leaves, and the same slots go to the phone, where the day is already looked at.

- `src/lib/shield/slots.js` places blocks between 8 AM and 10 PM, 10 minutes apart, with lunch left
  free. A training session already on the calendar is used as it is. What has no room says so.
- **Move later** finds the next gap for one block. When blocks slip by, **Fit what's left into the
  rest of today** places them again; finished ones stay where they were.
- **The phone:** _Put it on your phone_ makes a private link to `shield-feed`, a calendar any app can
  subscribe to. Each lesson's notes hold the whole lesson, problems, traps and solutions
  (`src/lib/shield/ics.js`). It holds the last week and today.
- Calendars can't typeset equations, so there they are written in symbols (`σ/√n`).
- Apple Calendar refreshes about once an hour at best, Google Calendar up to once a day, so the
  site is always ahead of the phone.
- The link is the login: only its SHA-256 is stored, and making a new link turns the old one off.
- Today's old Schedule card is gone because this replaces it.

Setup, on top of the above: `supabase functions deploy shield-feed --no-verify-jwt`.
