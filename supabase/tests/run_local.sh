#!/usr/bin/env bash
# Runs the Phase 2A/2B migrations + tests on a throwaway local PostgreSQL database.
# Usage: PGHOST=... PGPORT=... PGUSER=postgres supabase/tests/run_local.sh
set -euo pipefail
cd "$(dirname "$0")/.."
DB=${TEST_DB:-fruitmy_phase2a_test}
psql -q -d postgres -c "drop database if exists $DB" 2>/dev/null; psql -q -d postgres -c "create database $DB"
psql -q -d "$DB" -v ON_ERROR_STOP=1 -f tests/supabase_stub.sql
for m in migrations/*.sql; do psql -q -d "$DB" -v ON_ERROR_STOP=1 -f "$m"; done
for t in tests/phase2a_test.sql tests/economy_v2_test.sql tests/rod_hatch_test.sql tests/fixture_v1_values.sql tests/phase2b_test.sql tests/phase3_test.sql tests/jetty_test.sql tests/ranking_test.sql tests/admin_test.sql tests/errors_test.sql tests/backup_test.sql tests/pet_sell_test.sql tests/chat_clear_test.sql tests/pet_names_test.sql tests/achievements_test.sql tests/pet_album_test.sql tests/tutorial_v2_test.sql tests/finder_ranks_test.sql tests/jeti_items_test.sql tests/tutorial_sell_feedback_test.sql tests/garden_plus_test.sql tests/single_session_test.sql tests/afk_test.sql tests/garden_missions_test.sql tests/events_test.sql tests/push_test.sql tests/player_stats_test.sql tests/coin_history_test.sql tests/cosmetics_test.sql tests/boss_test.sql tests/audit_test.sql tests/cave_test.sql tests/stall_test.sql tests/shop_test.sql tests/sea_test.sql tests/kelong_test.sql tests/easy_start_test.sql; do
  psql -q -t -A -d "$DB" -v ON_ERROR_STOP=1 -f "$t" 2>&1 | grep -E 'ok -|FAIL|ERROR|ALL PASSED' | sed 's/^.*NOTICE:  //'
done
# Jeti fights: the game's rules (catalog.js) and the server replay must agree.
if command -v node >/dev/null; then
  CASES=$(mktemp); node tests/jeti/parity_cases.mjs 700 > "$CASES"
  psql -q -t -A -d "$DB" -v ON_ERROR_STOP=1 -v cases="$CASES" -f tests/jeti/parity_test.sql 2>&1 | grep -E 'ok -|FAIL|ERROR' | sed 's/^.*NOTICE:  //'
  node tests/jeti/sea_cases.mjs 600 > "$CASES"
  psql -q -t -A -d "$DB" -v ON_ERROR_STOP=1 -v cases="$CASES" -f tests/jeti/sea_parity.sql 2>&1 | grep -E 'ok -|FAIL|ERROR' | sed 's/^.*NOTICE:  //'
  node tests/jeti/kelong_cases.mjs 400 > "$CASES"
  psql -q -t -A -d "$DB" -v ON_ERROR_STOP=1 -v cases="$CASES" -f tests/jeti/kelong_parity.sql 2>&1 | grep -E 'ok -|FAIL|ERROR' | sed 's/^.*NOTICE:  //'
  rm -f "$CASES"
fi
