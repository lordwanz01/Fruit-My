-- ============================================================================
-- FRUIT MY · Phase 2B · server-authoritative gameplay
--
-- Every gameplay action now runs on the server, inside the same locked,
-- idempotent, revision-checked transaction as Phase 2A (public.game_action):
--   roll, plant, removePlant, lock, sell, unlock, collect, hatch, equip.
-- The server owns fruit / mutation / pet / shiny RNG, the roll cooldown, coins,
-- seeds, pets, plots, growth timers and income. Values come from the cfg_*
-- tables (copied 1:1 from play/v1/src/config/gameConfig.js). The income maths
-- is a line-by-line port of play/v1/src/dev/localSim.js so the client's
-- prediction and the server agree to the milli-coin.
-- Approved by the owner on 2026-12-21 ("mula phase 2B").
-- ============================================================================

-- ---------------------------------------------------------------- new records
-- First time a player obtained each fruit + mutation (collection, Index, future
-- "Rarest collection" leaderboard). Written only by the server.
create table public.player_discoveries (
  user_id  uuid not null references public.player_state(user_id) on delete cascade,
  fruit_id text not null references public.cfg_fruits(id),
  mutation text not null references public.cfg_mutations(mutation),
  first_at timestamptz not null default now(),
  total    bigint not null default 1,
  primary key (user_id, fruit_id, mutation)
);
-- Legendary, Mythic and Secret rolls, for future approved announcements.
create table public.rare_finds (
  id       bigint generated always as identity primary key,
  user_id  uuid not null references public.player_state(user_id) on delete cascade,
  fruit_id text not null references public.cfg_fruits(id),
  mutation text not null references public.cfg_mutations(mutation),
  rarity   text not null references public.cfg_rarities(rarity),
  found_at timestamptz not null default now()
);
create index on public.rare_finds (found_at desc);
-- Verified lifetime garden income (future "Highest garden income" leaderboard).
alter table public.player_state add column income_total bigint not null default 0 check (income_total >= 0);

do $$
declare t text;
begin
  foreach t in array array['player_discoveries','rare_finds'] loop
    execute format('alter table public.%I enable row level security', t);
    execute format('revoke all on table public.%I from public', t);
    begin execute format('revoke all on table public.%I from anon, authenticated', t);
    exception when undefined_object then null; end;
    begin execute format('grant select on table public.%I to authenticated', t);
    exception when undefined_object then null; end;
    execute format('create policy "owner can read" on public.%I for select to authenticated using (user_id = (select auth.uid()))', t);
  end loop;
end $$;

-- The roll_history-style "rolls_per_level" note was replaced in 2A; record the
-- now-active gameplay rule set.
insert into public.cfg_game values
  ('fruit_luck_targets',    '["epic","legendary","mythic","secret"]', 'Fruit Luck boosts these rarities, taken from Common'),
  ('mutation_luck_targets', '["diamond","toxic","galaxy","void"]',    'Mutation Luck boosts these mutations, taken from Normal')
on conflict (key) do update set value = excluded.value, note = excluded.note;

-- ---------------------------------------------------------------- helpers
-- Uniform double in [0, 1) from 48 bits of a version-4 UUID. gen_random_uuid()
-- uses the server's cryptographically strong random source.
create or replace function private.rand() returns double precision
language sql volatile set search_path = '' as $$
  select ('x' || substr(replace(gen_random_uuid()::text, '-', ''), 1, 12))::bit(48)::bigint / 281474976710656.0
$$;

create or replace function private.ts(p_ms bigint) returns timestamptz
language sql immutable set search_path = '' as $$
  select case when p_ms is null then null else to_timestamp(p_ms / 1000.0) end
$$;

-- The equipped pet's ability (no row = no pet equipped).
create or replace function private.ability(p_uid uuid, out a_type text, out a_value numeric)
language sql stable set search_path = '' as $$
  select c.ability_type, c.ability_value
    from public.player_state st
    join public.player_pets x on x.user_id = st.user_id and x.id = st.equipped_pet
    join public.cfg_pets c on c.id = x.pet_id
   where st.user_id = p_uid
$$;

-- Rarity odds (percent) with Fruit Luck applied: each target rarity gains
-- value% of its own odds, and Common loses the same total. Same as petOdds().
create or replace function private.fruit_odds(p_type text, p_value numeric)
returns table (rarity text, sort smallint, odds numeric)
language sql stable set search_path = '' as $$
  with b as (
    select r.rarity, r.sort, r.fruit_odds::numeric as o,
           coalesce(p_type = 'fruitLuck' and r.rarity in
             (select jsonb_array_elements_text(private.cfg('fruit_luck_targets'))), false) as boosted
      from public.cfg_rarities r),
  e as (select coalesce(sum(o * p_value / 100) filter (where boosted), 0) as extra from b)
  select b.rarity, b.sort,
         case when b.boosted then b.o + b.o * p_value / 100
              when b.rarity = 'common' then b.o - e.extra
              else b.o end
    from b, e
$$;

create or replace function private.mutation_odds(p_type text, p_value numeric)
returns table (mutation text, sort smallint, odds numeric)
language sql stable set search_path = '' as $$
  with b as (
    select m.mutation, m.sort, m.odds::numeric as o,
           coalesce(p_type = 'mutationLuck' and m.mutation in
             (select jsonb_array_elements_text(private.cfg('mutation_luck_targets'))), false) as boosted
      from public.cfg_mutations m),
  e as (select coalesce(sum(o * p_value / 100) filter (where boosted), 0) as extra from b)
  select b.mutation, b.sort,
         case when b.boosted then b.o + b.o * p_value / 100
              when b.mutation = 'normal' then b.o - e.extra
              else b.o end
    from b, e
$$;

-- Server growth time (ms) and income rate (coins / 10 s) for a fruit with the
-- given ability. Same as growSeconds() and petRate().
create or replace function private.grow_ms(p_fruit text, p_type text, p_value numeric) returns bigint
language sql stable set search_path = '' as $$
  select round(r.growth_sec * 1000 * (100 - case when p_type = 'growth' then p_value else 0 end) / 100)::bigint
    from public.cfg_fruits f join public.cfg_rarities r on r.rarity = f.rarity where f.id = p_fruit
$$;
create or replace function private.rate(p_fruit text, p_mutation text, p_type text, p_value numeric) returns numeric
language sql stable set search_path = '' as $$
  select r.coins_per_10s * m.income * (100 + case when p_type = 'coin' then p_value else 0 end) / 100
    from public.cfg_fruits f join public.cfg_rarities r on r.rarity = f.rarity
    join public.cfg_mutations m on m.mutation = p_mutation where f.id = p_fruit
$$;

-- ---------------------------------------------------------------- income
-- Port of plotStatus() in play/v1/src/dev/localSim.js. Times are ms; earned and
-- partial are milli-coins x ms (one coin = tick_ms x 1000).
create type private.plot_calc as (
  state text, duration bigint, rate numeric, mature_at bigint, from_ms bigint, at_ms bigint,
  earned numeric, partial numeric, ticks bigint, pending bigint);

create or replace function private.plot_status(pl public.player_plots, p_now bigint) returns private.plot_calc
language plpgsql stable set search_path = '' as $$
declare
  r private.plot_calc;
  tick constant bigint := (private.cfg('income_tick_sec'))::bigint * 1000;
  cap constant bigint := (private.cfg('offline_income_cap_sec'))::bigint * 1000;
  unit constant numeric := tick * 1000;
  elapsed bigint; boundary bigint; prev bigint; per_ms numeric;
begin
  if pl.fruit_id is null then r.state := 'empty'; return r; end if;
  r.duration := coalesce(pl.grow_ms, private.grow_ms(pl.fruit_id, null, 0));
  r.rate := coalesce(pl.rate, private.rate(pl.fruit_id, pl.mutation, null, 0));
  r.mature_at := coalesce(private.ms(pl.mature_at), private.ms(pl.planted_at) + r.duration);
  r.earned := pl.earned; r.partial := pl.partial;
  if p_now < r.mature_at then r.state := 'growing'; return r; end if;
  r.state := 'mature';
  r.from_ms := greatest(r.mature_at, coalesce(private.ms(pl.collected_at), 0));
  elapsed := greatest(0, least(p_now - r.from_ms, cap));
  r.ticks := elapsed / tick;
  r.at_ms := r.from_ms + elapsed;
  boundary := r.from_ms + r.ticks * tick;
  prev := coalesce(private.ms(pl.accrual_at), r.from_ms);
  per_ms := round(r.rate * 1000);
  if boundary > prev then
    r.earned := r.earned + r.partial + (boundary - prev) * per_ms;
    r.partial := (r.at_ms - boundary) * per_ms;
  else
    r.partial := r.partial + greatest(0, r.at_ms - prev) * per_ms;
  end if;
  r.pending := floor(r.earned / unit);
  return r;
end $$;

-- Port of collectPlot(): pays whole coins only, keeps the fraction, and never
-- pays the same interval twice. Returns the coins paid (0 if none ready).
create or replace function private.plot_collect(p_uid uuid, p_plot smallint, p_now bigint) returns bigint
language plpgsql volatile set search_path = '' as $$
declare
  pl public.player_plots; s private.plot_calc; capped boolean;
  tick constant bigint := (private.cfg('income_tick_sec'))::bigint * 1000;
  cap constant bigint := (private.cfg('offline_income_cap_sec'))::bigint * 1000;
begin
  select * into pl from public.player_plots where user_id = p_uid and plot = p_plot;
  s := private.plot_status(pl, p_now);
  if s.state is distinct from 'mature' or s.pending <= 0 then return 0; end if;
  capped := p_now - s.from_ms >= cap;
  update public.player_plots set
    collected_at = private.ts(case when capped then p_now else s.from_ms + s.ticks * tick end),
    grow_ms = s.duration, rate = s.rate, mature_at = private.ts(s.mature_at),
    accrual_at = private.ts(case when capped then p_now else s.at_ms end),
    earned = mod(s.earned, tick * 1000), partial = s.partial
   where user_id = p_uid and plot = p_plot;
  return s.pending;
end $$;

-- Port of setPlotAbility(): freezes what was earned at the old rate, then uses
-- the new pet's rate from now on. A growing fruit keeps its progress (%).
-- Never pays, never resets the offline cap, never changes past income.
create or replace function private.apply_ability(p_uid uuid, p_now bigint) returns void
language plpgsql volatile set search_path = '' as $$
declare pl public.player_plots; s private.plot_calc; a record; dur bigint; mat bigint;
begin
  select * into a from private.ability(p_uid);
  for pl in select * from public.player_plots where user_id = p_uid and fruit_id is not null loop
    s := private.plot_status(pl, p_now);
    dur := private.grow_ms(pl.fruit_id, a.a_type, a.a_value);
    mat := case when s.state = 'growing' and dur <> s.duration
                then p_now + round((s.mature_at - p_now)::numeric * dur / s.duration)::bigint
                else s.mature_at end;
    update public.player_plots set
      grow_ms = dur, rate = private.rate(pl.fruit_id, pl.mutation, a.a_type, a.a_value),
      mature_at = private.ts(mat), accrual_at = private.ts(s.at_ms),
      earned = s.earned, partial = s.partial
     where user_id = p_uid and plot = pl.plot;
  end loop;
end $$;

create or replace function private.seed_json(p_uid uuid, p_fruit text, p_mutation text) returns jsonb
language sql stable set search_path = '' as $$
  select jsonb_build_object('key', s.fruit_id || '|' || s.mutation, 'fruit', s.fruit_id, 'mutation', s.mutation,
    'count', s.count, 'at', private.ms(s.last_at), 'rarity', f.rarity, 'name', f.name, 'locked', s.locked)
    from public.player_seeds s join public.cfg_fruits f on f.id = s.fruit_id
   where s.user_id = p_uid and s.fruit_id = p_fruit and s.mutation = p_mutation
$$;

-- ---------------------------------------------------------------- gameplay
-- One gameplay action for an already locked player row. Raises P0001 with a
-- player-facing message when the action is not allowed; returns extra fields
-- for the response. Mirrors act() in play/v1/src/guest.js.
create or replace function private.play(p_uid uuid, p_type text, a jsonb) returns jsonb
language plpgsql volatile set search_path = '' as $$
declare
  now_ms constant bigint := private.ms(now());
  st public.player_state;
  ab record;
  sd public.player_seeds;
  pl public.player_plots;
  rr record; mm record;
  x double precision; total numeric;
  v_rarity text; v_fruit text; v_mut text; v_count int; v_cd bigint; v_n int;
  v_plot smallint; v_qty int; v_gain bigint; v_price bigint; v_key text;
  gains jsonb := '[]'::jsonb; g bigint;
  pet public.cfg_pets; v_shiny boolean; v_pet bigint;
  max_stack constant int := (private.cfg('seed_max_stack'))::int;
  fail constant text := 'Action unavailable. Refresh your garden.';
begin
  select * into st from public.player_state where user_id = p_uid;

  -- plot / seed arguments are validated by type before any lookup
  if a ? 'plot' then
    if jsonb_typeof(a->'plot') <> 'number' or (a->>'plot') !~ '^[0-9]$' then
      raise exception using errcode = 'P0001', message = fail;
    end if;
    v_plot := (a->>'plot')::smallint;
  end if;
  if a ? 'key' then
    v_key := a->>'key';
    if jsonb_typeof(a->'key') <> 'string' or v_key !~ '^[a-z-]+\|[a-z]+$' then
      raise exception using errcode = 'P0001', message = fail;
    end if;
    select * into sd from public.player_seeds
     where user_id = p_uid and fruit_id = split_part(v_key, '|', 1) and mutation = split_part(v_key, '|', 2);
  end if;
  if v_plot between 1 and 9 then
    select * into pl from public.player_plots where user_id = p_uid and plot = v_plot;
  end if;

  case p_type
  -- ............................................................ roll
  when 'roll' then
    if now() < st.next_roll_at then
      raise exception using errcode = 'P0001', message = 'Roll cooling down';
    end if;
    v_cd := case when exists (select 1 from public.entitlements e where e.user_id = p_uid and e.product = 'fast_roll')
                 then (private.cfg('fast_roll_cooldown_ms'))::bigint else (private.cfg('roll_cooldown_ms'))::bigint end;
    select * into ab from private.ability(p_uid);
    -- 1) rarity first
    select sum(o.odds) into total from private.fruit_odds(ab.a_type, ab.a_value) o;
    x := private.rand() * total;
    for rr in select * from private.fruit_odds(ab.a_type, ab.a_value) o order by o.sort loop
      v_rarity := coalesce(v_rarity, rr.rarity);  -- fallback: first (Common)
      x := x - rr.odds;
      if x < 0 then v_rarity := rr.rarity; exit; end if;
    end loop;
    select count(*) into v_n from public.cfg_fruits f where f.rarity = v_rarity;
    -- 2) then a random fruit of that rarity
    select f.id into v_fruit from public.cfg_fruits f where f.rarity = v_rarity
     order by f.idx offset floor(private.rand() * v_n)::int limit 1;
    -- 3) mutation, independently
    select sum(o.odds) into total from private.mutation_odds(ab.a_type, ab.a_value) o;
    x := private.rand() * total;
    for mm in select * from private.mutation_odds(ab.a_type, ab.a_value) o order by o.sort loop
      v_mut := coalesce(v_mut, mm.mutation);
      x := x - mm.odds;
      if x < 0 then v_mut := mm.mutation; exit; end if;
    end loop;

    update public.player_state set next_roll_at = now() + make_interval(secs => v_cd / 1000.0) where user_id = p_uid;
    insert into public.player_seeds (user_id, fruit_id, mutation, count, last_at)
    values (p_uid, v_fruit, v_mut, 0, now()) on conflict do nothing;
    select * into sd from public.player_seeds where user_id = p_uid and fruit_id = v_fruit and mutation = v_mut;
    if sd.count >= max_stack then
      -- full stack: cooldown used, nothing granted (current approved behaviour)
      return jsonb_build_object('full', true, '_seed', jsonb_build_array(v_fruit, v_mut));
    end if;
    update public.player_seeds set count = count + 1, last_at = now()
     where user_id = p_uid and fruit_id = v_fruit and mutation = v_mut returning count into v_count;
    update public.player_state set rolls = rolls + 1, level = private.level_for_rolls(rolls + 1) where user_id = p_uid;
    insert into public.player_discoveries as d (user_id, fruit_id, mutation) values (p_uid, v_fruit, v_mut)
    on conflict (user_id, fruit_id, mutation) do update set total = d.total + 1;
    if v_rarity in ('legendary', 'mythic', 'secret') then
      insert into public.rare_finds (user_id, fruit_id, mutation, rarity) values (p_uid, v_fruit, v_mut, v_rarity);
    end if;
    select o.odds into rr from private.fruit_odds(ab.a_type, ab.a_value) o where o.rarity = v_rarity;
    select o.odds into mm from private.mutation_odds(ab.a_type, ab.a_value) o where o.mutation = v_mut;
    return jsonb_build_object('_seed', jsonb_build_array(v_fruit, v_mut), 'roll', jsonb_build_object(
      'fruit', v_fruit, 'rarity', v_rarity, 'mutation', v_mut, 'count', v_count, 'at', now_ms, 'preview', false,
      'rarityPct', rr.odds, 'mutationPct', mm.odds,
      'chance', rr.odds / 100 / v_n * mm.odds / 100));

  -- ............................................................ plant
  when 'plant' then
    if pl.plot is null or not pl.unlocked or pl.fruit_id is not null
       or sd.user_id is null or sd.count <= 0 or sd.locked then
      raise exception using errcode = 'P0001', message = 'Select an empty plot and an unlocked seed.';
    end if;
    select * into ab from private.ability(p_uid);
    update public.player_seeds set count = count - 1 where user_id = p_uid and fruit_id = sd.fruit_id and mutation = sd.mutation;
    update public.player_plots set fruit_id = sd.fruit_id, mutation = sd.mutation, planted_at = private.ts(now_ms),
      collected_at = null, grow_ms = private.grow_ms(sd.fruit_id, ab.a_type, ab.a_value),
      rate = private.rate(sd.fruit_id, sd.mutation, ab.a_type, ab.a_value),
      mature_at = private.ts(now_ms + private.grow_ms(sd.fruit_id, ab.a_type, ab.a_value)),
      accrual_at = null, earned = 0, partial = 0
     where user_id = p_uid and plot = v_plot;
    update public.player_state set plants_total = plants_total + 1 where user_id = p_uid;

  -- ............................................................ remove plant (seed comes back)
  when 'removePlant' then
    if pl.plot is null or not pl.unlocked or pl.fruit_id is null
       or jsonb_typeof(a->'plantedAt') <> 'number' or (a->>'plantedAt')::numeric <> private.ms(pl.planted_at)
       or v_key is distinct from pl.fruit_id || '|' || pl.mutation then
      raise exception using errcode = 'P0001', message = 'This plot has changed. Open it again.';
    end if;
    if coalesce(sd.count, 0) >= max_stack then
      raise exception using errcode = 'P0001', message = 'Seed stack full. Make room before removing this plant.';
    end if;
    v_gain := private.plot_collect(p_uid, v_plot, now_ms);
    if v_gain > 0 then
      perform private.add_coins(p_uid, v_gain, 'harvest', jsonb_build_object('plot', v_plot, 'removed', true));
      update public.player_state set income_total = income_total + v_gain where user_id = p_uid;
    end if;
    insert into public.player_seeds as s (user_id, fruit_id, mutation, count, last_at)
    values (p_uid, pl.fruit_id, pl.mutation, 1, now())
    on conflict (user_id, fruit_id, mutation) do update set count = s.count + 1, last_at = now();
    update public.player_plots set fruit_id = null, mutation = null, planted_at = null, collected_at = null,
      grow_ms = null, rate = null, mature_at = null, accrual_at = null, earned = 0, partial = 0
     where user_id = p_uid and plot = v_plot;
    return jsonb_build_object('gain', v_gain);

  -- ............................................................ lock / unlock a seed stack
  when 'lock' then
    if sd.user_id is null or jsonb_typeof(a->'value') <> 'boolean' then
      raise exception using errcode = 'P0001', message = fail;
    end if;
    update public.player_seeds set locked = (a->>'value')::boolean
     where user_id = p_uid and fruit_id = sd.fruit_id and mutation = sd.mutation;

  -- ............................................................ sell seeds (whole batches)
  when 'sell' then
    if sd.user_id is null or sd.locked or jsonb_typeof(a->'qty') <> 'number' or (a->>'qty') !~ '^[0-9]{1,4}$' then
      raise exception using errcode = 'P0001', message = fail;
    end if;
    v_qty := (a->>'qty')::int;
    select r.sell_batch, r.sell_coins into rr from public.cfg_fruits f join public.cfg_rarities r on r.rarity = f.rarity
     where f.id = sd.fruit_id;
    if v_qty < 1 or v_qty > sd.count or v_qty % rr.sell_batch <> 0 then
      raise exception using errcode = 'P0001', message = fail;
    end if;
    v_gain := v_qty / rr.sell_batch * rr.sell_coins;  -- mutation never changes the price
    update public.player_seeds set count = count - v_qty where user_id = p_uid and fruit_id = sd.fruit_id and mutation = sd.mutation;
    perform private.add_coins(p_uid, v_gain, 'sell_seeds', jsonb_build_object('fruit', sd.fruit_id, 'mutation', sd.mutation, 'qty', v_qty));
    return jsonb_build_object('gain', v_gain);

  -- ............................................................ unlock the next plot
  when 'unlock' then
    if pl.plot is null or pl.unlocked
       or pl.plot <> (select min(p.plot) from public.player_plots p where p.user_id = p_uid and not p.unlocked) then
      raise exception using errcode = 'P0001', message = fail;
    end if;
    select c.unlock_price into v_price from public.cfg_plots c where c.plot = v_plot;
    if st.coins < v_price then
      raise exception using errcode = 'P0001', message = 'Not enough coins';
    end if;
    perform private.add_coins(p_uid, -v_price, 'unlock_plot', jsonb_build_object('plot', v_plot));
    update public.player_plots set unlocked = true where user_id = p_uid and plot = v_plot;

  -- ............................................................ collect one plot (1-9) or all (0)
  when 'collect' then
    if v_plot is null or (v_plot > 0 and (pl.plot is null or not pl.unlocked)) then
      raise exception using errcode = 'P0001', message = fail;
    end if;
    for pl in select * from public.player_plots p where p.user_id = p_uid and p.fruit_id is not null
                and (v_plot = 0 or p.plot = v_plot) order by p.plot loop
      g := private.plot_collect(p_uid, pl.plot, now_ms);
      if g > 0 then gains := gains || jsonb_build_object('plot', pl.plot, 'amount', g); v_gain := coalesce(v_gain, 0) + g; end if;
    end loop;
    if jsonb_array_length(gains) = 0 then
      raise exception using errcode = 'P0001', message = 'No coins ready yet';
    end if;
    perform private.add_coins(p_uid, v_gain, 'harvest', jsonb_build_object('gains', gains));
    update public.player_state set collects_total = collects_total + 1, income_total = income_total + v_gain where user_id = p_uid;
    return jsonb_build_object('gains', gains);

  -- ............................................................ hatch an egg
  when 'hatch' then
    if jsonb_typeof(a->'egg') <> 'string' or not exists (select 1 from public.cfg_eggs e where e.egg = a->>'egg') then
      raise exception using errcode = 'P0001', message = fail;
    end if;
    select e.price into v_price from public.cfg_eggs e where e.egg = a->>'egg';
    if st.coins < v_price then
      raise exception using errcode = 'P0001', message = 'Not enough coins';
    end if;
    if (select count(*) from public.player_pets p where p.user_id = p_uid) >= (private.cfg('pet_max_owned'))::int then
      raise exception using errcode = 'P0001', message = 'Nursery full';
    end if;
    x := private.rand() * 100;
    for rr in select r.rarity, r.pet_odds from public.cfg_rarities r order by r.sort loop
      v_rarity := coalesce(v_rarity, rr.rarity);
      x := x - rr.pet_odds;
      if x < 0 then v_rarity := rr.rarity; exit; end if;
    end loop;
    select * into pet from public.cfg_pets c where c.egg = a->>'egg' and c.rarity = v_rarity;
    v_shiny := private.rand() * 100 < (private.cfg('shiny_odds'))::numeric;  -- independent, cosmetic only
    perform private.add_coins(p_uid, -v_price, 'hatch_egg', jsonb_build_object('egg', a->>'egg'));
    insert into public.player_pets (user_id, pet_id, shiny) values (p_uid, pet.id, v_shiny) returning id into v_pet;
    if st.equipped_pet is null then  -- first pet equips automatically
      update public.player_state set equipped_pet = v_pet where user_id = p_uid;
      perform private.apply_ability(p_uid, now_ms);
    end if;
    return jsonb_build_object('hatched', pet.name);

  -- ............................................................ equip (one pet at a time)
  when 'equip' then
    if jsonb_typeof(a->'index') <> 'number' or (a->>'index') !~ '^[0-9]{1,4}$' then
      raise exception using errcode = 'P0001', message = fail;
    end if;
    select p.id into v_pet from public.player_pets p where p.user_id = p_uid
     order by p.id offset (a->>'index')::int limit 1;
    if v_pet is null then
      raise exception using errcode = 'P0001', message = fail;
    end if;
    update public.player_state set equipped_pet = v_pet where user_id = p_uid;
    perform private.apply_ability(p_uid, now_ms);

  else
    raise exception using errcode = 'P0001', message = fail;
  end case;
  return '{}'::jsonb;
end $$;

-- ---------------------------------------------------------------- public API
-- Same contract as Phase 2A (request id, rate limit, row lock, duplicate replay,
-- revision check, one transaction), now with gameplay.
create or replace function public.game_action(p_type text, p_revision bigint, p_args jsonb default '{}'::jsonb,
  p_request uuid default null)
returns jsonb language plpgsql volatile security definer set search_path = '' as $$
declare
  uid uuid := private.require_user();
  st public.player_state;
  prof public.player_profiles;
  prev jsonb;
  extra jsonb := '{}'::jsonb;
  res jsonb;
  v text;
  wait_until timestamptz;
  seed jsonb;
  parts constant text[] := array['hair','eyes','skin','main','secondary','shoes','backpack'];
begin
  if p_request is null then
    return jsonb_build_object('error', 'Missing request id. Refresh the game.', 'code', 'bad_request');
  end if;
  if not private.rate_ok(uid, 'action', 40, interval '10 seconds') then
    return jsonb_build_object('error', 'Too many requests. Please slow down.', 'code', 'rate_limited');
  end if;
  perform private.ensure_player(uid);

  -- one action at a time per player: concurrent requests wait here
  select * into st from public.player_state where user_id = uid for update;

  select response into prev from private.action_requests where user_id = uid and request_id = p_request;
  if prev is not null then
    return prev || jsonb_build_object('duplicate', true);
  end if;

  if p_revision is distinct from st.revision then
    return private.envelope(uid, jsonb_build_object('error', 'Garden updated on another device. Try again.', 'code', 'conflict'));
  end if;

  p_args := coalesce(p_args, '{}'::jsonb);
  if jsonb_typeof(p_args) <> 'object' then p_args := '{}'::jsonb; end if;
  begin
    case p_type
    when 'name' then
      v := btrim(coalesce(p_args->>'name', ''));
      if v !~ '^[A-Za-z0-9_-]([A-Za-z0-9 _-]{1,14})[A-Za-z0-9_-]$' or v ~ '  ' then
        raise exception using errcode = 'P0001', message = 'Use 3–16 letters (A–Z), numbers, spaces, _ or -.';
      end if;
      if lower(regexp_replace(v, '[ _-]', '', 'g')) ~ '(admin|moderator|fruitmy|system|official|owner)'
         or lower(v) ~ '^farmer[0-9]+$' then
        raise exception using errcode = 'P0001', message = 'That name is reserved. Choose another.';
      end if;
      if private.name_is_blocked(v) then
        raise exception using errcode = 'P0001', message = 'That name is not allowed. Choose another.';
      end if;
      select * into prof from public.player_profiles where user_id = uid;
      if prof.username = v then
        raise exception using errcode = 'P0001', message = 'That is already your name.';
      end if;
      wait_until := prof.username_changed_at
        + make_interval(days => (private.cfg('rename_cooldown_days'))::int);
      if wait_until > now() then
        raise exception using errcode = 'P0001', message = format('You can change your name again in %s day(s).',
          ceil(extract(epoch from wait_until - now()) / 86400)::int);
      end if;
      begin
        update public.player_profiles set username = v, username_changed_at = now() where user_id = uid;
      exception when unique_violation then
        raise exception using errcode = 'P0001', message = 'That name is already taken.';
      end;
    when 'color' then
      v := p_args->>'value';
      if not (p_args->>'part' = any (parts)) or v is null or v !~ '^#[0-9a-fA-F]{6}$' then
        raise exception using errcode = 'P0001', message = 'Action unavailable. Refresh your garden.';
      end if;
      update public.player_profiles
         set character = character || jsonb_build_object('colors',
               coalesce(character -> 'colors', '{}'::jsonb) || jsonb_build_object(p_args->>'part', lower(v)))
       where user_id = uid;
    when 'gender' then
      v := p_args->>'value';
      if v is null or v not in ('male', 'female') then
        raise exception using errcode = 'P0001', message = 'Action unavailable. Refresh your garden.';
      end if;
      update public.player_profiles set character = jsonb_set(character, '{gender}', to_jsonb(v)) where user_id = uid;
    when 'roll', 'plant', 'removePlant', 'lock', 'sell', 'unlock', 'collect', 'hatch', 'equip' then
      extra := private.play(uid, p_type, p_args);
    else
      raise exception using errcode = 'P0001', message = 'Action unavailable. Refresh your garden.';
    end case;
  exception when sqlstate 'P0001' then
    res := jsonb_build_object('error', sqlerrm, 'code', 'rejected');
    insert into private.action_requests (user_id, request_id, action, response) values (uid, p_request, p_type, res);
    return res;
  end;

  update public.player_state set revision = revision + 1, updated_at = now() where user_id = uid;
  update public.player_profiles set last_online_at = now()
   where user_id = uid and last_online_at < now() - interval '30 seconds';

  seed := extra -> '_seed';
  extra := extra - '_seed';
  if p_type = 'roll' and coalesce((p_args->>'compact')::boolean, false) then
    -- Auto Roll every 2-3 s: send only what changed (smaller replies on mobile data)
    select jsonb_build_object('now', private.ms(now()), 'revision', s.revision, 'delta', jsonb_build_object(
             'seed', private.seed_json(uid, seed->>0, seed->>1),
             'player', jsonb_build_object('username', p.username, 'level', s.level, 'publicId', p.public_id,
                                          'guest', private.is_anonymous()),
             'rolls', s.rolls, 'nextRoll', private.ms(s.next_roll_at))) || extra
      into res
      from public.player_state s join public.player_profiles p on p.user_id = s.user_id where s.user_id = uid;
  else
    res := private.envelope(uid, extra);
  end if;
  insert into private.action_requests (user_id, request_id, action, response) values (uid, p_request, p_type, res);
  delete from private.action_requests where user_id = uid and created_at < now() - interval '1 day';
  return res;
end $$;

-- ---------------------------------------------------------------- grants
revoke all on all functions in schema private from public;
do $$ begin
  execute 'revoke all on all functions in schema private from anon, authenticated';
exception when undefined_object then null; end $$;
revoke execute on function public.game_action(text, bigint, jsonb, uuid) from public;
do $$ begin
  execute 'revoke execute on function public.game_action(text, bigint, jsonb, uuid) from anon';
  execute 'grant execute on function public.game_action(text, bigint, jsonb, uuid) to authenticated';
exception when undefined_object then null; end $$;
