-- Phone notifications: who gets what, never twice, never while playing.
\set ON_ERROR_STOP 1
create or replace function pg_temp.ok(cond boolean, msg text) returns void language plpgsql as $$
begin
  if cond is not true then raise exception 'FAIL: %', msg; end if;
  raise notice 'ok - %', msg;
end $$;
do $$
declare u uuid := gen_random_uuid(); r jsonb; d jsonb;
begin
  insert into auth.users(id) values (u);
  perform set_config('request.jwt.claims', json_build_object('sub', u, 'role', 'authenticated')::text, true);
  perform public.game_load();
  r := public.push_subscribe('{"endpoint":"https://push.example/abc","keys":{"p256dh":"BNcRdreALRFXTkOOUHK1EtK2wtaz5Ry4YfYCA_0QTpQtUbVlUls0VJXg7A8u-Ts1XbjhazAkj7I99e8QcYP7DkM","auth":"tBHItJI5svbpez7KI4CCXg"}}');
  perform pg_temp.ok(r->>'ok' = 'true', 'push: a player can subscribe');
  r := public.push_subscribe('{"endpoint":"http://evil/x","keys":{"p256dh":"x","auth":"y"}}');
  perform pg_temp.ok(r ? 'error', 'push: a non-https endpoint is refused');
  -- a Rare fruit that ripened 5 minutes ago, player away for 10 minutes
  update public.player_plots set fruit_id = 'durian', mutation = 'normal', planted_at = now() - interval '20 minutes',
     grow_ms = 900000, mature_at = now() - interval '5 minutes' where user_id = u and plot = 1;
  update public.player_profiles set last_online_at = now() - interval '10 minutes' where user_id = u;
  d := public.push_due();
  perform pg_temp.ok(exists (select 1 from jsonb_array_elements(d) e where e->>'tag' = 'ripe' and e->>'endpoint' = 'https://push.example/abc'), 'push: ripe fruit is announced');
  d := public.push_due();
  perform pg_temp.ok(not exists (select 1 from jsonb_array_elements(d) e where e->>'tag' = 'ripe'), 'push: never twice for the same planting');
  -- while playing: nothing
  delete from private.push_log where uid = u;
  update public.player_profiles set last_online_at = now() where user_id = u;
  d := public.push_due();
  perform pg_temp.ok(jsonb_array_length(d) = 0, 'push: nothing while the player is in the game');
  perform public.push_gone(array['https://push.example/abc']);
  perform pg_temp.ok(not exists (select 1 from private.push_subs where uid = u), 'push: gone subscriptions are removed');
  perform pg_temp.ok(not has_function_privilege('authenticated', 'public.push_due()', 'execute'), 'push: players cannot call push_due');
end $$;
