-- ============================================================================
-- FRUIT MY · Selling pets (owner request 2026-12-21)
--
-- A pet that is not equipped can be sold for coins. Prices per rarity live in
-- cfg_game 'pet_sell_coins' so they can be changed without a code change. They are
-- kept well below the egg price on average (expected value about 4.3 coins for a
-- 10-coin egg), so hatching and selling can never print coins. Shiny pets sell for
-- the same price (shiny is cosmetic only).
--
-- game_action('sell', {pet: <index>, petId: <pet type>}) sells one pet. The request id,
-- revision check, rate limit and row lock of game_action apply as for every action.
-- private.play is wrapped: the old body becomes private.play_core.
-- ============================================================================
insert into public.cfg_game values
  ('pet_sell_coins', '{"common":2,"uncommon":3,"rare":5,"epic":10,"legendary":30,"mythic":100,"secret":500}',
   'Coins for selling one pet of each rarity. Keep the average below the egg price.')
on conflict (key) do update set value = excluded.value, note = excluded.note;

do $$ begin
  if to_regprocedure('private.play_core(uuid, text, jsonb)') is null then
    alter function private.play(uuid, text, jsonb) rename to play_core;
  end if;
end $$;

create or replace function private.play(p_uid uuid, p_type text, a jsonb) returns jsonb
language plpgsql volatile set search_path = '' as $$
declare
  v_pet bigint; v_type text; v_rarity text; v_shiny boolean; v_price bigint;
  fail constant text := 'Action unavailable. Refresh your garden.';
begin
  if p_type <> 'sell' or not (a ? 'pet') then
    return private.play_core(p_uid, p_type, a);
  end if;
  -- ............................................................ sell one pet (not the equipped one)
  if jsonb_typeof(a->'pet') <> 'number' or (a->>'pet') !~ '^[0-9]{1,4}$' or jsonb_typeof(a->'petId') <> 'string' then
    raise exception using errcode = 'P0001', message = fail;
  end if;
  select p.id, p.pet_id, p.shiny into v_pet, v_type, v_shiny from public.player_pets p
   where p.user_id = p_uid order by p.id offset (a->>'pet')::int limit 1;
  if v_pet is null or v_type <> a->>'petId' then
    raise exception using errcode = 'P0001', message = fail;
  end if;
  if exists (select 1 from public.player_state s where s.user_id = p_uid and s.equipped_pet = v_pet) then
    raise exception using errcode = 'P0001', message = 'Equip another pet before selling this one.';
  end if;
  select c.rarity into v_rarity from public.cfg_pets c where c.id = v_type;
  v_price := (private.cfg('pet_sell_coins') ->> v_rarity)::bigint;
  if v_price is null or v_price <= 0 then
    raise exception using errcode = 'P0001', message = 'This pet cannot be sold.';
  end if;
  delete from public.player_pets where id = v_pet and user_id = p_uid;
  perform private.add_coins(p_uid, v_price, 'pet_sale',
    jsonb_build_object('pet', v_type, 'rarity', v_rarity, 'shiny', v_shiny));
  return jsonb_build_object('gain', v_price, 'sold', v_type);
end $$;

revoke all on function private.play(uuid, text, jsonb) from public;
revoke all on function private.play_core(uuid, text, jsonb) from public;
do $$ begin
  execute 'revoke all on function private.play(uuid, text, jsonb) from anon, authenticated';
  execute 'revoke all on function private.play_core(uuid, text, jsonb) from anon, authenticated';
exception when undefined_object then null; end $$;
