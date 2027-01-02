#!/usr/bin/env bash
# Throwaway Postgres shaped like the live Supabase project, then supabase-shield.sql twice
# (to prove it re-runs) and its tests. Needs a local Postgres (PSQL env var overrides psql).
set -euo pipefail
cd "$(dirname "$0")/../.."
PSQL=${PSQL:-psql}
DB=${DB:-ph_shield_test}
$PSQL -q -d postgres -c "drop database if exists $DB" -c "create database $DB"
run() { $PSQL -v ON_ERROR_STOP=1 -q -d $DB -f "$1" >/dev/null 2>&1 || { echo "FAILED: $1"; $PSQL -v ON_ERROR_STOP=1 -q -d $DB -f "$1"; exit 1; }; }
apply() { sed -E 's/^create extension if not exists (pgcrypto|pg_cron|pg_net);//' "$1" > "/tmp/ph-$DB.sql"; run "/tmp/ph-$DB.sql"; }
$PSQL -q -d postgres -c "do \$\$ begin create role anon nologin; exception when duplicate_object then null; end \$\$" \
	-c "do \$\$ begin create role authenticated nologin; exception when duplicate_object then null; end \$\$" >/dev/null
run tests/sql/stub-live-schema.sql
apply supabase-hq.sql
apply supabase-multi-user.sql
run tests/sql/vault-stub.sql
run tests/sql/wellness-stub.sql
for f in supabase-today.sql supabase-training.sql supabase-career.sql supabase-year.sql supabase-study-tree.sql supabase-wellness.sql; do apply $f; done
apply supabase-shield.sql
apply supabase-shield.sql
$PSQL -v ON_ERROR_STOP=1 -q -d $DB -f tests/sql/shield.test.sql 2>&1 | grep -E 'PASSED|ERROR|LEAK' || exit 1
