-- Throwaway test DB only. Run by run_local.sh after: node tests/jeti/parity_cases.mjs > cases.sql
-- Every fight judged by the game (catalog.js) must get the same result from public.jetty('finish').
begin;
create temp table cases(token uuid, lvl int, trace text, expect boolean, dmg int, gear int);
\i :cases
do $$
declare c record; u uuid; r jsonb; bad int := 0; n int := 0;
begin
  for c in select * from pg_temp.cases loop
    u := gen_random_uuid(); n := n + 1;
    insert into auth.users(id) values(u);
    perform set_config('request.jwt.claims', json_build_object('sub', u, 'role', 'authenticated')::text, true);
    perform public.game_load();
    insert into private.jetty_player(uid, token, prize, difficulty, gear, hook_at)
    values (u, c.token, 0, c.lvl, c.gear, clock_timestamp() - (length(c.trace) * 100 + 100) * interval '1 millisecond');
    r := public.jetty('finish', jsonb_build_object('request', gen_random_uuid(), 'token', c.token, 'trace', c.trace));
    if r ? 'error' or (r ? 'catch') <> c.expect then
      bad := bad + 1;
      if bad <= 5 then raise notice 'FAIL lvl % trace % game % server %', c.lvl, c.trace, c.expect, r; end if;
    end if;
  end loop;
  assert bad = 0, bad || ' of ' || n || ' fights differ between game and server';
  assert not exists (select 1 from pg_temp.cases x where private.boss_damage(x.lvl, x.token, x.trace, x.gear) <> x.dmg), 'boss damage differs between game and server';
  raise notice 'ok - jetty fight: game and server agree on % random fights (surges, line tension, snaps, catch meter)', n;
end $$;
rollback;
