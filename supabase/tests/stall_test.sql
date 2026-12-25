-- Gerai: closed until opened, daily orders, cooking, tip, swap, seeds never misused, levels, backup.
create or replace function pg_temp.ok(c boolean, m text) returns void language plpgsql as $$ begin if c is not true then raise exception 'FAIL %', m; end if; raise notice 'ok - %', m; end $$;
-- press times for order i: the first n steps in the centre of their zone, the others as far away as possible
create or replace function pg_temp.at(r jsonb, i int, n int) returns jsonb language sql as $$
  select jsonb_agg(round((case when k <= n then z else case when z > 50 then 0 else 100 end end) * (s->>'period')::numeric / case when s->>'mode' = 'hold' then 100 else 200 end)::int order by k)
    from (select e.k, e.s, (r->'orders'->i->'zones'->>(e.k - 1)::int)::numeric z from jsonb_array_elements(r->'steps') with ordinality e(s, k)) q $$;
create or replace function pg_temp.cook(a jsonb, r jsonb, i int, n int, q uuid default gen_random_uuid()) returns jsonb language sql as $$
  select public.stall('cook', a || jsonb_build_object('request', q, 'day', r->'day', 'slot', i, 'recipe', r->'orders'->i->'recipe', 'at', pg_temp.at(r, i, n))) $$;
do $$
declare u uuid := gen_random_uuid(); v uuid := gen_random_uuid(); s uuid := gen_random_uuid(); r jsonb; r2 jsonb; a jsonb; q uuid; i int; b bigint; bad int := 0; seeds0 bigint; bk bigint; z jsonb;
begin
  insert into auth.users(id) values (u), (v); perform private.ensure_player(u); perform private.ensure_player(v);
  perform set_config('request.jwt.claims', jsonb_build_object('sub', u, 'role', 'authenticated')::text, true);
  perform public.session_claim(s); a := jsonb_build_object('session', s);
  perform pg_temp.ok(public.stall('load', a) = '{"closed":true}' and not public.stall_visible(), 'stall: closed for players until it is opened');
  perform pg_temp.ok(public.stall('renew', a || jsonb_build_object('request', gen_random_uuid())) = '{"closed":true}' and not exists (select 1 from private.stall_player), 'stall: a closed stall does nothing');
  perform pg_temp.ok((select sum((private.cfg('stall')->'pay'->>x)::int) from jsonb_array_elements_text(private.cfg('stall')->'slots') x) = 1000, 'stall: a full day pays 1,000 coins');
  perform pg_temp.ok((select count(*) from private.stall_recipe) = 20 and not exists (select 1 from private.stall_recipe, jsonb_object_keys(need) f
    left join public.cfg_fruits c on c.id = f where c.id is null or c.source <> 'roll' or c.rarity not in ('common','uncommon','rare','epic')), 'stall: 20 recipes, Common to Epic roll fruits only');
  perform private.stall_open(); perform private.stall_open();
  perform pg_temp.ok(public.stall_visible() and (select count(*) from public.cfg_game, jsonb_array_elements(value) x where key = 'achievements' and x->>'id' in ('stall_10','stall_100','recipes_20')) = 3, 'stall: opening adds its 3 achievements once');
  -- a new player knows only Pisang
  delete from public.player_seeds where user_id = u; delete from public.player_discoveries where user_id = u;
  insert into public.player_seeds(user_id, fruit_id, mutation, count) values (u, 'pisang', 'normal', 7);
  r := public.stall('load', a);
  perform pg_temp.ok(jsonb_array_length(r->'orders') = 6 and not exists (select 1 from jsonb_array_elements(r->'orders') o where o->>'recipe' <> 'jus-pisang' or (o->>'pay')::int <> 80), 'stall: orders ask only for fruits the player has had');
  perform pg_temp.ok(public.stall('load', a)->'orders' = r->'orders', 'stall: opening again keeps the same orders');
  -- cooking, tip, resend
  select coins into b from public.player_state where user_id = u; q := gen_random_uuid();
  r2 := pg_temp.cook(a, r, 0, 3, q);
  perform pg_temp.ok((r2->'dish'->>'tip')::int = 8 and (select coins from public.player_state where user_id = u) = b + 88 and (select count from public.player_seeds where user_id = u) = 2, 'stall: a perfect dish takes 5 seeds and pays 80 + 8');
  perform pg_temp.ok(pg_temp.cook(a, r, 0, 3, q) = r2 and (select coins from public.player_state where user_id = u) = b + 88, 'stall: a resent request never pays twice');
  perform pg_temp.ok(pg_temp.cook(a, r, 0, 3)->>'code' = 'stale' and (select coins from public.player_state where user_id = u) = b + 88, 'stall: a served order is refused');
  perform pg_temp.ok(pg_temp.cook(a, r, 1, 3)->>'code' = 'short' and (select count from public.player_seeds where user_id = u) = 2, 'stall: too few seeds, nothing is taken');
  update public.player_seeds set count = 50, locked = true where user_id = u;
  insert into public.player_seeds(user_id, fruit_id, mutation, count) values (u, 'pisang', 'gold', 50);
  perform pg_temp.ok(pg_temp.cook(a, r, 1, 3)->>'code' = 'short' and (select sum(count) from public.player_seeds where user_id = u) = 100, 'stall: locked and mutated seeds are never used');
  update public.player_seeds set locked = false where user_id = u;
  r2 := pg_temp.cook(a, r, 1, 0);
  perform pg_temp.ok((r2->'dish'->>'tip')::int = 0 and (r2->'dish'->>'pay')::int = 80 and (select coins from public.player_state where user_id = u) = b + 168, 'stall: a missed moment still pays the full price');
  perform pg_temp.ok(pg_temp.cook(a, jsonb_set(r, '{orders,2,recipe}', '"aiskrim-cempedak"'), 2, 3)->>'code' = 'stale', 'stall: the client cannot choose the recipe');
  perform pg_temp.ok(pg_temp.cook(a, jsonb_set(r, '{day}', '"2020-01-01"'), 2, 3)->>'code' = 'stale', 'stall: yesterday''s order is refused');
  perform pg_temp.ok(public.stall('load', jsonb_build_object('session', gen_random_uuid()))->>'code' = 'session_moved', 'stall: another session is refused');
  -- one and two stars, hearts, bad input
  select coins into b from public.player_state where user_id = u;
  r2 := pg_temp.cook(a, r, 2, 1); z := pg_temp.cook(a, r, 3, 2);
  perform pg_temp.ok((r2->'dish' @> '{"stars":1,"tip":2,"hearts":2}') and (z->'dish' @> '{"stars":2,"tip":5,"hearts":3}')
    and (select coins from public.player_state where user_id = u) = b + 82 + 85, 'stall: one star tips 3 %, two stars 6 %');
  perform pg_temp.ok((select (select sum(h.value::int) from jsonb_each_text(friends) h) = 4 + 1 + 2 + 3 from private.stall_player where uid = u)
    and (select count(distinct o->>'guest') from jsonb_array_elements(r->'orders') o) = 5, 'stall: five different customers, 1 heart and 1 more per star');
  for i in 1..5 loop
    begin
      perform public.stall('cook', a || jsonb_build_object('request', gen_random_uuid(), 'day', r->'day', 'slot', 4, 'recipe', r->'orders'->4->'recipe') || ('[{}, {"at":5}, {"at":[1,2]}, {"at":[1,2,"x"]}, {"at":[1,null,3]}]'::jsonb->(i - 1)));
      raise exception 'FAIL bad times accepted %', i;
    exception when others then if sqlerrm not like '%invalid_request%' then raise; end if; end;
  end loop;
  perform pg_temp.ok((select not (orders->4->>'done')::boolean from private.stall_player where uid = u), 'stall: missing or wrong press times are refused');
  update private.stall_player set served = 2, orders = jsonb_set(jsonb_set(orders, '{2,done}', 'false'), '{3,done}', 'false') where uid = u;
  delete from public.coin_transactions where user_id = u and reason = 'stall_order' and delta in (82, 85);
  -- renew is for the owner only
  r2 := public.stall('renew', a || jsonb_build_object('request', gen_random_uuid()));
  perform pg_temp.ok((select count(*) from jsonb_array_elements(r2->'orders') o where (o->>'done')::boolean) = 2, 'stall: players cannot renew their orders');
  -- a player who knows every fruit: the next day has one order of each class
  insert into public.player_discoveries(user_id, fruit_id, mutation) select u, id, 'normal' from public.cfg_fruits where source = 'roll' on conflict do nothing;
  insert into public.player_seeds(user_id, fruit_id, mutation, count) select u, id, 'normal', 500 from public.cfg_fruits where source = 'roll' on conflict (user_id, fruit_id, mutation) do update set count = 500;
  for i in 1..60 loop
    update private.stall_player set day = day - 1 where uid = u; delete from private.rate_limits where user_id = u;
    r := public.stall('load', a);
    if (select string_agg(o->>'kind', '' order by n) from jsonb_array_elements(r->'orders') with ordinality e(o, n)) <> 'AABCDE'
       or (select count(distinct o->>'recipe') from jsonb_array_elements(r->'orders') o) <> 6
       or exists (select 1 from jsonb_array_elements(r->'orders') o join private.stall_recipe x on x.id = o->>'recipe' where x.lvl > 1) then bad := bad + 1; end if;
  end loop;
  perform pg_temp.ok(bad = 0, 'stall: 60 days: six different level 1 recipes, one of each class and two juices');
  -- swap: once a day, same class and pay
  r2 := public.stall('swap', a || jsonb_build_object('request', gen_random_uuid(), 'day', r->'day', 'slot', 3, 'recipe', r->'orders'->3->'recipe'));
  perform pg_temp.ok(r2->'orders'->3->>'recipe' <> r->'orders'->3->>'recipe' and r2->'orders'->3->>'kind' = 'C' and not (r2->>'swap')::boolean, 'stall: an order can be swapped for another of its class');
  r := public.stall('swap', a || jsonb_build_object('request', gen_random_uuid(), 'day', r2->'day', 'slot', 4, 'recipe', r2->'orders'->4->'recipe'));
  perform pg_temp.ok(r ? 'error' and r->'orders' = r2->'orders', 'stall: only one swap a day');
  -- the whole day, all perfect
  select coins into b from public.player_state where user_id = u;
  for i in 0..5 loop r := pg_temp.cook(a, r, i, 3); end loop;
  perform pg_temp.ok((select coins from public.player_state where user_id = u) = b + 1100, 'stall: a perfect day pays 1,100 coins and no more');
  perform pg_temp.ok((select count(*) from public.coin_transactions where user_id = u and reason = 'stall_order') = 8 and (private.ach_stats(u)->>'stall_served')::int = 8, 'stall: every order is in the coin history, customers are counted');
  -- levels unlock recipes, not pay
  update private.stall_player set served = 9, day = day - 1 where uid = u; r := public.stall('load', a);
  r := pg_temp.cook(a, r, 0, 3);
  perform pg_temp.ok((r->'dish'->>'levelUp')::boolean and (r->>'level')::int = 2 and (r->>'next')::int = 25 and (r->'dish'->>'pay')::int = 80, 'stall: customer 10 brings level 2, same pay');
  update private.stall_player set served = 250 where uid = u; r := public.stall('load', a);
  perform pg_temp.ok((r->>'level')::int = 7 and jsonb_typeof(r->'next') is distinct from 'number', 'stall: level 7 is the highest');
  -- backup and restore keep the served orders of today
  z := private.player_snapshot(u);
  perform pg_temp.ok((z->'stall'->>'served')::int = 250, 'stall: the backup has the stall');
  insert into private.backups(kind) values ('manual') returning id into bk;
  insert into private.backup_rows(backup_id, user_id, data) values (bk, u, z);
  update private.stall_player set served = 1, made = '{}', friends = '{}' where uid = u;
  perform private.restore_player(u, bk, u);
  perform pg_temp.ok((select served = 250 and made = z->'stall'->'made' and friends = z->'stall'->'friends' and friends <> '{}' and orders->0->>'done' = 'true' from private.stall_player where uid = u), 'stall: restored, today''s served orders stay served');
  -- the owner sees a closed stall and can ask for new orders
  update public.cfg_game set value = value || '{"open":false}' where key = 'stall';
  perform pg_temp.ok(public.stall('load', a) = '{"closed":true}', 'stall: closing it again works');
  insert into private.admins(user_id) values (u); delete from private.rate_limits where user_id = u;
  r := public.stall('renew', a || jsonb_build_object('request', gen_random_uuid()));
  perform pg_temp.ok(public.stall_visible() and (r->>'owner')::boolean and not exists (select 1 from jsonb_array_elements(r->'orders') o where (o->>'done')::boolean), 'stall: the owner sees it while closed and can renew orders');
  delete from private.admins where user_id = u;
  perform pg_temp.ok(not has_function_privilege('anon', 'public.stall(text,jsonb)', 'execute'), 'stall: visitors without an account cannot call it');
  delete from private.backups where id = bk;
  delete from auth.users where id in (u, v);
  update public.cfg_game set value = (select jsonb_agg(x) from jsonb_array_elements(value) x where x->>'id' not in ('stall_10','stall_100','recipes_20')) where key = 'achievements';
end $$;
