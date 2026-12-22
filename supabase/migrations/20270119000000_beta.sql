-- ============================================================================
-- FRUIT MY · Beta (owner request 2026-12-22)
--
-- The soft launch is a Beta: the game shows a BETA label, and progress will be
-- reset at the official launch. Everyone who plays during the Beta earns the
-- cosmetic title "Perintis Beta" (achievement beta_pioneer). It gives no coins,
-- items or luck, and it is kept through the launch reset.
-- cfg_game 'beta' {"on":true} while the Beta runs; set "on" to false at launch.
-- ============================================================================
insert into public.cfg_game values ('beta', '{"on":true}', 'Beta: BETA label, and the Perintis Beta title for everyone who plays (owner only)')
on conflict (key) do nothing;

update public.cfg_game set value = value || '[{"id":"beta_pioneer","metric":"beta","goal":1,"title":true}]'::jsonb
 where key = 'achievements' and not value @> '[{"id":"beta_pioneer"}]'::jsonb;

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
    'streak', coalesce((select l.streak from private.login_streak l where l.uid = u), 0),
    -- 1 while the Beta is running: everyone who plays the Beta earns "Perintis Beta".
    'beta', case when coalesce((private.cfg('beta') ->> 'on')::boolean, false) then 1 else 0 end)
  from public.player_state st join public.player_profiles p on p.user_id = st.user_id
  where st.user_id = u
$$;

create or replace function public.server_status() returns jsonb
language sql stable security definer set search_path = '' as $$
  select jsonb_build_object(
    'now', private.ms(now()),
    'maintenance', jsonb_build_object('on', coalesce((private.cfg('maintenance') ->> 'on')::boolean, false),
                                      'message', coalesce(private.cfg('maintenance') ->> 'message', '')),
    'beta', coalesce((private.cfg('beta') ->> 'on')::boolean, false),
    'notice', (select jsonb_build_object('id', n.id, 'text', n.body, 'until', private.ms(n.expires_at))
                 from private.server_notices n where n.expires_at > now() order by n.id desc limit 1))
$$;

-- Players already in the Beta get the title now.
insert into public.player_achievements (user_id, id)
select st.user_id, 'beta_pioneer' from public.player_state st
 where coalesce((private.cfg('beta') ->> 'on')::boolean, false)
on conflict do nothing;
