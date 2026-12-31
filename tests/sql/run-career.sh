#!/usr/bin/env bash
# Throwaway Postgres shaped like the live Supabase project (stub auth schema), then
# supabase-career.sql twice (to prove it re-runs) and its tests.
# Needs a local Postgres reachable with psql (PSQL env var overrides).
set -euo pipefail
cd "$(dirname "$0")/../.."
PSQL=${PSQL:-psql}
DB=ph_career_test
$PSQL -q -d postgres -c "drop database if exists $DB" -c "create database $DB"
run() { $PSQL -v ON_ERROR_STOP=1 -q -d $DB -f "$1" >/dev/null 2>&1 || { echo "FAILED: $1"; $PSQL -v ON_ERROR_STOP=1 -q -d $DB -f "$1"; exit 1; }; }
$PSQL -q -d postgres -c "do \$\$ begin create role anon nologin; exception when duplicate_object then null; end \$\$" \
	-c "do \$\$ begin create role authenticated nologin; exception when duplicate_object then null; end \$\$" >/dev/null
run tests/sql/stub-live-schema.sql
sed 's/create extension if not exists pgcrypto;//' supabase-career.sql > /tmp/ph-career.sql
run /tmp/ph-career.sql
run /tmp/ph-career.sql
$PSQL -v ON_ERROR_STOP=1 -q -d $DB -f tests/sql/career.test.sql 2>&1 | grep -E 'PASSED|ERROR|LEAK' || exit 1
