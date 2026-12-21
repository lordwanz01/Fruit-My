-- ============================================================================
-- FRUIT MY · Pet album (owner request 2026-12-21)
--
-- A permanent record of every pet kind a player has ever hatched, normal and
-- Shiny separately (14 + 14 = 28 album slots). Selling a pet does not remove it
-- from the album. Rows are written only by a trigger on player_pets, never by
-- the client. Pet achievements now count the album instead of the pets owned
-- right now, so selling a pet never takes progress away.
-- ============================================================================
create table if not exists public.player_pet_found (
  user_id  uuid not null references auth.users(id) on delete cascade,
  pet_id   text not null references public.cfg_pets(id),
  shiny    boolean not null default false,
  first_at timestamptz not null default now(),
  primary key (user_id, pet_id, shiny)
);
alter table public.player_pet_found enable row level security;
revoke all on public.player_pet_found from anon, authenticated;

create or replace function private.pet_found() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  insert into public.player_pet_found (user_id, pet_id, shiny)
  values (new.user_id, new.pet_id, new.shiny) on conflict do nothing;
  return new;
end $$;
revoke all on function private.pet_found() from public;
drop trigger if exists player_pets_found on public.player_pets;
create trigger player_pets_found after insert on public.player_pets
  for each row execute function private.pet_found();

-- Backfill: pets owned now, and pets announced earlier (sold since).
insert into public.player_pet_found (user_id, pet_id, shiny, first_at)
select x.user_id, x.pet_id, x.shiny, min(x.hatched_at) from public.player_pets x
group by 1, 2, 3 on conflict do nothing;
insert into public.player_pet_found (user_id, pet_id, shiny, first_at)
select r.user_id, r.pet_id, false, min(r.found_at) from public.rare_finds r
where r.pet_id is not null and exists (select 1 from public.cfg_pets c where c.id = r.pet_id)
group by 1, 2 on conflict do nothing;

-- Two album achievements with titles (cosmetic only).
update public.cfg_game set value = value || '[{"id":"album_nature","metric":"album_nature","goal":7,"title":true},{"id":"album_celestial","metric":"album_celestial","goal":7,"title":true}]'::jsonb
where key = 'achievements' and not value @> '[{"id":"album_nature"}]'::jsonb;

-- Garden state: adds 'petsFound' (otherwise unchanged from 20270112).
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
      select jsonb_agg(jsonb_build_object('id', x.pet_id, 'shiny', x.shiny, 'nick', x.nickname) order by x.id)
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
        'collectedAt', private.ms(pl.collected_at),
        'cycle', case when pl.fruit_id is null or pl.grow_ms is null then null else jsonb_build_object(
          'duration', pl.grow_ms, 'rate', pl.rate, 'matureAt', private.ms(pl.mature_at),
          'at', private.ms(pl.accrual_at), 'earned', pl.earned, 'partial', pl.partial) end)
        order by pl.plot)
      from public.player_plots pl where pl.user_id = p_uid),
    'tutorial', coalesce((
      select jsonb_agg(t.step order by c.sort) from public.player_tutorial t
      join public.cfg_tutorial_steps c on c.step = t.step where t.user_id = p_uid), '[]'::jsonb),
    'fastRoll', exists (select 1 from public.entitlements e where e.user_id = p_uid and e.product = 'fast_roll')
  )
  from public.player_profiles p join public.player_state st on st.user_id = p.user_id
  where p.user_id = p_uid
$$;

-- Achievement numbers: pets come from the album (otherwise unchanged from 20270113).
create or replace function private.ach_stats(u uuid) returns jsonb
language sql stable set search_path = '' as $$
  select jsonb_build_object(
    'rolls', st.rolls, 'plants', st.plants_total, 'collects', st.collects_total,
    'income', st.income_total, 'level', st.level,
    'plots', (select count(*) from public.player_plots x where x.user_id = u and x.unlocked),
    'fruits', (select count(distinct d.fruit_id) from public.player_discoveries d where d.user_id = u),
    'mutations', (select count(distinct d.mutation) from public.player_discoveries d where d.user_id = u),
    'top_fruit', coalesce((select max(r.sort) from public.player_discoveries d join public.cfg_fruits f on f.id = d.fruit_id
                            join public.cfg_rarities r on r.rarity = f.rarity where d.user_id = u), -1),
    'void', (select count(*) from public.player_discoveries d where d.user_id = u and d.mutation = 'void'),
    'hatches', (select count(*) from public.coin_transactions c where c.user_id = u and c.reason = 'hatch_egg'),
    'pet_kinds', (select count(distinct x.pet_id) from public.player_pet_found x where x.user_id = u),
    'top_pet', coalesce((select max(r.sort) from public.player_pet_found x join public.cfg_pets c on c.id = x.pet_id
                          join public.cfg_rarities r on r.rarity = c.rarity where x.user_id = u), -1),
    'shiny', (select count(*) from public.player_pet_found x where x.user_id = u and x.shiny),
    'album_nature', (select count(distinct x.pet_id) from public.player_pet_found x join public.cfg_pets c on c.id = x.pet_id
                      where x.user_id = u and c.egg = 'nature'),
    'album_celestial', (select count(distinct x.pet_id) from public.player_pet_found x join public.cfg_pets c on c.id = x.pet_id
                         where x.user_id = u and c.egg = 'celestial'),
    'fish_kinds', (select count(*) from private.jetty_bag b where b.uid = u and b.item < 24),
    'fish_prize', (select count(*) from private.jetty_bag b where b.uid = u and b.item >= 24),
    'fish_rare', (select count(*) from public.rare_finds r where r.user_id = u and r.kind = 'jetty'),
    'friends', (select count(*) from public.friendships f where f.status = 'accepted' and (f.user_lo = u or f.user_hi = u)),
    'likes', p.likes_total,
    'streak', coalesce((select l.streak from private.login_streak l where l.uid = u), 0))
  from public.player_state st join public.player_profiles p on p.user_id = st.user_id
  where st.user_id = u
$$;
revoke all on function private.ach_stats(uuid) from public;
