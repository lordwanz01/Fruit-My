-- Name colours and profile frames: bought with coins, owned once, worn, seen by others.
\set ON_ERROR_STOP 1
create or replace function pg_temp.ok(cond boolean, msg text) returns void language plpgsql as $$
begin
  if cond is not true then raise exception 'FAIL: %', msg; end if;
  raise notice 'ok - %', msg;
end $$;
do $$
declare u uuid := gen_random_uuid(); v uuid := gen_random_uuid(); r jsonb; rev bigint; pid bigint;
begin
  insert into auth.users(id) values (u), (v);
  perform set_config('request.jwt.claims', json_build_object('sub', u, 'role', 'authenticated')::text, true);
  perform public.game_load();
  update public.player_state set coins = 300000 where user_id = u;
  rev := (select revision from public.player_state where user_id = u);
  r := public.game_action('cosmeticBuy', rev, '{"id":"n_emas"}', gen_random_uuid());
  perform pg_temp.ok(r->>'error' = 'Coin tidak mencukupi.', 'cosmetics: cannot buy without enough coins');
  rev := (select revision from public.player_state where user_id = u);
  r := public.game_action('cosmeticBuy', rev, '{"id":"n_laut"}', gen_random_uuid());
  perform pg_temp.ok(r->>'error' is null and (select coins from public.player_state where user_id = u) = 50000
    and (select name_color from public.player_profiles where user_id = u) = 'n_laut', 'cosmetics: bought, paid and worn at once');
  perform pg_temp.ok(exists (select 1 from public.coin_transactions where user_id = u and reason = 'cosmetic' and delta = -250000), 'cosmetics: coin history row');
  rev := (select revision from public.player_state where user_id = u);
  r := public.game_action('cosmeticBuy', rev, '{"id":"n_laut"}', gen_random_uuid());
  perform pg_temp.ok(r->>'error' = 'Anda sudah memiliki item ini.', 'cosmetics: cannot buy twice');
  rev := (select revision from public.player_state where user_id = u);
  r := public.game_action('cosmeticEquip', rev, '{"kind":"frame","id":"f_emas"}', gen_random_uuid());
  perform pg_temp.ok(r->>'error' = 'Anda belum memiliki item ini.', 'cosmetics: cannot wear what is not owned');
  rev := (select revision from public.player_state where user_id = u);
  r := public.game_action('cosmeticEquip', rev, '{"kind":"frame","id":"n_laut"}', gen_random_uuid());
  perform pg_temp.ok(r->>'error' is not null, 'cosmetics: a name colour cannot be worn as a frame');
  update public.player_state set coins = coins + 100000 where user_id = u;
  rev := (select revision from public.player_state where user_id = u);
  r := public.game_action('cosmeticBuy', rev, '{"id":"f_kayu"}', gen_random_uuid());
  perform pg_temp.ok((select frame from public.player_profiles where user_id = u) = 'f_kayu', 'cosmetics: frame bought and worn');
  perform pg_temp.ok((r->'state'->'garden'->'cosmetics'->'owned') ? 'f_kayu' or (select private.cosmetics_json(u)->'owned') ? 'f_kayu', 'cosmetics: own list in the garden state');
  rev := (select revision from public.player_state where user_id = u);
  r := public.game_action('cosmeticEquip', rev, '{"kind":"name","id":null}', gen_random_uuid());
  perform pg_temp.ok((select name_color from public.player_profiles where user_id = u) is null, 'cosmetics: name colour taken off');
  rev := (select revision from public.player_state where user_id = u);
  r := public.game_action('cosmeticEquip', rev, '{"kind":"name","id":"n_laut"}', gen_random_uuid());
  -- another player sees it
  pid := (select public_id from public.player_profiles where user_id = u);
  perform set_config('request.jwt.claims', json_build_object('sub', v, 'role', 'authenticated')::text, true);
  perform public.game_load();
  r := private.card(u, v);
  perform pg_temp.ok(r->>'nameColor' = 'n_laut' and r->>'frame' = 'f_kayu', 'cosmetics: other players see the name colour and frame');
  perform pg_temp.ok(not has_table_privilege('authenticated', 'private.player_cosmetics', 'insert')
    and not has_column_privilege('authenticated', 'public.player_profiles', 'name_color', 'update'), 'cosmetics: players cannot write ownership directly');
end $$;
