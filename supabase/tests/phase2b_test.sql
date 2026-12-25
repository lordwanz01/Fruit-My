-- Phase 2B gameplay tests (server RNG, cooldown, plots, income, seeds, pets).
-- Runs after phase2a_test.sql on the same throwaway database. The clock is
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
  -- also counts as "the player is here" (Auto Roll AFK check), so the 4000-roll odds test can run
  update public.player_state set next_roll_at = now() - interval '1 second', afk_rolls = 0 where user_id = auth.uid() $$;
create or replace function pg_temp.give(fruit text, mut text, n int) returns void language sql as $$
  insert into public.player_seeds (user_id, fruit_id, mutation, count) values (auth.uid(), fruit, mut, n)
  on conflict (user_id, fruit_id, mutation) do update set count = excluded.count $$;
create or replace function pg_temp.grant_coins(n bigint) returns void language sql as $$
  select private.add_coins(auth.uid(), n, 'test_grant', null, null, true) $$;
create or replace function pg_temp.pet(id text) returns void language sql as $$
  insert into public.player_pets (user_id, pet_id) values (auth.uid(), id) $$;
set client_min_messages = notice;

insert into auth.users (id, is_anonymous) values
  ('00000000-0000-0000-0000-0000000000e1', true), ('00000000-0000-0000-0000-0000000000e2', true),
  ('00000000-0000-0000-0000-0000000000e3', true);
select pg_temp.login('00000000-0000-0000-0000-0000000000e1');
select public.game_load() is not null;

-- ------------------------------------------------------------ RNG source
create temp table u as select private.rand() x from generate_series(1, 200000);
select pg_temp.ok((select min(x) >= 0 and max(x) < 1 and abs(avg(x) - 0.5) < 0.005 from u), 'rand(): 200k values in [0,1), mean 0.5');
select pg_temp.ok((select count(distinct x) from u) > 199990, 'rand(): no repeating pattern');
select pg_temp.ok((select bool_and(abs(c - 20000) < 900) from (select count(*) c from u group by floor(x * 10)) b), 'rand(): uniform across 10 buckets');

-- ------------------------------------------------------------ odds tables (approved values, luck bonuses)
select pg_temp.ok((select string_agg(rarity || '=' || odds::float8, ',' order by sort) from private.fruit_odds(null, 0))
  = 'common=55.435,uncommon=30,rare=12,epic=2.5,legendary=0.05,mythic=0.01,secret=0.005', 'fruit odds = approved table');
select pg_temp.ok((select string_agg(mutation || '=' || odds::float8, ',' order by sort) from private.mutation_odds(null, 0))
  = 'normal=70,gold=15,rainbow=7,diamond=4,toxic=2,galaxy=1.5,void=0.5', 'mutation odds = approved table');
select pg_temp.ok((select sum(odds) from private.fruit_odds('fruitLuck', 30)) = 100
  and (select odds from private.fruit_odds('fruitLuck', 30) where rarity = 'epic') = 3.25
  and (select odds from private.fruit_odds('fruitLuck', 30) where rarity = 'secret') = 0.0065
  and (select odds from private.fruit_odds('fruitLuck', 30) where rarity = 'uncommon') = 30, 'Fruit Luck +30%: Epic..Secret x1.3, taken from Common only');
select pg_temp.ok((select sum(odds) from private.mutation_odds('mutationLuck', 40)) = 100
  and (select odds from private.mutation_odds('mutationLuck', 40) where mutation = 'void') = 0.7
  and (select odds from private.mutation_odds('mutationLuck', 40) where mutation = 'gold') = 15, 'Mutation Luck +40%: Diamond..Void x1.4, taken from Normal only');
select pg_temp.ok((select odds from private.fruit_odds('coin', 15) where rarity = 'common') = 55.435, 'coin / growth pets never change roll odds');

-- ------------------------------------------------------------ roll
select pg_temp.ok((select pg_temp.act('roll')->'roll'->>'fruit') is not null, 'roll: server picks a fruit');
select pg_temp.ok((pg_temp.st()).rolls = 1 and (pg_temp.st()).revision = 1, 'roll: counted once, revision +1');
select pg_temp.ok((select extract(epoch from next_roll_at - now()) between 2.9 and 3.1 from pg_temp.st()), 'roll: 3-second cooldown set by the server');
select pg_temp.ok((select pg_temp.act('roll')->>'error') = 'Roll cooling down' and (pg_temp.st()).rolls = 1, 'roll: refused during cooldown (no free extra rolls)');
select pg_temp.ok((select sum(count) from public.player_seeds where user_id = auth.uid()) = 2, 'roll: exactly one seed added');
-- network allowance: a roll up to 400 ms early is accepted, but the next one is
-- counted from the planned time, so rolls never come faster on average
update public.player_state set next_roll_at = now() + interval '600 milliseconds' where user_id = auth.uid();
select pg_temp.ok((select pg_temp.act('roll')->>'error') = 'Roll cooling down' and (pg_temp.st()).rolls = 1, 'roll: 600 ms early is still refused');
update public.player_state set next_roll_at = now() + interval '300 milliseconds' where user_id = auth.uid();
select pg_temp.ok((select pg_temp.act('roll')->>'error') is null and (pg_temp.st()).rolls = 2, 'roll: 300 ms early accepted (network delay allowance)');
select pg_temp.ok((select extract(epoch from next_roll_at - now()) between 3.25 and 3.35 from pg_temp.st()), 'roll: next cooldown counted from the planned time, not the early arrival');
insert into public.entitlements (user_id, product, source) values (auth.uid(), 'fast_roll', 'test');
select pg_temp.ready();
select pg_temp.act('roll');
select pg_temp.ok((select extract(epoch from next_roll_at - now()) between 1.9 and 2.1 from pg_temp.st()), 'roll: Fast Roll entitlement = 2-second cooldown');
delete from public.entitlements where user_id = auth.uid();
select pg_temp.ready();
create temp table c as select pg_temp.act('roll', '{"compact":true}') j;
select pg_temp.ok((select j ? 'delta' and not j ? 'state' and j->'delta'->'seed'->>'key' = (j->'roll'->>'fruit') || '|' || (j->'roll'->>'mutation') from c), 'roll: compact reply for Auto Roll (changed seed only)');
select pg_temp.ok((select (j->'roll'->>'chance')::numeric = (j->'roll'->>'rarityPct')::numeric / 100
   / (select count(*) from cfg_fruits f where f.rarity = j->'roll'->>'rarity' and f.source = 'roll') * (j->'roll'->>'mutationPct')::numeric / 100 from c), 'roll: reported chance = rarity% / fruits in rarity x mutation%');

-- 4000 real rolls through game_action, each in its own transaction like real
-- requests: the distribution matches the approved odds
create temp table rolls (rarity text, fruit text, mutation text);
set client_min_messages = warning;
select 'select pg_temp.ready(); insert into rolls select j->''roll''->>''rarity'', j->''roll''->>''fruit'', j->''roll''->>''mutation'' from (select pg_temp.act(''roll'', ''{"compact":true}'') j) x'
  from generate_series(1, 4000) \gexec
set client_min_messages = notice;
select pg_temp.ok((select count(*) from rolls r join cfg_fruits f on f.id = r.fruit and f.rarity = r.rarity) = 4000, '4000 rolls: every fruit belongs to its rolled rarity');
select pg_temp.ok((select abs(count(*) filter (where rarity = 'common') / 40.0 - 55.435) < 3.5
   and abs(count(*) filter (where rarity = 'uncommon') / 40.0 - 30) < 3.5
   and abs(count(*) filter (where rarity = 'rare') / 40.0 - 12) < 2.5 from rolls), '4000 rolls: Common/Uncommon/Rare near 55.4/30/12%');
select pg_temp.ok((select abs(count(*) filter (where mutation = 'normal') / 40.0 - 70) < 3.5
   and abs(count(*) filter (where mutation = 'gold') / 40.0 - 15) < 2.5 from rolls), '4000 rolls: mutation rolled independently near 70% Normal / 15% Gold');
select pg_temp.ok((select count(distinct fruit) from rolls where rarity = 'common') = 10, '4000 rolls: all 10 Common fruits appear (fruit chosen after rarity)');
select pg_temp.ok((pg_temp.st()).rolls = 4004 and (pg_temp.st()).level = private.level_for_rolls(4004), 'rolls and level counted on the server');
select pg_temp.ok((select sum(total) from public.player_discoveries where user_id = auth.uid()) = 4004, 'every roll recorded in the collection');
select pg_temp.ok((select count(*) from public.rare_finds where user_id = auth.uid() and kind = 'fruit')
   = (select coalesce(sum(d.total), 0) from public.player_discoveries d join cfg_fruits f on f.id = d.fruit_id
       where d.user_id = auth.uid() and f.rarity in ('legendary', 'mythic', 'secret'))
   and (select count(*) from rolls where rarity = 'epic') > 0
   and not exists (select 1 from public.rare_finds where user_id = auth.uid() and rarity = 'epic'), 'Legendary+ rolls announced, Epic not');

-- full stack: cooldown used, nothing granted, roll not counted.
-- Player e2 is used from here on for plots, income and seeds.
select pg_temp.login('00000000-0000-0000-0000-0000000000e2');
select public.game_load() is not null;
update public.player_seeds set count = 999 where user_id = auth.uid();
insert into public.player_seeds (user_id, fruit_id, mutation, count) select auth.uid(), f.id, m.mutation, 999
  from cfg_fruits f cross join cfg_mutations m on conflict do nothing;
select pg_temp.ok((select (pg_temp.act('roll')->>'full')::boolean) and (pg_temp.st()).rolls = 0
   and (select max(count) from public.player_seeds where user_id = auth.uid()) = 999, 'full stack (999): roll gives nothing, never overflows');
delete from public.player_seeds where user_id = auth.uid() and (fruit_id, mutation) <> ('pisang', 'normal');
update public.player_seeds set count = 1 where user_id = auth.uid();

-- ------------------------------------------------------------ plant + growth
-- The one coin that waits on a player's very first fruit is tested in easy_start_test.sql; here the normal pace.
update public.player_state set plants_total = 1 where user_id = auth.uid();
select pg_temp.ok((select pg_temp.act('plant', '{"plot":5,"key":"pisang|normal"}')->>'error') = 'Select an empty plot and an unlocked seed.', 'plant: locked plot refused');
select pg_temp.ok((select pg_temp.act('plant', '{"plot":1,"key":"durian|void"}')->>'code') = 'rejected', 'plant: seed you do not own refused');
select pg_temp.ok((select pg_temp.act('plant', '{"plot":"1 or 1=1","key":"pisang|normal"}')->>'code') = 'rejected', 'plant: malformed arguments refused');
select pg_temp.act('lock', '{"key":"pisang|normal","value":true}');
select pg_temp.ok((select pg_temp.act('plant', '{"plot":1,"key":"pisang|normal"}')->>'code') = 'rejected', 'plant: locked seed refused');
select pg_temp.act('lock', '{"key":"pisang|normal","value":false}');
select pg_temp.ok((select pg_temp.act('plant', '{"plot":1,"key":"pisang|normal"}') ? 'state'), 'plant: free Pisang planted in plot 1');
select pg_temp.ok((pg_temp.plot(1)).fruit_id = 'pisang' and (pg_temp.plot(1)).grow_ms = 30000
   and pg_temp.seeds('pisang') = 0
   and extract(epoch from (pg_temp.plot(1)).mature_at - now()) between 29.9 and 30.1, 'plant: seed used, Common grows in 30 s (server timer)');
select pg_temp.ok((select pg_temp.act('plant', '{"plot":1,"key":"pisang|normal"}')->>'code') = 'rejected', 'plant: no seed left / plot taken');
select pg_temp.ok((select pg_temp.act('collect', '{"plot":1}')->>'error') = 'No coins ready yet', 'collect: growing fruit earns nothing');
select pg_temp.ok((select public.complete_tutorial_step('plant')->>'reward') = '0', 'tutorial step 1 accepted after a real planting');

-- ------------------------------------------------------------ income
select pg_temp.age(1, 30 + 25);     -- mature for 25 s = 2 whole ticks at 1 coin / 10 s
create temp table col as select pg_temp.act('collect', '{"plot":1}') j;
select pg_temp.ok((select j->'gains' from col) = '[{"plot": 1, "amount": 2}]' and (pg_temp.st()).coins = 2, 'collect: 25 s mature Common = 2 coins');
select pg_temp.ok((select pg_temp.act('collect', '{"plot":1}')->>'error') = 'No coins ready yet' and (pg_temp.st()).coins = 2, 'collect: the same interval is never paid twice');
select pg_temp.ok((select count(*) from public.coin_transactions where user_id = auth.uid() and reason = 'harvest' and delta = 2) = 1, 'collect: written to the coin ledger');
select pg_temp.age(1, 5);           -- the 5 s left over + 5 s = 1 more tick
select pg_temp.ok((select pg_temp.act('collect', '{"plot":0}')->'gains'->0->>'amount') = '1' and (pg_temp.st()).coins = 3, 'collect: unpaid part of a tick carries over (no loss)');
select pg_temp.ok((select public.complete_tutorial_step('grow')->>'code') is null and (select public.complete_tutorial_step('collect')->>'code') is null, 'tutorial steps 2-3 accepted after real growth and collection');
select pg_temp.age(1, 10 * 3600);   -- away 10 h: capped at 8 h = 2880 ticks
select pg_temp.ok((select pg_temp.act('collect', '{"plot":0}')->'gains'->0->>'amount') = '2880', 'offline income capped at 8 hours');
select pg_temp.age(1, 20);
select pg_temp.ok((select pg_temp.act('collect', '{"plot":0}')->'gains'->0->>'amount') = '2', 'after a capped collection income restarts normally');

-- fractional coins with a +2% coin pet
select pg_temp.pet('banana-monkey');
select pg_temp.act('equip', '{"index":0}');
select pg_temp.ok((pg_temp.plot(1)).rate = 1.02, 'equip: Banana Monkey +2% coins applied to the planted fruit');
create temp table before as select coins from pg_temp.st();
set client_min_messages = warning;
select 'select pg_temp.age(1, 10); select pg_temp.act(''collect'', ''{"plot":1}'')' from generate_series(1, 51) \gexec
set client_min_messages = notice;
-- 51 ticks x 1.02 = 52.02 coins. Paid one tick at a time (1 coin each), the
-- fractions add up to a 52nd coin; without carry-over it would be only 51.
select pg_temp.ok((pg_temp.st()).coins - (select coins from before) = 52, 'fractional income preserved: 51 collections x 1.02 = 52 coins');

-- switching pets never re-prices income that was already earned
select pg_temp.pet('durian-dragon');                -- Legendary, coin +15%
select pg_temp.age(1, 400);                         -- 40 ticks earned at 1.02
select pg_temp.act('equip', '{"index":1}');
select pg_temp.ok((select pg_temp.act('collect', '{"plot":1}')->'gains'->0->>'amount')::int = 40, 'pet switch: earlier ticks keep the old rate (40 x 1.02 = 40, not 40 x 1.15 = 46)');
select pg_temp.ok((pg_temp.plot(1)).rate = 1.15, 'pet switch: new rate applies from now on');
select pg_temp.ok((select count(*) from public.coin_transactions where user_id = auth.uid() and reason = 'equip') = 0, 'equipping never pays coins');

-- growth pet: a growing fruit keeps its progress and speeds up
select pg_temp.give('rambutan', 'normal', 1);
select pg_temp.act('plant', '{"plot":2,"key":"rambutan|normal"}');
select pg_temp.age(2, 30);                          -- 50% of 60 s
select pg_temp.pet('rambutan-hedgehog');            -- growth -10%
select pg_temp.act('equip', '{"index":2}');
select pg_temp.ok((pg_temp.plot(2)).grow_ms = 54000 and extract(epoch from (pg_temp.plot(2)).mature_at - now()) between 26.9 and 27.1, 'growth pet: remaining 30 s becomes 27 s, progress kept');
select pg_temp.ok((pg_temp.plot(1)).rate = 1, 'growth pet: income back to base rate');

-- ------------------------------------------------------------ remove plant
select pg_temp.age(2, 27 + 10);                     -- mature 10 s: 3 coins ready
create temp table rm as select (pg_temp.plot(2)) p;
select pg_temp.ok((select pg_temp.act('removePlant', jsonb_build_object('plot', 2, 'key', 'rambutan|normal', 'plantedAt', 1)) ->>'error') = 'This plot has changed. Open it again.', 'remove: stale request refused');
create temp table rmr as select pg_temp.act('removePlant', jsonb_build_object('plot', 2, 'key', 'rambutan|normal', 'plantedAt', private.ms((select (p).planted_at from rm)))) j;
select pg_temp.ok((select (j->>'gain')::int from rmr) = 3 and (pg_temp.plot(2)).fruit_id is null
   and pg_temp.seeds('rambutan') = 1, 'remove: seed returned, ready coins collected once');
select pg_temp.ok((select pg_temp.act('removePlant', jsonb_build_object('plot', 2, 'key', 'rambutan|normal', 'plantedAt', private.ms((select (p).planted_at from rm))))->>'code') = 'rejected'
   and pg_temp.seeds('rambutan') = 1, 'remove: repeated request cannot duplicate the seed');

-- ------------------------------------------------------------ sell
select pg_temp.give('pisang', 'gold', 25);
select pg_temp.ok((select pg_temp.act('sell', '{"key":"pisang|gold","qty":5}')->>'code') = 'rejected', 'sell: Common sells in batches of 10 only');
select pg_temp.ok((select (pg_temp.act('sell', '{"key":"pisang|gold","qty":20}')->>'gain')::int) = 2
   and pg_temp.seeds('pisang', 'gold') = 5, 'sell: 20 Gold Pisang = 2 coins (mutation does not raise the price)');
select pg_temp.ok((select pg_temp.act('sell', '{"key":"pisang|gold","qty":10}')->>'code') = 'rejected', 'sell: cannot sell more than owned');
select pg_temp.ok((select pg_temp.act('sell', '{"key":"pisang|gold","qty":-10}')->>'code') = 'rejected', 'sell: negative quantity refused');
select pg_temp.give('durian', 'void', 2);
select pg_temp.act('lock', '{"key":"durian|void","value":true}');
select pg_temp.ok((select pg_temp.act('sell', '{"key":"durian|void","qty":1}')->>'code') = 'rejected', 'sell: locked seeds cannot be sold');
select pg_temp.act('lock', '{"key":"durian|void","value":false}');
select pg_temp.ok((select (pg_temp.act('sell', '{"key":"durian|void","qty":2}')->>'gain')::int) = 10, 'sell: Legendary = 5 coins each');

-- ------------------------------------------------------------ plots
select pg_temp.ok((select pg_temp.act('unlock', '{"plot":6}')->>'code') = 'rejected', 'unlock: plots open in order');
select pg_temp.ok((select pg_temp.act('unlock', '{"plot":5}')->>'error') = 'Not enough coins', 'unlock: plot 5 needs 10,000 coins');
select pg_temp.grant_coins(10000 - (pg_temp.st()).coins);
select pg_temp.ok((select pg_temp.act('unlock', '{"plot":5}') ? 'state') and (pg_temp.st()).coins = 0 and (pg_temp.plot(5)).unlocked, 'unlock: plot 5 for exactly 10,000 coins');
select pg_temp.ok((select pg_temp.act('unlock', '{"plot":5}')->>'code') = 'rejected', 'unlock: cannot buy the same plot twice');

-- ------------------------------------------------------------ pets
select pg_temp.ok((select pg_temp.act('hatch', '{"egg":"nature"}')->>'error') = 'Not enough coins', 'hatch: needs the egg price');
select pg_temp.ok((select pg_temp.act('hatch', '{"egg":"golden"}')->>'code') = 'rejected', 'hatch: unknown egg refused');
select pg_temp.ok((select pg_temp.act('equip', '{"index":99}')->>'code') = 'rejected', 'equip: pet you do not own refused');
-- a fresh player with no pets
select pg_temp.login('00000000-0000-0000-0000-0000000000e3');
select public.game_load() is not null;
select pg_temp.grant_coins(10);
select pg_temp.ok((select pg_temp.act('hatch', '{"egg":"celestial"}')->>'hatched') is not null and (pg_temp.st()).coins = 0
   and (pg_temp.st()).equipped_pet is not null, 'hatch: 10 coins, first pet equipped automatically');
select pg_temp.grant_coins(10);
select pg_temp.ok((select pg_temp.act('hatch', '{"egg":"nature"}')->>'error') = 'Hatch cooling down' and (pg_temp.st()).coins = 10
   and (select count(*) from public.player_pets where user_id = auth.uid()) = 1, 'hatch: second egg within 3 s refused, coins kept');
update public.player_state set next_hatch_at = now() - interval '1 second' where user_id = auth.uid();
select pg_temp.ok((select pg_temp.act('hatch', '{"egg":"nature"}')->>'hatched') is not null and (pg_temp.st()).coins = 0
   and (pg_temp.st()).next_hatch_at > now() + interval '2.9 seconds', 'hatch: allowed again after the cooldown, next one 3 s later');
-- the bulk statistics below hatch back to back: cooldown off for them only
update public.cfg_game set value = '0' where key = 'hatch_cooldown_ms';
update public.player_state set next_hatch_at = now() - interval '1 second' where user_id = auth.uid();
select pg_temp.grant_coins(8990);
set client_min_messages = warning;
select 'select pg_temp.act(''hatch'', ''{"egg":"nature"}'')' from generate_series(1, 899) \gexec
set client_min_messages = notice;
update public.cfg_game set value = '3000' where key = 'hatch_cooldown_ms';
select pg_temp.ok((select count(*) from public.player_pets where user_id = auth.uid()) = 901 and (pg_temp.st()).coins = 0, '900 hatches: one pet and 10 coins each');
select pg_temp.ok((select abs(count(*) filter (where c.rarity = 'common') / 9.0 - 50) < 5.5
   and abs(count(*) filter (where c.rarity = 'uncommon') / 9.0 - 28) < 5
   and abs(count(*) filter (where c.rarity = 'rare') / 9.0 - 14) < 4
   from public.player_pets p join cfg_pets c on c.id = p.pet_id where p.user_id = auth.uid() and c.egg = 'nature'), '900 hatches: pet rarity near 50/28/14%');
select pg_temp.ok((select count(*) filter (where shiny) < 15 from public.player_pets where user_id = auth.uid()), 'shiny stays rare (0.05%)');
select pg_temp.ok((select count(*) from public.rare_finds where user_id = auth.uid() and kind = 'pet')
   = (select count(*) from public.player_pets p join cfg_pets c on c.id = p.pet_id where p.user_id = auth.uid() and c.rarity in ('legendary', 'mythic', 'secret')),
   'Legendary+ pet hatches announced');
select pg_temp.ok(not exists (select 1 from information_schema.columns where table_name = 'rare_finds' and column_name ilike '%shiny%'), 'shiny is never part of an announcement');
select pg_temp.pet('banana-monkey') from generate_series(1, 98);
select pg_temp.grant_coins(10);
select pg_temp.ok((select pg_temp.act('hatch', '{"egg":"nature"}')->>'error') = 'Nursery full' and (pg_temp.st()).coins = 10, 'hatch: refused at 999 pets, coins kept');
select pg_temp.ok(not exists (select 1 from public.player_pets p join cfg_pets c on c.id = p.pet_id where p.user_id = auth.uid() and c.egg = 'nature'
   and c.id not in ('banana-monkey','rambutan-hedgehog','pineapple-dino','mangosteen-fox','durian-dragon','pomegranate-phoenix','starfruit-spirit')), 'Nature Egg only hatches Nature pets');

-- ------------------------------------------------------------ integrity
select pg_temp.ok((select bool_and(s.coins = coalesce((select sum(delta) from public.coin_transactions t where t.user_id = s.user_id), 0))
   from public.player_state s), 'every balance equals the sum of its coin ledger');
select pg_temp.ok((select count(*) from public.player_seeds where count < 0 or count > 999) = 0, 'no seed stack below 0 or above 999');
select pg_temp.ok((select count(*) from public.player_state where coins < 0) = 0, 'no negative balances');
-- duplicate request id replays the first answer and changes nothing
select pg_temp.login('00000000-0000-0000-0000-0000000000e1');
select pg_temp.grant_coins(20);
create temp table dup as select gen_random_uuid() id, (pg_temp.st()).revision rev;
select public.game_action('hatch', (select rev from dup), '{"egg":"nature"}', (select id from dup));
select public.game_action('hatch', (select rev from dup), '{"egg":"nature"}', (select id from dup));
select pg_temp.ok((select coins from pg_temp.st()) = 10 and (select (public.game_action('hatch', (select rev from dup), '{"egg":"nature"}', (select id from dup))->>'duplicate')::boolean), 'double-tap / retry of one hatch pays and hatches once');
-- players still cannot write their own rows
set role authenticated;
do $$ begin
  update public.player_plots set earned = 1e12 where user_id = auth.uid();
  raise exception 'FAIL: player changed plot income';
exception when insufficient_privilege then raise notice 'ok - players cannot edit plots or income directly';
end $$;
do $$ begin
  insert into public.player_pets (user_id, pet_id) values (auth.uid(), 'starfruit-spirit');
  raise exception 'FAIL: player created a pet';
exception when insufficient_privilege then raise notice 'ok - players cannot create pets directly';
end $$;
do $$ begin
  perform private.rand();
  raise exception 'FAIL: player called the server RNG';
exception when insufficient_privilege then raise notice 'ok - players cannot call the server RNG';
end $$;
select pg_temp.ok((select count(*) from public.rare_finds) = (select count(*) from public.rare_finds where user_id = auth.uid()), 'players read only their own rare finds');
reset role;
\echo ALL PASSED
