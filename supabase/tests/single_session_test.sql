-- One active game per account: the latest page to claim the account plays, others are refused.
\set ON_ERROR_STOP 1
create or replace function pg_temp.ok(cond boolean, msg text) returns void language plpgsql as $$
begin
  if cond is not true then raise exception 'FAIL: %', msg; end if;
  raise notice 'ok - %', msg;
end $$;
do $$
declare u uuid := gen_random_uuid(); a uuid := gen_random_uuid(); b uuid := gen_random_uuid(); r jsonb; rev bigint;
begin
  insert into auth.users(id) values (u);
  perform set_config('request.jwt.claims', json_build_object('sub', u, 'role', 'authenticated')::text, true);
  perform public.game_load();
  rev := (select revision from public.player_state where user_id = u);
  r := public.game_action('lock', rev, '{"key":"pisang|normal","value":true}', gen_random_uuid());
  perform pg_temp.ok(r->>'error' is null, 'session: no claim yet, an action without a session id still works');
  perform public.session_claim(a);
  rev := (select revision from public.player_state where user_id = u);
  r := public.game_action('lock', rev, jsonb_build_object('key', 'pisang|normal', 'value', false, 'session', a), gen_random_uuid());
  perform pg_temp.ok(r->>'error' is null, 'session: page A plays');
  perform public.session_claim(b);
  rev := (select revision from public.player_state where user_id = u);
  r := public.game_action('lock', rev, jsonb_build_object('key', 'pisang|normal', 'value', true, 'session', a), gen_random_uuid());
  perform pg_temp.ok(r->>'code' = 'session_moved', 'session: page A refused once page B opened');
  r := public.game_action('lock', rev, '{"key":"pisang|normal","value":true}', gen_random_uuid());
  perform pg_temp.ok(r->>'code' = 'session_moved', 'session: no session id refused once claimed');
  r := public.game_action('lock', rev, jsonb_build_object('key', 'pisang|normal', 'value', true, 'session', b), gen_random_uuid());
  perform pg_temp.ok(r->>'error' is null, 'session: page B plays');
  r := public.jetty('cast', jsonb_build_object('request', gen_random_uuid(), 'session', a));
  perform pg_temp.ok(r->>'code' = 'session_moved', 'session: Jeti refused on page A');
  r := public.jetty('load', jsonb_build_object('request', gen_random_uuid(), 'session', a));
  perform pg_temp.ok(r->>'code' is null, 'session: Jeti load still allowed on page A');
  r := public.jetty('cast', jsonb_build_object('request', gen_random_uuid(), 'session', b));
  perform pg_temp.ok(r->>'code' is distinct from 'session_moved', 'session: Jeti works on page B');
  perform public.session_claim(a);
  rev := (select revision from public.player_state where user_id = u);
  r := public.game_action('lock', rev, jsonb_build_object('key', 'pisang|normal', 'value', false, 'session', a), gen_random_uuid());
  perform pg_temp.ok(r->>'error' is null, 'session: "Main di sini" takes the account back');
end $$;
