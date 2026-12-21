#!/usr/bin/env bash
# Runs the Phase 2A migration + tests on a throwaway local PostgreSQL database.
# Usage: PGHOST=... PGPORT=... PGUSER=postgres supabase/tests/run_local.sh
set -euo pipefail
cd "$(dirname "$0")/.."
DB=${TEST_DB:-fruitmy_phase2a_test}
psql -q -d postgres -c "drop database if exists $DB" 2>/dev/null; psql -q -d postgres -c "create database $DB"
psql -q -d "$DB" -v ON_ERROR_STOP=1 -f tests/supabase_stub.sql
for m in migrations/*.sql; do psql -q -d "$DB" -v ON_ERROR_STOP=1 -f "$m"; done
psql -q -t -A -d "$DB" -v ON_ERROR_STOP=1 -f tests/phase2a_test.sql 2>&1 | grep -E 'ok -|FAIL|ERROR|ALL PASSED' | sed 's/^.*NOTICE:  //'
