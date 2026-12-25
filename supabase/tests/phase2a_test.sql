-- Phase 2A database tests. Run on a DISPOSABLE database after the stub (local
-- PostgreSQL) or on the isolated dev project via `supabase test db`-style psql.
-- Every check raises an exception on failure; the script ends with ALL PASSED.
\set ON_ERROR_STOP 1
set client_min_messages = warning;
create or replace function pg_temp.ok(cond boolean, msg text) returns void language plpgsql as $$
begin
  if cond is not true then raise exception 'FAIL: %', msg; end if;
  raise notice 'ok - %', msg;
end $$;
-- Become a signed-in player (role authenticated + JWT claims), like PostgREST does.
create or replace function pg_temp.login(uid uuid, anon boolean default true) returns void language plpgsql as $$
begin
  perform set_config('request.jwt.claims',
    json_build_object('sub', uid, 'role', 'authenticated', 'is_anonymous', anon)::text, false);
end $$;
grant execute on all functions in schema pg_temp to authenticated, anon;
set client_min_messages = notice;

insert into auth.users (id, is_anonymous) values
  ('00000000-0000-0000-0000-00000000000a', true),
  ('00000000-0000-0000-0000-00000000000b', true),
  ('00000000-0000-0000-0000-00000000000c', false);

-- ------------------------------------------------------------ config parity
select pg_temp.ok((select sum(fruit_odds) from cfg_rarities) = 100, 'fruit rarity odds sum to 100%');
select pg_temp.ok((select sum(pet_odds) from cfg_rarities) = 100, 'pet rarity odds sum to 100%');
select pg_temp.ok((select sum(odds) from cfg_mutations) = 100, 'mutation odds sum to 100%');
select pg_temp.ok((select count(*) from cfg_fruits where source = 'roll') = 48, '48 fruits');
select pg_temp.ok((select string_agg(n::text, ',' order by s) from (select r.sort s, count(*) n from cfg_fruits f join cfg_rarities r using (rarity) where f.source = 'roll' group by r.sort) x) = '10,12,10,6,4,4,2', 'fruits per rarity 10/12/10/6/4/4/2');
select pg_temp.ok((select count(*) from cfg_pets where egg in ('nature', 'celestial')) = 14, '14 pets, 7 per egg');
select pg_temp.ok(not exists (select 1 from cfg_pets where ability_type = 'fruitLuck' and rarity <> 'secret'), 'Fruit Luck only on Secret pets');

-- ------------------------------------------------------------ anonymous role
set role anon;
do $$ begin
  perform public.game_load();
  raise exception 'FAIL: anon could call game_load';
exception when insufficient_privilege then raise notice 'ok - signed-out visitor cannot call game_load';
end $$;
do $$ begin
  perform count(*) from public.player_state;
  raise exception 'FAIL: anon could read player_state';
exception when insufficient_privilege then raise notice 'ok - signed-out visitor cannot read player tables';
end $$;
select pg_temp.ok((select count(*) from public.cfg_fruits where source = 'roll') = 48, 'signed-out visitor can read public config');
reset role;

-- ------------------------------------------------------------ starter account
set role authenticated;
select pg_temp.login('00000000-0000-0000-0000-00000000000a');
create temp table r as select public.game_load() j;
select pg_temp.ok((select (j->'state'->>'coins')::int from r) = 0, 'starter: 0 coins');
select pg_temp.ok((select j->'state'->'seeds' from r) @> '[{"fruit":"pisang","mutation":"normal","count":1,"locked":false}]'
   and (select jsonb_array_length(j->'state'->'seeds') from r) = 1, 'starter: exactly 1 Normal Pisang seed');
select pg_temp.ok((select count(*) from jsonb_array_elements((select j->'state'->'plots' from r)) p where (p->>'unlocked')::boolean) = 4
   and (select jsonb_array_length(j->'state'->'plots') from r) = 9, 'starter: 4 of 9 plots unlocked');
select pg_temp.ok((select jsonb_array_length(j->'state'->'pals') from r) = 0 and (select j->'state'->'equipped' from r) = 'null', 'starter: no pets');
select pg_temp.ok((select (j->'state'->'player'->>'level')::int from r) = 1, 'starter: level 1');
select pg_temp.ok((select j->'state'->'player'->>'username' from r) ~ '^Farmer[0-9]{6}$', 'starter: unique default username Farmer<id>');
select pg_temp.ok((select (j->'state'->'player'->>'guest')::boolean from r), 'anonymous session reports guest=true');
select pg_temp.ok((select (j->>'revision')::int from r) = 0, 'starter revision 0');
select public.game_load();
select pg_temp.ok((select count(*) from player_seeds) = 1 and (select count(*) from player_plots) = 9, 'second load creates nothing new');

-- ------------------------------------------------------------ direct writes are impossible
do $$ begin
  update public.player_state set coins = 999999;
  raise exception 'FAIL: player updated coins directly';
exception when insufficient_privilege then raise notice 'ok - cannot UPDATE own coins';
end $$;
do $$ begin
  insert into public.player_seeds (user_id, fruit_id, mutation, count) values (auth.uid(), 'durian-sukang', 'void', 999);
  raise exception 'FAIL: player inserted seeds';
exception when insufficient_privilege then raise notice 'ok - cannot INSERT seeds';
end $$;
do $$ begin
  update public.player_plots set unlocked = true;
  raise exception 'FAIL: player unlocked plots directly';
exception when insufficient_privilege then raise notice 'ok - cannot UPDATE plot ownership';
end $$;
do $$ begin
  insert into public.player_pets (user_id, pet_id) values (auth.uid(), 'starfruit-spirit');
  raise exception 'FAIL: player inserted pets';
exception when insufficient_privilege then raise notice 'ok - cannot INSERT pets';
end $$;
do $$ begin
  insert into public.coin_transactions (user_id, delta, balance_after, reason) values (auth.uid(), 5, 5, 'x');
  raise exception 'FAIL: player wrote ledger';
exception when insufficient_privilege then raise notice 'ok - cannot write coin history';
end $$;
do $$ begin
  delete from public.player_profiles;
  raise exception 'FAIL: player deleted profile';
exception when insufficient_privilege then raise notice 'ok - cannot DELETE profile';
end $$;
do $$ begin
  perform private.add_coins(auth.uid(), 100, 'hack');
  raise exception 'FAIL: player called private.add_coins';
exception when insufficient_privilege then raise notice 'ok - private helpers are not callable';
end $$;
do $$ begin
  perform count(*) from private.action_requests;
  raise exception 'FAIL: player read private tables';
exception when insufficient_privilege then raise notice 'ok - private tables are not readable';
end $$;

-- second player cannot see the first
select pg_temp.login('00000000-0000-0000-0000-00000000000b');
select public.game_load();
select pg_temp.ok((select count(*) from player_state) = 1 and (select count(*) from player_seeds) = 1
   and (select count(*) from player_profiles) = 1, 'RLS: a player sees only their own rows');
select pg_temp.ok((select user_id from player_state) = '00000000-0000-0000-0000-00000000000b', 'RLS: the visible row is their own');

-- ------------------------------------------------------------ actions, duplicates, conflicts
select pg_temp.login('00000000-0000-0000-0000-00000000000a');
create temp table a1 as select public.game_action('name', 0, '{"name":"Kak Nanas"}', '11111111-1111-1111-1111-111111111111') j;
select pg_temp.ok((select j->'state'->'player'->>'username' from a1) = 'Kak Nanas' and (select (j->>'revision')::int from a1) = 1, 'rename works, revision 0 -> 1');
create temp table a2 as select public.game_action('name', 0, '{"name":"Kak Nanas"}', '11111111-1111-1111-1111-111111111111') j;
select pg_temp.ok((select (j->>'duplicate')::boolean from a2) and (select (j->>'revision')::int from a2) = 1
   and (select revision from player_state) = 1, 'duplicate request id returns first answer, applies nothing');
create temp table a3 as select public.game_action('name', 0, '{"name":"Other"}', gen_random_uuid()) j;
select pg_temp.ok((select j->>'code' from a3) = 'conflict' and (select j->'state'->'player'->>'username' from a3) = 'Kak Nanas', 'stale revision -> conflict with fresh state');
select pg_temp.ok((select public.game_action('name', 1, '{"name":"a"}', gen_random_uuid())->>'code') = 'rejected', 'too-short name rejected');
select pg_temp.ok((select public.game_action('name', 1, '{"name":"<script>"}', gen_random_uuid())->>'code') = 'rejected', 'HTML in name rejected');
select pg_temp.ok((select public.game_action('name', 1, '{"name":"Admin_01"}', gen_random_uuid())->>'code') = 'rejected', 'reserved name rejected');
select pg_temp.ok((select public.game_action('name', 1, '{"name":"Farmer100009"}', gen_random_uuid())->>'code') = 'rejected', 'Farmer<digits> names reserved for defaults');
select pg_temp.ok((select revision from player_state) = 1, 'rejected actions do not change revision');
select pg_temp.login('00000000-0000-0000-0000-00000000000b');
select pg_temp.ok((select public.game_action('name', 0, '{"name":"kak nanas"}', gen_random_uuid())->>'error') = 'That name is already taken.', 'usernames are unique (case-insensitive)');

select pg_temp.login('00000000-0000-0000-0000-00000000000a');
select pg_temp.ok((select public.game_action('color', 1, '{"part":"hair","value":"#FF00AA"}', gen_random_uuid())->'state'->'character'->'colors'->>'hair') = '#ff00aa', 'hair colour saved');
select pg_temp.ok((select public.game_action('color', 2, '{"part":"wings","value":"#ff00aa"}', gen_random_uuid())->>'code') = 'rejected', 'unknown colour part rejected');
select pg_temp.ok((select public.game_action('color', 2, '{"part":"eyes","value":"red;"}', gen_random_uuid())->>'code') = 'rejected', 'bad colour value rejected');
select pg_temp.ok((select public.game_action('gender', 2, '{"value":"female"}', gen_random_uuid())->'state'->'character'->>'gender') = 'female', 'gender saved');
select pg_temp.ok((select public.game_action('gender', 3, '{"value":"robot"}', gen_random_uuid())->>'code') = 'rejected', 'bad gender rejected');
select pg_temp.ok((select public.game_action('sell', 3, '{"key":"pisang|normal","qty":5}', gen_random_uuid())->>'code') = 'rejected'
   and (select count from player_seeds where fruit_id = 'pisang') = 1, 'selling more seeds than owned is refused');
select pg_temp.ok((select public.game_action('collect', 3, '{"plot":0}', gen_random_uuid())->>'code') = 'rejected'
   and (select coins from player_state) = 0, 'collect refused, coins unchanged');
select pg_temp.ok((select public.game_action('name', 3, '{"name":"X"}', null)->>'code') = 'bad_request', 'request id is mandatory');
select pg_temp.ok((select public.game_action('drop table', 3, '{}', gen_random_uuid())->>'code') = 'rejected', 'unknown action rejected');

-- ------------------------------------------------------------ tutorial
select pg_temp.ok((select public.complete_tutorial_step('roll')->>'code') = 'order', 'tutorial: steps must be done in order');
select pg_temp.ok((select public.complete_tutorial_step('plant')->>'code') = 'not_done', 'tutorial: plant step needs a real planting');
reset role;
update public.player_state set plants_total = 1 where user_id = '00000000-0000-0000-0000-00000000000a';
update public.cfg_tutorial_steps set reward_coins = 7 where step = 'plant';  -- test-only reward
set role authenticated;
select pg_temp.ok((select (public.complete_tutorial_step('plant')->>'reward')::int) = 7, 'tutorial: step completes and pays its reward');
select pg_temp.ok((select (public.complete_tutorial_step('plant')->>'already')::boolean), 'tutorial: second claim is ignored');
select pg_temp.ok((select coins from player_state) = 7 and (select count(*) from coin_transactions) = 1
   and (select balance_after from coin_transactions) = 7, 'tutorial reward paid exactly once, with ledger row');
reset role;
update public.cfg_tutorial_steps set reward_coins = 0 where step = 'plant';
set role authenticated;

-- ------------------------------------------------------------ account linking keeps the same player
select pg_temp.login('00000000-0000-0000-0000-00000000000a', false);  -- same uid after linkIdentity(google)
create temp table l as select public.game_load() j;
select pg_temp.ok(not (select (j->'state'->'player'->>'guest')::boolean from l)
   and (select j->'state'->'player'->>'username' from l) = 'Kak Nanas'
   and (select (j->'state'->>'coins')::int from l) = 7, 'after Google link: same garden, no longer guest');

-- ------------------------------------------------------------ rate limits
select pg_temp.login('00000000-0000-0000-0000-00000000000c', false);
select public.game_load();
do $$
declare i int; n int := 0; res jsonb; rev bigint := 0; limited boolean := false;
begin
  for i in 1..45 loop
    n := n + 1;
    res := public.game_action('color', rev, jsonb_build_object('part','hair','value', '#0000' || lpad(to_hex(i), 2, '0')), gen_random_uuid());
    if res->>'code' = 'rate_limited' then limited := true; exit; end if;
    rev := (res->>'revision')::bigint;
  end loop;
  perform pg_temp.ok(limited and n = 41, 'action rate limit: 41st action in 10 s refused');
end $$;
reset role;
delete from private.rate_limits where user_id = '00000000-0000-0000-0000-00000000000c';
set role authenticated;
do $$
declare rev bigint; res jsonb;
begin
  select revision into rev from public.player_state;
  res := public.game_action('name', rev, '{"name":"Alpha1"}', gen_random_uuid());
  perform pg_temp.ok(res->'state'->'player'->>'username' = 'Alpha1', 'rename: first change is free');
  res := public.game_action('name', rev + 1, '{"name":"Alpha2"}', gen_random_uuid());
  perform pg_temp.ok(res->>'error' = 'You can change your name again in 7 day(s).', 'rename: next change only after 7 days');
end $$;
reset role;
update public.player_profiles set username_changed_at = now() - interval '8 days' where user_id = '00000000-0000-0000-0000-00000000000c';
set role authenticated;
select pg_temp.ok((select public.game_action('name', (select revision from player_state), '{"name":"Alpha2"}', gen_random_uuid())->'state'->'player'->>'username') = 'Alpha2', 'rename: allowed again after 7 days');
reset role;
update public.player_profiles set username_changed_at = null where user_id = '00000000-0000-0000-0000-00000000000c';
set role authenticated;
select pg_temp.ok((select public.game_action('name', (select revision from player_state), '{"name":"Babi Hutan"}', gen_random_uuid())->>'error') = 'That name is not allowed. Choose another.', 'blocked word rejected (Malay)');
select pg_temp.ok((select public.game_action('name', (select revision from player_state), '{"name":"F_u_c_k3r"}', gen_random_uuid())->>'error') = 'That name is not allowed. Choose another.', 'blocked word rejected through _ and digits');
reset role;
select pg_temp.ok(not private.name_is_blocked('Grape Farmer') and not private.name_is_blocked('Sosial Kebun')
   and not private.name_is_blocked('Dickson') and not private.name_is_blocked('Essex_99'), 'innocent names containing short blocked words allowed');
select pg_temp.ok(private.name_is_blocked('sial_lah') and private.name_is_blocked('B0D0H') and private.name_is_blocked('xXpukimakXx'), 'blocked words found as words, in digits, or inside names');
set role authenticated;
select pg_temp.ok((select public.game_action('name', (select revision from player_state), '{"name":"Kak Durian"}', gen_random_uuid())->'state'->'player'->>'username') = 'Kak Durian', 'normal Malay name allowed');

-- ------------------------------------------------------------ level curve: L -> L+1 needs 50 x L rolls
reset role;
select pg_temp.ok(private.level_for_rolls(0) = 1 and private.level_for_rolls(49) = 1 and private.level_for_rolls(50) = 2
   and private.level_for_rolls(149) = 2 and private.level_for_rolls(150) = 3 and private.level_for_rolls(2250) = 10
   and private.level_for_rolls(2249) = 9 and private.level_for_rolls(21750) = 30, 'level curve 0/49/50/149/150/2249/2250/21750 rolls');
select pg_temp.ok((select bool_and(private.level_for_rolls(25::bigint * l * (l - 1)) = l and private.level_for_rolls(25::bigint * l * (l - 1) - 1) = l - 1)
   from generate_series(2, 5000) l), 'level curve exact at every boundary up to level 5000');

-- ------------------------------------------------------------ approved tutorial reward + no legacy import
select pg_temp.ok((select string_agg(step || '=' || reward_coins, ',' order by sort) from public.cfg_tutorial_steps)
   = 'plant=0,grow=0,collect=0,roll=0,auto=0,inventory=0,eggs=500,hatch=0,equip=0,rename=0,fish=0', 'tutorial: 500 coins on the eggs step only (economy v2)');
select pg_temp.ok(to_regclass('public.legacy_snapshots') is null and to_regprocedure('public.submit_legacy_snapshot(jsonb)') is null, 'old browser saves cannot be submitted');
reset role;
select pg_temp.ok((select count(*) from public.player_state where coins < 0) = 0, 'no negative balances');
\echo ALL PASSED
