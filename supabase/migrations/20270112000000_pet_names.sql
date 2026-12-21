-- ============================================================================
-- FRUIT MY · Pet names (owner request 2026-12-21)
--
-- A player can give each of their pets a name (1-16 letters, numbers, spaces,
-- - _ ' .), checked against the same blocked-word list as usernames. The name is
-- cosmetic only: it is returned in the garden state ('nick') and on the player
-- card that visitors see. pet_rename is rate limited and only touches the
-- caller's own pet; it does not change the garden revision.
-- ============================================================================
alter table public.player_pets add column if not exists nickname text;
do $$ begin
  alter table public.player_pets add constraint player_pets_nickname_ok
    check (nickname is null or (char_length(nickname) between 1 and 16 and nickname !~ '[\r\n\t]'));
exception when duplicate_object then null; end $$;

-- Garden state: pets carry their name (otherwise unchanged).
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

-- Player card (visits, friends, search): the equipped pet's name too (otherwise unchanged).
create or replace function private.card(p_uid uuid, p_viewer uuid) returns jsonb
language sql stable set search_path = '' as $$
  select jsonb_build_object(
    'publicId', p.public_id, 'username', p.username, 'level', st.level,
    'gender', coalesce(p.character ->> 'gender', 'male'),
    'pet', (select jsonb_build_object('id', x.pet_id, 'shiny', x.shiny, 'nick', x.nickname)
              from public.player_pets x where x.user_id = p.user_id and x.id = st.equipped_pet),
    'online', p.last_online_at > now() - make_interval(secs => (private.cfg('online_window_sec'))::int),
    'likes', p.likes_total,
    'guest', private.is_guest(p.user_id),
    'self', p.user_id = p_viewer,
    'friend', (select f.status from public.friendships f
                where f.user_lo = least(p.user_id, p_viewer) and f.user_hi = greatest(p.user_id, p_viewer)),
    'requestedByMe', exists (select 1 from public.friendships f
                where f.user_lo = least(p.user_id, p_viewer) and f.user_hi = greatest(p.user_id, p_viewer)
                  and f.status = 'pending' and f.requested_by = p_viewer),
    'blocked', exists (select 1 from public.player_blocks k where k.blocker_id = p_viewer and k.blocked_id = p.user_id))
  from public.player_profiles p join public.player_state st on st.user_id = p.user_id
  where p.user_id = p_uid
$$;

create or replace function public.pet_rename(p_index int, p_pet_id text, p_name text) returns jsonb
language plpgsql volatile security definer set search_path = '' as $$
declare uid uuid := private.require_user(); v_pet bigint; v_type text; n text;
begin
  if not private.rate_ok(uid, 'pet_rename', 10, interval '1 minute') then
    return jsonb_build_object('error', 'Too many requests. Please slow down.');
  end if;
  if p_index is null or p_index < 0 or p_index > 9999 then return jsonb_build_object('error', 'Pet not found.'); end if;
  select x.id, x.pet_id into v_pet, v_type from public.player_pets x
   where x.user_id = uid order by x.id offset p_index limit 1;
  if v_pet is null or v_type is distinct from p_pet_id then return jsonb_build_object('error', 'Pet not found.'); end if;
  n := regexp_replace(btrim(coalesce(p_name, '')), '\s+', ' ', 'g');
  if n = '' then
    update public.player_pets set nickname = null where id = v_pet;
    return jsonb_build_object('ok', true, 'nick', null);
  end if;
  if char_length(n) > 16 or n !~ '^[[:alnum:] _''.-]+$' then
    return jsonb_build_object('error', 'Use 1-16 letters, numbers or spaces.');
  end if;
  if private.name_is_blocked(n) then return jsonb_build_object('error', 'Please choose a different name.'); end if;
  update public.player_pets set nickname = n where id = v_pet;
  return jsonb_build_object('ok', true, 'nick', n);
end $$;
revoke all on function public.pet_rename(int, text, text) from public;
do $$ begin
  execute 'revoke all on function public.pet_rename(int, text, text) from anon';
  execute 'grant execute on function public.pet_rename(int, text, text) to authenticated';
exception when undefined_object then null; end $$;
