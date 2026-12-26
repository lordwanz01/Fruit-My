#!/usr/bin/env bash
# Browser end-to-end tests for Phase 2A (local playtest + online mode).
# Needs: PostgreSQL (PGHOST/PGPORT/PGUSER set), Node 18+, `npm i pg playwright`.
# Online mode runs against mock.js, a TEST-ONLY stand-in for Supabase Auth and
# PostgREST that executes the real migration's functions in PostgreSQL.
set -euo pipefail
cd "$(dirname "$0")"
OUT=${1:-.}; DB=${TEST_DB:-fruitmy_phase2a_e2e}
# Each test gets its own database (a copy of one migrated template), mock server and
# port, so they run side by side: JOBS at a time (default 3). Longest tests first.
# Logs: $OUT/<test>.log, printed in order at the end. Fails if any test script fails.
JOBS=${JOBS:-3}
TESTS=(${TESTS:-cavefilm sweep online finders tutorial grants local view layout multisell gardenplus session extras qol style news mood boss cave caverev cavefilm2 cavefilm3 tutorialweak stall tiles guides shop sea kelong rod})
mkdir -p "$OUT"; OUT=$(cd "$OUT" && pwd)
psql -q -d postgres -c "drop database if exists $DB" 2>/dev/null; psql -q -d postgres -c "create database $DB"
psql -q -d "$DB" -v ON_ERROR_STOP=1 -f ../supabase_stub.sql
for m in ../../migrations/*.sql; do psql -q -d "$DB" -v ON_ERROR_STOP=1 -f "$m"; done
one() {
  local t=$1 port=$2 db="${DB}_$1" rc=0 t0=$SECONDS
  export TEST_DB=$db PORT=$port
  node mock.js > "$OUT/$t.mock.log" 2>&1 & local mock=$!
  for _ in $(seq 50); do curl -sf -o /dev/null "http://127.0.0.1:$port/play/" && break; sleep 0.2; done
  node "$t.test.js" "$OUT" > "$OUT/$t.log" 2>&1 || rc=$?
  kill $mock 2>/dev/null || true
  echo "exit $rc ($((SECONDS - t0)) s)" >> "$OUT/$t.log"
  return $rc
}
port=${PORT0:-8100}; fail=0  # PORT0: another base, to run two calls side by side
for t in "${TESTS[@]}"; do
  psql -q -d postgres -c "drop database if exists ${DB}_$t" 2>/dev/null
  psql -q -d postgres -c "create database ${DB}_$t template $DB"
done
for t in "${TESTS[@]}"; do
  while [ "$(jobs -rp | wc -l)" -ge "$JOBS" ]; do wait -n || fail=1; done
  port=$((port + 1)); one "$t" "$port" &
done
while [ -n "$(jobs -rp)" ]; do wait -n || fail=1; done
for t in "${TESTS[@]}"; do echo "==== $t"; cat "$OUT/$t.log"; psql -q -d postgres -c "drop database if exists ${DB}_$t"; 
  if ! grep -q '^exit 0' "$OUT/$t.log" || grep -qE '^TEST (ERROR|CRASH)' "$OUT/$t.log"; then echo "FAILED: $t"; fail=1; fi; done
exit $fail
