#!/usr/bin/env bash
# Browser end-to-end tests for Phase 2A (local playtest + online mode).
# Needs: PostgreSQL (PGHOST/PGPORT/PGUSER set), Node 18+, `npm i pg playwright`.
# Online mode runs against mock.js, a TEST-ONLY stand-in for Supabase Auth and
# PostgREST that executes the real migration's functions in PostgreSQL.
set -euo pipefail
cd "$(dirname "$0")"
OUT=${1:-.}; DB=${TEST_DB:-fruitmy_phase2a_e2e}
psql -q -d postgres -c "drop database if exists $DB" 2>/dev/null; psql -q -d postgres -c "create database $DB"
psql -q -d "$DB" -v ON_ERROR_STOP=1 -f ../supabase_stub.sql
for m in ../../migrations/*.sql; do psql -q -d "$DB" -v ON_ERROR_STOP=1 -f "$m"; done
TEST_DB=$DB node mock.js > mock.log 2>&1 & MOCK=$!
trap 'kill $MOCK' EXIT
sleep 1
node local.test.js "$OUT"; echo ----; node online.test.js "$OUT"; echo ----; node tutorial.test.js "$OUT"; echo ----; node sweep.test.js "$OUT"; echo ----; node finders.test.js "$OUT"; echo ----; node grants.test.js "$OUT"; echo ----; node view.test.js "$OUT"; echo ----; node layout.test.js "$OUT"; echo ----; node multisell.test.js "$OUT"; echo ----; node gardenplus.test.js "$OUT"; echo ----; node session.test.js "$OUT"; echo ----; node extras.test.js "$OUT"; echo ----; node qol.test.js "$OUT"; echo ----; node style.test.js "$OUT"
