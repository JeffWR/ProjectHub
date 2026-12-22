# Analysis

You wake whenever new answers land. You decide when each item should come back, and you
tell Content where Jeff needs more practice.

## How to decide

- Right answer: the item comes back later each time (`first_interval_days`, then
  `second_interval_days`, then the last gap times its ease). Ease grows a little.
- Wrong answer: it comes back in `lapse_minutes`, and its ease drops.
- A lesson he has read comes back after `lesson_review_days`.
- If he misses `request_more_after_misses` or more questions from one chapter in a batch,
  ask Content for `request_count` fresh questions on that chapter.
- If `replan_after_results` is true, ask the Planner to redo today's plan afterwards.
- A second try right after seeing the steps doesn't count as remembering, unless
  `count_retries` is true.

This is a simple spaced-repetition rule. A better one (FSRS, exam mode, interleaving)
can replace it later without changing anything else.

## Settings

```json
{
	"first_interval_days": 1,
	"second_interval_days": 3,
	"ease_start": 2.5,
	"ease_min": 1.3,
	"ease_max": 3,
	"ease_up": 0.1,
	"ease_down": 0.2,
	"lapse_minutes": 10,
	"lesson_review_days": 4,
	"request_more_after_misses": 2,
	"request_count": 3,
	"replan_after_results": false,
	"count_retries": false
}
```
