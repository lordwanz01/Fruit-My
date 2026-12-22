-- ============================================================================
-- FRUIT MY · Income every 5 seconds + Fruit Index discoveries (owner approved 2026-12-22)
--
-- * Coins are now paid every 5 s instead of every 10 s. Rates stay "coins per 10 s"
--   (income_basis_sec), so income per hour is unchanged: Common pays 0.5 coin per
--   5 s (fractions carry over), Secret 150 per 5 s. Earned fractions already stored
--   keep their value (same unit as before).
-- * state_json gains 'found': every fruit + mutation the player has ever owned, so the
--   Index can keep undiscovered fruits hidden.
-- ============================================================================
insert into public.cfg_game values
  ('income_tick_sec', '5', 'Coins are paid every N seconds.'),
  ('income_basis_sec', '10', 'Fruit income rates are coins per N seconds (cfg_rarities.coins_per_10s).')
on conflict (key) do update set value = excluded.value, note = excluded.note;

create or replace function private.plot_status(pl public.player_plots, p_now bigint) returns private.plot_calc
language plpgsql stable set search_path = '' as $$
declare
  r private.plot_calc;
  tick constant bigint := (private.cfg('income_tick_sec'))::bigint * 1000;
  cap constant bigint := coalesce(pl.cap_ms, (private.cfg('offline_income_cap_sec'))::bigint * 1000);
  -- income rates are coins per 10 s (income_basis_sec); coins are paid every income_tick_sec (5 s)
  unit constant numeric := coalesce((private.cfg('income_basis_sec'))::bigint, 10) * 1000 * 1000;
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
  unit constant numeric := coalesce((private.cfg('income_basis_sec'))::bigint, 10) * 1000 * 1000;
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
    earned = mod(s.earned, unit), partial = s.partial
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
    -- Fruit Index: every fruit + mutation this player has ever had (rolls, seeds, planted).
    'found', coalesce((select jsonb_agg(distinct k) from (
        select d.fruit_id || '|' || d.mutation k from public.player_discoveries d where d.user_id = p_uid
        union select s.fruit_id || '|' || s.mutation from public.player_seeds s where s.user_id = p_uid
        union select pl.fruit_id || '|' || pl.mutation from public.player_plots pl where pl.user_id = p_uid and pl.fruit_id is not null) f), '[]'::jsonb),
    'freeEgg', private.free_egg(p_uid),
    'fastRoll', exists (select 1 from public.entitlements e where e.user_id = p_uid and e.product = 'fast_roll')
  )
  from public.player_profiles p join public.player_state st on st.user_id = p.user_id
  where p.user_id = p_uid
$$;
