-- Garden extras: plant all (best income first), swap, water (once, daily limit),
-- visitor (timer, reward, daily limit), decorations (buy once, place, visit, backup).
\set ON_ERROR_STOP 1
create or replace function pg_temp.ok(cond boolean, msg text) returns void language plpgsql as $$
begin
  if cond is not true then raise exception 'FAIL: %', msg; end if;
  raise notice 'ok - %', msg;
end $$;
do $$
declare u uuid := gen_random_uuid(); v uuid := gen_random_uuid(); r jsonb; rev bigint; c0 bigint; m0 bigint; m1 bigint;
  vid bigint; s jsonb;
begin
  insert into auth.users(id) values (u), (v);
  perform set_config('request.jwt.claims', json_build_object('sub', u, 'role', 'authenticated')::text, true);
  update public.cfg_game set value = 'true' where key = 'decor_shop_open';  -- the shop is closed in production; tested open here
  perform public.game_load();
  delete from public.player_seeds where user_id = u;
  insert into public.player_seeds (user_id, fruit_id, mutation, count, locked) values
    (u, 'pisang', 'normal', 5, false), (u, 'pisang', 'gold', 1, false), (u, 'durian', 'normal', 3, true);

  -- plant all: 4 open plots, best (gold) first, locked durian never used
  rev := (select revision from public.player_state where user_id = u);
  r := public.game_action('plantAll', rev, '{}', gen_random_uuid());
  perform pg_temp.ok((r->>'planted')::int = 4, 'plantAll: fills the 4 open plots');
  perform pg_temp.ok((select mutation from public.player_plots where user_id = u and plot = 1) = 'gold',
    'plantAll: highest income seed goes first');
  perform pg_temp.ok((select count from public.player_seeds where user_id = u and fruit_id = 'durian') = 3,
    'plantAll: locked seeds are never planted');
  perform pg_temp.ok((select count from public.player_seeds where user_id = u and fruit_id = 'pisang' and mutation = 'normal') = 2,
    'plantAll: one seed used per plot');
  rev := (select revision from public.player_state where user_id = u);
  r := public.game_action('plantAll', rev, '{}', gen_random_uuid());
  perform pg_temp.ok(r->>'code' = 'rejected', 'plantAll: refused when no plot is empty');

  -- swap plot 2 (pisang normal) for the durian after unlocking it
  update public.player_seeds set locked = false where user_id = u and fruit_id = 'durian';
  rev := (select revision from public.player_state where user_id = u);
  r := public.game_action('swap', rev, jsonb_build_object('plot', 2, 'key', 'pisang|normal', 'newKey', 'durian|normal',
        'plantedAt', (select private.ms(planted_at) from public.player_plots where user_id = u and plot = 2)), gen_random_uuid());
  perform pg_temp.ok(r->>'error' is null and (select fruit_id from public.player_plots where user_id = u and plot = 2) = 'durian',
    'swap: plot 2 now grows the durian');
  perform pg_temp.ok((select count from public.player_seeds where user_id = u and fruit_id = 'pisang' and mutation = 'normal') = 3
    and (select count from public.player_seeds where user_id = u and fruit_id = 'durian') = 2, 'swap: old seed back, new seed used');
  rev := (select revision from public.player_state where user_id = u);
  r := public.game_action('swap', rev, jsonb_build_object('plot', 2, 'key', 'pisang|normal', 'newKey', 'durian|normal', 'plantedAt', 1), gen_random_uuid());
  perform pg_temp.ok(r->>'code' = 'rejected', 'swap: refused with a stale plot');

  -- water the growing durian: 10% sooner, once
  m0 := (select private.ms(mature_at) from public.player_plots where user_id = u and plot = 2);
  rev := (select revision from public.player_state where user_id = u);
  r := public.game_action('water', rev, '{"plot":2}', gen_random_uuid());
  m1 := (select private.ms(mature_at) from public.player_plots where user_id = u and plot = 2);
  perform pg_temp.ok(m0 - m1 = (select round(grow_ms * 0.10) from public.player_plots where user_id = u and plot = 2),
    'water: matures 10% of the grow time sooner');
  perform pg_temp.ok((r->'state'->'plots'->1->>'watered')::boolean and (r->'state'->'garden'->>'waterUsed')::int = 1,
    'water: state shows watered and the daily count');
  rev := (select revision from public.player_state where user_id = u);
  r := public.game_action('water', rev, '{"plot":2}', gen_random_uuid());
  perform pg_temp.ok(r->>'code' = 'rejected', 'water: once per planting');
  update public.player_state set water_used = 30, water_day = private.my_day() where user_id = u;
  update public.player_plots set watered = false where user_id = u and plot = 2;
  rev := (select revision from public.player_state where user_id = u);
  r := public.game_action('water', rev, '{"plot":2}', gen_random_uuid());
  perform pg_temp.ok(r->>'error' like 'Had siram%', 'water: daily limit');
  update public.player_plots set mature_at = now() - interval '1 minute' where user_id = u and plot = 3;
  update public.player_state set water_used = 0 where user_id = u;
  rev := (select revision from public.player_state where user_id = u);
  r := public.game_action('water', rev, '{"plot":3}', gen_random_uuid());
  perform pg_temp.ok(r->>'code' = 'rejected', 'water: a mature plant cannot be watered');
  -- a new planting can be watered again
  update public.player_plots set watered = true where user_id = u and plot = 4;
  update public.player_plots set planted_at = planted_at - interval '1 second' where user_id = u and plot = 4;
  perform pg_temp.ok(not (select watered from public.player_plots where user_id = u and plot = 4), 'water: a new planting resets watered');

  -- the visitor is switched off (0 a day); its rules still hold if it is ever switched on
  perform pg_temp.ok((select value from public.cfg_game where key = 'visitor_daily') = '0' and not exists (select 1 from public.cfg_game, jsonb_array_elements(value) e where key = 'garden_missions' and e->>'id' = 'visitor'), 'visitor: switched off, and no mission asks for it');
  update public.cfg_game set value = '40' where key = 'visitor_daily';
  -- visitor: not before its time, reward, next time 4-8 min later, daily limit
  rev := (select revision from public.player_state where user_id = u);
  r := public.game_action('visitor', rev, '{}', gen_random_uuid());
  perform pg_temp.ok(r->>'code' = 'rejected', 'visitor: refused before it arrives');
  update public.player_state set visitor_at = now() - interval '1 second' where user_id = u;
  c0 := (select coins from public.player_state where user_id = u);
  rev := (select revision from public.player_state where user_id = u);
  r := public.game_action('visitor', rev, '{}', gen_random_uuid());
  perform pg_temp.ok((r->'visitor'->>'coins')::int >= 3 or r->'visitor'->>'seed' is not null, 'visitor: gives coins or a seed');
  perform pg_temp.ok((select coins from public.player_state where user_id = u) - c0 = (r->'visitor'->>'coins')::int,
    'visitor: coins credited as shown');
  perform pg_temp.ok((select visitor_at between now() + interval '239 seconds' and now() + interval '481 seconds'
    from public.player_state where user_id = u), 'visitor: next one in 4-8 minutes');
  rev := (select revision from public.player_state where user_id = u);
  r := public.game_action('visitor', rev, '{}', gen_random_uuid());
  perform pg_temp.ok(r->>'code' = 'rejected', 'visitor: cannot be claimed twice');
  update public.player_state set visitor_at = now() - interval '1 second', visitor_used = 40 where user_id = u;
  rev := (select revision from public.player_state where user_id = u);
  r := public.game_action('visitor', rev, '{}', gen_random_uuid());
  perform pg_temp.ok(r->>'error' like 'Pelawat sudah habis%', 'visitor: daily limit');
  update public.cfg_game set value = '0' where key = 'visitor_daily';

  -- decorations
  update public.player_state set coins = 20000 where user_id = u;
  rev := (select revision from public.player_state where user_id = u);
  r := public.game_action('decorBuy', rev, '{"id":"tanglung"}', gen_random_uuid());
  perform pg_temp.ok(r->>'error' = 'Not enough coins', 'decor: needs enough coins');
  r := public.game_action('decorBuy', rev, '{"id":"wau"}', gen_random_uuid());
  perform pg_temp.ok((r->>'slot')::int = 1 and (select coins from public.player_state where user_id = u) = 5000,
    'decor: bought and placed in the first free spot');
  rev := (select revision from public.player_state where user_id = u);
  r := public.game_action('decorBuy', rev, '{"id":"wau"}', gen_random_uuid());
  perform pg_temp.ok(r->>'code' = 'rejected', 'decor: each one only once');
  r := public.game_action('decorBuy', rev, '{"id":"pasu"}', gen_random_uuid());
  rev := (select revision from public.player_state where user_id = u);
  r := public.game_action('decorPlace', rev, '{"id":"pasu","slot":1}', gen_random_uuid());
  perform pg_temp.ok((select slot from public.player_decor where user_id = u and decor_id = 'pasu') = 1
    and (select slot from public.player_decor where user_id = u and decor_id = 'wau') is null, 'decor: placing moves the old one away');
  rev := (select revision from public.player_state where user_id = u);
  r := public.game_action('decorPlace', rev, '{"id":"gerbang","slot":2}', gen_random_uuid());
  perform pg_temp.ok(r->>'code' = 'rejected', 'decor: cannot place one not owned');
  r := public.game_action('decorPlace', rev, '{"id":"pasu","slot":0}', gen_random_uuid());
  perform pg_temp.ok((select slot from public.player_decor where user_id = u and decor_id = 'pasu') is null, 'decor: slot 0 stores it');
  r := public.game_action('decorPlace', (select revision from public.player_state where user_id = u), '{"id":"wau","slot":6}', gen_random_uuid());
  s := r->'state'->'garden'->'decor';
  perform pg_temp.ok(s @> '[{"id":"wau","slot":6}]' and s @> '[{"id":"pasu","slot":null}]', 'decor: listed in the state');
  perform pg_temp.ok((private.player_snapshot(u)->'decor') @> '[{"decor_id":"wau"}]', 'decor: included in backups');

  -- clients cannot write the tables directly
  begin
    set local role authenticated;
    insert into public.player_decor (user_id, decor_id) values (u, 'gerbang');
    reset role;
    perform pg_temp.ok(false, 'decor: direct insert refused');
  exception when insufficient_privilege then
    reset role;
    perform pg_temp.ok(true, 'decor: direct insert refused');
  end;

  -- a visitor sees the decorations
  vid := (select public_id from public.player_profiles where user_id = u);
  perform set_config('request.jwt.claims', json_build_object('sub', v, 'role', 'authenticated')::text, true);
  perform public.game_load();
  r := public.garden_visit(vid);
  perform pg_temp.ok(r->'decor' @> '[{"id":"wau","slot":6}]', 'visit: shows the decorations');
end $$;
