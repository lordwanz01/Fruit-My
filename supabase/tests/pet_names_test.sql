-- Pet names: own pet only, length and characters, blocked words, shown in the garden state
-- and on the player card visitors see; clearing the name works.
\set ON_ERROR_STOP 1
create or replace function pg_temp.ok(cond boolean, msg text) returns void language plpgsql as $$
begin
  if cond is not true then raise exception 'FAIL: %', msg; end if;
  raise notice 'ok - %', msg;
end $$;
do $$
declare u uuid := gen_random_uuid(); v uuid := gen_random_uuid(); r jsonb; t text; eq bigint;
begin
  insert into auth.users(id) values (u), (v);
  perform set_config('request.jwt.claims', json_build_object('sub', v, 'role', 'authenticated')::text, true); perform public.game_load();
  perform set_config('request.jwt.claims', json_build_object('sub', u, 'role', 'authenticated')::text, true); perform public.game_load();
  insert into public.player_pets (user_id, pet_id) select u, id from public.cfg_pets order by id limit 2;
  select id, pet_id into eq, t from public.player_pets where user_id = u order by id limit 1;
  update public.player_state set equipped_pet = eq where user_id = u;
  r := public.pet_rename(0, t, '  Si   Comot ');
  perform pg_temp.ok(r->>'nick' = 'Si Comot' and (select nickname from public.player_pets where id = eq) = 'Si Comot', 'pet names: saved, spaces tidied');
  perform pg_temp.ok(public.game_load()->'state'->'pals'->0->>'nick' = 'Si Comot' or public.game_load()#>>'{pals,0,nick}' = 'Si Comot', 'pet names: in the garden state');
  perform pg_temp.ok(public.pet_rename(0, 'nope', 'X')->>'error' = 'Pet not found.', 'pet names: wrong pet refused');
  perform pg_temp.ok(public.pet_rename(0, t, repeat('a', 17))->>'error' like 'Use 1-16%', 'pet names: too long refused');
  perform pg_temp.ok(public.pet_rename(0, t, '<b>hi</b>')->>'error' like 'Use 1-16%', 'pet names: symbols refused');
  perform pg_temp.ok(public.pet_rename(0, t, 'B0d0h')->>'error' = 'Please choose a different name.', 'pet names: blocked words refused');
  -- a visitor sees the equipped pet's name on the card
  perform set_config('request.jwt.claims', json_build_object('sub', v, 'role', 'authenticated')::text, true);
  perform pg_temp.ok(private.card(u, v)#>>'{pet,nick}' = 'Si Comot', 'pet names: visitors see it');
  -- another player cannot rename it
  perform pg_temp.ok(public.pet_rename(0, t, 'Curi')->>'error' = 'Pet not found.'
     and (select nickname from public.player_pets where id = eq) = 'Si Comot', 'pet names: only your own pets');
  perform set_config('request.jwt.claims', json_build_object('sub', u, 'role', 'authenticated')::text, true);
  r := public.pet_rename(0, t, '');
  perform pg_temp.ok(r ? 'nick' and r->>'nick' is null and (select nickname from public.player_pets where id = eq) is null, 'pet names: cleared');
end $$;
