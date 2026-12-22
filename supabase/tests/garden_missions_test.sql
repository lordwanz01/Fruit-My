-- Daily garden missions: counted by the server, each paid once, bonus after all three.
\set ON_ERROR_STOP 1
create or replace function pg_temp.ok(cond boolean, msg text) returns void language plpgsql as $$
begin
  if cond is not true then raise exception 'FAIL: %', msg; end if;
  raise notice 'ok - %', msg;
end $$;
do $$
declare u uuid := gen_random_uuid(); r jsonb; rev bigint; m jsonb; c0 bigint; i int; k text;
begin
  insert into auth.users(id) values (u);
  perform set_config('request.jwt.claims', json_build_object('sub', u, 'role', 'authenticated')::text, true);
  r := public.game_load();
  m := r->'state'->'garden'->'missions';
  perform pg_temp.ok(jsonb_array_length(m->'list') = 3 and (m->>'bonus')::int > 0, 'missions: three missions and a bonus in the state');
  rev := (r->>'revision')::bigint;
  r := public.game_action('missionClaim', rev, '{"slot":0}', gen_random_uuid());
  perform pg_temp.ok(r->>'code' = 'rejected', 'missions: an unfinished mission cannot be claimed');
  -- a real action counts: plant the starter seed if 'plant' is in today's list
  perform private.gm_bump(u, 'plantAll', '{"planted": 2}');
  perform pg_temp.ok((select (counts->>'plant')::int from private.garden_mission where uid = u) = 2, 'missions: Plant all counts every seed planted');
  perform private.gm_bump(u, 'roll', '{"roll": {"rarity": "epic"}}');
  perform pg_temp.ok((select (counts->>'rare')::int from private.garden_mission where uid = u) = 1 and
                     (select (counts->>'roll')::int from private.garden_mission where uid = u) = 1, 'missions: an Epic roll counts for roll and rare');
  -- finish all three
  for i in 0..2 loop
    k := private.gm_today()->i->>'id';
    update private.garden_mission set counts = jsonb_set(counts, array[k], to_jsonb(999)) where uid = u;
  end loop;
  r := public.game_action('missionClaim', rev, '{"slot":3}', gen_random_uuid());
  perform pg_temp.ok(r->>'code' = 'rejected', 'missions: the bonus waits for all three claims');
  c0 := (select coins from public.player_state where user_id = u);
  for i in 0..2 loop
    rev := (select revision from public.player_state where user_id = u);
    r := public.game_action('missionClaim', rev, jsonb_build_object('slot', i), gen_random_uuid());
    perform pg_temp.ok((r->>'missionPaid')::int = (private.gm_today()->i->>'reward')::int, 'missions: mission ' || i || ' pays its reward');
  end loop;
  rev := (select revision from public.player_state where user_id = u);
  r := public.game_action('missionClaim', rev, '{"slot":1}', gen_random_uuid());
  perform pg_temp.ok(r->>'code' = 'rejected', 'missions: a mission is paid only once');
  r := public.game_action('missionClaim', rev, '{"slot":3}', gen_random_uuid());
  perform pg_temp.ok((r->>'missionPaid')::int = 1000 and (r->'state'->'garden'->'missions'->>'bonusClaimed')::boolean, 'missions: bonus paid after all three');
  perform pg_temp.ok((select coins from public.player_state where user_id = u) - c0 =
     1000 + (select sum((e->>'reward')::int) from jsonb_array_elements(private.gm_today()) e), 'missions: coins match the rewards');
  perform pg_temp.ok((select count(*) from public.coin_transactions where user_id = u and reason = 'garden_mission') = 4, 'missions: every payment is in the coin history');
  -- next day starts again
  update private.garden_mission set day = day - 1 where uid = u;
  perform private.gm_bump(u, 'water', '{}');
  perform pg_temp.ok((select claimed = 0 and counts = '{"water": 1}' from private.garden_mission where uid = u), 'missions: a new day starts from zero');
end $$;
