-- ============================================================================
-- FRUIT MY · Gua Kristal gameplay (owner approved 2026-12-25)
--
-- * 30 rocks a day (Malaysia time). Each rock takes three timed hits. The server chooses
--   where the good zone is for every hit, receives WHEN the player hit, and works out itself
--   which hits were on time; three good hits double the crystals.
-- * The server draws the find. Crystals (kept in private.cave_player.stock) can be sold:
--   20 / 40 / 100 / 300 / 1,500 coins. Exclusive fruits become real seeds and exclusive pets
--   real pets, as for Jeti Rimba: Legendary 0.2 %, Mythic 0.03 %, Secret 0.005 % each.
-- * They come only from the cave: rolls use source = 'roll' fruits, and the cave "egg" is not
--   in the shop. Pet abilities equal the approved Jeti exclusives of the same rarity.
-- * Finds made before this update stay in the collection (counts) and never become stock.
-- * public.cave_step (first version) no longer gives anything.
-- ============================================================================
insert into public.cfg_game (key, value, note) values ('cave',
  '{"daily":30,"prices":[20,40,100,300,1500],"odds":[43500,27000,16200,8530,4300,200,30,5,200,30,5],"window":10,"periods":[1700,1450,1200]}',
  'Gua Kristal: rocks per day, crystal prices, chances per 100,000 (item order of play/v1/src/cave.js), half width of the good zone (0-100), marker sweep in ms per hit.')
on conflict (key) do update set value = excluded.value, note = excluded.note;

alter table public.cfg_fruits drop constraint if exists cfg_fruits_source_check;
alter table public.cfg_fruits add constraint cfg_fruits_source_check check (source in ('roll', 'jetty', 'cave'));
insert into public.cfg_fruits (id, idx, name, rarity, source) values
  ('gua-amber-cempedak', 51, 'Amber Cempedak', 'legendary', 'cave'),
  ('gua-ruby-rambutan',  52, 'Ruby Rambutan',  'mythic',    'cave'),
  ('gua-onyx-manggis',   53, 'Onyx Manggis',   'secret',    'cave')
on conflict (id) do nothing;
insert into public.cfg_eggs (egg, name, price, price_is_final, shop) values ('cave', 'Gua Kristal', 0, true, false)
on conflict (egg) do nothing;
insert into public.cfg_pets (id, name, egg, rarity, ability_type, ability_value) values
  ('crystal-pangolin', 'Crystal Pangolin', 'cave', 'legendary', 'coin',      18),
  ('ruby-bat',         'Ruby Bat',         'cave', 'mythic',    'growth',    40),
  ('eclipse-tapir',    'Eclipse Tapir',    'cave', 'secret',    'fruitLuck', 35)
on conflict (id) do nothing;

alter table private.cave_player
  add column if not exists stock bigint[] not null default array_fill(0::bigint, array[5]),
  add column if not exists day date,
  add column if not exists used int not null default 0,
  add column if not exists rock uuid,
  add column if not exists zones int[],
  add column if not exists rock_at timestamptz,
  add column if not exists last_request uuid,
  add column if not exists last_reply jsonb;

-- An exclusive fruit (f) or pet (p) as a real seed / pet. One rule for Jeti and the cave.
CREATE OR REPLACE FUNCTION private.give_exclusive(u uuid, f text, p text)
 RETURNS jsonb
 LANGUAGE plpgsql
 SET search_path TO ''
AS $function$
declare m text; x numeric; total numeric; mm record; ab record; c int; pid bigint; sh boolean;
begin
  if f is not null then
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
end $function$;
revoke all on function private.give_exclusive(uuid, text, text) from public;
create or replace function private.jetty_reward(u uuid, idx int) returns jsonb
language sql volatile set search_path = '' as $$
  select case when idx not between 24 and 29 then '{}'::jsonb
    else private.give_exclusive(u,
      case when idx % 2 = 0 then (array['jeti-ocean-pearl', 'jeti-poseidon', 'jeti-abyss'])[(idx - 24) / 2 + 1] end,
      case when idx % 2 = 1 then (array['golden-turtle', 'thunder-shark', 'eclipse-leviathan'])[(idx - 25) / 2 + 1] end) end
$$;
revoke all on function private.jetty_reward(uuid, int) from public;

-- 'load'; 'finish' {request, rock, hits:[ms,ms,ms]}; 'sell' {request, items:[0..4]}.
create or replace function public.cave(p_action text, p_args jsonb default '{}'::jsonb) returns jsonb
language plpgsql volatile security definer set search_path = '' as $$
declare
  u uuid := private.require_user(); c private.cave_player; k constant jsonb := private.cfg('cave');
  today constant date := (now() at time zone 'Asia/Kuala_Lumpur')::date;
  ids constant text[] := array['gua-amber-cempedak','gua-ruby-rambutan','gua-onyx-manggis','crystal-pangolin','ruby-bat','eclipse-tapir'];
  tiers constant text[] := array['legendary','mythic','secret'];
  req uuid; result jsonb := '{}'; good jsonb := '[]'; got jsonb := '{}';
  n int; i int; t int; per int; x numeric; hits int := 0; total_ms bigint := 0; item int; qty bigint := 1; gain bigint := 0;
begin
  if not private.rate_ok(u, 'cave', 90, interval '1 minute') then
    return jsonb_build_object('error', 'Terlalu banyak permintaan. Perlahan sedikit.');
  end if;
  if p_action is null or p_action not in ('load', 'finish', 'sell') then raise exception 'invalid_request'; end if;
  if not private.session_ok(u, p_args->>'session') then
    return jsonb_build_object('error', 'Akaun anda sedang dibuka di peranti atau tab lain.', 'code', 'session_moved');
  end if;
  perform 1 from public.player_state where user_id = u for update;
  insert into private.cave_player (uid) values (u) on conflict do nothing;
  select * into strict c from private.cave_player where uid = u for update;
  if p_action <> 'load' then
    if coalesce(p_args->>'request', '') !~ '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$' then raise exception 'invalid_request'; end if;
    req := (p_args->>'request')::uuid;
    if c.last_request = req then return c.last_reply; end if;  -- a resent request gets the same answer
  end if;
  if c.day is distinct from today then c.day := today; c.used := 0; end if;

  if p_action = 'finish' then
    if c.rock is null or p_args->>'rock' is distinct from c.rock::text or c.used >= (k->>'daily')::int then
      return jsonb_build_object('error', 'Batu ini sudah tamat. Cuba batu baharu.', 'code', 'stale');
    end if;
    if jsonb_typeof(p_args->'hits') is distinct from 'array' or jsonb_array_length(p_args->'hits') <> 3
       or exists (select 1 from jsonb_array_elements(p_args->'hits') h where h::text !~ '^[0-9]{1,8}$') then
      raise exception 'invalid_request';
    end if;
    for i in 1..3 loop
      -- the marker runs 0 -> 100 -> 0 once per period, starting again at 0 for every hit
      t := (p_args->'hits'->>(i - 1))::int; total_ms := total_ms + t; per := (k->'periods'->>(i - 1))::int;
      x := (t % per)::numeric / per; x := case when x < 0.5 then 200 * x else 200 * (1 - x) end;
      if abs(x - c.zones[i]) <= (k->>'window')::numeric then hits := hits + 1; good := good || 'true'::jsonb;
      else good := good || 'false'::jsonb; end if;
    end loop;
    if clock_timestamp() < c.rock_at + (total_ms - 300) * interval '1 millisecond' then
      return jsonb_build_object('error', 'Batu ini sudah tamat. Cuba batu baharu.', 'code', 'stale');
    end if;
    x := private.rand() * 100000; item := 0;
    for i in 0..10 loop
      x := x - (k->'odds'->>i)::numeric;
      if x < 0 then item := i; exit; end if;
    end loop;
    if item < 5 then
      if hits = 3 then qty := 2; end if;
      c.stock[item + 1] := c.stock[item + 1] + qty;
    else
      n := (item - 5) % 3 + 1;
      insert into public.rare_finds (user_id, kind, fruit_id, mutation, pet_id, rarity)
      select u, 'pet', null, null, ids[item - 4], tiers[n] where item > 7;
      got := private.give_exclusive(u, case when item < 8 then ids[item - 4] end, case when item > 7 then ids[item - 4] end);
      if item < 8 then
        insert into public.rare_finds (user_id, kind, fruit_id, mutation, rarity)
        values (u, 'fruit', ids[item - 4], got->'seed'->>'mutation', tiers[n]);
      end if;
    end if;
    c.counts[item + 1] := c.counts[item + 1] + qty; c.last_item := item;
    c.used := c.used + 1; c.rock := null;
    result := jsonb_build_object('find', jsonb_build_object('item', item, 'qty', qty, 'good', good) || got);
  elsif p_action = 'sell' then
    if jsonb_typeof(p_args->'items') is distinct from 'array' or jsonb_array_length(p_args->'items') not between 1 and 5
       or exists (select 1 from jsonb_array_elements(p_args->'items') h where h::text !~ '^[0-4]$') then raise exception 'invalid_request'; end if;
    for i in 0..4 loop
      if (p_args->'items') @> to_jsonb(i) then
        gain := gain + c.stock[i + 1] * (k->'prices'->>i)::bigint; c.stock[i + 1] := 0;
      end if;
    end loop;
    if gain > 0 then
      perform private.add_coins(u, gain, 'cave_sale', jsonb_build_object('items', p_args->'items'), req);
      update public.player_state set revision = revision + 1 where user_id = u;
    end if;
    result := jsonb_build_object('gain', gain);
  end if;

  -- The next rock is ready at once; an unfinished one is kept (its zones never change).
  if c.rock is null and c.used < (k->>'daily')::int then
    c.rock := gen_random_uuid(); c.rock_at := clock_timestamp();
    c.zones := array(select 20 + floor(private.rand() * 61)::int from generate_series(1, 3));
  end if;
  result := result || jsonb_build_object('left', greatest(0, (k->>'daily')::int - c.used), 'daily', (k->>'daily')::int,
    'counts', to_jsonb(c.counts), 'stock', to_jsonb(c.stock), 'prices', k->'prices', 'odds', k->'odds',
    'coins', (select s.coins from public.player_state s where s.user_id = u),
    'rock', case when c.used < (k->>'daily')::int then jsonb_build_object('id', c.rock, 'zones', to_jsonb(c.zones),
      'window', k->'window', 'periods', k->'periods') end);
  update private.cave_player p set counts = c.counts, stock = c.stock, last_item = c.last_item, day = c.day, used = c.used,
    rock = c.rock, zones = c.zones, rock_at = c.rock_at,
    last_request = coalesce(req, c.last_request), last_reply = case when req is null then c.last_reply else result end
   where p.uid = u;
  return result;
end $$;
revoke all on function public.cave(text, jsonb) from public;
do $$ begin
  execute 'revoke all on function public.cave(text, jsonb) from anon';
  execute 'grant execute on function public.cave(text, jsonb) to authenticated';
exception when undefined_object then null; end $$;

-- Pages opened before this update.
create or replace function public.cave_step(p_session uuid, p_taps bigint default null) returns jsonb
language sql volatile security definer set search_path = '' as $$
  select jsonb_build_object('error', 'Gua Kristal sudah dikemas kini. Muat semula permainan.')
$$;

-- "Find all 48 fruits" counts the 48 roll fruits only (exclusives do not replace one of them).
CREATE OR REPLACE FUNCTION private.ach_stats(u uuid)
 RETURNS jsonb
 LANGUAGE sql
 STABLE
 SET search_path TO ''
AS $function$
  select jsonb_build_object(
    'rolls', st.rolls, 'plants', st.plants_total, 'collects', st.collects_total,
    'income', st.income_total, 'level', st.level,
    'plots', (select count(*) from public.player_plots x where x.user_id = u and x.unlocked),
    'fruits', (select count(distinct d.fruit_id) from public.player_discoveries d join public.cfg_fruits f on f.id = d.fruit_id
                where d.user_id = u and f.source = 'roll'),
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
    'likes', p.likes_total, 'boss_wins', (select count(*) from private.boss_player bp where bp.uid = u and bp.rank = 1),
    'streak', coalesce((select l.streak from private.login_streak l where l.uid = u), 0),
    -- 1 while the Beta is running: everyone who plays the Beta earns "Perintis Beta".
    'beta', case when coalesce((private.cfg('beta') ->> 'on')::boolean, false) then 1 else 0 end)
  from public.player_state st join public.player_profiles p on p.user_id = st.user_id
  where st.user_id = u
$function$;

-- Daily backups and restore include the cave.
CREATE OR REPLACE FUNCTION private.player_snapshot(p_uid uuid)
 RETURNS jsonb
 LANGUAGE sql
 STABLE
 SET search_path TO ''
AS $function$
  select jsonb_build_object(
    'v', 1,
    'state', (select to_jsonb(s) from public.player_state s where s.user_id = p_uid),
    'profile', (select jsonb_build_object('public_id', p.public_id, 'username', p.username, 'character', p.character)
                  from public.player_profiles p where p.user_id = p_uid),
    'plots', (select coalesce(jsonb_agg(to_jsonb(x) order by x.plot), '[]') from public.player_plots x where x.user_id = p_uid),
    'seeds', (select coalesce(jsonb_agg(to_jsonb(x)), '[]') from public.player_seeds x where x.user_id = p_uid),
    'pets', (select coalesce(jsonb_agg(to_jsonb(x) order by x.id), '[]') from public.player_pets x where x.user_id = p_uid),
    'discoveries', (select coalesce(jsonb_agg(to_jsonb(x)), '[]') from public.player_discoveries x where x.user_id = p_uid),
    'tutorial', (select coalesce(jsonb_agg(to_jsonb(x)), '[]') from public.player_tutorial x where x.user_id = p_uid),
    'entitlements', (select coalesce(jsonb_agg(to_jsonb(x)), '[]') from public.entitlements x where x.user_id = p_uid),
    'jetty_bag', (select coalesce(jsonb_agg(to_jsonb(x)), '[]') from private.jetty_bag x where x.uid = p_uid),
    'jetty_week', (select coalesce(jsonb_agg(to_jsonb(x)), '[]') from private.jetty_week x where x.uid = p_uid),
    'decor', (select coalesce(jsonb_agg(to_jsonb(x)), '[]') from public.player_decor x where x.user_id = p_uid),
    'cave', (select jsonb_build_object('counts', x.counts, 'stock', x.stock) from private.cave_player x where x.uid = p_uid),
    'login_streak', (select to_jsonb(x) from private.login_streak x where x.uid = p_uid))
$function$;

CREATE OR REPLACE FUNCTION private.restore_player(p_uid uuid, p_backup bigint, p_admin uuid)
 RETURNS jsonb
 LANGUAGE plpgsql
 SET search_path TO ''
AS $function$
declare d jsonb; s jsonb; old_coins bigint;
begin
  select data into d from private.backup_rows where backup_id = p_backup and user_id = p_uid;
  if d is null then return jsonb_build_object('error', 'Pemain ini tiada dalam sandaran itu.'); end if;
  s := d->'state';
  select coins into old_coins from public.player_state where user_id = p_uid for update;
  if old_coins is null then return jsonb_build_object('error', 'Akaun pemain ini sudah tiada.'); end if;

  delete from public.player_plots where user_id = p_uid;
  delete from public.player_seeds where user_id = p_uid;
  delete from public.player_pets where user_id = p_uid;          -- also clears equipped_pet
  delete from public.player_discoveries where user_id = p_uid;
  delete from public.player_tutorial where user_id = p_uid;
  delete from public.entitlements where user_id = p_uid;
  insert into public.player_plots select * from jsonb_populate_recordset(null::public.player_plots, d->'plots');
  insert into public.player_seeds select * from jsonb_populate_recordset(null::public.player_seeds, d->'seeds');
  insert into public.player_pets overriding system value select * from jsonb_populate_recordset(null::public.player_pets, d->'pets');
  insert into public.player_discoveries select * from jsonb_populate_recordset(null::public.player_discoveries, d->'discoveries');
  insert into public.player_tutorial select * from jsonb_populate_recordset(null::public.player_tutorial, d->'tutorial');
  insert into public.entitlements select * from jsonb_populate_recordset(null::public.entitlements, d->'entitlements');

  insert into private.jetty_player (uid) values (p_uid) on conflict do nothing;
  delete from private.jetty_bag where uid = p_uid;
  delete from private.jetty_week where uid = p_uid;
  insert into private.jetty_bag select * from jsonb_populate_recordset(null::private.jetty_bag, d->'jetty_bag');
  insert into private.jetty_week select * from jsonb_populate_recordset(null::private.jetty_week, d->'jetty_week');
  update private.jetty_player set version = version + 1, token = null where uid = p_uid;
  delete from public.player_decor where user_id = p_uid;
  if jsonb_typeof(d->'decor') = 'array' then
    insert into public.player_decor select * from jsonb_populate_recordset(null::public.player_decor, d->'decor');
  end if;
  if jsonb_typeof(d->'cave') = 'object' then  -- older backups have no cave data
    insert into private.cave_player (uid) values (p_uid) on conflict do nothing;
    update private.cave_player set rock = null,
      counts = array(select x::bigint from jsonb_array_elements_text(d->'cave'->'counts') with ordinality e(x, o) order by o),
      stock = array(select x::bigint from jsonb_array_elements_text(d->'cave'->'stock') with ordinality e(x, o) order by o)
     where uid = p_uid;
  end if;
  delete from private.login_streak where uid = p_uid;
  if d->'login_streak' is not null and d->'login_streak' <> 'null'::jsonb then
    insert into private.login_streak select * from jsonb_populate_record(null::private.login_streak, d->'login_streak');
  end if;

  -- Coins through the ledger, so the change is visible and audited.
  if (s->>'coins')::bigint <> old_coins then
    perform private.add_coins(p_uid, (s->>'coins')::bigint - old_coins, 'admin_restore',
      jsonb_build_object('backup', p_backup), null, true);
  end if;
  update public.player_state set rolls = (s->>'rolls')::bigint, level = (s->>'level')::int,
    equipped_pet = (s->>'equipped_pet')::bigint, plants_total = (s->>'plants_total')::bigint,
    collects_total = (s->>'collects_total')::bigint, income_total = (s->>'income_total')::bigint,
    revision = revision + 1, updated_at = now()
   where user_id = p_uid;
  delete from private.leaderboard_cache where true;
  insert into private.moderation_log (admin_id, action, target_id, reason)
  values (p_admin, 'restore', p_uid, 'Sandaran #' || p_backup);
  return jsonb_build_object('ok', true, 'coins', (select coins from public.player_state where user_id = p_uid));
end $function$;
