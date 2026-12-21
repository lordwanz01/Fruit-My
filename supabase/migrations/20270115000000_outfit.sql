-- ============================================================================
-- FRUIT MY · Farmer outfit colour on the player card (owner request 2026-12-21)
--
-- The outfit colour is the character's existing 'main' colour (saved by the
-- 'color' garden action, which already checks the part and the #rrggbb value).
-- Visitors now see it: the card returns it as 'outfit' (otherwise unchanged
-- from 20270113). Cosmetic only.
-- ============================================================================
create or replace function private.card(p_uid uuid, p_viewer uuid) returns jsonb
language sql stable set search_path = '' as $$
  select jsonb_build_object(
    'publicId', p.public_id, 'username', p.username, 'level', st.level,
    'gender', coalesce(p.character ->> 'gender', 'male'),
    'outfit', p.character -> 'colors' ->> 'main',
    'pet', (select jsonb_build_object('id', x.pet_id, 'shiny', x.shiny, 'nick', x.nickname)
              from public.player_pets x where x.user_id = p.user_id and x.id = st.equipped_pet),
    'title', p.title,
    'badges', (select count(*) from public.player_achievements a where a.user_id = p.user_id),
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
