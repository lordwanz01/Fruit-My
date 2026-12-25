-- Throwaway test DB only. Every dive judged by the game (dive.js) must get the same result from private.sea_dive().
begin;
create temp table dives(token uuid, trace text, outcome text, depth int, fish jsonb, x int, pearls int, near int);
\i :cases
do $$
declare bad int; n int; c record;
begin
  select count(*), count(*) filter (where r->>'outcome' <> outcome or (r->>'depth')::int <> depth or r->'fish' <> fish or (r->>'x')::int <> x or (r->>'pearls')::int <> pearls or (r->>'near')::int <> near)
    into n, bad from (select d.*, private.sea_dive(d.token, d.trace) r from pg_temp.dives d) z;
  if bad > 0 then
    for c in select * from (select d.*, private.sea_dive(d.token, d.trace) r from pg_temp.dives d) z where r->>'outcome' <> outcome or r->'fish' <> fish or (r->>'x')::int <> x or (r->>'pearls')::int <> pearls or (r->>'near')::int <> near limit 3 loop raise notice 'FAIL % % % % %', c.token, c.outcome, c.depth, c.fish||' '||c.x||' '||c.pearls||' '||c.near, c.r; end loop;
  end if;
  assert bad = 0, bad || ' of ' || n || ' dives differ between game and server';
  raise notice 'ok - sea dive: game and server agree on % random dives (hits, fish, pearls, power-ups, depth)', n;
end $$;
rollback;
