-- ============================================================================
-- FRUIT MY · Economy v2 (owner approved 2026-12-22)
--
-- Fruit odds, mutations and fruit income are unchanged. Prices follow a x10 ladder
-- (simulated: plot 7 about day 3, plot 8 about day 11, plot 9 about day 55):
--   * plots 5-9: 50k / 500k / 5M / 50M / 500M
--   * eggs: 5,000 coins; the first egg of an account is free
--   * pet resale x500 (1k ... 250k); pets hatched before today keep the old prices
--   * fish x20, daily login x20, Jeti missions and combo bonus raised, tutorial 500
--   * growth times: 5 s / 30 s / 5 min / 30 min / 2 h / 4 h / 8 h (plants already
--     growing keep the time they started with)
--   * growth pets also lengthen the 8 h storage cap by their percentage. The cap
--     of a plot is set when its storage window starts (planting or collecting),
--     so switching pets never changes income already earned.
-- Existing coins, plots, seeds and pets are not changed.
-- ============================================================================
update public.cfg_plots set unlock_price = case plot when 5 then 50000 when 6 then 500000 when 7 then 5000000
  when 8 then 50000000 when 9 then 500000000 else unlock_price end;
update public.cfg_eggs set price = 5000;
update public.cfg_rarities set growth_sec = case rarity when 'common' then 5 when 'uncommon' then 30 when 'rare' then 300
  when 'epic' then 1800 when 'legendary' then 7200 when 'mythic' then 14400 when 'secret' then 28800 end;
update public.cfg_tutorial_steps set reward_coins = 500 where step = 'eggs';
insert into public.cfg_game values
  ('pet_sell_coins_v1', '{"common":2,"uncommon":3,"rare":5,"epic":10,"legendary":30,"mythic":100,"secret":500}',
   'Resale of pets hatched before economy v2 (eggs at 10 coins) and of the free first pet.'),
  ('pet_sell_coins', '{"common":1000,"uncommon":1500,"rare":2500,"epic":5000,"legendary":15000,"mythic":50000,"secret":250000}',
   'Coins for selling one pet of each rarity. Average about 43 % of the egg price.'),
  ('jetty_fish_coins', '[20,40,80,160,500,1200,3000]', 'Sale value of one fish per tier (Common ... Secret).'),
  ('daily_login_rewards', '[1000,1500,2000,3000,4000,5000,10000]', '7-day login reward.'),
  ('jetty_missions', '[{"id":"catch","goal":10,"reward":500},{"id":"rare","goal":1,"reward":750},{"id":"combo","goal":5,"reward":1000}]', 'Jeti daily missions.'),
  ('jetty_combo_bonus', '{"5":50,"10":150,"20":400,"30":600}', 'Jeti combo milestone bonus.'),
  ('jetty_combo_daily_cap', '2000', 'Most combo bonus coins per day.'),
  ('first_egg_free', 'true', 'The first egg of an account costs nothing (its pet keeps the old resale price).')
on conflict (key) do update set value = excluded.value, note = excluded.note;

-- Resale era of each pet: 1 = old prices, 2 = economy v2.
alter table public.player_pets add column if not exists sell_era smallint not null default 2;
update public.player_pets set sell_era = 1;  -- every pet hatched so far

-- Storage cap of each plot (ms), fixed when its storage window starts.
alter table public.player_plots add column if not exists cap_ms bigint;

create or replace function private.cap_ms(p_uid uuid) returns bigint
language sql stable set search_path = '' as $$
  select round((private.cfg('offline_income_cap_sec'))::bigint * 1000
    * (100 + coalesce((select a.a_value from private.ability(p_uid) a where a.a_type = 'growth'), 0)) / 100)::bigint
$$;
create or replace function private.free_egg(p_uid uuid) returns boolean
language sql stable set search_path = '' as $$
  select coalesce((private.cfg('first_egg_free') #>> '{}')::boolean, false)
     and not exists (select 1 from public.player_pets p where p.user_id = p_uid)
     and not exists (select 1 from public.player_pet_found f where f.user_id = p_uid)
$$;
create or replace function private.plot_cap() returns trigger
language plpgsql set search_path = '' as $$
begin
  if tg_op = 'INSERT' or new.fruit_id is distinct from old.fruit_id or new.collected_at is distinct from old.collected_at then
    new.cap_ms := private.cap_ms(new.user_id);
  end if;
  return new;
end $$;
drop trigger if exists player_plots_cap on public.player_plots;
create trigger player_plots_cap before insert or update on public.player_plots
  for each row execute function private.plot_cap();
revoke all on function private.cap_ms(uuid) from public;
revoke all on function private.free_egg(uuid) from public;
revoke all on function private.plot_cap() from public;

create or replace function private.plot_status(pl public.player_plots, p_now bigint) returns private.plot_calc
language plpgsql stable set search_path = '' as $$
declare
  r private.plot_calc;
  tick constant bigint := (private.cfg('income_tick_sec'))::bigint * 1000;
  cap constant bigint := coalesce(pl.cap_ms, (private.cfg('offline_income_cap_sec'))::bigint * 1000);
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

create or replace function private.plot_collect(p_uid uuid, p_plot smallint, p_now bigint) returns bigint
language plpgsql volatile set search_path = '' as $$
declare
  pl public.player_plots; s private.plot_calc; capped boolean;
  tick constant bigint := (private.cfg('income_tick_sec'))::bigint * 1000;
  cap bigint;
begin
  select * into pl from public.player_plots where user_id = p_uid and plot = p_plot;
  cap := coalesce(pl.cap_ms, (private.cfg('offline_income_cap_sec'))::bigint * 1000);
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

create or replace function private.state_json(p_uid uuid) returns jsonb
language sql stable set search_path = '' as $$
  select jsonb_build_object(
    'player', jsonb_build_object('username', p.username, 'level', st.level, 'publicId', p.public_id,
                                 'guest', private.is_anonymous()),
    'coins', st.coins,
    'rolls', st.rolls,
    'nextRoll', private.ms(st.next_roll_at),
    'character', p.character,
    'colors', p.character -> 'colors',
    'seeds', coalesce((
      select jsonb_agg(jsonb_build_object('key', s.fruit_id || '|' || s.mutation, 'fruit', s.fruit_id,
        'mutation', s.mutation, 'count', s.count, 'at', private.ms(s.last_at), 'rarity', f.rarity,
        'name', f.name, 'locked', s.locked) order by r.sort, f.idx, m.sort)
      from public.player_seeds s join public.cfg_fruits f on f.id = s.fruit_id
      join public.cfg_rarities r on r.rarity = f.rarity join public.cfg_mutations m on m.mutation = s.mutation
      where s.user_id = p_uid), '[]'::jsonb),
    'pals', coalesce((
      select jsonb_agg(jsonb_build_object('id', x.pet_id, 'shiny', x.shiny, 'nick', x.nickname, 'era', x.sell_era) order by x.id)
      from public.player_pets x where x.user_id = p_uid), '[]'::jsonb),
    'petsFound', coalesce((
      select jsonb_agg(jsonb_build_object('id', f.pet_id, 'shiny', f.shiny) order by f.first_at)
      from public.player_pet_found f where f.user_id = p_uid), '[]'::jsonb),
    'equipped', case when st.equipped_pet is null then null else (
      select (count(*) - 1)::int from public.player_pets x
      where x.user_id = p_uid and x.id <= st.equipped_pet) end,
    'plots', (
      select jsonb_agg(jsonb_build_object('plot', pl.plot, 'unlocked', pl.unlocked, 'fruit', pl.fruit_id,
        'mutation', pl.mutation, 'plantedAt', coalesce(private.ms(pl.planted_at), 0),
        'collectedAt', private.ms(pl.collected_at), 'capMs', pl.cap_ms,
        'cycle', case when pl.fruit_id is null or pl.grow_ms is null then null else jsonb_build_object(
          'duration', pl.grow_ms, 'rate', pl.rate, 'matureAt', private.ms(pl.mature_at),
          'at', private.ms(pl.accrual_at), 'earned', pl.earned, 'partial', pl.partial) end)
        order by pl.plot)
      from public.player_plots pl where pl.user_id = p_uid),
    'tutorial', coalesce((
      select jsonb_agg(t.step order by c.sort) from public.player_tutorial t
      join public.cfg_tutorial_steps c on c.step = t.step where t.user_id = p_uid), '[]'::jsonb),
    'freeEgg', private.free_egg(p_uid),
    'fastRoll', exists (select 1 from public.entitlements e where e.user_id = p_uid and e.product = 'fast_roll')
  )
  from public.player_profiles p join public.player_state st on st.user_id = p.user_id
  where p.user_id = p_uid
$$;

create or replace function private.play(p_uid uuid, p_type text, a jsonb) returns jsonb
language plpgsql volatile set search_path = '' as $$
declare
  v_res jsonb; v_era smallint; v_pet bigint; v_type text; v_rarity text; v_shiny boolean; v_price bigint;
  fail constant text := 'Action unavailable. Refresh your garden.';
begin
  -- Tutorial: a player's very first roll is always Common (mutation still rolled normally).
  if p_type = 'roll' and exists (select 1 from public.player_state s where s.user_id = p_uid and s.rolls = 0) then
    perform set_config('fruitmy.first_roll', 'on', true);
    begin
      v_res := private.play_core(p_uid, p_type, a);
    exception when others then
      perform set_config('fruitmy.first_roll', '', true); raise;
    end;
    perform set_config('fruitmy.first_roll', '', true);
    return v_res;
  end if;
  -- The first egg of an account is free (the egg price is credited, then paid as usual).
  -- That pet keeps the old, low resale price, so a free pet is never a coin source.
  if p_type = 'hatch' and private.free_egg(p_uid) then
    select e.price into v_price from public.cfg_eggs e where e.egg = a->>'egg';
    if v_price is null then raise exception using errcode = 'P0001', message = fail; end if;
    perform private.add_coins(p_uid, v_price, 'free_egg', jsonb_build_object('egg', a->>'egg'));
    v_res := private.play_core(p_uid, p_type, a);
    update public.player_pets set sell_era = 1
     where id = (select max(id) from public.player_pets where user_id = p_uid);
    return v_res || jsonb_build_object('free', true);
  end if;
  if p_type <> 'sell' or not (a ? 'pet') then
    return private.play_core(p_uid, p_type, a);
  end if;
  -- ............................................................ sell one pet (not the equipped one)
  if jsonb_typeof(a->'pet') <> 'number' or (a->>'pet') !~ '^[0-9]{1,4}$' or jsonb_typeof(a->'petId') <> 'string' then
    raise exception using errcode = 'P0001', message = fail;
  end if;
  select p.id, p.pet_id, p.shiny, p.sell_era into v_pet, v_type, v_shiny, v_era from public.player_pets p
   where p.user_id = p_uid order by p.id offset (a->>'pet')::int limit 1;
  if v_pet is null or v_type <> a->>'petId' then
    raise exception using errcode = 'P0001', message = fail;
  end if;
  if exists (select 1 from public.player_state s where s.user_id = p_uid and s.equipped_pet = v_pet) then
    raise exception using errcode = 'P0001', message = 'Equip another pet before selling this one.';
  end if;
  select c.rarity into v_rarity from public.cfg_pets c where c.id = v_type;
  -- Pets hatched before the 2026-12 economy (eggs at 10 coins) keep the old resale prices.
  v_price := (private.cfg(case when v_era = 1 then 'pet_sell_coins_v1' else 'pet_sell_coins' end) ->> v_rarity)::bigint;
  if v_price is null or v_price <= 0 then
    raise exception using errcode = 'P0001', message = 'This pet cannot be sold.';
  end if;
  delete from public.player_pets where id = v_pet and user_id = p_uid;
  perform private.add_coins(p_uid, v_price, 'pet_sale',
    jsonb_build_object('pet', v_type, 'rarity', v_rarity, 'shiny', v_shiny));
  return jsonb_build_object('gain', v_price, 'sold', v_type);
end $$;
revoke all on function private.play(uuid, text, jsonb) from public;
do $$ begin
  execute 'revoke all on function private.play(uuid, text, jsonb) from anon, authenticated';
  execute 'revoke all on function private.cap_ms(uuid) from anon, authenticated';
  execute 'revoke all on function private.free_egg(uuid) from anon, authenticated';
exception when undefined_object then null; end $$;

create or replace function public.jetty(p_action text, p_args jsonb) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  u uuid := private.require_user(); j private.jetty_player%rowtype;
  req uuid; result jsonb := '{}'; rows_json jsonb;
  n int; idx int; lvl int; wait_ms int; w int; price int; gain bigint; i int;
  pos numeric := 50; trace text := p_args->>'trace';
  tier_names constant text[] := array['common','uncommon','rare','epic','legendary','mythic','secret'];
  today date := (now() at time zone 'Asia/Kuala_Lumpur')::date;
  m jsonb; slot int; progress int; reward int; bonus int := 0; target uuid;
  h text; seg int; k int; off int; surge boolean; held boolean; tension int := 0; outcome text := 'escape';
  meter int := 300; inzone boolean; s_start int[] := '{}'; s_dir int[] := '{}';
begin
  if not private.rate_ok(u, 'jetty', 120, interval '1 minute') then
    return jsonb_build_object('error', 'Terlalu banyak permintaan. Perlahan sedikit.');
  end if;
  if p_action = 'ready' then
    return jsonb_build_object('ok', true, 'after',
      (select coalesce(max(id), 0) from public.rare_finds where kind = 'jetty'));
  elsif p_action = 'news' then
    select jsonb_agg(x order by x.seq) into rows_json from (
      select r.id as seq, p.username as name, r.jetty_item as id from public.rare_finds r
        join public.player_profiles p on p.user_id = r.user_id
       where r.kind = 'jetty' and r.id > coalesce((p_args->>'after')::bigint, 0)
         and r.found_at > now() - interval '5 minutes'
         and not p.is_test and not private.is_banned(r.user_id) and not private.blocked_between(u, r.user_id)
       order by r.id limit 10
    ) x;
    return jsonb_build_object('news', coalesce(rows_json, '[]'));
  elsif p_action = 'rank' then
    select jsonb_agg(x order by x.weight desc, x.name) into rows_json from (
      select p.username as name, b.item as id, b.best as weight from (
        select distinct on (uid) uid, item, best from private.jetty_bag where item < 24 and best > 0
         order by uid, best desc, item
      ) b join public.player_profiles p on p.user_id = b.uid
      where not p.is_test and not private.is_banned(b.uid) and not private.blocked_between(u, b.uid)
      order by weight desc, name limit 20
    ) x;
    return jsonb_build_object('rank', coalesce(rows_json, '[]'));
  elsif p_action = 'badges' then
    -- Collection badges of any player (public, cosmetic), or your own.
    if p_args ? 'publicId' then
      if coalesce(p_args->>'publicId', '') !~ '^[0-9]{1,12}$' then raise exception 'invalid_request'; end if;
      select user_id into target from public.player_profiles where public_id = (p_args->>'publicId')::bigint;
    else target := u; end if;
    return jsonb_build_object('badges', case when target is null then '[]'::jsonb else private.jetty_badges(target) end);
  elsif p_action = 'tank' then
    -- The aquarium a player shows in their garden (public, cosmetic): up to 3 caught items.
    if coalesce(p_args->>'publicId', '') !~ '^[0-9]{1,12}$' then raise exception 'invalid_request'; end if;
    select user_id into target from public.player_profiles where public_id = (p_args->>'publicId')::bigint;
    return jsonb_build_object('aquarium', case when target is null then '[]'::jsonb else private.jetty_tank(target) end);
  end if;

  if p_action is null or p_action not in ('load', 'cast', 'finish', 'sell', 'claim', 'aquarium')
     or coalesce(p_args->>'request', '') !~ '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$' then
    raise exception 'invalid_request';
  end if;
  req := (p_args->>'request')::uuid;
  insert into private.jetty_player (uid) values (u) on conflict do nothing;
  select * into j from private.jetty_player where uid = u for update;
  if j.last_request = req then return j.last_reply; end if;
  -- Daily missions and the combo bonus cap restart at midnight, Malaysia time.
  if j.day is distinct from today then
    update private.jetty_player set day = today, caught_today = 0, rare_today = 0, best_combo_today = 0,
      claimed = 0, combo_bonus_today = 0 where uid = u returning * into j;
  end if;

  if p_action = 'cast' then
    -- No rest between casts. A cast still waiting for its bite (the player left the jetty and came
    -- back) is resumed as it is: same prize and bite time, so the prize can never be rerolled.
    if j.token is not null and j.hook_at > clock_timestamp() then
      return jsonb_build_object('token', j.token, 'level', j.difficulty, 'resumed', true,
        'wait', greatest(0, floor(extract(epoch from j.hook_at - clock_timestamp()) * 1000))::int);
    end if;
    -- tiers 50 / 27 / 15 / 6 / 1.5 / 0.3 / 0.05 %; exclusive fruit 0.10 %, pet 0.05 %
    n := floor(private.rand() * 10000);
    lvl := case when n < 5000 then 0 when n < 7700 then 1 when n < 9200 then 2 when n < 9800 then 3
      when n < 9950 then 4 when n < 9980 then 5 when n < 9985 then 6
      else 4 + (array[0,0,0,0,0,0,0,1,1,2])[1 + floor(private.rand() * 10)::int] end;
    idx := case when n >= 9985 then 24 + (lvl - 4) * 2 + (n >= 9995)::int
      when lvl < 5 then lvl * 4 + floor(private.rand() * 4)::int else 20 + (lvl - 5) * 2 + floor(private.rand() * 2)::int end;
    -- Tutorial: until the first fish is caught, every cast is a Common fish (an easy first fight).
    if not exists (select 1 from private.jetty_bag b where b.uid = u) then
      lvl := 0; idx := floor(private.rand() * 4)::int;
    end if;
    -- Wait for the bite (cfg 'jetty_wait_ms'; pecks at the float are shown meanwhile).
    wait_ms := coalesce((private.cfg('jetty_wait_ms')->>'min')::int, 4000);
    wait_ms := wait_ms + floor(private.rand() * greatest(0, coalesce((private.cfg('jetty_wait_ms')->>'max')::int, 9000) - wait_ms))::int;
    -- A cast left unfinished (no strike, fish lost, page closed) breaks the combo.
    update private.jetty_player set token = gen_random_uuid(), prize = idx, difficulty = lvl,
      combo = case when j.token is null then combo else 0 end,
      hook_at = clock_timestamp() + wait_ms * interval '1 millisecond' where uid = u returning * into j;
    result := jsonb_build_object('token', j.token, 'wait', wait_ms, 'level', lvl);

  elsif p_action = 'finish' then
    -- No time limit: the trace may run up to 600 steps (60 s) and ends when the fight is decided.
    if j.token is null or coalesce(p_args->>'token', '') !~ '^[0-9a-f-]{36}$'
       or j.token is distinct from (p_args->>'token')::uuid
       or trace is null or trace !~ '^[01]+$' or length(trace) > 600
       or clock_timestamp() < j.hook_at + (length(trace) * 100 - 50) * interval '1 millisecond'
       or clock_timestamp() > j.hook_at + (length(trace) * 100 + 30000) * interval '1 millisecond' then
      return jsonb_build_object('error', 'Balingan tamat. Cuba lagi.');
    end if;
    -- The cast is used up; the next one may come at once.
    update private.jetty_player set token = null where uid = u;
    idx := j.prize; lvl := j.difficulty;
    -- Surges repeat through the fight (Rare every 3.6 s, Epic 3 s, Legendary+ 2.6 s), placed by the
    -- cast token, as in surges() of play/v1/jeti/catalog.js.
    seg := case when lvl < 2 then 0 when lvl = 2 then 36 when lvl = 3 then 30 else 26 end;
    h := replace(j.token::text, '-', '');
    if seg > 0 then
      k := 0;
      while 6 + k * seg <= 600 loop
        s_start := s_start || (6 + k * seg + (position(substr(h, k % 8 + 1, 1) in '0123456789abcdef') - 1) % (seg - 5));
        s_dir := s_dir || (case when (position(substr(h, k % 8 + 9, 1) in '0123456789abcdef') - 1) % 2 = 1 then -1 else 1 end);
        k := k + 1;
      end loop;
    end if;
    -- Replay the fight exactly like fightState() in the client: marker, surging target, line tension
    -- (100 snaps the line) and the catch meter (starts at 300 of 1000; fills inside the fish zone,
    -- drains outside; full = caught, empty = the fish escapes).
    for i in 1..length(trace) loop
      held := substr(trace, i, 1) = '1';
      pos := greatest(0, least(100, pos + (case when held then 1 else -1 end) * (3 + 0.5 * lvl)));
      off := 0; surge := false;
      for k in 1 .. coalesce(array_length(s_start, 1), 0) loop
        if i >= s_start[k] and i < s_start[k] + 5 then
          surge := true; off := s_dir[k] * (((8 + lvl) * (array[1,2,2,2,1])[i - s_start[k] + 1]) / 2);
        end if;
      end loop;
      tension := greatest(0, least(100, tension + case when held then 4 + lvl / 2 + case when surge then 3 else 0 end else -(9 + lvl) end));
      if tension >= 100 then outcome := 'snap'; exit; end if;
      inzone := abs(pos - greatest(16, least(84, 50 + round((4 + 2 * lvl) * sin(i * (0.09 + 0.018 * lvl))) + off)))
                <= (case when lvl < 4 then 16 - 1.5 * lvl else 15 - lvl end);
      meter := greatest(0, least(1000, meter + case when inzone then (case when lvl < 4 then 24 - 3 * lvl else 15 - lvl end)
                                                   else -(case when lvl < 4 then 8 + lvl else 6 end) end));
      if meter >= 1000 then outcome := 'catch'; exit; end if;
      if meter <= 0 then exit; end if;
    end loop;
    if outcome = 'catch' then
      w := case when idx >= 24 then 0 else 1 + floor(private.rand() * (array[60,300,170,30,10,180,95,250,620,980,2000,2400,1750,3300,650,4200,850,2500,1400,2000,8000,3100,2200,9500])[idx + 1])::int end;
      price := case when idx >= 24 then 0 else (private.cfg('jetty_fish_coins') ->> lvl)::int end;
      insert into private.jetty_bag as b (uid, item, qty, best, worth) values (u, idx, 1, w, price)
        on conflict (uid, item) do update set qty = b.qty + 1, best = greatest(b.best, w), worth = b.worth + price;
      update private.jetty_player set version = version + 1, combo = combo + 1,
        caught_today = caught_today + 1, rare_today = rare_today + (lvl >= 2)::int,
        best_combo_today = greatest(best_combo_today, combo + 1)
       where uid = u returning * into j;
      -- Combo milestones pay a small bonus straight into the coin balance, capped per day.
      bonus := coalesce((private.cfg('jetty_combo_bonus') ->> j.combo::text)::int, 0);
      bonus := least(bonus, greatest(0, coalesce((private.cfg('jetty_combo_daily_cap') #>> '{}')::int, 0) - j.combo_bonus_today));
      if bonus > 0 then
        perform private.add_coins(u, bonus, 'jetty_combo', jsonb_build_object('combo', j.combo), req);
        update public.player_state set revision = revision + 1 where user_id = u;
        update private.jetty_player set combo_bonus_today = combo_bonus_today + bonus where uid = u;
      end if;
      -- Weekly heaviest fish (Monday 00:00 Malaysia time) for the Jeti ranking.
      if idx < 24 then
        insert into private.jetty_week as k (uid, week, best, item) values (u, private.jetty_week_start(), w, idx)
          on conflict (uid, week) do update set best = greatest(k.best, excluded.best),
            item = case when excluded.best > k.best then excluded.item else k.item end;
      end if;
      if lvl >= 4 then  -- Legendary, Mythic, Secret: global announcement
        insert into public.rare_finds (user_id, kind, jetty_item, rarity) values (u, 'jetty', idx, tier_names[lvl + 1]);
      end if;
      result := jsonb_build_object('catch', jsonb_build_object('id', idx, 'weight', w), 'bonus', bonus);
    else
      update private.jetty_player set combo = 0 where uid = u;
    end if;

  elsif p_action = 'sell' then
    if j.version is distinct from (p_args->>'version')::bigint then
      return jsonb_build_object('error', 'Beg berubah. Buka semula Jeti.');
    end if;
    select coalesce(sum(worth), 0) into gain from private.jetty_bag where uid = u and item < 24;
    if gain > 0 then
      perform private.add_coins(u, gain, 'jetty_sale', jsonb_build_object('version', j.version), req);
      update public.player_state set revision = revision + 1 where user_id = u;
      update private.jetty_bag set qty = 0, worth = 0 where uid = u and item < 24;
      update private.jetty_player set version = version + 1 where uid = u;
    end if;
    result := jsonb_build_object('gain', gain);

  elsif p_action = 'claim' then
    select e.v, e.n - 1 into m, slot from jsonb_array_elements(private.cfg('jetty_missions')) with ordinality e(v, n)
     where e.v->>'id' = p_args->>'mission';
    if m is null then return jsonb_build_object('error', 'Misi tidak wujud.'); end if;
    if (j.claimed >> slot) & 1 = 1 then return jsonb_build_object('error', 'Ganjaran misi ini sudah dituntut hari ini.'); end if;
    progress := case m->>'id' when 'catch' then j.caught_today when 'rare' then j.rare_today
      when 'combo' then j.best_combo_today else 0 end;
    if progress < (m->>'goal')::int then return jsonb_build_object('error', 'Misi belum selesai.'); end if;
    reward := (m->>'reward')::int;
    perform private.add_coins(u, reward, 'jetty_mission', jsonb_build_object('mission', m->>'id', 'day', today), req);
    update public.player_state set revision = revision + 1 where user_id = u;
    update private.jetty_player set claimed = claimed | (1 << slot) where uid = u;
    result := jsonb_build_object('reward', reward);

  elsif p_action = 'aquarium' then
    -- Choose up to 3 different items already caught (fish, exclusive fruit or pet) to show.
    if jsonb_typeof(p_args->'items') is distinct from 'array' or jsonb_array_length(p_args->'items') > 3
       or exists (select 1 from jsonb_array_elements(p_args->'items') e where jsonb_typeof(e) <> 'number')
       or (select count(distinct e::int) <> count(*) from jsonb_array_elements(p_args->'items') e)
       or exists (select 1 from jsonb_array_elements(p_args->'items') e
                   where not exists (select 1 from private.jetty_bag b where b.uid = u and b.item = e::int)) then
      return jsonb_build_object('error', 'Pilih sehingga 3 ikan yang pernah anda tangkap.');
    end if;
    update private.jetty_player set aquarium = (select coalesce(array_agg(e::int order by o), '{}') from jsonb_array_elements(p_args->'items') with ordinality x(e, o))
     where uid = u;
  end if;

  if p_action <> 'cast' then
    select result || jsonb_build_object('coins', s.coins, 'version', f.version, 'combo', f.combo,
      'daily', jsonb_build_object('catch', f.caught_today, 'rare', f.rare_today, 'combo', f.best_combo_today,
        'claimed', f.claimed, 'missions', private.cfg('jetty_missions'), 'comboBonus', private.cfg('jetty_combo_bonus')),
      'badges', private.jetty_badges(u),
      'aquarium', private.jetty_tank(u),
      'value', (select coalesce(sum(worth), 0) from private.jetty_bag where uid = u),
      'bag', (select coalesce(jsonb_object_agg(item, jsonb_build_object('qty', qty, 'best', best)), '{}') from private.jetty_bag where uid = u))
    into result from private.jetty_player f join public.player_state s on s.user_id = f.uid where f.uid = u;
  end if;
  if p_action <> 'load' then
    update private.jetty_player set last_request = req, last_reply = result where uid = u;
  end if;
  return result;
end $$;
