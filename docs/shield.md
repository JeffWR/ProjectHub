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

## This design: the morning edition

**Philosophy: a day should have an end.** Shield prints one edition each morning and never adds
to it. The lead lesson is on the page in full, like a front page, so opening Today is the same
as starting to study. When the last line is read, the day is done.

- The first unfinished lesson is always open; finishing it opens the next.
- The margin holds the floor, "pick N of these" and what is held. Opening a floor item shows
  what it delivers: the role with what to mention, or two problems.
- **Back issues** (arrows, top right) keep missed days readable. A missed lesson is simply next
  in line tomorrow, so nothing piles up.
- Files: `src/lib/components/shield/Delivery.svelte`, `src/lib/shield/archive.js`.
