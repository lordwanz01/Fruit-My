#!/usr/bin/env bash
# Simultaneous-request tests. Run after run_local.sh (uses the same database).
set -euo pipefail
DB=${TEST_DB:-fruitmy_phase2a_test}
U=00000000-0000-0000-0000-0000000000d1
claims="select set_config('request.jwt.claims','{\"sub\":\"$U\",\"role\":\"authenticated\",\"is_anonymous\":true}',false); set role authenticated;"
psql -q -d "$DB" -c "insert into auth.users (id, is_anonymous) values ('$U', true)"

# 1) Two brand-new sessions create the account at the same moment.
for i in 1 2 3 4; do psql -q -t -A -d "$DB" -c "$claims select public.game_load()->>'revision';" >/dev/null & done; wait
n=$(psql -t -A -d "$DB" -c "select (select count(*) from public.player_profiles where user_id='$U')||'/'||(select count(*) from public.player_plots where user_id='$U')||'/'||(select sum(count) from public.player_seeds where user_id='$U')")
[ "$n" = "1/9/1" ] && echo "ok - 4 simultaneous first loads create exactly one account (1 profile, 9 plots, 1 seed)" || { echo "FAIL concurrent create: $n"; exit 1; }

# 2) Two devices send an action with the same revision at the same time.
out1=$(mktemp); out2=$(mktemp)
psql -q -t -A -d "$DB" -c "$claims begin; select public.game_action('color',0,'{\"part\":\"hair\",\"value\":\"#111111\"}',gen_random_uuid())->>'code'; select pg_sleep(1); commit;" >"$out1" &
sleep 0.3
psql -q -t -A -d "$DB" -c "$claims select coalesce(public.game_action('color',0,'{\"part\":\"hair\",\"value\":\"#222222\"}',gen_random_uuid())->>'code','applied');" >"$out2" &
wait
r=$(psql -t -A -d "$DB" -c "select revision||' '||(character->'colors'->>'hair') from public.player_state join public.player_profiles using (user_id) where user_id='$U'")
grep -q conflict "$out2" && [ "$r" = "1 #111111" ] && echo "ok - simultaneous actions on one revision: first applies, second waits and gets a conflict" || { echo "FAIL concurrent action: $(cat $out1 $out2) $r"; exit 1; }

# 3) The same request sent twice in parallel (double tap / network retry) applies once.
RID=$(cat /proc/sys/kernel/random/uuid)
for i in 1 2 3; do psql -q -t -A -d "$DB" -c "$claims select public.game_action('color',1,'{\"part\":\"eyes\",\"value\":\"#333333\"}','$RID')->>'revision';" >/dev/null & done; wait
r=$(psql -t -A -d "$DB" -c "select revision from public.player_state where user_id='$U'")
[ "$r" = "2" ] && echo "ok - the same request id sent 3 times at once is applied once" || { echo "FAIL duplicate: revision $r"; exit 1; }
# 4) Two devices sell the same 10 seeds at the same moment: paid once, never negative.
psql -q -d "$DB" -c "update public.player_seeds set count = 10 where user_id='$U' and fruit_id='pisang' and mutation='normal'"
REV=$(psql -t -A -d "$DB" -c "select revision from public.player_state where user_id='$U'")
for i in 1 2; do psql -q -t -A -d "$DB" -c "$claims select coalesce(public.game_action('sell',$REV,'{\"key\":\"pisang|normal\",\"qty\":10}',gen_random_uuid())->>'code','sold');" >/dev/null & done; wait
r=$(psql -t -A -d "$DB" -c "select coins||'/'||(select count from public.player_seeds where user_id='$U' and fruit_id='pisang' and mutation='normal')||'/'||(select count(*) from public.coin_transactions where user_id='$U') from public.player_state where user_id='$U'")
[ "$r" = "1/0/1" ] && echo "ok - the same seeds sold from two devices at once: paid once (1 coin, 0 seeds, 1 ledger row)" || { echo "FAIL double sell: $r"; exit 1; }
# 5) Phase 3: the same chat message sent from two devices at once is posted once.
G1=00000000-0000-0000-0000-0000000000d2; G2=00000000-0000-0000-0000-0000000000d3
gclaims() { echo "select set_config('request.jwt.claims','{\"sub\":\"$1\",\"role\":\"authenticated\",\"is_anonymous\":false}',false); set role authenticated;"; }
psql -q -d "$DB" -c "insert into auth.users (id, is_anonymous) values ('$G1', false), ('$G2', false)"
for u in $G1 $G2; do psql -q -t -A -d "$DB" -c "$(gclaims $u) select public.game_load()->>'revision';" >/dev/null; done
for i in 1 2 3; do psql -q -t -A -d "$DB" -c "$(gclaims $G1) select public.chat_send('serentak');" >/dev/null & done; wait
r=$(psql -t -A -d "$DB" -c "select count(*) from public.chat_messages where user_id='$G1'")
[ "$r" = "1" ] && echo "ok - one chat message sent from 3 devices at once is posted once" || { echo "FAIL chat race: $r"; exit 1; }

# 6) Two players send each other a friend request at the same moment: one friendship.
P1=$(psql -t -A -d "$DB" -c "select public_id from public.player_profiles where user_id='$G1'")
P2=$(psql -t -A -d "$DB" -c "select public_id from public.player_profiles where user_id='$G2'")
psql -q -t -A -d "$DB" -c "$(gclaims $G1) select public.friend_action('request',$P2);" >/dev/null &
psql -q -t -A -d "$DB" -c "$(gclaims $G2) select public.friend_action('request',$P1);" >/dev/null &
wait
r=$(psql -t -A -d "$DB" -c "select count(*)||'/'||max(status) from public.friendships where '$G1' in (user_lo,user_hi)")
[ "$r" = "1/accepted" ] && echo "ok - two players asking each other at once become friends once" || { echo "FAIL friend race: $r"; exit 1; }
# 7) Jeti Rimba: the same fish bag sold from two devices at once is paid once.
psql -q -d "$DB" -c "insert into private.jetty_player (uid, version) values ('$G1', 3); insert into private.jetty_bag values ('$G1', 3, 2, 25, 16)"
C0=$(psql -t -A -d "$DB" -c "select coins from public.player_state where user_id='$G1'")
for i in 1 2 3; do psql -q -t -A -d "$DB" -c "$(gclaims $G1) select public.jetty('sell', jsonb_build_object('request', gen_random_uuid(), 'version', 3));" >/dev/null & done; wait
r=$(psql -t -A -d "$DB" -c "select (coins-$C0)||'/'||(select count(*) from public.coin_transactions where user_id='$G1' and reason='jetty_sale')||'/'||(select qty from private.jetty_bag where uid='$G1' and item=3) from public.player_state where user_id='$G1'")
[ "$r" = "16/1/0" ] && echo "ok - Jeti fish sold from 3 devices at once: paid once (16 coins, 1 ledger row)" || { echo "FAIL jetty double sell: $r"; exit 1; }
# 8) Jeti daily mission reward claimed from three devices at once: paid once.
psql -q -d "$DB" -c "update private.jetty_player set day=(now() at time zone 'Asia/Kuala_Lumpur')::date, caught_today=12 where uid='$G1'"
C0=$(psql -t -A -d "$DB" -c "select coins from public.player_state where user_id='$G1'")
for i in 1 2 3; do psql -q -t -A -d "$DB" -c "$(gclaims $G1) select public.jetty('claim', jsonb_build_object('request', gen_random_uuid(), 'mission', 'catch'));" >/dev/null & done; wait
r=$(psql -t -A -d "$DB" -c "select (coins-$C0)||'/'||(select count(*) from public.coin_transactions where user_id='$G1' and reason='jetty_mission') from public.player_state where user_id='$G1'")
[ "$r" = "20/1" ] && echo "ok - Jeti mission reward claimed from 3 devices at once: paid once (20 coins)" || { echo "FAIL jetty double claim: $r"; exit 1; }
# 9) Daily login reward claimed from three devices at once: paid once.
C0=$(psql -t -A -d "$DB" -c "select coins from public.player_state where user_id='$G2'")
for i in 1 2 3; do psql -q -t -A -d "$DB" -c "$(gclaims $G2) select public.daily_reward(true, gen_random_uuid());" >/dev/null & done; wait
r=$(psql -t -A -d "$DB" -c "select (coins-$C0)||'/'||(select count(*) from public.coin_transactions where user_id='$G2' and reason='daily_login') from public.player_state where user_id='$G2'")
[ "$r" = "50/1" ] && echo "ok - login reward claimed from 3 devices at once: paid once (50 coins)" || { echo "FAIL daily double claim: $r"; exit 1; }
echo "CONCURRENCY PASSED"
