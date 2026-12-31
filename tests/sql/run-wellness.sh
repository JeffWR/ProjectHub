#!/usr/bin/env bash
# Throwaway Postgres shaped like the live Supabase project (stub auth, Vault, pg_cron,
# pg_net), then supabase-wellness.sql twice (to prove it re-runs) and its tests.
# Needs a local Postgres reachable with psql (PSQL env var overrides).
set -euo pipefail
cd "$(dirname "$0")/../.."
PSQL=${PSQL:-psql}
DB=ph_wellness_test
$PSQL -q -d postgres -c "drop database if exists $DB" -c "create database $DB"
run() { $PSQL -v ON_ERROR_STOP=1 -q -d $DB -f "$1" >/dev/null 2>&1 || { echo "FAILED: $1"; $PSQL -v ON_ERROR_STOP=1 -q -d $DB -f "$1"; exit 1; }; }
$PSQL -q -d postgres -c "do \$\$ begin create role anon nologin; exception when duplicate_object then null; end \$\$" \
	-c "do \$\$ begin create role authenticated nologin; exception when duplicate_object then null; end \$\$" >/dev/null
run tests/sql/stub-live-schema.sql
run tests/sql/vault-stub.sql
run tests/sql/wellness-stub.sql
sed -e 's/create extension if not exists pg_cron;//' -e 's/create extension if not exists pg_net;//' \
	supabase-wellness.sql > /tmp/ph-wellness.sql
run /tmp/ph-wellness.sql
run /tmp/ph-wellness.sql
$PSQL -v ON_ERROR_STOP=1 -q -d $DB -f tests/sql/wellness.test.sql 2>&1 | grep -E 'PASSED|ERROR|LEAK' || exit 1
