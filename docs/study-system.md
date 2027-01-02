# The study system

A daily learning loop on the Today page that tests Jeff and adapts. Built to be changed
a little at a time: the core is thin and fixed, and every study rule lives in an agent
whose spec can be edited without touching code.

## The shape

```mermaid
flowchart LR
  subgraph Core["Core (fixed, no study rules)"]
    DB[("Tables<br/>modules · items · attempts<br/>mastery · plans · directives")]
    Q[("Job queue<br/>study_runs")]
    S["Scheduler<br/>study_schedule + study_tick()"]
    R["Runner<br/>hands agents data,<br/>applies their effects"]
    T["Today page<br/>renders any block it's handed"]
  end
  subgraph Agents["Agents (swappable, spec-driven)"]
    C["Content<br/>specs/content.md"]
    A["Analysis<br/>specs/analysis.md"]
    P["Planner<br/>specs/planner.md"]
    TU["Tutor<br/>specs/tutor.md"]
  end
  S -- "daily at set times" --> Q
  DB -- "new answers (trigger)" --> Q
  Q --> R
  R <--> C & A & P
  R --> DB
  DB -- "today's plan" --> T
  T -- "each answer" --> TU
  TU -- "feedback" --> T
  T -- "attempts" --> DB
  CAL["Calendar<br/>cal_items, or hq_events"] --> R
```

**The loop.** In the morning the Planner writes today's blocks. Jeff opens one on Today,
learns and answers in place, and the Tutor gives feedback on each answer. Every attempt
is saved. New attempts wake Analysis, which decides when each item comes back and asks
Content for more practice where he keeps missing. Content builds lessons and questions in
the background.

## The core: what it does and doesn't do

| Part | Where | Does | Doesn't |
|---|---|---|---|
| Tables | `supabase-study.sql` | Store modules, items, attempts, per-item memory (`state` is agent-owned JSON), plans, specs, schedule, runs, directives | Decide anything |
| Scheduler | `study_schedule`, `study_tick()` | Queue an agent at a set time (catching up once if missed) or when results land (`study_attempts` trigger) | Know what agents do. Run times are rows, not code |
| Queue | `study_runs`, `study_claim_run()` | Hand one pending job to one runner (no double runs across tabs or machines) | |
| Runner | `src/lib/study/runner.js` | Load the data an agent says it `needs`, call it, apply the effects it returns | Contain study logic. It takes a db adapter, so the same runner can move to the Mac or an edge function |
| Archived page | `archive/`: `LearningCard.svelte`, `StudySession.svelte` | Show the plan's blocks, render each item by its activity type, save every attempt | Know any rules: types come from a registry |

## Agents

An agent is a spec (markdown in `study_agents.spec_md`, seeded from
`src/lib/study/specs/*.md`) plus an implementation picked by `study_agents.impl`.
Prose says what the agent is for; a smarter agent reads it as its instructions. The
```` ```json ```` block under `## Settings` holds the numbers the current implementation
reads. Edit it on /study (old versions are kept), and the next run uses it.

Today all four are `dummy-v1`: simple rules that prove the structure.

| Agent | Wakes | Needs | Returns |
|---|---|---|---|
| Content | daily 2:00, or when Analysis asks | modules, items | `upsert_module`, `upsert_items` |
| Analysis | when results land | items, mastery, new attempts | `upsert_mastery`, `queue_run` (Content) |
| Planner | daily 6:00, or Run | modules, items, mastery, directives, calendar | `write_plan` |
| Tutor | inline, on each answer | the item and the answer | feedback (right/wrong, answer, steps) |

The effect types (`upsert_module`, `upsert_items`, `upsert_mastery`, `write_plan`,
`queue_run`, `note`) are the whole contract between agents and the core. An agent never
writes to the database itself.

**Swapping one in.** Add `agents/planner-llm.js` exporting the same shape (`needs`,
`defaults`, `run(ctx, settings, { spec })` returning `{ effects, summary }`), register it
under `AGENTS.planner['llm-v1']`, and set that agent's `impl` to `llm-v1`. Nothing else
changes. The same goes for an agent that runs on the Mac: it claims runs from
`study_runs` with `study_claim_run('mac', ...)` and writes the same effects.

## Activities

Items carry a typed payload: `explain`, `mcq`, `numeric`, `text` (see
`src/lib/study/activities.js`). The page looks the type up in
`src/lib/components/study/activities/index.js`. A new style (drag to order, graph
reading, a timed set) is one renderer plus one grader case in the Tutor; until then the
page shows a short "can't show this yet" note and lets Jeff skip it.

## Talking to the agents

Directives (/study, "Tell the agents") are plain words saved in `study_directives`, such
as "quiz on chapters 1 to 3 next week". The dummy Planner pulls out chapters and an end
date, then gives those chapters priority until then. The text is kept whole for a smarter
agent.

## Hub rules

- **Equations are always typeset.** Items and notes hold LaTeX (`$…$`, `$$…$$`); the page
  renders it through `src/lib/math/`, along with equations typed as plain symbols
  (`SE = σ/√n`). A new activity type shows its text with `<RichText text={…} />`.
- **No extra work for Jeff.** Content builds the material, free time comes from the
  calendar, and nothing asks him to type courses or sessions in. Directives and spec edits
  are optional.
- **Packageable node.** The Academics branch owns `src/lib/study/`,
  `src/lib/components/study/`, `/study`, `supabase-study.sql` and these docs. It uses the
  calendar (`cal_items` from the Calendar department once PR 25 is in, `hq_events` before) and gives Today its plan (`loadToday`).
- In-page controls only (segmented toggles, the site's time picker), desktop and phone
  layouts, theme colours.

## Testing

- `npm run test:unit`: spec parsing, the activity contract, the Stats 120B pack, the
  Tutor, free-time maths, and the full loop on an in-memory database (setup, plan, answers,
  Analysis, extra practice, a second module, a directive).
- `tests/sql/run-study.sh`: the tables, owner-only access, `study_tick`,
  `study_claim_run` and the results trigger on a local Postgres.

## Next steps

- Run the queue on the Mac or a scheduled edge function, so the 6:00 plan exists before
  Today opens. Until then the page catches up: opening Today runs whatever is due.
- Real content: Content reading Stats 120B slides and homework instead of the starter
  pack; exam dates from the syllabus.
- Better rules, one agent at a time: FSRS spacing, exam mode, interleaving, a Planner that
  weighs Econ and the tutoring job.

## The Study map (/study)

`/study` draws every course as one radial tree: course > topic > subtopic. Hover a node
and its path back to the centre lights up; click it and the side panel shows its notes:
what it solves, the intro video, a visual tool, reading, any ready-made study session,
then the explanation, check questions, exam-style problems and traps. The agents'
control room is in `archive/routes/study/system`, off the site since 2027-01-01.

The notes live in the Obsidian vault (`<Course>/Research/00 Plan.md` plus one note per
subtopic). `scripts/vault-to-tree.mjs` turns them into rows of `study_tree_nodes`
(`supabase-study-tree.sql`, owner-only like every study table):

```
node scripts/vault-to-tree.mjs --sql /tmp/study-tree.sql --outline src/lib/study/tree/outline.json
```

Run the SQL in the Supabase SQL editor; it upserts, and drops nodes whose notes left the
vault. The notes stay out of git, since this repo is public. `outline.json` (titles
only) is committed, so the map still draws before the notes are imported.
