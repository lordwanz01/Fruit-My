-- Player statistics and time played; the decoration shop is closed.
\set ON_ERROR_STOP 1
create or replace function pg_temp.ok(cond boolean, msg text) returns void language plpgsql as $$
begin
  if cond is not true then raise exception 'FAIL: %', msg; end if;
  raise notice 'ok - %', msg;
end $$;
do $$
declare u uuid := gen_random_uuid(); r jsonb; rev bigint;
begin
  insert into auth.users(id) values (u);
  perform set_config('request.jwt.claims', json_build_object('sub', u, 'role', 'authenticated')::text, true);
  perform public.game_load();
  perform public.heartbeat();
  update public.player_state set last_beat_at = now() - interval '60 seconds' where user_id = u;
  perform public.heartbeat();
  perform pg_temp.ok((select play_seconds between 59 and 61 from public.player_state where user_id = u), 'stats: a heartbeat a minute later adds a minute');
  update public.player_state set last_beat_at = now() - interval '2 hours' where user_id = u;
  perform public.heartbeat();
  perform pg_temp.ok((select play_seconds between 59 and 61 from public.player_state where user_id = u), 'stats: time away is not counted');
  insert into public.player_discoveries (user_id, fruit_id, mutation) values (u, 'pisang', 'normal'), (u, 'durian', 'gold');
  r := public.player_stats();
  perform pg_temp.ok((r->>'fruitsFound')::int = 2 and r->'bestFruit'->>'fruit' = 'durian' and r->'bestFruit'->>'mutation' = 'gold', 'stats: fruits found and the rarest one');
  perform pg_temp.ok((r->>'playSeconds')::int between 59 and 61 and r ? 'coinsEarned' and r ? 'petsTotal', 'stats: all fields present');
  update public.player_state set coins = 100000 where user_id = u;
  update public.cfg_game set value = 'false' where key = 'decor_shop_open';
  rev := (select revision from public.player_state where user_id = u);
  r := public.game_action('decorBuy', rev, '{"id":"pelita"}', gen_random_uuid());
  perform pg_temp.ok(r->>'error' = 'Kedai hiasan ditutup sementara.', 'decor: the shop is closed on the server');
end $$;
