-- Finder numbers #1, #2 ... for Mythic and Secret finds (fruit, pet, Jeti).
\set ON_ERROR_STOP 1
create or replace function pg_temp.ok(cond boolean, msg text) returns void language plpgsql as $$
begin
  if cond is not true then raise exception 'FAIL: %', msg; end if;
  raise notice 'ok - %', msg;
end $$;
do $$
declare a uuid := gen_random_uuid(); b uuid := gen_random_uuid(); c uuid := gen_random_uuid(); t uuid := gen_random_uuid();
        f text; pt text; r jsonb; pa bigint;
begin
  insert into auth.users(id) values (a), (b), (c), (t);
  perform set_config('request.jwt.claims', json_build_object('sub', a, 'role', 'authenticated')::text, true); perform public.game_load();
  perform set_config('request.jwt.claims', json_build_object('sub', b, 'role', 'authenticated')::text, true); perform public.game_load();
  perform set_config('request.jwt.claims', json_build_object('sub', c, 'role', 'authenticated')::text, true); perform public.game_load();
  perform set_config('request.jwt.claims', json_build_object('sub', t, 'role', 'authenticated')::text, true); perform public.game_load();
  update public.player_profiles set is_test = true where user_id = t;
  select id into f from public.cfg_fruits where rarity = 'secret' order by idx desc limit 1;
  select id into pt from public.cfg_pets where rarity = 'mythic' order by id desc limit 1;
  delete from public.finder_ranks where kind = 'fruit' and item = f;
  delete from public.finder_ranks where kind = 'pet' and item = pt;
  delete from public.finder_ranks where kind = 'jetty' and item = '28';
  insert into public.rare_finds (user_id, kind, fruit_id, mutation, rarity) values (b, 'fruit', f, 'gold', 'secret');
  insert into public.rare_finds (user_id, kind, fruit_id, mutation, rarity) values (a, 'fruit', f, 'normal', 'secret');
  insert into public.rare_finds (user_id, kind, fruit_id, mutation, rarity) values (b, 'fruit', f, 'void', 'secret');
  insert into public.rare_finds (user_id, kind, fruit_id, mutation, rarity) values (t, 'fruit', f, 'normal', 'secret');
  insert into public.rare_finds (user_id, kind, fruit_id, mutation, rarity) values (c, 'fruit', f, 'normal', 'secret');
  perform pg_temp.ok((select array_agg(rank order by id) from public.rare_finds where fruit_id = f and user_id in (a,b,c,t))::text = '{1,2,NULL,NULL,3}',
    'finders: #1 #2 in order, a second find gets no new number, test accounts get none');
  insert into public.rare_finds (user_id, kind, pet_id, rarity) values (c, 'pet', pt, 'mythic');
  insert into public.rare_finds (user_id, kind, jetty_item, rarity) values (a, 'jetty', 28, 'secret');
  insert into public.rare_finds (user_id, kind, fruit_id, mutation, rarity)
    select a, 'fruit', id, 'normal', 'legendary' from public.cfg_fruits where rarity = 'legendary' limit 1;
  perform pg_temp.ok((select rank from public.rare_finds where user_id = c and kind = 'pet' order by id desc limit 1) = 1
    and (select rank from public.rare_finds where user_id = a and kind = 'jetty' order by id desc limit 1) = 1
    and (select rank from public.rare_finds where user_id = a and rarity = 'legendary' order by id desc limit 1) is null,
    'finders: pets and Jeti are numbered, Legendary is not');
  perform set_config('request.jwt.claims', json_build_object('sub', b, 'role', 'authenticated')::text, true);
  r := public.finders();
  perform pg_temp.ok((r->'mine'->>('fruit:' || f))::int = 1 and (r->'items'->('fruit:' || f)->>'n')::int = 3
    and r->'items'->('fruit:' || f)->>'first' = (select username from public.player_profiles where user_id = b), 'finders: my number, how many found it, who was first');
  select public_id into pa from public.player_profiles where user_id = c;
  perform pg_temp.ok((public.finders(pa)->'mine'->>('pet:' || pt))::int = 1, 'finders: another player''s numbers (visits)');
  perform pg_temp.ok(exists (select 1 from jsonb_array_elements(public.chat_recent()->'rare') x where (x->>'rank')::int = 3 and x->>'fruit' = f),
    'finders: announcements carry the number');
  perform pg_temp.ok(not has_table_privilege('authenticated', 'public.finder_ranks', 'insert')
    and not has_table_privilege('authenticated', 'public.finder_ranks', 'select'), 'finders: players cannot read or write the table directly');
end $$;
select 'ALL PASSED';
