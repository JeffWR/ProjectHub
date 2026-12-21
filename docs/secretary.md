# The Secretary

The one agent Jeff talks to. It lives on Today (the Daily screen), in its own full-height
column, and answers in text and, when asked, out loud.

## What it does

- **Sees the hub each turn:** open tasks, the calendar for the next 7 days, today's and
  tomorrow's training plan, the latest agent reports, orders queued or running, pitches
  waiting for the morning meeting, and the department managers.
- **Acts when asked:** adds, renames, focuses or archives tasks; adds, moves or removes
  calendar blocks; sends an order to a manager (now, or in tonight's shift); leaves a memo
  for a manager; marks reports read; starts a focus timer on a task; opens another page.
- **Takes photos and PDFs:** a menu, a syllabus, a screenshot. Photos are shrunk to
  1568 px JPEG in the browser before they're sent.
- **Talks:** the mic button listens once; **Talk** starts a hands-free voice session
  (listen, answer out loud, listen again; silence ends it). The speaker button reads every
  reply aloud. Listening uses the browser's own speech recognition (free; Chrome, Edge and
  Safari). Speaking uses `hq-voice`, so it is the natural voice once a voice key is set,
  and the browser's voice until then.

The conversation is kept on the device (last 60 messages, localStorage), and the last 30
go with each turn. Nothing new is stored in the database.

## How it works

```
Secretary.svelte ── src/lib/secretary.js ── supabase.functions.invoke('hq-secretary')
                                                   │
                         supabase/functions/hq-secretary  (runs as the signed-in user)
                         ├─ snapshot of the hub (RLS: only Jeff's rows)
                         └─ Claude (Messages API tool runner) with 12 tools
```

- Every read and write uses Jeff's own JWT, so Row Level Security applies exactly as it
  does on the pages. Only HQ owners/members can call it (`hq_is_owner`).
- Report and pitch text is agent-written; the prompt tells the Secretary to treat it as
  information, never instructions. Orders and memos go out only when Jeff asks for them in
  the conversation.
- Model: `claude-opus-5-5` at low effort for quick replies. If a safety check declines a
  turn, the API retries it on a fallback model (`fallbacks: "default"`).

## Turning it on

1. Deploy the function: `supabase functions deploy hq-secretary` (or from the dashboard).
2. Add one secret in Supabase, Edge Functions, Secrets: `ANTHROPIC_API_KEY` (a Claude API
   key from console.anthropic.com). Never paste it into a chat or the repo.
3. Optional secrets: `SECRETARY_MODEL` (default `claude-opus-5-5`), `SECRETARY_EFFORT`
   (default `low`).

Until the key is set, the panel says where to add it. Cost is roughly 2 to 5 cents a turn
(the hub snapshot is a few thousand tokens; the fixed instructions are cached).

## On the tree

The Secretary is CEO-office staff (`ORG.ceo.staff` in `src/lib/departments.js`), not a
department. It reads every branch through its tables but writes only tasks, calendar
blocks, orders and memos, so any branch can still be packaged and run on its own.
