-- Throwaway test DB only. Every song judged by the game (kelong.js) must get the same result from private.kelong_play().
begin;
create temp table songs(token uuid, taps jsonb, pct int, perfect int, good int, miss int, combo int, lamp_out boolean, catches int);
\i :cases
do $$
declare bad int; n int; c record;
begin
  create temp table judged on commit drop as select s.*, private.kelong_play(s.token, s.taps) r from pg_temp.songs s;
  select count(*), count(*) filter (where r is distinct from jsonb_build_object('pct', pct, 'perfect', perfect, 'good', good, 'miss', miss, 'combo', combo, 'out', lamp_out, 'catches', catches)) into n, bad from judged;
  for c in select * from judged where (r->>'pct')::int <> pct or (r->>'miss')::int <> miss or (r->>'combo')::int <> combo limit 3 loop raise notice 'DIFF % % % % % %', c.token, c.pct, c.miss, c.combo, c.lamp_out, c.r; end loop;
  assert bad = 0, bad || ' of ' || n || ' songs differ between game and server';
  raise notice 'ok - kelong: game and server agree on % random songs (timing, puffer fish, lamp, catches)', n;
end $$;
rollback;
