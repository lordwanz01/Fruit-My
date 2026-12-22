-- Economy v2 (20270117000000_economy_v2.sql): approved prices and timers, free first egg,
-- resale eras, and storage caps lengthened by growth pets. Runs before the v1 fixture.
-- simulated by moving a plot's timestamps into the past (as the DB owner).
\set ON_ERROR_STOP 1
set client_min_messages = warning;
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
create or replace function pg_temp.give(fruit text, mut text, n int) returns void language sql as $$
  insert into public.player_seeds (user_id, fruit_id, mutation, count) values (auth.uid(), fruit, mut, n)
  on conflict (user_id, fruit_id, mutation) do update set count = excluded.count $$;
create or replace function pg_temp.grant_coins(n bigint) returns void language sql as $$
  select private.add_coins(auth.uid(), n, 'test_grant', null, null, true) $$;
create or replace function pg_temp.pet(id text) returns void language sql as $$
  insert into public.player_pets (user_id, pet_id) values (auth.uid(), id) $$;
set client_min_messages = notice;
insert into auth.users (id, is_anonymous) values ('00000000-0000-0000-0000-00000000ec01', true);
select pg_temp.login('00000000-0000-0000-0000-00000000ec01');
select public.game_load() is not null;

-- ------------------------------------------------------------ approved values
select pg_temp.ok((select string_agg(plot || '=' || unlock_price, ',' order by plot) from public.cfg_plots where plot >= 5)
  = '5=50000,6=500000,7=5000000,8=50000000,9=500000000', 'plots 5-9: 50k / 500k / 5M / 50M / 500M');
select pg_temp.ok((select bool_and(price = 5000) from public.cfg_eggs where shop), 'eggs: 5,000 coins');
select pg_temp.ok((select string_agg(growth_sec::text, ',' order by sort) from public.cfg_rarities) = '5,30,300,1800,7200,14400,28800',
  'growth: 5 s / 30 s / 5 min / 30 min / 2 h / 4 h / 8 h');
select pg_temp.ok((select reward_coins from public.cfg_tutorial_steps where step = 'eggs') = 500, 'tutorial reward 500');
select pg_temp.ok(private.cfg('jetty_fish_coins') = '[20,40,80,160,500,1200,3000]'::jsonb
  and private.cfg('daily_login_rewards') = '[1000,1500,2000,3000,4000,5000,10000]'::jsonb
  and (private.cfg('jetty_combo_daily_cap') #>> '{}')::int = 2000, 'fish x20, daily login x20, combo cap 2000');
select pg_temp.ok((private.cfg('pet_sell_coins') ->> 'secret')::int = 250000 and (private.cfg('pet_sell_coins_v1') ->> 'secret')::int = 500,
  'pet resale: new 250k Secret, old pets keep 500');
-- average resale stays below the egg price
select pg_temp.ok((select sum(r.pet_odds / 100 * (private.cfg('pet_sell_coins') ->> r.rarity)::numeric) from public.cfg_rarities r) < 5000 * 0.5,
  'average pet resale below half the egg price');

-- ------------------------------------------------------------ growth timer
select pg_temp.act('plant', '{"plot":1,"key":"pisang|normal"}');
select pg_temp.ok((pg_temp.plot(1)).grow_ms = 5000, 'Common grows in 5 s');
select pg_temp.ok((pg_temp.plot(1)).cap_ms = 28800000, 'storage cap 8 h without a growth pet');

-- ------------------------------------------------------------ free first egg
select pg_temp.ok((public.game_load()->'state'->>'freeEgg')::boolean, 'state says the first egg is free');
select pg_temp.ok((pg_temp.act('hatch', '{"egg":"nature"}')->>'error') is null and (pg_temp.st()).coins = 0, 'first egg hatched with 0 coins');
select pg_temp.ok((select sell_era from public.player_pets where user_id = auth.uid()) = 1, 'free pet keeps the old resale price');
select pg_temp.ok((select coalesce(sum(delta), 0) from public.coin_transactions where user_id = auth.uid() and reason in ('free_egg', 'hatch_egg')) = 0
  and (select count(*) from public.coin_transactions where user_id = auth.uid() and reason = 'free_egg') = 1, 'ledger: +5000 free egg, -5000 hatch');
update public.player_state set next_hatch_at = now() - interval '1 second' where user_id = auth.uid();
select pg_temp.ok((pg_temp.act('hatch', '{"egg":"nature"}')->>'error') = 'Not enough coins', 'second egg is not free');
select pg_temp.ok(not (public.game_load()->'state'->>'freeEgg')::boolean, 'state: no free egg any more');
select pg_temp.grant_coins(5000);
select pg_temp.ok((pg_temp.act('hatch', '{"egg":"celestial"}')->>'error') is null and (pg_temp.st()).coins = 0, 'second egg costs 5,000');
select pg_temp.ok((select sell_era from public.player_pets where user_id = auth.uid() order by id desc limit 1) = 2, 'new pet: new resale price');
-- sell the second (unequipped) pet at the new price
create temp table p2 as select (select pet_id from public.player_pets where user_id = auth.uid() order by id desc limit 1) id,
  (select c.rarity from public.player_pets x join public.cfg_pets c on c.id = x.pet_id where x.user_id = auth.uid() order by x.id desc limit 1) rarity;
select pg_temp.ok((pg_temp.act('sell', jsonb_build_object('pet', 1, 'petId', (select id from p2)))->>'gain')::int
  = (private.cfg('pet_sell_coins') ->> (select rarity from p2))::int, 'sell: new pet at the new price');
-- an old pet (hatched before economy v2) sells at the old price
insert into public.player_pets (user_id, pet_id, sell_era) values (auth.uid(), 'durian-dragon', 1);
select pg_temp.ok((pg_temp.act('sell', '{"pet":1,"petId":"durian-dragon"}')->>'gain')::int = 30, 'sell: old Legendary pet keeps 30 coins');

-- ------------------------------------------------------------ growth pet lengthens the storage cap
insert into public.player_pets (user_id, pet_id) values (auth.uid(), 'pomegranate-phoenix'), (auth.uid(), 'durian-dragon');
select pg_temp.act('equip', '{"index":1}');
select pg_temp.act('removePlant', jsonb_build_object('plot', 1, 'key', 'pisang|normal', 'plantedAt', private.ms((pg_temp.plot(1)).planted_at)));
select pg_temp.act('plant', '{"plot":1,"key":"pisang|normal"}');
select pg_temp.ok((pg_temp.plot(1)).cap_ms = 38880000, 'Phoenix 35%: storage cap 8 h -> 10.8 h for a new planting');
select pg_temp.act('equip', '{"index":2}');
select pg_temp.ok((pg_temp.plot(1)).cap_ms = 38880000, 'switching pets keeps the current storage window');
-- 12 h away: pays 10.8 h of income, then the next window uses the new pet (8 h)
select pg_temp.age(1, 12 * 3600);
create temp table c1 as select (pg_temp.act('collect', '{"plot":1}')->'gains'->0->>'amount')::bigint g;
select pg_temp.ok((select g from c1) between 3888 and 4472, 'collect after 12 h away: 10.8 h of income paid (more than an 8 h cap, less than 12 h)');
select pg_temp.ok((pg_temp.plot(1)).cap_ms = 28800000, 'after collecting, the cap follows the pet now equipped (8 h)');
-- ------------------------------------------------------------ income every 5 s (same income per hour)
select pg_temp.ok((private.cfg('income_tick_sec'))::int = 5 and (private.cfg('income_basis_sec'))::int = 10, 'coins paid every 5 s, rates per 10 s');
select pg_temp.give('rambutan', 'normal', 1);
select pg_temp.act('plant', '{"plot":2,"key":"rambutan|normal"}');
update public.player_plots set rate = 8, mature_at = now() - interval '5.2 seconds', collected_at = null, accrual_at = null, earned = 0, partial = 0
 where user_id = auth.uid() and plot = 2;
select pg_temp.ok((private.plot_status(pg_temp.plot(2), private.ms(now()))).pending = 4, 'Rare (8 per 10 s): 4 coins after 5 s');
update public.player_plots set mature_at = now() - interval '60.2 seconds' where user_id = auth.uid() and plot = 2;
select pg_temp.ok((private.plot_status(pg_temp.plot(2), private.ms(now()))).pending = 48, 'Rare: 48 coins after 60 s (per hour unchanged)');
update public.player_plots set rate = 1, mature_at = now() - interval '5.2 seconds' where user_id = auth.uid() and plot = 2;
select pg_temp.ok((private.plot_status(pg_temp.plot(2), private.ms(now()))).pending = 0
  and (private.plot_status(pg_temp.plot(2), private.ms(now()))).earned = 5000 * 1000, 'Common: half a coin after 5 s, kept as a fraction');
-- ------------------------------------------------------------ Fruit Index list
select pg_temp.ok((public.game_load()->'state'->'found') @> '["pisang|normal","rambutan|normal"]'::jsonb, 'state.found lists fruits owned or planted');
select 'ALL PASSED';
