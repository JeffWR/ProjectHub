#!/usr/bin/env bash
# Throwaway Postgres shaped like the live Supabase project (stub auth schema), then
# supabase-hq.sql + supabase-hq-company.sql (twice, to prove it re-runs) and the
# company tests. Needs a local Postgres reachable with psql (PSQL env var overrides).
set -euo pipefail
cd "$(dirname "$0")/../.."
PSQL=${PSQL:-psql}
DB=ph_company_test
$PSQL -q -d postgres -c "drop database if exists $DB" -c "create database $DB"
run() { $PSQL -v ON_ERROR_STOP=1 -q -d $DB -f "$1" >/dev/null 2>&1 || { echo "FAILED: $1"; $PSQL -v ON_ERROR_STOP=1 -q -d $DB -f "$1"; exit 1; }; }
$PSQL -q -d postgres -c "do \$\$ begin create role anon nologin; exception when duplicate_object then null; end \$\$" \
	-c "do \$\$ begin create role authenticated nologin; exception when duplicate_object then null; end \$\$" >/dev/null
run tests/sql/stub-live-schema.sql
sed 's/create extension if not exists pgcrypto;//' supabase-hq.sql > /tmp/ph-hq.sql && run /tmp/ph-hq.sql
run tests/sql/seed.sql
run supabase-hq-company.sql
run supabase-hq-company.sql
$PSQL -v ON_ERROR_STOP=1 -q -d $DB -f tests/sql/company.test.sql | grep -E 'PASSED|ERROR' || exit 1
run supabase-hq-company-2.sql
run supabase-hq-company-2.sql
$PSQL -v ON_ERROR_STOP=1 -q -d $DB -f tests/sql/company2.test.sql | grep -E 'PASSED|ERROR' || exit 1
