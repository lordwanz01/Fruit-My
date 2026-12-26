-- Rod upgrades, the shared fight and hatching many eggs. Throwaway DB only.
begin;
create or replace function pg_temp.ok(c boolean, m text) returns void language plpgsql as $$ begin if c is not true then raise exception 'FAIL: %', m; end if; raise notice 'ok - %', m; end $$;
create or replace function pg_temp.act(t text, a jsonb) returns jsonb language plpgsql as $$ begin
  return public.game_action(t, (select revision from public.player_state where user_id = auth.uid()), a, gen_random_uuid()); end $$;
do $$
declare u uuid := gen_random_uuid(); r jsonb; r2 jsonb; c0 bigint; q uuid := gen_random_uuid(); j jsonb; n int; bad int; rev bigint; t0 timestamptz;
begin
  insert into auth.users(id) values (u);
  perform set_config('request.jwt.claims', json_build_object('sub', u, 'role', 'authenticated')::text, true);
  perform public.game_load(); perform private.shop_open();
  -- the first egg is free: only one at a time
  r := pg_temp.act('hatchMany', '{"egg":"nature","n":5}');
  perform pg_temp.ok(r ? 'error' and not exists (select 1 from public.player_pets where user_id = u), 'hatch many: not while the first egg is free');
  update public.player_state set coins = 200000 where user_id = u;
  perform pg_temp.act('hatch', '{"egg":"nature"}');
  r := pg_temp.act('hatchMany', '{"egg":"nature","n":5}');
  perform pg_temp.ok(r->>'error' = 'Hatch cooling down', 'hatch many: waits for the cooldown');
  update public.player_state set next_hatch_at = now() where user_id = u;
  perform pg_temp.ok(pg_temp.act('hatchMany', '{"egg":"nature","n":7}') ? 'error' and pg_temp.act('hatchMany', '{"egg":"jetty","n":5}') ? 'error'
    and pg_temp.act('hatchMany', '{"egg":"nature"}') ? 'error', 'hatch many: only 5 or 10, only shop eggs');
  c0 := (select coins from public.player_state where user_id = u); rev := (select revision from public.player_state where user_id = u);
  r := public.game_action('hatchMany', rev, '{"egg":"celestial","n":10}', q); r2 := public.game_action('hatchMany', rev, '{"egg":"celestial","n":10}', q);
  perform pg_temp.ok((r->>'hatchedMany')::int = 10 and (r2->>'duplicate')::boolean and (select coins from public.player_state where user_id = u) = c0 - 50000
    and (select count(*) from public.player_pets where user_id = u) = 11, 'hatch many: 10 eggs cost 10 prices, a resent request pays once');
  perform pg_temp.ok((select count(*) from public.player_pets p join public.cfg_pets c on c.id = p.pet_id where p.user_id = u and c.egg = 'celestial' and p.sell_era is distinct from 1) = 10
    and (select count(*) from public.coin_transactions where user_id = u and reason = 'hatch_egg') = 11, 'hatch many: every pet and payment recorded like a single egg');
  perform pg_temp.ok((select (counts->>'hatch')::int from private.garden_mission where uid = u) = 11, 'hatch many: missions count every egg');
  perform pg_temp.ok((select next_hatch_at from public.player_state where user_id = u) > now(), 'hatch many: starts the cooldown');
  update public.player_state set next_hatch_at = now(), coins = 49999 where user_id = u;
  perform pg_temp.ok(pg_temp.act('hatchMany', '{"egg":"nature","n":10}')->>'error' = 'Not enough coins' and (select coins from public.player_state where user_id = u) = 49999, 'hatch many: all or nothing');
  insert into public.player_pets(user_id, pet_id) select u, 'banana-monkey' from generate_series(1, 984);
  update public.player_state set coins = 100000 where user_id = u;
  perform pg_temp.ok(pg_temp.act('hatchMany', '{"egg":"nature","n":5}')->>'error' = 'Nursery full' and (select count(*) from public.player_pets where user_id = u) = 995, 'hatch many: the nursery limit holds');
  -- more than 200 pets, sold in parts from the last one, as the game does
  for n in select g from generate_series(994, 395, -200) g loop
    select jsonb_agg(jsonb_build_object('pet', i, 'petId', 'banana-monkey')) into j from generate_series(n - 199, n) i;
    r := pg_temp.act('sellMany', jsonb_build_object('pets', j));
    if r ? 'error' then raise exception 'FAIL: sell part %: %', n, r->>'error'; end if;
  end loop;
  perform pg_temp.ok((select count(*) from public.player_pets where user_id = u) = 395, 'pets: 600 sold in three parts');
  -- the rod
  update public.player_state set coins = 200000 where user_id = u;
  r := public.jetty('cast', jsonb_build_object('request', gen_random_uuid()));
  perform pg_temp.ok((r->>'gear')::int = 0, 'rod: a page from before the change keeps the old rules');
  update private.jetty_player set token = null where uid = u;
  r := public.jetty('cast', jsonb_build_object('request', gen_random_uuid(), 'v', 2));
  perform pg_temp.ok((r->>'gear')::int = 1, 'rod: the plain rod');
  r := pg_temp.act('shopUpgrade', '{"key":"joran","level":1}');
  perform pg_temp.ok(not r ? 'error' and (select coins from public.player_state where user_id = u) = 196000, 'rod: level 1 costs 4,000');
  r := public.jetty('cast', jsonb_build_object('request', gen_random_uuid(), 'v', 2));
  perform pg_temp.ok((r->>'gear')::int = 1 and (r->>'resumed')::boolean, 'rod: a line already in the water keeps its rod');
  update private.jetty_player set token = null where uid = u;
  r := public.jetty('cast', jsonb_build_object('request', gen_random_uuid(), 'v', 2, 'gear', 4));
  perform pg_temp.ok((r->>'gear')::int = 2, 'rod: the server knows the rod, not the page');
  perform pg_temp.act('shopUpgrade', '{"key":"joran","level":2}'); perform pg_temp.act('shopUpgrade', '{"key":"joran","level":3}');
  r := pg_temp.act('shopUpgrade', '{"key":"joran","level":4}');
  perform pg_temp.ok(r ? 'error' and (select coins from public.player_state where user_id = u) = 56000, 'rod: three levels, 144,000 in all');
  r := public.jetty('load', jsonb_build_object('request', gen_random_uuid()));
  perform pg_temp.ok((r->>'rod')::int = 3 and (r->'daily'->>'comboLeft')::int = 2000, 'rod: the jetty shows the rod and what is left of the combo bonus');
  t0 := clock_timestamp(); perform private.fight_play(6, gen_random_uuid(), repeat('10', 300), 4) from generate_series(1, 20);
  perform pg_temp.ok(clock_timestamp() - t0 < interval '1 second', 'rod: 20 long fights are judged in under a second');
end $$;
rollback;
