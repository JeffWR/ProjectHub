# The core and its 4 ports

Project Hub is built one department at a time. There is one core (HQ, with Jeff as CEO) and
each department is its own branch that plugs into it through 4 fixed ports. What a
department does inside (its managers, workers, tables and prompts) is decided inside it.
The roadmap with dates: the Claude Doc "Your AI company: agent framework build plan",
Roadmap tab.

The contract lives in `src/lib/ports.js` (pure, tested in `tests/unit/ports.test.js`).

## The ports

| Port     | Direction          | What passes through                                                | Built on                                                          | Status                       |
| -------- | ------------------ | ------------------------------------------------------------------ | ----------------------------------------------------------------- | ---------------------------- |
| Orders   | Core to department | Jeff's goals and focus, as work for its managers                   | `hq_orders`, `hq_rules`                                           | Live                         |
| Calendar | Both ways          | Time blocks in free time; changes arrive as proposals Jeff accepts | `cal_items` via `place()` / `propose()`                           | PR 25                        |
| Report   | Department to core | The daily pitch card for the morning meeting, plus one score       | `hq_pitches`                                                      | Live; the score lands Dec 26 |
| Budget   | Both ways          | Token salary in, tokens spent out                                  | `hq_agents.pay_share`, `hq_orders.share` and `spent`, `payroll()` | Live                         |

Most of the core already exists: the company board (/hq/company), the morning meeting
(/hq/meeting), nightly shifts and payroll. This contract names those pieces as the 4 ports
and sets the rule that a department uses nothing else.

## Rules

1. **Only the 4 ports.** A department never writes another department's tables or the
   core's tables directly. It sends orders' results, blocks, reports and spend through its
   ports.
2. **Sharing goes through the core.** When one department needs another's data (Content
   uses Ironman's rides), it reads what that department published: its reports, or a reader
   it lists under `provides` in `src/lib/departments.js`. Memos between managers stay as the
   way managers talk.
3. **One score per department, from a tool.** Each plug names one score and where it comes
   from (Strava, Canvas, calendar, GitHub, HQ or the study system), never from Jeff typing.
   `checkPlug()` refuses a plug without one.
4. **Judged like a real department.** Score and spend are what the core reviews. Payroll
   already raises or cuts pay from Jeff's votes; from Dec 26 the score feeds in too.
5. **Check-ins along the way.** Managers send short check-ins while work runs, not just a
   final report: one state (`on_track`, `off_track`, `blocked`, `done`) and one plain line,
   tied to the HQ order. Off track or blocked shows up for Jeff right away (`needsCeo()`), so
   a problem is caught the same night; everything else waits for the morning meeting.
6. **Packageable.** `plugForPackage()` writes a department's plug (what it does on each
   port, the tables behind them, its score) so the branch can be lifted out and plugged
   into someone else's core.

## The plugs

| Department   | Calendar                  | Report                              | Score                                 |
| ------------ | ------------------------- | ----------------------------------- | ------------------------------------- |
| Academics    | Study and review blocks   | Study progress, what to review next | Study hours done / planned (calendar) |
| Ironman      | Training blocks           | Weekly training report              | Planned sessions done (Strava)        |
| Social media | Filming and posting slots | Post ideas and drafts               | Posts published / planned (HQ)        |

A new department is plugged in by adding its entry to `PLUGS` in `src/lib/ports.js`; the
unit tests fail until it lists all 4 ports and a score from a tool.

## Next (from the roadmap)

- Dec 23: calendar port = PR 25 (calendar core).
- Dec 26: report port check-ins (managers post them to `hq_reports` during a shift; HQ
  flags off track and blocked ones) and score (store each department's daily score with its pitch) and the
  budget view on HQ (spend against salary per department).
- Dec 27: orders port: Jeff's goals flow down to each department's manager.
