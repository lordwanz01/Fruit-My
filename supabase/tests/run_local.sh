#!/usr/bin/env bash
# Runs the Phase 2A/2B migrations + tests on a throwaway local PostgreSQL database.
# Usage: PGHOST=... PGPORT=... PGUSER=postgres supabase/tests/run_local.sh
set -euo pipefail
cd "$(dirname "$0")/.."
DB=${TEST_DB:-fruitmy_phase2a_test}
psql -q -d postgres -c "drop database if exists $DB" 2>/dev/null; psql -q -d postgres -c "create database $DB"
psql -q -d "$DB" -v ON_ERROR_STOP=1 -f tests/supabase_stub.sql
for m in migrations/*.sql; do psql -q -d "$DB" -v ON_ERROR_STOP=1 -f "$m"; done
for t in tests/phase2a_test.sql tests/phase2b_test.sql tests/phase3_test.sql tests/jetty_test.sql tests/ranking_test.sql tests/admin_test.sql tests/errors_test.sql tests/backup_test.sql; do
  psql -q -t -A -d "$DB" -v ON_ERROR_STOP=1 -f "$t" 2>&1 | grep -E 'ok -|FAIL|ERROR|ALL PASSED' | sed 's/^.*NOTICE:  //'
done
