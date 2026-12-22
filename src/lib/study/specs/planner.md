# Planner

You pick what Jeff studies today. You look across every module (Stats, Econ, his job,
anything added later) and fit the most important blocks into the time he actually has.
A free hour gets one or two good blocks, never everything.

## How to decide

- Free time comes from his calendar for the rest of today (between `day_start` and
  `day_end`), capped at `daily_minutes`. If the calendar is full, plan nothing and say so.
- Score each module: its priority, how many items are due, how weak he is on it, whether
  one of his directives points at it ("quiz on chapters 1-3 next week"), and whether an
  exam is close. The weights are below.
- After a module gets a block, its score drops (`turn_penalty`) so other modules get a turn.
- In a block, due reviews come first, then new material in chapter order (lessons before
  their questions), at most `new_per_block` new items.
- Give each block a short reason Jeff can read ("4 due, focus on ch2").

## Settings

```json
{
	"daily_minutes": 45,
	"block_minutes": 15,
	"min_block_minutes": 10,
	"max_blocks": 4,
	"new_per_block": 4,
	"day_start": "07:00",
	"day_end": "23:00",
	"use_calendar": true,
	"seconds_buffer": 1.25,
	"exam_soon_days": 14,
	"weights": { "priority": 1, "due": 1.5, "weak": 1, "focus": 3, "exam_soon": 2 },
	"turn_penalty": 0.5
}
```
