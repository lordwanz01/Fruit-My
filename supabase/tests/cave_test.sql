-- Gua Kristal: daily rocks, timed hits judged by the server, chances, exclusives, selling, backup.
create or replace function pg_temp.ok(c boolean, m text) returns void language plpgsql as $$ begin if c is not true then raise exception 'FAIL %', m; end if; raise notice 'ok - %', m; end $$;
-- hits for the pending rock: good (centre of the zone) or as far away as possible
create or replace function pg_temp.hits(r jsonb, good boolean) returns jsonb language sql as $$
  select jsonb_agg(((case when good then z else case when z > 50 then 0 else 100 end end) * (r->'rock'->'periods'->>(o::int - 1))::numeric / 200)::int order by o)
  from (select x::numeric z, o from jsonb_array_elements_text(r->'rock'->'zones') with ordinality e(x, o)) q $$;
do $$
declare u uuid := gen_random_uuid(); s uuid := gen_random_uuid(); r jsonb; r2 jsonb; a jsonb; q uuid; i int; n int; z jsonb; old jsonb; b bigint; seen bigint[] := array_fill(0::bigint, array[11]); doubled int := 0; bad text := '';
  fr text[] := array['gua-amber-cempedak','gua-ruby-rambutan','gua-onyx-manggis']; pt text[] := array['crystal-pangolin','ruby-bat','eclipse-tapir'];
begin
  insert into auth.users(id) values (u); perform private.ensure_player(u);
  perform set_config('request.jwt.claims', jsonb_build_object('sub', u, 'role', 'authenticated')::text, true);
  perform public.session_claim(s);
  a := jsonb_build_object('session', s);
  perform pg_temp.ok((select sum(x::int) from jsonb_array_elements_text(private.cfg('cave')->'odds') x) = 100000, 'cave: chances add up to 100%');
  r := public.cave('load', a);
  perform pg_temp.ok((r->>'left')::int = 30 and jsonb_array_length(r->'rock'->'zones') = 3, 'cave: 30 rocks a day, first one ready');
  perform pg_temp.ok(public.cave('load', a)->'rock' = r->'rock', 'cave: opening again keeps the same rock');
  perform pg_temp.ok(public.cave('load', jsonb_build_object('session', gen_random_uuid()))->>'code' = 'session_moved', 'cave: another session is refused');
  r2 := public.cave('finish', a || jsonb_build_object('request', gen_random_uuid(), 'rock', r->'rock'->'id', 'hits', '[60000,60000,60000]'::jsonb));
  perform pg_temp.ok(r2->>'code' = 'stale', 'cave: hit times longer than the real time are refused');
  update private.cave_player set rock_at = rock_at - interval '1 minute' where uid = u;
  q := gen_random_uuid(); z := a || jsonb_build_object('request', q, 'rock', r->'rock'->'id', 'hits', pg_temp.hits(r, true));
  r := public.cave('finish', z);
  perform pg_temp.ok(r->'find'->'good' = '[true,true,true]' and (r->>'left')::int = 29, 'cave: the server judges three good hits');
  perform pg_temp.ok(public.cave('finish', z) = r and (select used from private.cave_player where uid = u) = 1, 'cave: a resent request never draws twice');
  perform pg_temp.ok(public.cave('finish', z || jsonb_build_object('request', gen_random_uuid()))->>'code' = 'stale', 'cave: a used rock is refused');
  -- each exclusive becomes the real thing
  select value into old from public.cfg_game where key = 'cave';
  for i in 5..10 loop
    update public.cfg_game set value = jsonb_set(old, '{odds}', (select jsonb_agg(case when g = i then 100000 else 0 end order by g) from generate_series(0, 10) g)) where key = 'cave';
    r := public.cave('load', a);
    r := public.cave('finish', a || jsonb_build_object('request', gen_random_uuid(), 'rock', r->'rock'->'id', 'hits', '[0,0,0]'::jsonb));
    if (r->'find'->>'item')::int <> i or (i < 8 and r->'find'->'seed'->>'fruit' <> fr[i - 4]) or (i > 7 and r->'find'->'pet'->>'id' <> pt[i - 7]) then bad := bad || i; end if;
  end loop;
  update public.cfg_game set value = old where key = 'cave';
  perform pg_temp.ok(bad = '' and (select count(*) from public.player_seeds where user_id = u and fruit_id = any(fr) and count = 1) = 3
    and (select count(*) from public.player_pets where user_id = u and pet_id = any(pt)) = 3, 'cave: exclusive fruits are real seeds, exclusive pets real pets');
  perform pg_temp.ok((select count(*) from public.rare_finds where user_id = u) = 6
    and (select count(*) from public.finder_ranks where user_id = u and rank >= 1) = 4, 'cave: exclusives are announced, Mythic and Secret get a finder number');
  perform pg_temp.ok((private.ach_stats(u)->>'fruits')::int = 0, 'cave: exclusives do not count towards the 48 fruits');
  -- plant and grow one like any fruit
  perform public.game_action('plant', (select revision from public.player_state where user_id = u), jsonb_build_object('session', s, 'plot', 1, 'key', (select fruit_id || '|' || mutation from public.player_seeds where user_id = u and fruit_id = fr[1])), gen_random_uuid());
  perform pg_temp.ok((select fruit_id from public.player_plots where user_id = u and plot = 1) = fr[1], 'cave: a cave fruit can be planted');
  -- the day's limit
  update private.cave_player set used = 29 where uid = u;
  r := public.cave('load', a);
  r := public.cave('finish', a || jsonb_build_object('request', gen_random_uuid(), 'rock', r->'rock'->'id', 'hits', '[0,0,0]'::jsonb));
  perform pg_temp.ok((r->>'left')::int = 0 and jsonb_typeof(r->'rock') = 'null' and public.cave('load', a)->>'left' = '0', 'cave: nothing left after 30 rocks');
  update private.cave_player set day = day - 1 where uid = u;
  perform pg_temp.ok((public.cave('load', a)->>'left')::int = 30, 'cave: 30 new rocks the next day');
  -- selling
  update private.cave_player set stock = array[1,2,3,4,5] where uid = u;
  select coins into b from public.player_state where user_id = u;
  z := a || jsonb_build_object('request', gen_random_uuid(), 'items', '[0,4]'::jsonb);
  r := public.cave('sell', z); r2 := public.cave('sell', z);
  perform pg_temp.ok((r->>'gain')::int = 7520 and r2 = r and (select coins from public.player_state where user_id = u) = b + 7520, 'cave: selling pays the approved prices once');
  perform pg_temp.ok(public.cave('sell', z || jsonb_build_object('request', gen_random_uuid()))->>'gain' = '0' and (select stock from private.cave_player where uid = u) = array[0,2,3,4,0]::bigint[], 'cave: sold crystals are gone');
  -- backup and restore
  z := private.player_snapshot(u);
  insert into private.backups (kind) values ('manual') returning id into b;
  insert into private.backup_rows (backup_id, user_id, data) values (b, u, z);
  update private.cave_player set stock = array[9,9,9,9,9] where uid = u;
  perform private.restore_player(u, b, u);
  perform pg_temp.ok((select stock from private.cave_player where uid = u) = array[0,2,3,4,0]::bigint[], 'cave: backup and restore keep the crystals');
  delete from private.backups where id = b;
  -- chances and double crystals over 20,000 rocks
  for i in 1..20000 loop
    if i % 50 = 1 then delete from private.rate_limits where user_id = u; end if;
    update private.cave_player set used = 0, rock_at = now() - interval '1 minute' where uid = u;
    if i = 1 or r->'rock' is null then r := public.cave('load', a); end if;
    r := public.cave('finish', a || jsonb_build_object('request', gen_random_uuid(), 'rock', r->'rock'->'id', 'hits', pg_temp.hits(r, i % 2 = 0)));
    n := (r->'find'->>'item')::int; seen[n + 1] := seen[n + 1] + 1;
    if (r->'find'->>'qty')::int <> (case when i % 2 = 0 and n < 5 then 2 else 1 end) then doubled := doubled + 1; end if;
  end loop;
  for i in 1..11 loop
    if abs(seen[i] - 0.2 * (old->'odds'->>(i - 1))::numeric) > 5 * sqrt(0.2 * (old->'odds'->>(i - 1))::numeric) + 4 then bad := bad || i || ':' || seen[i] || ' '; end if;
  end loop;
  perform pg_temp.ok(bad = '', 'cave: 20,000 finds follow the chances ' || bad);
  perform pg_temp.ok(doubled = 0, 'cave: only three good hits double the crystals');
  perform pg_temp.ok(public.cave_step(s, 0) ? 'error' and not has_function_privilege('anon', 'public.cave(text,jsonb)', 'execute')
    and not has_table_privilege('authenticated', 'private.cave_player', 'select'), 'cave: old version gives nothing, closed to visitors, table private');
end $$;
