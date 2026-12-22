\set ON_ERROR_STOP 1
create or replace function pg_temp.ok(cond boolean, msg text) returns void language plpgsql as $$
begin
  if cond is not true then raise exception 'FAIL: %', msg; end if;
  raise notice 'ok - %', msg;
end $$;
create or replace function pg_temp.login(uid uuid, anon boolean default true) returns void language plpgsql as $$
begin
  perform set_config('request.jwt.claims',
    json_build_object('sub', uid, 'role', 'authenticated', 'is_anonymous', anon)::text, false);
end $$;
-- One action at the player's current revision (rate-limit window cleared so
-- the long test does not trip the per-10-second limit, tested in 2A).
create or replace function pg_temp.act(t text, a jsonb default '{}') returns jsonb language plpgsql as $$
begin
  delete from private.rate_limits where user_id = auth.uid();
  return public.game_action(t, (select revision from public.player_state where user_id = auth.uid()), a, gen_random_uuid());
end $$;
create or replace function pg_temp.st() returns public.player_state language sql as $$
  select * from public.player_state where user_id = auth.uid() $$;
create or replace function pg_temp.plot(n int) returns public.player_plots language sql as $$
  select * from public.player_plots where user_id = auth.uid() and plot = n $$;
-- Move a plot's whole timeline into the past by `secs` seconds.
create or replace function pg_temp.age(n int, secs numeric) returns void language sql as $$
  update public.player_plots set planted_at = planted_at - make_interval(secs => secs),
    mature_at = mature_at - make_interval(secs => secs), collected_at = collected_at - make_interval(secs => secs),
    accrual_at = accrual_at - make_interval(secs => secs)
  where user_id = auth.uid() and plot = n $$;
-- Seed count read with a fresh snapshot (plain subqueries in the same
-- statement would still see the count from before the action).
create or replace function pg_temp.seeds(fruit text, mut text default 'normal') returns int language sql volatile as $$
  select coalesce((select count from public.player_seeds where user_id = auth.uid() and fruit_id = fruit and mutation = mut), 0) $$;
create or replace function pg_temp.ready() returns void language sql as $$
  update public.player_state set next_roll_at = now() - interval '1 second' where user_id = auth.uid() $$;

-- Jeti exclusives as real items, owner test prizes, Legendary+ announcements.
do $$
declare a uuid := gen_random_uuid(); o uuid := gen_random_uuid(); r jsonb; n int; i int;
begin
  insert into auth.users(id) values (a), (o);
  perform pg_temp.login(o, false); perform public.game_load();
  perform pg_temp.login(a); perform public.game_load();
  perform pg_temp.ok(not private.announced('epic') and private.announced('legendary'), 'jeti items: Epic is no longer announced, Legendary is');
  -- rolls never give a Jeti fruit (forced Secret / Mythic / Legendary rarity many times)
  update public.player_state set rolls = 5 where user_id = a;
  create temp table saved_odds as select rarity, fruit_odds from public.cfg_rarities;
  for i in 1..45 loop
    update public.cfg_rarities set fruit_odds = case when rarity = (array['legendary','mythic','secret'])[i % 3 + 1] then 100 else 0 end;
    perform pg_temp.ready();
    r := pg_temp.act('roll');
  end loop;
  update public.cfg_rarities c set fruit_odds = s.fruit_odds from saved_odds s where s.rarity = c.rarity;
  perform pg_temp.ok(not exists (select 1 from public.player_seeds s join public.cfg_fruits f on f.id = s.fruit_id
    where s.user_id = a and f.source = 'jetty'), 'jeti items: rolls never give a Jeti fruit');
  -- the Jeti "egg" cannot be hatched
  update public.player_state set coins = 1000000, next_hatch_at = now() - interval '1 s' where user_id = a;
  begin r := pg_temp.act('hatch', '{"egg":"jetty"}'); exception when others then r := jsonb_build_object('error', sqlerrm); end;
  perform pg_temp.ok(r ? 'error' and not exists (select 1 from public.player_pets where user_id = a and pet_id in ('golden-turtle','thunder-shark','eclipse-leviathan')),
    'jeti items: the Jeti pets cannot be hatched from an egg');
  -- a caught exclusive fruit becomes a seed that can be planted
  r := private.jetty_reward(a, 26);
  perform pg_temp.ok(r->'seed'->>'fruit' = 'jeti-poseidon' and (r->'seed'->>'count')::int = 1, 'jeti items: Poseidon Fruit catch gives a seed');
  r := pg_temp.act('plant', jsonb_build_object('plot', 1, 'key', 'jeti-poseidon|' || (r->'seed'->>'mutation')));
  perform pg_temp.ok((select fruit_id from public.player_plots where user_id = a and plot = 1) = 'jeti-poseidon'
    and (select grow_ms from public.player_plots where user_id = a and plot = 1) = private.grow_ms((select id from public.cfg_fruits where rarity = 'mythic' and source = 'roll' limit 1), null, 0),
    'jeti items: the Jeti fruit grows like a Mythic fruit');
  -- a caught exclusive pet becomes a pet that can be equipped
  r := private.jetty_reward(a, 29);
  perform pg_temp.ok(r->'pet'->>'id' = 'eclipse-leviathan' and exists (select 1 from public.player_pets where user_id = a and pet_id = 'eclipse-leviathan'),
    'jeti items: Eclipse Leviathan catch gives the pet');
  n := (select count(*) from public.player_pets where user_id = a) - 1;
  r := pg_temp.act('equip', jsonb_build_object('index', n));
  perform pg_temp.ok((select a_type from private.ability(a)) = 'fruitLuck' and (select a_value from private.ability(a)) = 35,
    'jeti items: the equipped Jeti pet gives its ability (fruit luck +35%)');
  -- owner test prizes
  r := public.admin_grant('fruit', 'pisang', 'void');
  perform pg_temp.ok(r->>'error' = 'Action unavailable.', 'admin grant: refused for a normal player');
  insert into private.admins(user_id) values (o);
  perform pg_temp.login(o, false);
  insert into public.finder_ranks(kind, item, user_id, rank) values ('pet', 'test-x', o, 1);
  r := public.admin_grant('fruit', (select id from public.cfg_fruits where rarity = 'secret' and source = 'roll' limit 1), 'void');
  perform pg_temp.ok((r->'seed'->>'count')::int = 1 and r->'seed'->>'rarity' = 'secret', 'admin grant: Secret Void fruit in the owner''s seeds');
  r := public.admin_grant('pet', 'matoa-lunar-dragon', 'normal', true);
  perform pg_temp.ok(exists (select 1 from public.player_pets where user_id = o and pet_id = 'matoa-lunar-dragon' and shiny), 'admin grant: shiny Mythic pet');
  r := public.admin_grant('jetty', '27');
  perform pg_temp.ok(r->'catch'->'pet'->>'id' = 'thunder-shark' and exists (select 1 from private.jetty_bag where uid = o and item = 27),
    'admin grant: Thunder Shark catch gives the pet and the Jeti collection');
  perform pg_temp.ok((select is_test from public.player_profiles where user_id = o) and not exists (select 1 from public.finder_ranks where user_id = o),
    'admin grant: the owner becomes a test account (no rankings, announcements or finder numbers)');
  r := public.admin_grant('fruit', 'nope', 'normal');
  perform pg_temp.ok(r ? 'error', 'admin grant: unknown item refused');
end $$;
select 'ALL PASSED';
