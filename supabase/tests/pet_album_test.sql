-- Pet album: hatching records the kind (normal and Shiny apart), selling keeps it,
-- players cannot write the album, pet achievements count the album.
\set ON_ERROR_STOP 1
create or replace function pg_temp.ok(cond boolean, msg text) returns void language plpgsql as $$
begin
  if cond is not true then raise exception 'FAIL: %', msg; end if;
  raise notice 'ok - %', msg;
end $$;
do $$
declare u uuid := gen_random_uuid(); r jsonb; types text[]; eq bigint; s jsonb;
begin
  insert into auth.users(id) values (u);
  perform set_config('request.jwt.claims', json_build_object('sub', u, 'role', 'authenticated')::text, true);
  perform public.game_load();
  perform pg_temp.ok(jsonb_array_length(public.game_load()->'state'->'petsFound') = 0, 'album: empty for a new player');
  insert into public.player_pets (user_id, pet_id, shiny)
    select u, id, false from public.cfg_pets where egg = 'nature' order by id;
  insert into public.player_pets (user_id, pet_id, shiny)
    select u, id, true from public.cfg_pets where egg = 'nature' order by id limit 1;
  insert into public.player_pets (user_id, pet_id, shiny)
    select u, id, false from public.cfg_pets where egg = 'nature' order by id limit 1;
  perform pg_temp.ok((select count(*) from public.player_pet_found where user_id = u) = 8, 'album: 7 kinds + 1 Shiny, duplicates once');
  s := public.game_load()->'state';
  perform pg_temp.ok(jsonb_array_length(s->'petsFound') = 8 and (s->'petsFound') @> '[{"shiny":true}]', 'album: in the garden state');
  -- sell a pet: album keeps it
  select array_agg(pet_id order by id) into types from public.player_pets where user_id = u;
  select id into eq from public.player_pets where user_id = u order by id limit 1;
  update public.player_state set equipped_pet = eq where user_id = u;
  r := public.game_action('sell', (select revision from public.player_state where user_id = u), jsonb_build_object('pet', 1, 'petId', types[2]), gen_random_uuid());
  perform pg_temp.ok(r ? 'gain' and not exists (select 1 from public.player_pets where user_id = u and pet_id = types[2])
     and exists (select 1 from public.player_pet_found where user_id = u and pet_id = types[2]), 'album: sold pet stays in the album');
  r := public.achievements();
  perform pg_temp.ok((r->'new') ? 'album_nature' and (r->'new') ? 'pet_shiny'
     and not (r->'new') ? 'album_celestial', 'album: Nature album achievement, not Celestial');
  perform pg_temp.ok((private.ach_stats(u)->>'pet_kinds')::int = 7, 'album: pet kinds counted from the album');
  perform pg_temp.ok(not has_table_privilege('authenticated', 'public.player_pet_found', 'insert')
     and not has_table_privilege('authenticated', 'public.player_pet_found', 'select')
     and not has_table_privilege('anon', 'public.player_pet_found', 'select'), 'album: players cannot read or write the table');
  perform pg_temp.ok(not has_function_privilege('authenticated', 'private.pet_found()', 'execute'), 'album: trigger function not callable');
end $$;
select 'ALL PASSED';
