-- ============================================================================
-- FRUIT MY · global chat announcements (requested by the owner 2026-12-21)
--
--   * fruit rolls of Epic rarity and above are announced (was Legendary+),
--     with the player's name, the fruit and its mutation
--   * pet hatches of Epic rarity and above are announced too, with the pet's
--     name and rarity. Shiny is never announced or mentioned (owner's rule).
--   * the lowest announced rarity is a setting: cfg_game 'announce_min_rarity'
-- Only private.play (two inserts), rare_finds and chat_recent change.
-- ============================================================================

insert into public.cfg_game values
  ('announce_min_rarity', '"epic"', 'Rolls and pet hatches of this rarity or rarer are announced in global chat')
on conflict (key) do update set value = excluded.value, note = excluded.note;

alter table public.rare_finds
  add column kind text not null default 'fruit' check (kind in ('fruit', 'pet')),
  add column pet_id text references public.cfg_pets(id),
  alter column fruit_id drop not null,
  alter column mutation drop not null,
  add constraint rare_finds_kind_ok check (
    (kind = 'fruit' and fruit_id is not null and mutation is not null and pet_id is null) or
    (kind = 'pet' and pet_id is not null and fruit_id is null and mutation is null));

create or replace function private.announced(p_rarity text) returns boolean
language sql stable set search_path = '' as $$
  select (select r.sort from public.cfg_rarities r where r.rarity = p_rarity)
      >= (select r.sort from public.cfg_rarities r where r.rarity = private.cfg('announce_min_rarity') #>> '{}')
$$;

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
end $$;

create or replace function public.chat_recent(p_after bigint default 0, p_after_rare bigint default 0) returns jsonb
language plpgsql volatile security definer set search_path = '' as $$
declare uid uuid := private.require_user(); s private.sanctions;
begin
  if not private.rate_ok(uid, 'chat_read', 60, interval '1 minute') then
    return jsonb_build_object('error', 'Too many requests. Please slow down.');
  end if;
  select * into s from private.sanctions where user_id = uid;
  return jsonb_build_object(
    'messages', coalesce((select jsonb_agg(x.j order by x.id) from (
      select m.id, jsonb_build_object('id', m.id, 'publicId', p.public_id, 'username', p.username,
               'text', m.body, 'at', private.ms(m.created_at), 'mine', m.user_id = uid) j
        from public.chat_messages m join public.player_profiles p on p.user_id = m.user_id
       where m.id > coalesce(p_after, 0) and not m.hidden and not private.is_banned(m.user_id)
         and not exists (select 1 from public.player_blocks k where k.blocker_id = uid and k.blocked_id = m.user_id)
       order by m.id desc limit 50) x), '[]'::jsonb),
    'rare', coalesce((select jsonb_agg(x.j order by x.id) from (
      select r.id, jsonb_build_object('id', r.id, 'publicId', p.public_id, 'username', p.username, 'kind', r.kind,
               'fruit', r.fruit_id, 'mutation', r.mutation, 'pet', r.pet_id, 'rarity', r.rarity, 'at', private.ms(r.found_at)) j
        from public.rare_finds r join public.player_profiles p on p.user_id = r.user_id
       where r.id > coalesce(p_after_rare, 0) and r.found_at > now() - interval '24 hours'
         and not p.is_test and not private.is_banned(r.user_id)
       order by r.id desc limit 20) x), '[]'::jsonb),
    'canSend', not private.is_guest(uid),
    'mutedUntil', private.ms(case when s.muted_until > now() then s.muted_until end),
    'admin', private.is_admin(uid));
end $$;

revoke all on function private.play(uuid, text, jsonb), private.announced(text) from public;
do $$ begin
  execute 'revoke all on function private.play(uuid, text, jsonb), private.announced(text) from anon, authenticated';
  execute 'revoke execute on function public.chat_recent(bigint, bigint) from anon';
  execute 'grant execute on function public.chat_recent(bigint, bigint) to authenticated';
exception when undefined_object then null; end $$;
revoke execute on function public.chat_recent(bigint, bigint) from public;
