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

## A course with its own plan

The academic engine is a separate program that plans a whole course and publishes one week at a
time to `academic_plan`. While that week is current (7 days from its date), Shield gives its items
a place in the day and leaves the rest of that course alone. Without a current plan, Shield picks
that course's lessons itself again.

- Its items open the Lecture page (`/study/session`), the only way into a session. It lists the week
  with the pace and warnings; click a lecture for its notes next to a session with Claude. It ticks itself
  when the session is finished.
- A lecture can be taken one thing at a time, side by side, or by voice, and switched midway. What
  Claude can put on the page (questions, graphs, videos, animations) is described to it in
  `academic-tutor/page.js` and read in `src/lib/academic/blocks.js`; the graphs are in `graphs.js`.
  A unit test keeps the two lists of graphs the same.
- The page talks to the `academic-tutor` edge function, which holds the Claude key, checks for the
  HQ admin, and saves the conversation in `academic_sessions` after every reply.
- Scores are worked out by the engine the next time it publishes, and change the plan then.
- Code: `src/lib/academic/`, `src/lib/components/academic/LectureList.svelte`,
  `supabase/functions/academic-tutor/`. Which notes go with which topic is in
  `src/lib/academic/notes.js`.
- To turn it on: run the engine's own `supabase/schema.sql`, then `supabase-academic.sql`; add the
  secret `ANTHROPIC_API_KEY`; deploy `academic-tutor`; publish from the engine.

## An agent asking for time

```sql
insert into shield_asks (user_id, title, minutes, priority, source, why)
values ('<Jeff>', 'Review the coach report', 20, 1, 'Coach', 'new block starts Monday');
```

Shield offers it on the first day it fits. `not_before` keeps it off until a date.

## Tests

`npm run test:unit` (engine, lessons, the bundle), `tests/sql/run-shield.sh` (tables, access,
the cron job on a local Postgres), `npm run e2e -- --only today`.

## This design: Today

Built from the five delivery designs (PRs 56 to 60): the level week underneath, with the best part
of three others on top.

- **Next up** (from option 2): one large card with the thing to do now, or next. A lesson opens on
  the Learning page (`/study?node=<key>`), not on Today; applying opens Career, training opens
  Training.
- **Every part of the day has a time** (from option 4, `src/lib/shield/slots.js`): lessons, the
  floor and the picks are placed in the gaps between calendar events when the day is decided.
  `livePlan` keeps it current on every look and saves nothing: picked tasks take the time kept for
  picks, and a block whose time passed unfinished moves to the next free time.
- **The day budget** (from option 3) is one thin line under the card: planned against what the day
  can hold, green for done. The numbers show on hover.
- **The week** (option 5, `src/lib/shield/week.js`) is one strip a day, 6 AM to 10 PM
  (`src/lib/shield/strips.js`): calendar events at their times, and each day's lessons, training
  and booked work placed around them the same way today is. A row opens that day's lessons.

The page is three even columns (`Delivery.svelte`), with cards that line up row by row:

| Left | Middle | Right |
| --- | --- | --- |
| This week | Today, as a vertical calendar | Next up, then the rest of the day, and the budget line |
| Agents and PR reviews | (spans all three rows) | Pick from these: quick, bigger, and reviews waiting since before today |
| The month as two rows of dots, and the course pace | | Moved to a better day, and done today |

Above it, one tile per area (Academics, Training, Career, Project Hub), all the same size. Nothing
here is typed in: the month's dots are the Calendar page's landmarks and plans
(`src/lib/shield/month.js`), and the open pull requests come from GitHub's public API for the
site's own repo (`src/lib/prs.js`; the repo name comes from Vercel's build). On a phone it is one
column, next thing first.

The level week itself: 21 lessons a week, each to the day with the most room to spare, at least one
and at most four a day; past the first, a day stops at 85% full. Held work gets a booked day, and
work too big for any day is split into parts of 30 to 90 minutes. The pace line says when each
course is finished against its next exam.
