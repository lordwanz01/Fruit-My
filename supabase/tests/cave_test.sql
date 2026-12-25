-- Gua Kristal: server-counted taps, one find per three taps, stale taps never count, chances.
create or replace function pg_temp.ok(c boolean, m text) returns void language plpgsql as $$ begin if c is not true then raise exception 'FAIL %', m; end if; raise notice 'ok - %', m; end $$;
do $$
declare u uuid := gen_random_uuid(); s uuid := gen_random_uuid(); r jsonb; r2 jsonb; i int; c bigint[]; n bigint; want numeric[] := array[40,25,15,8,4,2.5,1.2,.3,2.5,1.2,.3]; bad text := '';
begin
  insert into auth.users(id) values (u); perform private.ensure_player(u);
  perform set_config('request.jwt.claims', jsonb_build_object('sub', u, 'role', 'authenticated')::text, true);
  perform public.session_claim(s);
  r := public.cave_step(s, null);
  perform pg_temp.ok((r->>'taps')::int = 0 and jsonb_array_length(r->'counts') = 11, 'cave: opening only reads');
  perform public.cave_step(s, 0); r := public.cave_step(s, 1); r2 := public.cave_step(s, 1);
  perform pg_temp.ok((r->>'taps')::int = 2 and r2 = r, 'cave: a repeated tap changes nothing');
  r := public.cave_step(s, 2);
  select sum(x::int) into n from jsonb_array_elements_text(r->'counts') x;
  perform pg_temp.ok(n = 1 and (r->'counts'->>(r->>'item')::int)::int = 1, 'cave: the third tap gives exactly the item it names');
  perform pg_temp.ok(public.cave_step(gen_random_uuid(), 3)->>'code' = 'session_moved', 'cave: another session is refused');
  perform pg_temp.ok((select coins from public.player_state where user_id = u) = 0, 'cave: no coins are created');
  perform pg_temp.ok(not has_function_privilege('anon', 'public.cave_step(uuid,bigint)', 'execute') and not has_table_privilege('authenticated', 'private.cave_player', 'select'), 'cave: closed to visitors, table private');
  for i in 3..60002 loop
    if i % 100 = 0 then delete from private.rate_limits where user_id = u; end if;
    r := public.cave_step(s, i);
  end loop;
  select counts into c from private.cave_player where uid = u;
  for i in 1..11 loop
    if abs(c[i] - 200 * want[i]) > 5 * sqrt(200 * want[i]) + 5 then bad := bad || i || ':' || c[i] || ' '; end if;
  end loop;
  perform pg_temp.ok(bad = '', 'cave: 20,000 finds follow the chances ' || bad);
end $$;
