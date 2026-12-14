# Branches to review card

Branch: overnight/branch-review  
Compare: https://github.com/JeffWR/ProjectHub/compare/claude/agent-hq...overnight/branch-review

## What works

- **BranchReviews.svelte** component fetches all `overnight/*` branches from two repos via public GitHub REST API (no token):
  - `JeffWR/ProjectHub` — compares against `claude/agent-hq`
  - `JeffWR/overnight-agent` — compares against `claude/project-thread-tq7d63`
- Each branch shows: last commit message, relative time, Compare link, Open PR link
- **Keep / Later / Drop** buttons upsert a decision to `hq_branch_reviews` in Supabase
- Rate limit handling: shows a warning if GitHub returns 403/429 (unauthenticated limit is 60 req/hour)
- Decisions persist across sessions; already-decided branches show a colored badge and tinted border
- Note field (optional) saved alongside each decision for agents to read
- Card appears as a full-width row at the bottom of the `/hq` grid
- Standalone `/branches` page (sign-in required) for a larger view
- **Branches** nav link added next to HQ in desktop and mobile navs

## How to try it

1. Apply `supabase-branch-reviews.sql` in the Supabase SQL editor (see below)
2. Sign in at projecthubs.com/hq
3. The "Branches to review" card appears at the bottom of HQ
4. Or navigate directly to /branches

## Checks run

- `npm ci` — clean install, no errors
- `VITE_SUPABASE_URL=https://x.supabase.co VITE_SUPABASE_ANON_KEY=eyJx npx vite build` — ✓ built in ~12s, 0 errors
- `npx svelte-check` — 0 errors, 168 warnings (all pre-existing in timer/stats pages, none in new files)

## Jeff must do

1. **Run SQL** (once): paste `supabase-branch-reviews.sql` into the Supabase SQL editor for project `mkxnmjpqlnxavbdgqxzv`. The table uses `hq_is_owner()` for RLS — requires `supabase-hq.sql` to already be applied.

## What's unfinished / known limits

- GitHub unauthenticated rate limit is 60 req/hour; with ~10 overnight/* branches across 2 repos this uses ~12 requests. Authed requests (via a GH token stored server-side) would raise this to 5000/hr — not implemented since the task specifies no-token browser fetch.
- The `/branches` page shows the full component; the `/hq` card is capped at `max-height: 380px` with `overflow-y: auto` so it scrolls if there are many branches.
- Refresh button re-fetches from GitHub; Supabase decisions are re-loaded on mount only.
