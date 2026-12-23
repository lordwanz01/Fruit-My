-- FRUIT MY · Player statistics in the profile (owner request 2026-12-23), and the
-- decoration shop closed until new decoration art is ready (owner request 2026-12-23).
-- Time played is counted by the game's heartbeat (once a minute while the game is
-- visible); everything else comes from records the server already keeps.

alter table public.player_state add column if not exists play_seconds bigint not null default 0;
alter table public.player_state add column if not exists last_beat_at timestamptz;

create or replace function public.heartbeat() returns jsonb
language plpgsql security definer set search_path = '' as $$
declare uid uuid := private.require_user();
begin
  update public.player_profiles set last_online_at = now()
   where user_id = uid and last_online_at < now() - interval '30 seconds';
  -- a beat within 2 minutes of the last one adds the time between them (at most 2 min)
  update public.player_state set
    play_seconds = play_seconds + case when last_beat_at > now() - interval '120 seconds'
                     then least(120, extract(epoch from now() - last_beat_at))::bigint else 0 end,
    last_beat_at = now()
   where user_id = uid and (last_beat_at is null or last_beat_at < now() - interval '45 seconds');
  return jsonb_build_object('now', private.ms(now()));
end $$;

create or replace function public.player_stats() returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare u uuid := private.require_user();
begin
  if not private.rate_ok(u, 'stats', 20, interval '1 minute') then
    return jsonb_build_object('error', 'Terlalu banyak permintaan. Perlahan sedikit.');
  end if;
  return (select jsonb_build_object(
    'joined', private.ms(p.created_at),
    'playSeconds', s.play_seconds,
    'rolls', s.rolls, 'level', s.level, 'plants', s.plants_total, 'collects', s.collects_total,
    'gardenIncome', s.income_total,
    'coinsEarned', (select coalesce(sum(delta), 0) from public.coin_transactions where user_id = u and delta > 0 and not admin_grant),
    'coinsSpent', (select coalesce(-sum(delta), 0) from public.coin_transactions where user_id = u and delta < 0),
    'fruitsFound', (select count(distinct fruit_id) from public.player_discoveries where user_id = u),
    'fruitsTotal', (select count(*) from public.cfg_fruits),
    'combosFound', (select count(*) from public.player_discoveries where user_id = u),
    'combosTotal', (select count(*) * (select count(*) from public.cfg_mutations) from public.cfg_fruits),
    'bestFruit', (select jsonb_build_object('fruit', d.fruit_id, 'name', f.name, 'rarity', f.rarity, 'mutation', d.mutation, 'at', private.ms(d.first_at))
                    from public.player_discoveries d join public.cfg_fruits f on f.id = d.fruit_id
                    join public.cfg_rarities r on r.rarity = f.rarity join public.cfg_mutations m on m.mutation = d.mutation
                   where d.user_id = u order by r.sort desc, m.sort desc, d.first_at limit 1),
    'petsFound', (select count(distinct pet_id) from public.player_pet_found where user_id = u),
    'petsTotal', (select count(*) from public.cfg_pets),
    'shiny', (select count(*) from public.player_pet_found where user_id = u and shiny),
    'bestPet', (select jsonb_build_object('pet', x.pet_id, 'name', c.name, 'rarity', c.rarity, 'shiny', x.shiny, 'at', private.ms(x.first_at))
                  from public.player_pet_found x join public.cfg_pets c on c.id = x.pet_id join public.cfg_rarities r on r.rarity = c.rarity
                 where x.user_id = u order by r.sort desc, x.shiny desc, x.first_at limit 1),
    'rareFinds', (select count(*) from public.rare_finds where user_id = u),
    'bestFish', (select jsonb_build_object('item', b.item, 'weight', b.best) from private.jetty_bag b
                  where b.uid = u and b.item < 24 and b.best > 0 order by b.best desc limit 1))
    from public.player_state s join public.player_profiles p on p.user_id = s.user_id where s.user_id = u);
end $$;
revoke all on function public.player_stats() from public, anon;
grant execute on function public.player_stats() to authenticated;

-- Decoration shop closed until the new art is ready. Owned decorations stay saved.
insert into public.cfg_game (key, value) values ('decor_shop_open', 'false')
on conflict (key) do update set value = 'false';
do $$
declare d text; n text;
begin
  d := pg_get_functiondef('private.garden_plus(uuid,text,jsonb)'::regprocedure);
  if position('decor_shop_open' in d) = 0 then
    n := replace(d, E'  when ''decorBuy'' then\n',
      E'  when ''decorBuy'' then\n    if not coalesce((private.cfg(''decor_shop_open''))::boolean, false) then\n'
      || E'      raise exception using errcode = ''P0001'', message = ''Kedai hiasan ditutup sementara.'';\n    end if;\n');
    if n = d then raise exception 'garden_plus decor patch did not apply'; end if;
    execute n;
  end if;
end $$;
