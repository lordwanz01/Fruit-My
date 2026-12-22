-- ============================================================================
-- FRUIT MY · Jeti exclusives become real items, owner test prizes, Legendary+ announcements
-- (owner request 2026-12-22)
--
-- 1) Chat announcements: Legendary and above only (Epic no longer announced).
-- 2) The exclusive Jeti fruit (Ocean Pearl, Poseidon, Abyss) and pets (Golden Turtle,
--    Thunder Shark, Eclipse Leviathan) are now real items: a caught fruit is also a seed
--    (mutation rolled as for a roll) that grows and pays like any fruit of its rarity, and a
--    caught pet joins the player's pets and can be equipped. They still come ONLY from
--    fishing: rolls pick from source = 'roll' fruits and the Jeti "egg" is not in the shop.
--    Pet abilities (owner approved): Golden Turtle coin +18%, Thunder Shark growth +40%,
--    Eclipse Leviathan fruit luck +35%.
-- 3) public.admin_grant: the owner (admin) can give HIMSELF any fruit (any mutation), any
--    pet (shiny or not) or any Jeti catch, to test the real flow. The owner's account is
--    then marked as a test account, so leaderboards, announcements and finder numbers
--    never include admin-granted items (the owner's finder numbers are removed).
-- ============================================================================
update public.cfg_game set value = '"legendary"' where key = 'announce_min_rarity';

alter table public.cfg_fruits add column if not exists source text not null default 'roll'
  check (source in ('roll', 'jetty'));
insert into public.cfg_fruits (id, idx, name, rarity, source) values
  ('jeti-ocean-pearl', 48, 'Ocean Pearl Fruit', 'legendary', 'jetty'),
  ('jeti-poseidon',    49, 'Poseidon Fruit',    'mythic',    'jetty'),
  ('jeti-abyss',       50, 'Abyss Fruit',       'secret',    'jetty')
on conflict (id) do nothing;

alter table public.cfg_eggs add column if not exists shop boolean not null default true;
insert into public.cfg_eggs (egg, name, price, price_is_final, shop) values ('jetty', 'Jeti Rimba', 0, true, false)
on conflict (egg) do nothing;
insert into public.cfg_pets (id, name, egg, rarity, ability_type, ability_value) values
  ('golden-turtle',     'Golden Turtle',     'jetty', 'legendary', 'coin',      18),
  ('thunder-shark',     'Thunder Shark',     'jetty', 'mythic',    'growth',    40),
  ('eclipse-leviathan', 'Eclipse Leviathan', 'jetty', 'secret',    'fruitLuck', 35)
on conflict (id) do nothing;

-- Jeti item 24-29 -> the real fruit seed or pet. Returns what was given (or why not).
create or replace function private.jetty_reward(u uuid, idx int) returns jsonb
language plpgsql volatile set search_path = '' as $$
declare f text; p text; m text; x numeric; total numeric; mm record; ab record; c int; pid bigint; sh boolean;
begin
  if idx not between 24 and 29 then return '{}'::jsonb; end if;
  if idx % 2 = 0 then
    f := (array['jeti-ocean-pearl', 'jeti-poseidon', 'jeti-abyss'])[(idx - 24) / 2 + 1];
    select * into ab from private.ability(u);
    select sum(o.odds) into total from private.mutation_odds(ab.a_type, ab.a_value) o;
    x := private.rand() * total;
    for mm in select * from private.mutation_odds(ab.a_type, ab.a_value) o order by o.sort loop
      m := coalesce(m, mm.mutation);
      x := x - mm.odds;
      if x < 0 then m := mm.mutation; exit; end if;
    end loop;
    insert into public.player_seeds (user_id, fruit_id, mutation, count, last_at)
    values (u, f, m, 0, now()) on conflict do nothing;
    update public.player_seeds set count = count + 1, last_at = now()
     where user_id = u and fruit_id = f and mutation = m and count < 999 returning count into c;
    if c is null then return jsonb_build_object('seed', jsonb_build_object('fruit', f, 'mutation', m, 'full', true)); end if;
    insert into public.player_discoveries as d (user_id, fruit_id, mutation) values (u, f, m)
    on conflict (user_id, fruit_id, mutation) do update set total = d.total + 1;
    update public.player_state set revision = revision + 1 where user_id = u;
    return jsonb_build_object('seed', jsonb_build_object('fruit', f, 'mutation', m, 'count', c));
  end if;
  p := (array['golden-turtle', 'thunder-shark', 'eclipse-leviathan'])[(idx - 25) / 2 + 1];
  if (select count(*) from public.player_pets x where x.user_id = u) >= (private.cfg('pet_max_owned'))::int then
    return jsonb_build_object('pet', jsonb_build_object('id', p, 'full', true));
  end if;
  sh := private.rand() * 100 < (private.cfg('shiny_odds'))::numeric;  -- independent, cosmetic only
  insert into public.player_pets (user_id, pet_id, shiny) values (u, p, sh) returning id into pid;
  if (select s.equipped_pet from public.player_state s where s.user_id = u) is null then
    update public.player_state set equipped_pet = pid where user_id = u;
    perform private.apply_ability(u, (extract(epoch from clock_timestamp()) * 1000)::bigint);
  end if;
  update public.player_state set revision = revision + 1 where user_id = u;
  return jsonb_build_object('pet', jsonb_build_object('id', p, 'shiny', sh));
end $$;
revoke all on function private.jetty_reward(uuid, int) from public;

-- Owner test prizes: any fruit / pet / Jeti catch, given to the owner's own account only.
create or replace function public.admin_grant(p_kind text, p_item text, p_mutation text default 'normal', p_shiny boolean default false)
returns jsonb language plpgsql volatile security definer set search_path = '' as $$
#variable_conflict use_column
declare uid uuid := private.require_user(); fr public.cfg_fruits; pt public.cfg_pets; c int; pid bigint; r jsonb; i int;
begin
  if not private.is_admin(uid) then return jsonb_build_object('error', 'Action unavailable.'); end if;
  if not private.rate_ok(uid, 'admin_grant', 60, interval '1 minute') then
    return jsonb_build_object('error', 'Terlalu banyak permintaan. Perlahan sedikit.');
  end if;
  -- admin-granted items never count: this account becomes a test account
  update public.player_profiles set is_test = true where user_id = uid and not is_test;
  delete from public.finder_ranks where user_id = uid;
  delete from private.leaderboard_cache;
  if p_kind = 'fruit' then
    select * into fr from public.cfg_fruits where id = p_item;
    if fr.id is null or not exists (select 1 from public.cfg_mutations where mutation = p_mutation) then
      return jsonb_build_object('error', 'Item tidak wujud.');
    end if;
    insert into public.player_seeds (user_id, fruit_id, mutation, count, last_at)
    values (uid, fr.id, p_mutation, 0, now()) on conflict do nothing;
    update public.player_seeds set count = count + 1, last_at = now()
     where user_id = uid and fruit_id = fr.id and mutation = p_mutation and count < 999 returning count into c;
    if c is null then return jsonb_build_object('error', 'Stok benih ini sudah penuh (999).'); end if;
    insert into public.player_discoveries as d (user_id, fruit_id, mutation) values (uid, fr.id, p_mutation)
    on conflict (user_id, fruit_id, mutation) do update set total = d.total + 1;
    r := jsonb_build_object('seed', jsonb_build_object('fruit', fr.id, 'rarity', fr.rarity, 'mutation', p_mutation, 'count', c));
  elsif p_kind = 'pet' then
    select * into pt from public.cfg_pets where id = p_item;
    if pt.id is null then return jsonb_build_object('error', 'Item tidak wujud.'); end if;
    if (select count(*) from public.player_pets x where x.user_id = uid) >= (private.cfg('pet_max_owned'))::int then
      return jsonb_build_object('error', 'Senarai pet penuh.');
    end if;
    insert into public.player_pets (user_id, pet_id, shiny) values (uid, pt.id, coalesce(p_shiny, false)) returning id into pid;
    r := jsonb_build_object('pet', jsonb_build_object('id', pt.id, 'rarity', pt.rarity, 'shiny', coalesce(p_shiny, false)));
  elsif p_kind = 'jetty' then
    if coalesce(p_item, '') !~ '^[0-9]{1,2}$' or p_item::int > 29 then return jsonb_build_object('error', 'Item tidak wujud.'); end if;
    i := p_item::int;
    insert into private.jetty_player (uid) values (uid) on conflict do nothing;
    insert into private.jetty_bag as b (uid, item, qty, best, worth) values (uid, i, 1, 0, 0)
      on conflict (uid, item) do update set qty = b.qty + 1;
    r := jsonb_build_object('catch', jsonb_build_object('id', i) || private.jetty_reward(uid, i));
  else
    return jsonb_build_object('error', 'Item tidak wujud.');
  end if;
  update public.player_state set revision = revision + 1 where user_id = uid;
  insert into private.moderation_log (admin_id, action, target_id, reason) values (uid, 'grant', uid, p_kind || ':' || p_item);
  return r || jsonb_build_object('ok', true);
end $$;
revoke all on function public.admin_grant(text, text, text, boolean) from public;
do $$ begin
  execute 'grant execute on function public.admin_grant(text, text, text, boolean) to authenticated';
exception when undefined_object then null; end $$;

-- Rolls pick only roll fruits; the shop hatches only shop eggs (otherwise unchanged).
CREATE OR REPLACE FUNCTION private.play_core(p_uid uuid, p_type text, a jsonb)
 RETURNS jsonb
 LANGUAGE plpgsql
 SET search_path TO ''
AS $function$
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
    -- A request may arrive up to roll_grace_ms early (network delay), but the
    -- next roll is still counted from the scheduled time, so the average rate
    -- can never beat one roll per cooldown.
    if now() < st.next_roll_at - make_interval(secs => (private.cfg('roll_grace_ms'))::numeric / 1000) then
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
    select count(*) into v_n from public.cfg_fruits f where f.rarity = v_rarity and f.source = 'roll';
    -- 2) then a random fruit of that rarity
    select f.id into v_fruit from public.cfg_fruits f where f.rarity = v_rarity and f.source = 'roll'
     order by f.idx offset floor(private.rand() * v_n)::int limit 1;
    -- 3) mutation, independently
    select sum(o.odds) into total from private.mutation_odds(ab.a_type, ab.a_value) o;
    x := private.rand() * total;
    for mm in select * from private.mutation_odds(ab.a_type, ab.a_value) o order by o.sort loop
      v_mut := coalesce(v_mut, mm.mutation);
      x := x - mm.odds;
      if x < 0 then v_mut := mm.mutation; exit; end if;
    end loop;

    update public.player_state set next_roll_at = greatest(now(), st.next_roll_at) + make_interval(secs => v_cd / 1000.0) where user_id = p_uid;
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
    if private.announced(v_rarity) then
      insert into public.rare_finds (user_id, kind, fruit_id, mutation, rarity) values (p_uid, 'fruit', v_fruit, v_mut, v_rarity);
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
    if jsonb_typeof(a->'egg') <> 'string' or not exists (select 1 from public.cfg_eggs e where e.egg = a->>'egg' and e.shop) then
      raise exception using errcode = 'P0001', message = fail;
    end if;
    select e.price into v_price from public.cfg_eggs e where e.egg = a->>'egg';
    if now() < st.next_hatch_at then
      raise exception using errcode = 'P0001', message = 'Hatch cooling down';
    end if;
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
    update public.player_state set next_hatch_at = now() + make_interval(secs => (private.cfg('hatch_cooldown_ms'))::numeric / 1000)
     where user_id = p_uid;
    insert into public.player_pets (user_id, pet_id, shiny) values (p_uid, pet.id, v_shiny) returning id into v_pet;
    -- pet announcements use the pet's rarity only; shiny is never announced
    if private.announced(v_rarity) then
      insert into public.rare_finds (user_id, kind, pet_id, rarity) values (p_uid, 'pet', pet.id, v_rarity);
    end if;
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
end $function$;

-- Jeti catch: exclusive items also become the real seed / pet (otherwise unchanged).
CREATE OR REPLACE FUNCTION public.jetty(p_action text, p_args jsonb)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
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
      -- Exclusive Jeti fruit and pets also become a real seed / pet (plant it, equip it).
      result := jsonb_build_object('catch', jsonb_build_object('id', idx, 'weight', w)
                  || case when idx >= 24 then private.jetty_reward(u, idx) else '{}'::jsonb end, 'bonus', bonus);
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
end $function$;

-- Signed-in players only (Supabase grants new functions to anon by default).
do $$ begin
  execute 'revoke execute on function public.admin_grant(text, text, text, boolean) from anon';
  execute 'revoke execute on function public.finders(bigint) from anon';
exception when undefined_object then null; end $$;
