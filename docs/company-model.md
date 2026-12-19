# The company model

HQ runs like a company. Jeff is the CEO; agents are staff who plan, work, and pitch.
This is the design brief for the pitch system that replaced the parked pitch desk (PR 10).

## The tree

```
Jeff (CEO)                         the core of /hq/company
 └─ Branch                         a field of his life: Ironman, Academics, Career,
     │                             Content, Finances, Workshop (more later)
     └─ Manager                    who Jeff talks to. Name, role, persona, voice, pay.
         │                         Ironman: Kona (coach), Vector (data analyst), Tempo (planner)
         └─ Worker                 one job a manager hired for. Jeff can see every worker
                                   but doesn't talk to them. A worker may be a sub-manager
                                   that hires workers of its own (max two levels).
```

| Level   | Where it lives                                       | Code                         |
|---------|------------------------------------------------------|------------------------------|
| Branch  | `hq_agents` row, `kind = 'branch'`                    | `src/lib/departments.js` (pages, lib, SQL, workers) uses the same ids |
| Manager | `hq_agents` row, `kind = 'manager'`, `parent_id` → branch | `src/lib/company.js` `DEFAULT_TREE` |
| Worker  | `hq_orders` row, `agent_id` → manager, `parent_id` → the order it works for | Mac: `core/company.py`, `skills/manager` |

## Jeff's two rules, applied

1. **No extra work for Jeff.** Nothing in the company asks him to type data in. Managers
   are told to pull from Strava, calendar, GitHub and files, or to say which connection is
   missing. His only inputs are votes (and an optional note) at the morning meeting, plus
   optional tuning (priority, persona, voice) that has sensible defaults.
2. **Every branch is a node that can be lifted out.** Branches touch each other only through
   **connection points** (`connections: [{to, gives}]`, e.g. Ironman gives Content the ride
   schedule) and **memos** between managers. "Package branch" on /hq/company downloads the
   branch, its managers, its connection points (what it gives, what it takes) and its code
   (pages, lib, SQL, workers from `departments.js`) as one JSON file.

## A day in the company

1. **Night (23:30).** With nightly shifts on, the Mac's `hq tick` queues one `manager` task per
   paid manager. Budget = HQ share × the manager's pay.
2. **The manager plans.** It reads its brief: persona, Jeff's recent votes and notes on its
   pitches, memos addressed to it, pitches from connected branches. It writes `PLAN.json`
   (workers to hire, each with a budget %) and `MEMOS.json`. It does not do the work itself.
3. **Workers work.** Each becomes an HQ order under the manager (visible on the board, with
   live status) and runs right after it. Each ends by writing `PITCH.json`.
4. **Morning meeting** (/hq/meeting). Jeff picks which managers to call in. Each one speaks:
   an opener, then each pitch as 2–5 **beats**, one spoken sentence + one picture (big number,
   short list, bar chart, screenshot, quote). Voices are the browser's own (free, no tokens),
   each manager with its own voice, pitch and pace. Captions always show. Jeff votes
   **Keep / Park / Drop**, may star a **standout**, may add a note (or vote out loud).
5. **Learning.** Votes and notes go back into the manager's next brief. A kept code branch
   also queues tonight's "get it ready to merge" order for that manager.

## Pay: tokens are pay

Two levels, like the tree (`payroll()` in `src/lib/company.js`):

- **Branch pay** = % of the nightly budget. `score = priority (1–5) × impact × plateau`.
  - `impact = 0.6 + 0.8 × keepRate` over the last 10 votes (keep 1, standout keep 1.5,
    park 0.4, drop 0; no votes yet counts as 0.5).
  - `plateau = 0.6` when the last 3 votes had no keep: progress stalled, pay cut.
  - Normalised to 100 with a 5% floor per active branch, so nobody is starved out of a
    chance to recover. Jeff can lock a branch's pay by hand.
- **Manager pay** = its branch's pay split by each manager's own impact × plateau.
- Recomputed after every meeting; the wrap-up screen shows who got a raise and why, and
  each manager says one line about it.

## The home screen

/hq/company is a circuit board in light 3D: Jeff is the core chip with a crown; branches are
chips on the first ring, wired to the core with animated traces; the managers Jeff talks to
sit just outside their branch, with a badge for pitches waiting and a pulse while a worker
is busy. Dashed arcs are connection points. Clicking a branch zooms the board onto it and
opens its panel: pay, priority, connection points, managers with every worker and status,
memos, persona and voice settings, and "Package branch".

## Files

- Site: `supabase-hq-company.sql`, `src/lib/company.js`, `src/lib/speech.js`,
  `src/routes/hq/company`, `src/routes/hq/meeting`, `src/lib/components/{CircuitTree,
  ManagerAvatar, BeatVisual, MeetingCard}.svelte`.
- Mac (JeffWR/overnight-agent): `core/company.py`, `skills/manager/`, `agent.py hq company`,
  `agent.py hq shift`.
- Tests: `npm run test:unit`, `npm run test:sql` (local Postgres), `npm run e2e`.

## Not done yet

- The SQL is not applied to the live database.
- Real Claude calls for the manager skill haven't run (only fake-Claude tests).
- Voices depend on the browser: Safari on a Mac has the best set.
