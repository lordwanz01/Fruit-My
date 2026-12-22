-- Auto Roll only during active play: a long run of rolls with nothing else asks "Masih di sana?".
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
  update public.player_state set afk_rolls = (select value::int from public.cfg_game where key = 'afk_roll_limit'), next_roll_at = now() - interval '1 minute' where user_id = u;
  rev := (select revision from public.player_state where user_id = u);
  r := public.game_action('roll', rev, '{}', gen_random_uuid());
  perform pg_temp.ok(r->>'code' = 'afk', 'afk: roll refused after the limit');
  perform pg_temp.ok((select afk_rolls from public.player_state where user_id = u) = (select value::int from public.cfg_game where key = 'afk_roll_limit'), 'afk: refused roll does not count');
  r := public.game_action('present', rev, '{}', gen_random_uuid());
  perform pg_temp.ok(r->>'error' is null and (select afk_rolls from public.player_state where user_id = u) = 0, 'afk: "present" resets the count');
  rev := (r->>'revision')::bigint;
  r := public.game_action('roll', rev, '{}', gen_random_uuid());
  perform pg_temp.ok(r ? 'roll' and (select afk_rolls from public.player_state where user_id = u) = 1, 'afk: rolling again works and counts');
  rev := (r->>'revision')::bigint;
  r := public.game_action('lock', rev, '{"key":"pisang|normal","value":true}', gen_random_uuid());
  perform pg_temp.ok((select afk_rolls from public.player_state where user_id = u) = 0, 'afk: any other garden action resets the count');
end $$;
