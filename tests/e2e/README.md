# Multi-user browser checks

Run the site against a fake Supabase (no real database touched):

```sh
printf 'VITE_SUPABASE_URL=https://mock.supabase.co\nVITE_SUPABASE_ANON_KEY=eyJmock\n' > .env
npx vite dev --port 5173 &          # this branch
# (optional) main on 5174 for the before/after sign-out check
mkdir -p tests/e2e/shots && cd tests/e2e
node signout-leak.cjs               # prints whether the last user's tasks stay visible after sign-out
node multi-user-screens.cjs         # guest import, cache isolation, HQ request/admin, reset page
```

SQL isolation tests: `tests/sql/run.sh` (needs a local Postgres).
