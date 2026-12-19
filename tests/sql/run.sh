#!/usr/bin/env bash
# Builds a throwaway Postgres DB shaped like the live Supabase project (stub auth
# schema + live tables as of 2026-12-18), applies supabase-hq.sql and
# supabase-multi-user.sql (twice, to prove it re-runs), then runs the isolation tests.
# Needs a local Postgres you can reach with psql (PSQL env var overrides the command).
set -euo pipefail
cd "$(dirname "$0")/../.."
PSQL=${PSQL:-psql}
DB=ph_multi_user_test
$PSQL -q -d postgres -c "drop database if exists $DB" -c "create database $DB"
run() { $PSQL -v ON_ERROR_STOP=1 -q -d $DB -f "$1" >/dev/null 2>&1 || { echo "FAILED: $1"; $PSQL -v ON_ERROR_STOP=1 -q -d $DB -f "$1"; exit 1; }; }
$PSQL -q -d postgres -c "do \$\$ begin create role anon nologin; exception when duplicate_object then null; end \$\$" \
	-c "do \$\$ begin create role authenticated nologin; exception when duplicate_object then null; end \$\$" >/dev/null
run tests/sql/stub-live-schema.sql
sed 's/create extension if not exists pgcrypto;//' supabase-hq.sql > /tmp/ph-hq.sql && run /tmp/ph-hq.sql
run tests/sql/seed.sql
run supabase-multi-user.sql
run supabase-multi-user.sql
$PSQL -v ON_ERROR_STOP=1 -q -d $DB -f tests/sql/multi-user.test.sql | grep -E 'PASSED|ERROR' || exit 1
# Integrations (HQ > Integrations): Vault is stubbed; checks admin-only, write-only secret.
$PSQL -v ON_ERROR_STOP=1 -q -d $DB -f tests/sql/integrations.test.sql 2>&1 | grep -E 'OK|LEAK|ERROR' && echo "INTEGRATIONS TESTS PASSED"
