-- Coin history: own rows only, newest first, paged.
\set ON_ERROR_STOP 1
create or replace function pg_temp.ok(cond boolean, msg text) returns void language plpgsql as $$
begin
  if cond is not true then raise exception 'FAIL: %', msg; end if;
  raise notice 'ok - %', msg;
end $$;
do $$
declare u uuid := gen_random_uuid(); v uuid := gen_random_uuid(); r jsonb; last bigint;
begin
  insert into auth.users(id) values (u), (v);
  perform private.ensure_player(u); perform private.ensure_player(v);
  for i in 1..35 loop perform private.add_coins(u, i, 'harvest', null, null, false); end loop;
  perform private.add_coins(v, 999, 'harvest', null, null, false);
  perform set_config('request.jwt.claims', json_build_object('sub', u, 'role', 'authenticated')::text, true);
  r := public.coin_history();
  perform pg_temp.ok(jsonb_array_length(r->'list') = 30 and (r->'list'->0->>'delta')::int = 35, 'coin history: newest 30 first');
  perform pg_temp.ok(not exists (select 1 from jsonb_array_elements(r->'list') x where (x->>'delta')::int = 999), 'coin history: only the player''s own rows');
  last := (r->'list'->29->>'id')::bigint;
  r := public.coin_history(last);
  perform pg_temp.ok(jsonb_array_length(r->'list') = 5 and (r->'list'->4->>'delta')::int = 1, 'coin history: next page');
  perform pg_temp.ok((r->'list'->0->>'balance')::bigint > 0 and r->'list'->0 ? 'at', 'coin history: balance and time present');
end $$;
