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
- **Talks:** **Talk** starts a voice session that works like a call. It listens the whole
  time, answers when you pause, and stops talking the moment you talk over it (it ignores
  its own voice coming back through the speakers). Anything you say while it's thinking is
  answered next. It ends when you tap End, say "that's all" or "goodbye", or stay quiet for
  3 minutes. The mic button listens once; the speaker button reads every reply aloud.
  Listening uses the browser's own speech recognition (free; Chrome, Edge and Safari).
  Replies are spoken sentence by sentence through `hq-voice`: a natural voice once a voice
  key is set (`OPENAI_API_KEY`, about 1.5 cents a minute, or `GOOGLE_TTS_API_KEY`, free up to
  1M characters a month), and until then the most natural voice the browser has (Edge's
  "Natural" voices, Apple's Premium or Enhanced voices, then Google US English).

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
