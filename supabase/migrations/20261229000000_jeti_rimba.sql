-- ============================================================================
-- FRUIT MY · Jeti Rimba fishing (owner request 2026-12-21)
--
-- Based on docs/jeti/jeti_rimba.sql from the gameplay/jeti-rimba branch (the
-- visual team's design: odds, fight replay, weights and prices unchanged).
-- Integration changes made on review:
--   * prize draws use private.rand() like every other server roll
--   * rate limit on every jetty call (120 per minute per player)
--   * Legendary+ catches go into public.rare_finds (kind 'jetty'), so they
--     appear in the global chat like fruit and pet announcements; 'news'
--     reads the same rows (no separate news table)
--   * the ranking leaves out test accounts (is_test) as well as banned and
--     blocked players
-- Everything else is the reviewed SQL: server-chosen prize, server-timed
-- cast, replayed tension trace, server-computed weight and price, request-id
-- replay, version check on sale, coins through private.add_coins (ledger).
-- Exclusive Jeti fruit and pets (ids 24-29) can only come from this function
-- and are collection items only (no garden planting or hatching).
-- ============================================================================

create table private.jetty_player (
  uid          uuid primary key references public.player_state(user_id) on delete cascade,
  version      bigint not null default 0,
  token        uuid,
  hook_at      timestamptz,
  prize        int,
  difficulty   int,
  last_request uuid,
  last_reply   jsonb
);
create table private.jetty_bag (
  uid   uuid references private.jetty_player on delete cascade,
  item  int check (item between 0 and 29),
  qty   int not null check (qty >= 0),
  best  int not null check (best >= 0),
  worth bigint not null check (worth >= 0),
  primary key (uid, item)
);
create index jetty_heaviest on private.jetty_bag (best desc) where item < 24;
alter table private.jetty_player enable row level security;
alter table private.jetty_bag enable row level security;
revoke all on private.jetty_player, private.jetty_bag from public;
do $$ begin
  execute 'revoke all on private.jetty_player, private.jetty_bag from anon, authenticated';
exception when undefined_object then null; end $$;

-- Jeti announcements share the global announcement table.
alter table public.rare_finds drop constraint rare_finds_kind_ok;
alter table public.rare_finds drop constraint rare_finds_kind_check;
alter table public.rare_finds
  add column jetty_item int check (jetty_item between 0 and 29),
  add constraint rare_finds_kind_check check (kind in ('fruit', 'pet', 'jetty')),
  add constraint rare_finds_kind_ok check (
    (kind = 'fruit' and fruit_id is not null and mutation is not null and pet_id is null and jetty_item is null) or
    (kind = 'pet' and pet_id is not null and fruit_id is null and mutation is null and jetty_item is null) or
    (kind = 'jetty' and jetty_item is not null and fruit_id is null and mutation is null and pet_id is null));

create or replace function public.jetty(p_action text, p_args jsonb) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  u uuid := private.require_user(); j private.jetty_player%rowtype;
  req uuid; result jsonb := '{}'; rows_json jsonb;
  n int; idx int; lvl int; wait_ms int; w int; price int; gain bigint; i int;
  pos numeric := 50; good int := 0; trace text := p_args->>'trace';
  tier_names constant text[] := array['common','uncommon','rare','epic','legendary','mythic','secret'];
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
  end if;

  if p_action is null or p_action not in ('load', 'cast', 'finish', 'sell')
     or coalesce(p_args->>'request', '') !~ '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$' then
    raise exception 'invalid_request';
  end if;
  req := (p_args->>'request')::uuid;
  insert into private.jetty_player (uid) values (u) on conflict do nothing;
  select * into j from private.jetty_player where uid = u for update;
  if j.last_request = req then return j.last_reply; end if;

  if p_action = 'cast' then
    if j.hook_at > clock_timestamp() - interval '5 seconds' then
      return jsonb_build_object('error', 'Tunggu sebentar sebelum baling lagi.');
    end if;
    -- tiers 50 / 27 / 15 / 6 / 1.5 / 0.3 / 0.05 %; exclusive fruit 0.10 %, pet 0.05 %
    n := floor(private.rand() * 10000);
    lvl := case when n < 5000 then 0 when n < 7700 then 1 when n < 9200 then 2 when n < 9800 then 3
      when n < 9950 then 4 when n < 9980 then 5 when n < 9985 then 6
      else 4 + (array[0,0,0,0,0,0,0,1,1,2])[1 + floor(private.rand() * 10)::int] end;
    idx := case when n >= 9985 then 24 + (lvl - 4) * 2 + (n >= 9995)::int
      when lvl < 5 then lvl * 4 + floor(private.rand() * 4)::int else 20 + (lvl - 5) * 2 + floor(private.rand() * 2)::int end;
    wait_ms := 1200 + floor(private.rand() * 1300)::int;
    update private.jetty_player set token = gen_random_uuid(), prize = idx, difficulty = lvl,
      hook_at = clock_timestamp() + wait_ms * interval '1 millisecond' where uid = u returning * into j;
    result := jsonb_build_object('token', j.token, 'wait', wait_ms, 'level', lvl);

  elsif p_action = 'finish' then
    if j.token is null or coalesce(p_args->>'token', '') !~ '^[0-9a-f-]{36}$'
       or j.token is distinct from (p_args->>'token')::uuid
       or trace is null or trace !~ '^[01]{26,50}$'
       or clock_timestamp() < j.hook_at + (length(trace) * 100 - 50) * interval '1 millisecond'
       or clock_timestamp() > j.hook_at + interval '35 seconds' then
      return jsonb_build_object('error', 'Balingan tamat. Cuba lagi.');
    end if;
    update private.jetty_player set token = null where uid = u;
    idx := j.prize; lvl := j.difficulty;
    -- replay the tension bar exactly like the client (play/v1/jeti/catalog.js)
    for i in 1..length(trace) loop
      pos := greatest(0, least(100, pos + (case when substr(trace, i, 1) = '1' then 1 else -1 end) * (3 + 0.5 * lvl)));
      if abs(pos - 50 - round((4 + 2 * lvl) * sin(i * (0.09 + 0.018 * lvl)))) <= 16 - 1.5 * lvl then good := good + 1; end if;
    end loop;
    if good >= 26 + round(1.5 * lvl) then
      w := case when idx >= 24 then 0 else 1 + floor(private.rand() * (array[60,300,170,30,10,180,95,250,620,980,2000,2400,1750,3300,650,4200,850,2500,1400,2000,8000,3100,2200,9500])[idx + 1])::int end;
      price := case when idx >= 24 then 0 else (array[1,2,4,8,24,60,150])[lvl + 1] end;
      insert into private.jetty_bag as b (uid, item, qty, best, worth) values (u, idx, 1, w, price)
        on conflict (uid, item) do update set qty = b.qty + 1, best = greatest(b.best, w), worth = b.worth + price;
      update private.jetty_player set version = version + 1 where uid = u;
      if lvl >= 4 then  -- Legendary, Mythic, Secret: global announcement
        insert into public.rare_finds (user_id, kind, jetty_item, rarity) values (u, 'jetty', idx, tier_names[lvl + 1]);
      end if;
      result := jsonb_build_object('catch', jsonb_build_object('id', idx, 'weight', w));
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
  end if;

  if p_action <> 'cast' then
    select result || jsonb_build_object('coins', s.coins, 'version', f.version,
      'value', (select coalesce(sum(worth), 0) from private.jetty_bag where uid = u),
      'bag', (select coalesce(jsonb_object_agg(item, jsonb_build_object('qty', qty, 'best', best)), '{}') from private.jetty_bag where uid = u))
    into result from private.jetty_player f join public.player_state s on s.user_id = f.uid where f.uid = u;
  end if;
  if p_action <> 'load' then
    update private.jetty_player set last_request = req, last_reply = result where uid = u;
  end if;
  return result;
end $$;

-- Global chat: Jeti announcements carry their collection id.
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
               'fruit', r.fruit_id, 'mutation', r.mutation, 'pet', r.pet_id, 'item', r.jetty_item,
               'rarity', r.rarity, 'at', private.ms(r.found_at)) j
        from public.rare_finds r join public.player_profiles p on p.user_id = r.user_id
       where r.id > coalesce(p_after_rare, 0) and r.found_at > now() - interval '24 hours'
         and not p.is_test and not private.is_banned(r.user_id)
       order by r.id desc limit 20) x), '[]'::jsonb),
    'canSend', not private.is_guest(uid),
    'mutedUntil', private.ms(case when s.muted_until > now() then s.muted_until end),
    'admin', private.is_admin(uid));
end $$;

revoke all on function public.jetty(text, jsonb) from public;
do $$ begin
  execute 'revoke all on function public.jetty(text, jsonb) from anon';
  execute 'grant execute on function public.jetty(text, jsonb) to authenticated';
  execute 'revoke execute on function public.chat_recent(bigint, bigint) from anon';
  execute 'grant execute on function public.chat_recent(bigint, bigint) to authenticated';
exception when undefined_object then null; end $$;
revoke execute on function public.chat_recent(bigint, bigint) from public;
