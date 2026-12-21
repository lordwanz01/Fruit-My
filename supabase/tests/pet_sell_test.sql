-- Selling pets: not the equipped one, price from cfg by rarity, coins through the ledger,
-- duplicate request replays the same answer, a stale or wrong pet is refused.
\set ON_ERROR_STOP 1
create or replace function pg_temp.ok(cond boolean, msg text) returns void language plpgsql as $$
begin
  if cond is not true then raise exception 'FAIL: %', msg; end if;
  raise notice 'ok - %', msg;
end $$;
do $$
declare u uuid := gen_random_uuid(); r jsonb; req uuid := gen_random_uuid(); c0 bigint; eq bigint; types text[];
begin
  insert into auth.users(id) values (u);
  perform set_config('request.jwt.claims', json_build_object('sub', u, 'role', 'authenticated')::text, true);
  perform public.game_load();
  insert into public.player_pets (user_id, pet_id, shiny)
    select u, id, false from public.cfg_pets where rarity in ('common', 'secret') order by id limit 3;
  select array_agg(pet_id order by id) into types from public.player_pets where user_id = u;
  select id into eq from public.player_pets where user_id = u order by id limit 1;
  update public.player_state set equipped_pet = eq where user_id = u;
  c0 := (select coins from public.player_state where user_id = u);
  -- the equipped pet (index 0) cannot be sold
  r := public.game_action('sell', (select revision from public.player_state where user_id = u), jsonb_build_object('pet', 0, 'petId', types[1]), gen_random_uuid());
  perform pg_temp.ok(r->>'error' like 'Equip another%', 'pet sell: equipped pet refused');
  -- wrong pet type for that index refused
  r := public.game_action('sell', (select revision from public.player_state where user_id = u), jsonb_build_object('pet', 1, 'petId', 'nope'), gen_random_uuid());
  perform pg_temp.ok(r->>'code' = 'rejected', 'pet sell: wrong pet refused');
  -- sell index 1 at its rarity price; the same request again replays, no double pay
  r := public.game_action('sell', (select revision from public.player_state where user_id = u), jsonb_build_object('pet', 1, 'petId', types[2]), req);
  perform pg_temp.ok((r->>'gain')::bigint = (private.cfg('pet_sell_coins') ->> (select rarity from public.cfg_pets where id = types[2]))::bigint
     and (select coins from public.player_state where user_id = u) = c0 + (r->>'gain')::bigint
     and (select count(*) from public.player_pets where user_id = u) = 2, 'pet sell: paid by rarity, pet removed');
  perform public.game_action('sell', (select revision from public.player_state where user_id = u) - 1, jsonb_build_object('pet', 1, 'petId', types[2]), req);
  perform pg_temp.ok((select count(*) from public.coin_transactions where user_id = u and reason = 'pet_sale') = 1
     and (select count(*) from public.player_pets where user_id = u) = 2, 'pet sell: repeated request pays once');
  perform pg_temp.ok((select equipped_pet from public.player_state where user_id = u) = eq, 'pet sell: equipped pet kept');
  -- seeds still sell through the same action
  perform pg_temp.ok((public.game_action('sell', (select revision from public.player_state where user_id = u), '{"key":"x|normal","qty":1}', gen_random_uuid()))->>'code' = 'rejected', 'pet sell: seed sale path unchanged');
  -- selling and hatching never makes coins on average
  perform pg_temp.ok((select sum(r.pet_odds / 100 * (private.cfg('pet_sell_coins') ->> r.rarity)::numeric) from public.cfg_rarities r)
     < (select min(price) from public.cfg_eggs), 'pet sell: average price below the egg price');
  perform pg_temp.ok(not has_function_privilege('authenticated', 'private.play_core(uuid,text,jsonb)', 'execute'), 'pet sell: core function not callable by players');
end $$;
