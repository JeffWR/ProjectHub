# Archive

Pages taken off project-hubs.com on 2026-12-21 (Jeff's cleanup). Nothing in `src/` imports
or routes to this folder, so it is not built or deployed. The code is kept so a page can be
plugged back in later.

| Folder | Was | Plug back in |
| --- | --- | --- |
| `routes/hq/` | /hq (agents, orders, reports, Integrations and HQ access), /hq/company (company board), /hq/meeting (morning meeting) | Move back to `src/routes/hq/` and add the HQ link to `navFor()` in `src/lib/departments.js` |
| `routes/content/` | /content (Social media department) | Move back to `src/routes/content/` and set the `social` department's status to `live` in `src/lib/departments.js` |
| `components/TrainingLoad.svelte` | Fitness, fatigue and form card on /training (off since the one-screen Training page, 2026-12-27) | Move back to `src/lib/components/` and render it with the loaded activities; its model is still `trainingLoad()` in `src/lib/training.js` |
| `routes/tasks/`, `routes/timer/`, `routes/stats/` | /tasks, the Pomodoro timer and /stats, off since 2027-01-01 | Move each back to `src/routes/`, and its parts in `components/`, `stores/` and `utils/` back to the same place in `src/lib/`. Add the links to `CORE_PAGES` in `src/lib/departments.js`, and `href: '/tasks'` to the tasks in `src/lib/shield/engine.js` |
| `routes/study/system/` | /study/system, the study agents' control room, off since 2027-01-01 | Move it back to `src/routes/study/system/` and `components/study/` back to `src/lib/components/study/`; its agents are still in `src/lib/study/` |

Saved tasks and timer sessions are untouched in the database. Today and Shield still read tasks.

What stays in `src/` so these can come back without rework: the libraries and components they
use (`src/lib/hq.js`, `company.js`, `personas.js`, `content.js`, `speech.js`, `integrations.js`,
`components/CircuitTree.svelte`, `ManagerAvatar.svelte`, `BeatVisual.svelte`, `MeetingCard.svelte`,
`IntegrationsPanel.svelte`), the core ports (`src/lib/ports.js`), edge functions and all
database tables. Today still reads agent orders and reports through `src/lib/hq.js`.
