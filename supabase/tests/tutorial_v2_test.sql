-- Tutorial v2: first roll Common, first Jeti casts Common until a catch,
-- server-checked 'hatch' and 'fish' steps, old finishers backfilled.
\set ON_ERROR_STOP 1
create or replace function pg_temp.ok(cond boolean, msg text) returns void language plpgsql as $$
begin
  if cond is not true then raise exception 'FAIL: %', msg; end if;
  raise notice 'ok - %', msg;
end $$;
do $$
declare u uuid; r jsonb; commons int := 0; i int; lv int; pz int; bad int := 0;
begin
  -- 25 new players: every first roll is Common
  for i in 1..25 loop
    u := gen_random_uuid(); insert into auth.users(id) values (u);
    perform set_config('request.jwt.claims', json_build_object('sub', u, 'role', 'authenticated')::text, true);
    perform public.game_load();
    r := public.game_action('roll', (select revision from public.player_state where user_id = u), '{}', gen_random_uuid());
    if (select f.rarity from public.player_seeds s join public.cfg_fruits f on f.id = s.fruit_id
        where s.user_id = u and s.fruit_id <> 'pisang' order by s.last_at desc limit 1) = 'common'
       or (r->'roll'->>'rarity') = 'common' then commons := commons + 1; end if;
  end loop;
  perform pg_temp.ok(commons = 25, 'tutorial: first roll is Common for 25 of 25 new players');
  perform pg_temp.ok(coalesce(current_setting('fruitmy.first_roll', true), '') = '', 'tutorial: first-roll flag cleared afterwards');
  perform pg_temp.ok((select sum(odds) from private.fruit_odds('none', 0) where rarity <> 'common') > 0, 'tutorial: normal odds untouched outside the first roll');
  -- second roll uses normal odds path (flag not set)
  update public.player_state set next_roll_at = now() - interval '1 minute' where user_id = u;
  r := public.game_action('roll', (select revision from public.player_state where user_id = u), '{}', gen_random_uuid());
  perform pg_temp.ok((select rolls from public.player_state where user_id = u) = 2, 'tutorial: second roll works');
  -- Jeti: casts are Common until the first fish is caught
  for i in 1..15 loop
    r := public.jetty('cast', jsonb_build_object('request', gen_random_uuid()));
    select difficulty, prize into lv, pz from private.jetty_player where uid = u;
    if lv <> 0 or pz > 3 then bad := bad + 1; end if;
    update private.jetty_player set token = null where uid = u;
  end loop;
  perform pg_temp.ok(bad = 0, 'tutorial: Jeti casts are Common before the first catch');
  -- tutorial steps hatch and fish are checked
  insert into public.player_tutorial (user_id, step) select u, step from public.cfg_tutorial_steps where sort < (select sort from public.cfg_tutorial_steps where step = 'hatch');
  r := public.complete_tutorial_step('hatch');
  perform pg_temp.ok(r->>'code' = 'not_done', 'tutorial: hatch refused before any pet');
  insert into public.player_pets (user_id, pet_id) values (u, 'banana-monkey');
  r := public.complete_tutorial_step('hatch');
  perform pg_temp.ok(r->>'error' is null, 'tutorial: hatch accepted after a pet');
  insert into public.player_tutorial (user_id, step) select u, step from public.cfg_tutorial_steps
   where sort > (select sort from public.cfg_tutorial_steps where step = 'hatch') and step <> 'fish' on conflict do nothing;
  r := public.complete_tutorial_step('fish');
  perform pg_temp.ok(r->>'code' = 'not_done', 'tutorial: fish refused before a catch');
  insert into private.jetty_bag (uid, item, qty, best, worth) values (u, 2, 1, 100, 1);
  r := public.complete_tutorial_step('fish');
  perform pg_temp.ok(r->>'error' is null, 'tutorial: fish accepted after a catch');
  -- after a catch, casts use the normal table again (at least one non-common in 200)
  bad := 0;
  for i in 1..200 loop
    perform public.jetty('cast', jsonb_build_object('request', gen_random_uuid()));
    select difficulty into lv from private.jetty_player where uid = u;
    if lv > 0 then bad := bad + 1; end if;
    update private.jetty_player set token = null where uid = u;
  end loop;
  perform pg_temp.ok(bad > 0, 'tutorial: normal Jeti odds after the first catch');
end $$;
select 'ALL PASSED';
