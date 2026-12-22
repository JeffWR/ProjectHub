#!/usr/bin/env bash
# Throwaway Postgres shaped like the live Supabase project, then supabase-hq.sql,
# supabase-today.sql (hq_events with one row) and supabase-calendar.sql (twice, to prove
# it re-runs), then tests/sql/calendar.test.sql. Needs psql (PSQL env var overrides).
set -euo pipefail
cd "$(dirname "$0")/../.."
PSQL=${PSQL:-psql}
DB=ph_calendar_test
$PSQL -q -d postgres -c "drop database if exists $DB" -c "create database $DB"
run() { $PSQL -v ON_ERROR_STOP=1 -q -d $DB -f "$1" >/dev/null 2>&1 || { echo "FAILED: $1"; $PSQL -v ON_ERROR_STOP=1 -q -d $DB -f "$1"; exit 1; }; }
$PSQL -q -d postgres -c "do \$\$ begin create role anon nologin; exception when duplicate_object then null; end \$\$" \
	-c "do \$\$ begin create role authenticated nologin; exception when duplicate_object then null; end \$\$" >/dev/null
run tests/sql/stub-live-schema.sql
run tests/sql/vault-stub.sql
sed 's/create extension if not exists pgcrypto;//' supabase-hq.sql > /tmp/ph-hq.sql && run /tmp/ph-hq.sql
run tests/sql/seed.sql
run supabase-today.sql
$PSQL -v ON_ERROR_STOP=1 -q -d $DB -c "insert into hq_devices (user_id, name, token_hash) values ('11111111-1111-1111-1111-111111111111', 'My Mac', encode(extensions.digest('phd_test', 'sha256'), 'hex'))" \
	-c "insert into hq_events (user_id, title, start, \"end\", kind) values ('11111111-1111-1111-1111-111111111111', 'Old study block', '2027-01-04T18:00:00Z', '2027-01-04T19:00:00Z', 'study')" >/dev/null
sed 's/create extension if not exists pgcrypto;//' supabase-calendar.sql > /tmp/ph-cal.sql
run /tmp/ph-cal.sql
run /tmp/ph-cal.sql
$PSQL -v ON_ERROR_STOP=1 -q -d $DB -f tests/sql/calendar.test.sql | grep -E 'PASSED|ERROR' || exit 1
