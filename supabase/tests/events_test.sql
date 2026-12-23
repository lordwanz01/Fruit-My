-- Seasonal events: the event decoration is sold only while its event runs.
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
  update public.cfg_game set value = 'true' where key = 'decor_shop_open';
  perform set_config('request.jwt.claims', json_build_object('sub', u, 'role', 'authenticated')::text, true);
  perform public.game_load();
  update public.player_state set coins = 100000 where user_id = u;
  update public.cfg_events set starts_at = now() - interval '1 day', ends_at = now() + interval '1 day' where id = 'cny';
  update public.cfg_events set starts_at = now() + interval '300 days', ends_at = now() + interval '301 days' where id <> 'cny';
  r := public.game_load();
  perform pg_temp.ok(r->'state'->'garden'->'event'->>'id' = 'cny', 'events: the running event is in the state');
  rev := (r->>'revision')::bigint;
  r := public.game_action('decorBuy', rev, '{"id":"jalur"}', gen_random_uuid());
  perform pg_temp.ok(r->>'error' like 'Hiasan acara%', 'events: another event''s decoration is not sold');
  r := public.game_action('decorBuy', rev, '{"id":"limau"}', gen_random_uuid());
  perform pg_temp.ok(r->>'bought' = 'limau', 'events: the running event''s decoration is sold');
  update public.cfg_events set ends_at = now() - interval '1 minute', starts_at = now() - interval '2 days' where id = 'cny';
  r := public.game_load();
  perform pg_temp.ok(r->'state'->'garden'->'event' = 'null'::jsonb and r->'state'->'garden'->'decor' @> '[{"id":"limau"}]',
    'events: after the event the decoration is kept');
end $$;
