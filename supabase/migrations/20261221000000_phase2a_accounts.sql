-- =============================================================================
-- FRUIT MY · Phase 2A · accounts, profiles, secure cloud save foundation
-- =============================================================================
-- Run this ONLY on the isolated development project first (see docs/phase2a).
-- It creates new tables; it does not alter or drop anything that already exists
-- (the live project's `fruits` table is left untouched).
--
-- Security model
--  * Every table has Row Level Security ON. (Not FORCE: the SECURITY DEFINER
--    functions run as the table owner and must be able to write.)
--  * Browsers (roles anon / authenticated) get NO insert/update/delete grants on
--    any table. Players can only SELECT their own rows.
--  * All writes go through SECURITY DEFINER functions that read the caller from
--    the verified JWT (auth.uid()), lock the player's row, validate, and write
--    in one transaction. Internal helpers live in schema `private`, which the
--    Data API does not expose.
--  * Game values live in cfg_* tables (read-only for clients). They are copied
--    1:1 from play/v1/src/config/gameConfig.js and the 48-fruit catalogue.
-- =============================================================================

create schema if not exists private;
revoke all on schema private from public;
-- anon / authenticated are Supabase roles; they must not touch `private`.
do $$ begin
  execute 'revoke all on schema private from anon, authenticated';
exception when undefined_object then null; end $$;

-- ---------------------------------------------------------------- game config
create table public.cfg_rarities (
  rarity        text primary key,
  sort          smallint not null unique,
  fruit_odds    numeric(9,5) not null check (fruit_odds >= 0),   -- percent
  pet_odds      numeric(9,5) not null check (pet_odds >= 0),     -- percent
  growth_sec    integer not null check (growth_sec > 0),
  coins_per_10s numeric(12,3) not null check (coins_per_10s >= 0),
  sell_batch    integer not null check (sell_batch > 0),         -- seeds per batch
  sell_coins    integer not null check (sell_coins >= 0)         -- coins per batch
);
insert into public.cfg_rarities values
  ('common',    0, 55.435, 50,    30,      1,   10, 1),
  ('uncommon',  1, 30,     28,    60,      3,    5, 1),
  ('rare',      2, 12,     14,    180,     8,    2, 1),
  ('epic',      3, 2.5,    6,     900,     20,   1, 1),
  ('legendary', 4, 0.05,   1.5,   3600,    60,   1, 5),
  ('mythic',    5, 0.01,   0.45,  7200,    150,  1, 15),
  ('secret',    6, 0.005,  0.05,  21600,   300,  1, 50);

create table public.cfg_mutations (
  mutation text primary key,
  sort     smallint not null unique,
  odds     numeric(9,5) not null check (odds >= 0),  -- percent
  income   numeric(6,2) not null check (income > 0)  -- income multiplier
);
insert into public.cfg_mutations values
  ('normal', 0, 70, 1), ('gold', 1, 15, 1.5), ('rainbow', 2, 7, 2), ('diamond', 3, 4, 3),
  ('toxic', 4, 2, 4), ('galaxy', 5, 1.5, 5), ('void', 6, 0.5, 10);

create table public.cfg_fruits (
  id     text primary key,
  idx    smallint not null unique,       -- art index (v1/assets/art/f<idx>.webp)
  name   text not null,
  rarity text not null references public.cfg_rarities(rarity)
);
insert into public.cfg_fruits (id, idx, name, rarity) values
  ('pisang', 0, 'Pisang', 'common'),
  ('betik', 1, 'Betik', 'common'),
  ('tembikai', 2, 'Tembikai', 'common'),
  ('nanas', 3, 'Nanas', 'common'),
  ('oren', 4, 'Oren', 'common'),
  ('epal', 5, 'Epal', 'common'),
  ('anggur', 6, 'Anggur', 'common'),
  ('mangga', 7, 'Mangga', 'common'),
  ('kelapa', 8, 'Kelapa', 'common'),
  ('jambu-batu', 9, 'Jambu Batu', 'common'),
  ('rambutan', 10, 'Rambutan', 'uncommon'),
  ('langsat', 11, 'Langsat', 'uncommon'),
  ('manggis', 12, 'Manggis', 'uncommon'),
  ('nangka', 13, 'Nangka', 'uncommon'),
  ('ciku', 14, 'Ciku', 'uncommon'),
  ('salak', 15, 'Salak', 'uncommon'),
  ('laici', 16, 'Laici', 'uncommon'),
  ('kedondong', 17, 'Kedondong', 'uncommon'),
  ('mata-kucing', 18, 'Mata Kucing', 'uncommon'),
  ('limau-bali', 19, 'Limau Bali', 'uncommon'),
  ('dokong', 20, 'Dokong', 'uncommon'),
  ('duku', 21, 'Duku', 'uncommon'),
  ('pulasan', 22, 'Pulasan', 'rare'),
  ('kuini', 23, 'Kuini', 'rare'),
  ('bacang', 24, 'Bacang', 'rare'),
  ('binjai', 25, 'Binjai', 'rare'),
  ('durian-belanda', 26, 'Durian Belanda', 'rare'),
  ('markisa', 27, 'Markisa', 'rare'),
  ('cermai', 28, 'Cermai', 'rare'),
  ('kundang', 29, 'Kundang', 'rare'),
  ('rambai', 30, 'Rambai', 'rare'),
  ('sentul', 31, 'Sentul', 'rare'),
  ('tarap', 32, 'Tarap', 'epic'),
  ('bambangan', 33, 'Bambangan', 'epic'),
  ('dabai', 34, 'Dabai', 'epic'),
  ('tampoi', 35, 'Tampoi', 'epic'),
  ('marang', 36, 'Marang', 'epic'),
  ('cempedak', 37, 'Cempedak', 'epic'),
  ('durian', 38, 'Durian', 'legendary'),
  ('buah-tin', 39, 'Buah Tin', 'legendary'),
  ('buah-zaitun', 40, 'Buah Zaitun', 'legendary'),
  ('delima', 41, 'Delima', 'legendary'),
  ('matoa', 42, 'Matoa', 'mythic'),
  ('nam-nam', 43, 'Nam Nam', 'mythic'),
  ('keranji', 44, 'Keranji', 'mythic'),
  ('buah-mentega', 45, 'Buah Mentega', 'mythic'),
  ('belimbing-merah', 46, 'Belimbing Merah', 'secret'),
  ('durian-sukang', 47, 'Durian Sukang', 'secret');

create table public.cfg_eggs (
  egg            text primary key,
  name           text not null,
  price          bigint not null check (price >= 0),
  price_is_final boolean not null default false  -- 10 coins is a PLAYTEST price
);
insert into public.cfg_eggs values
  ('nature', 'Nature Egg', 10, false), ('celestial', 'Celestial Egg', 10, false);

create table public.cfg_pets (
  id            text primary key,
  name          text not null,
  egg           text not null references public.cfg_eggs(egg),
  rarity        text not null references public.cfg_rarities(rarity),
  ability_type  text not null check (ability_type in ('coin','growth','mutationLuck','fruitLuck')),
  ability_value numeric(6,2) not null check (ability_value >= 0),
  unique (egg, rarity),
  -- Fruit Luck is exclusive to Secret pets.
  check (ability_type <> 'fruitLuck' or rarity = 'secret')
);
insert into public.cfg_pets values
  ('banana-monkey',        'Banana Monkey',         'nature',    'common',    'coin',         2),
  ('rambutan-hedgehog',    'Rambutan Hedgehog',     'nature',    'uncommon',  'growth',       10),
  ('pineapple-dino',       'Pineapple Dino',        'nature',    'rare',      'coin',         6),
  ('mangosteen-fox',       'Mangosteen Fox',        'nature',    'epic',      'mutationLuck', 20),
  ('durian-dragon',        'Durian Dragon',         'nature',    'legendary', 'coin',         15),
  ('pomegranate-phoenix',  'Pomegranate Phoenix',   'nature',    'mythic',    'growth',       35),
  ('starfruit-spirit',     'Starfruit Spirit',      'nature',    'secret',    'fruitLuck',    30),
  ('coconut-bunny',        'Coconut Bunny',         'celestial', 'common',    'growth',       5),
  ('lychee-cat',           'Lychee Cat',            'celestial', 'uncommon',  'coin',         4),
  ('watermelon-turtle',    'Watermelon Turtle',     'celestial', 'rare',      'growth',       15),
  ('passionfruit-axolotl', 'Passionfruit Axolotl',  'celestial', 'epic',      'coin',         10),
  ('mango-pegasus',        'Mango Pegasus',         'celestial', 'legendary', 'growth',       25),
  ('matoa-lunar-dragon',   'Matoa Lunar Dragon',    'celestial', 'mythic',    'mutationLuck', 40),
  ('eclipse-sukang-spirit','Eclipse Sukang Spirit', 'celestial', 'secret',    'fruitLuck',    30);

create table public.cfg_plots (
  plot         smallint primary key check (plot between 1 and 9),
  unlock_price bigint not null check (unlock_price >= 0)
);
insert into public.cfg_plots values
  (1, 0), (2, 0), (3, 0), (4, 0), (5, 10000), (6, 50000), (7, 250000), (8, 1000000), (9, 100000000);

-- Scalar rules. Values are approved values from the brief / gameConfig.js.
create table public.cfg_game (
  key   text primary key,
  value jsonb not null,
  note  text
);
insert into public.cfg_game values
  ('roll_cooldown_ms',       '3000',  'Normal roll, always free'),
  ('fast_roll_cooldown_ms',  '2000',  'With the Fast Roll entitlement'),
  ('income_tick_sec',        '10',    null),
  ('offline_income_cap_sec', '28800', '8 hours'),
  ('seed_max_stack',         '999',   'Per fruit + mutation. Full stack: roll grants nothing (current behaviour)'),
  ('pet_max_owned',          '999',   'Current guest playtest limit'),
  ('shiny_odds',             '0.05',  'Percent. Cosmetic only'),
  ('rolls_per_level',        '50',    'Current playtest formula: level = 1 + floor(rolls / 50). Not in the brief: needs approval'),
  ('starter_coins',          '0',     null),
  ('starter_plots',          '4',     null),
  ('starter_seeds',          '[{"fruit":"pisang","mutation":"normal","qty":1}]', null),
  ('vip_max_level',          '12',    'Future phase');

-- Tutorial steps. Rewards are 0 until the owner approves amounts; each reward
-- can only ever be granted once per player (primary key on player_tutorial).
create table public.cfg_tutorial_steps (
  step         text primary key,
  sort         smallint not null unique,
  reward_coins bigint not null default 0 check (reward_coins >= 0),
  title        text not null
);
insert into public.cfg_tutorial_steps values
  ('plant',     1, 0, 'Plant your free seed'),
  ('grow',      2, 0, 'Wait for it to grow'),
  ('collect',   3, 0, 'Collect coins'),
  ('roll',      4, 0, 'Roll once'),
  ('inventory', 5, 0, 'Open the seed inventory'),
  ('eggs',      6, 0, 'Learn about pet eggs');

-- ---------------------------------------------------------------- players
create sequence public.player_public_id_seq start with 100001;

create table public.player_profiles (
  user_id             uuid primary key references auth.users(id) on delete cascade,
  public_id           bigint not null unique default nextval('public.player_public_id_seq'),
  username            text not null check (username ~ '^[A-Za-z0-9_-]([A-Za-z0-9 _-]{1,14})[A-Za-z0-9_-]$'),
  username_key        text generated always as (lower(username)) stored unique,
  username_changed_at timestamptz,
  character           jsonb not null default '{"gender":"male","colors":{}}'::jsonb,
  is_test             boolean not null default false,  -- excluded from future leaderboards
  created_at          timestamptz not null default now(),
  last_online_at      timestamptz not null default now()
);
alter sequence public.player_public_id_seq owned by public.player_profiles.public_id;

create table public.player_state (
  user_id         uuid primary key references public.player_profiles(user_id) on delete cascade,
  revision        bigint not null default 0,      -- optimistic concurrency / save conflicts
  coins           bigint not null default 0 check (coins >= 0),
  rolls           bigint not null default 0 check (rolls >= 0),
  level           integer not null default 1 check (level >= 1),
  next_roll_at    timestamptz not null default now(),
  equipped_pet    bigint,                         -- FK added below
  plants_total    bigint not null default 0,
  collects_total  bigint not null default 0,
  updated_at      timestamptz not null default now()
);

create table public.player_seeds (
  user_id   uuid not null references public.player_state(user_id) on delete cascade,
  fruit_id  text not null references public.cfg_fruits(id),
  mutation  text not null references public.cfg_mutations(mutation),
  count     integer not null default 0 check (count between 0 and 999),
  locked    boolean not null default false,
  last_at   timestamptz not null default now(),
  primary key (user_id, fruit_id, mutation)
);

create table public.player_plots (
  user_id        uuid not null references public.player_state(user_id) on delete cascade,
  plot           smallint not null references public.cfg_plots(plot),
  unlocked       boolean not null default false,
  fruit_id       text references public.cfg_fruits(id),
  mutation       text references public.cfg_mutations(mutation),
  planted_at     timestamptz,
  collected_at   timestamptz,
  -- income accounting (Phase 2B), mirrors guest.js plot.cycle; units: ms and milli-coins
  grow_ms        bigint,
  rate           numeric(14,4),
  mature_at      timestamptz,
  accrual_at     timestamptz,
  earned         numeric(30,0) not null default 0,
  partial        numeric(30,0) not null default 0,
  primary key (user_id, plot),
  check ((fruit_id is null) = (mutation is null)),
  check ((fruit_id is null) = (planted_at is null)),
  check (fruit_id is null or unlocked)
);

create table public.player_pets (
  id         bigint generated always as identity primary key,
  user_id    uuid not null references public.player_state(user_id) on delete cascade,
  pet_id     text not null references public.cfg_pets(id),
  shiny      boolean not null default false,
  hatched_at timestamptz not null default now(),
  unique (user_id, id)
);
create index on public.player_pets (user_id, id);
alter table public.player_state
  add constraint player_state_equipped_fk foreign key (user_id, equipped_pet)
  references public.player_pets (user_id, id) on delete set null (equipped_pet);

-- Coin history: every change of player_state.coins writes one row here.
create table public.coin_transactions (
  id            bigint generated always as identity primary key,
  user_id       uuid not null references public.player_state(user_id) on delete cascade,
  delta         bigint not null check (delta <> 0),
  balance_after bigint not null check (balance_after >= 0),
  reason        text not null,
  ref           jsonb,
  request_id    uuid,
  admin_grant   boolean not null default false,  -- excluded from leaderboards
  created_at    timestamptz not null default now()
);
create index on public.coin_transactions (user_id, id desc);

create table public.player_tutorial (
  user_id      uuid not null references public.player_state(user_id) on delete cascade,
  step         text not null references public.cfg_tutorial_steps(step),
  completed_at timestamptz not null default now(),
  reward_coins bigint not null default 0,
  primary key (user_id, step)
);

-- Purchases / entitlements (Phase 5). Read-only for players; nothing grants them yet.
create table public.entitlements (
  user_id    uuid not null references public.player_state(user_id) on delete cascade,
  product    text not null check (product in ('fast_roll')),
  source     text not null,
  granted_at timestamptz not null default now(),
  primary key (user_id, product)
);

-- Untrusted copy of an old browser save. It is NEVER applied to the economy
-- automatically; it only waits for an owner decision (see docs/phase2a).
create table public.legacy_snapshots (
  user_id      uuid primary key references public.player_state(user_id) on delete cascade,
  payload      jsonb not null check (pg_column_size(payload) <= 65536),
  status       text not null default 'pending_review' check (status in ('pending_review','rejected','approved')),
  submitted_at timestamptz not null default now()
);

-- ---------------------------------------------------------------- private
create table private.admins (
  user_id uuid primary key references auth.users(id) on delete cascade,
  added_at timestamptz not null default now()
);

create table private.action_requests (
  user_id    uuid not null,
  request_id uuid not null,
  action     text not null,
  response   jsonb not null,
  created_at timestamptz not null default now(),
  primary key (user_id, request_id)
);
create index on private.action_requests (created_at);

create table private.rate_limits (
  user_id      uuid not null,
  bucket       text not null,
  window_start timestamptz not null,
  hits         integer not null,
  primary key (user_id, bucket)
);

-- ---------------------------------------------------------------- privileges
-- Supabase gives anon/authenticated broad default grants on new public tables.
-- Remove them all, then grant SELECT only. RLS decides which rows.
do $$
declare t text;
begin
  foreach t in array array['cfg_rarities','cfg_mutations','cfg_fruits','cfg_eggs','cfg_pets','cfg_plots',
    'cfg_game','cfg_tutorial_steps','player_profiles','player_state','player_seeds','player_plots','player_pets',
    'coin_transactions','player_tutorial','entitlements','legacy_snapshots']
  loop
    execute format('alter table public.%I enable row level security', t);
    execute format('revoke all on table public.%I from public', t);
    begin
      execute format('revoke all on table public.%I from anon, authenticated', t);
    exception when undefined_object then null; end;
  end loop;
end $$;
revoke all on sequence public.player_public_id_seq from public;
do $$ begin
  execute 'revoke all on sequence public.player_public_id_seq from anon, authenticated';
  execute 'revoke all on all tables in schema private from anon, authenticated';
exception when undefined_object then null; end $$;

-- Config is public (odds tables are shown in the game anyway).
do $$
declare t text;
begin
  foreach t in array array['cfg_rarities','cfg_mutations','cfg_fruits','cfg_eggs','cfg_pets','cfg_plots','cfg_game','cfg_tutorial_steps']
  loop
    execute format('grant select on table public.%I to anon, authenticated', t);
    execute format('create policy "config is readable" on public.%I for select to anon, authenticated using (true)', t);
  end loop;
end $$;

-- Player data: owner may read own rows only. No write policies exist on purpose.
do $$
declare t text;
begin
  foreach t in array array['player_profiles','player_state','player_seeds','player_plots','player_pets',
    'coin_transactions','player_tutorial','entitlements','legacy_snapshots']
  loop
    execute format('grant select on table public.%I to authenticated', t);
    execute format('create policy "owner can read" on public.%I for select to authenticated using (user_id = (select auth.uid()))', t);
  end loop;
end $$;

-- ---------------------------------------------------------------- helpers
create or replace function private.cfg(p_key text) returns jsonb
language sql stable set search_path = '' as $$
  select value from public.cfg_game where key = p_key
$$;

create or replace function private.ms(t timestamptz) returns bigint
language sql immutable set search_path = '' as $$
  select (extract(epoch from t) * 1000)::bigint
$$;

create or replace function private.require_user() returns uuid
language plpgsql stable set search_path = '' as $$
declare uid uuid := auth.uid();
begin
  if uid is null then
    raise exception 'not_authenticated' using errcode = '28000';
  end if;
  return uid;
end $$;

create or replace function private.is_anonymous() returns boolean
language sql stable set search_path = '' as $$
  select coalesce((auth.jwt() ->> 'is_anonymous')::boolean, false)
$$;

-- Fixed-window rate limit. Returns false when the caller is over the limit.
create or replace function private.rate_ok(p_uid uuid, p_bucket text, p_max integer, p_window interval)
returns boolean language plpgsql volatile set search_path = '' as $$
declare h integer;
begin
  insert into private.rate_limits as r (user_id, bucket, window_start, hits)
  values (p_uid, p_bucket, now(), 1)
  on conflict (user_id, bucket) do update
    set hits = case when r.window_start <= now() - p_window then 1 else r.hits + 1 end,
        window_start = case when r.window_start <= now() - p_window then now() else r.window_start end
  returning hits into h;
  return h <= p_max;
end $$;

-- The ONLY way coins change. Writes the ledger in the same transaction.
create or replace function private.add_coins(p_uid uuid, p_delta bigint, p_reason text, p_ref jsonb default null,
  p_request uuid default null, p_admin boolean default false)
returns bigint language plpgsql volatile set search_path = '' as $$
declare bal bigint;
begin
  if p_delta = 0 then
    select coins into bal from public.player_state where user_id = p_uid;
    return bal;
  end if;
  update public.player_state set coins = coins + p_delta, updated_at = now()
   where user_id = p_uid returning coins into bal;
  if bal is null then raise exception 'player_missing'; end if;
  if bal < 0 then raise exception 'insufficient_coins' using errcode = 'P0001'; end if;
  insert into public.coin_transactions (user_id, delta, balance_after, reason, ref, request_id, admin_grant)
  values (p_uid, p_delta, bal, p_reason, p_ref, p_request, p_admin);
  return bal;
end $$;

-- Creates the starting account once. Safe to call repeatedly and concurrently.
create or replace function private.ensure_player(p_uid uuid) returns void
language plpgsql volatile set search_path = '' as $$
declare s jsonb; pid bigint;
begin
  if exists (select 1 from public.player_state where user_id = p_uid) then return; end if;
  pid := nextval('public.player_public_id_seq');
  -- default name Farmer<public id>: unique, and nobody else may pick a Farmer<digits> name
  insert into public.player_profiles (user_id, public_id, username)
  values (p_uid, pid, 'Farmer' || pid)
  on conflict (user_id) do nothing;
  insert into public.player_state (user_id, coins, rolls, level)
  values (p_uid, (private.cfg('starter_coins'))::bigint, 0, 1)
  on conflict (user_id) do nothing;
  if not found then return; end if;  -- another request created it first
  insert into public.player_plots (user_id, plot, unlocked)
  select p_uid, c.plot, c.plot <= (private.cfg('starter_plots'))::int from public.cfg_plots c;
  for s in select * from jsonb_array_elements(private.cfg('starter_seeds')) loop
    insert into public.player_seeds (user_id, fruit_id, mutation, count, last_at)
    values (p_uid, s->>'fruit', s->>'mutation', (s->>'qty')::int, 'epoch');
  end loop;
end $$;

-- Full garden in the exact shape the /play client already understands.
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
      select jsonb_agg(jsonb_build_object('id', x.pet_id, 'shiny', x.shiny) order by x.id)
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

create or replace function private.envelope(p_uid uuid, p_extra jsonb default '{}'::jsonb) returns jsonb
language sql stable set search_path = '' as $$
  select jsonb_build_object('now', private.ms(now()),
    'revision', (select revision from public.player_state where user_id = p_uid),
    'state', private.state_json(p_uid)) || coalesce(p_extra, '{}'::jsonb)
$$;

-- ---------------------------------------------------------------- public API
-- Load (and on first call create) the signed-in player's garden.
create or replace function public.game_load() returns jsonb
language plpgsql volatile security definer set search_path = '' as $$
declare uid uuid := private.require_user();
begin
  if not private.rate_ok(uid, 'load', 30, interval '1 minute') then
    return jsonb_build_object('error', 'Too many requests. Please wait a moment.', 'code', 'rate_limited');
  end if;
  perform private.ensure_player(uid);
  update public.player_profiles set last_online_at = now() where user_id = uid;
  return private.envelope(uid);
end $$;

-- Every state change goes through here.
--   p_type      action name (same names as play/v1/src/guest.js)
--   p_revision  the revision the client last saw (save-conflict detection)
--   p_args      action arguments (validated server-side; never trusted)
--   p_request   client-generated UUID; a retry with the same id returns the
--               first answer instead of applying the action twice
create or replace function public.game_action(p_type text, p_revision bigint, p_args jsonb default '{}'::jsonb,
  p_request uuid default null)
returns jsonb language plpgsql volatile security definer set search_path = '' as $$
declare
  uid uuid := private.require_user();
  st public.player_state;
  prev jsonb;
  extra jsonb := '{}'::jsonb;
  res jsonb;
  v text;
  parts constant text[] := array['hair','eyes','skin','main','secondary','shoes','backpack'];
begin
  if p_request is null then
    return jsonb_build_object('error', 'Missing request id. Refresh the game.', 'code', 'bad_request');
  end if;
  if not private.rate_ok(uid, 'action', 40, interval '10 seconds') then
    return jsonb_build_object('error', 'Too many requests. Please slow down.', 'code', 'rate_limited');
  end if;
  perform private.ensure_player(uid);

  -- Serialise every action of this player (simultaneous requests wait here).
  select * into st from public.player_state where user_id = uid for update;

  -- Duplicate request: return the stored answer, change nothing.
  select response into prev from private.action_requests where user_id = uid and request_id = p_request;
  if prev is not null then
    return prev || jsonb_build_object('duplicate', true);
  end if;

  if p_revision is distinct from st.revision then
    res := private.envelope(uid, jsonb_build_object('error', 'Garden updated on another device. Try again.', 'code', 'conflict'));
    return res;  -- not stored: the client retries with a new revision
  end if;

  p_args := coalesce(p_args, '{}'::jsonb);
  begin
    case p_type
    when 'name' then
      v := btrim(coalesce(p_args->>'name', ''));
      if v !~ '^[A-Za-z0-9_-]([A-Za-z0-9 _-]{1,14})[A-Za-z0-9_-]$' or v ~ '  ' then
        raise exception using errcode = 'P0001', message = 'Use 3–16 letters, numbers, spaces, _ or -.';
      end if;
      if lower(regexp_replace(v, '[ _-]', '', 'g')) ~ '(admin|moderator|fruitmy|system|official|owner)'
         or lower(v) ~ '^farmer[0-9]+$' then
        raise exception using errcode = 'P0001', message = 'That name is reserved. Choose another.';
      end if;
      if not private.rate_ok(uid, 'rename', 5, interval '1 hour') then
        raise exception using errcode = 'P0001', message = 'Name changed too often. Try again later.';
      end if;
      begin
        update public.player_profiles set username = v, username_changed_at = now() where user_id = uid;
      exception when unique_violation then
        raise exception using errcode = 'P0001', message = 'That name is already taken.';
      end;
    when 'color' then
      v := p_args->>'value';
      if not (p_args->>'part' = any (parts)) or v is null or v !~ '^#[0-9a-fA-F]{6}$' then
        raise exception using errcode = 'P0001', message = 'Action unavailable. Refresh your garden.';
      end if;
      update public.player_profiles
         set character = character || jsonb_build_object('colors',
               coalesce(character -> 'colors', '{}'::jsonb) || jsonb_build_object(p_args->>'part', lower(v)))
       where user_id = uid;
    when 'gender' then
      v := p_args->>'value';
      if v is null or v not in ('male', 'female') then
        raise exception using errcode = 'P0001', message = 'Action unavailable. Refresh your garden.';
      end if;
      update public.player_profiles set character = jsonb_set(character, '{gender}', to_jsonb(v)) where user_id = uid;
    when 'roll', 'plant', 'removePlant', 'lock', 'sell', 'unlock', 'collect', 'hatch', 'equip' then
      -- Server-authoritative gameplay is Phase 2B. Refuse instead of trusting the client.
      raise exception using errcode = 'P0001', message = 'Online gameplay is not enabled yet (Phase 2B).';
    else
      raise exception using errcode = 'P0001', message = 'Action unavailable. Refresh your garden.';
    end case;
  exception when sqlstate 'P0001' then
    -- Business rule failure: nothing above was kept (sub-transaction rolled back).
    res := jsonb_build_object('error', sqlerrm, 'code', 'rejected');
    insert into private.action_requests (user_id, request_id, action, response) values (uid, p_request, p_type, res);
    return res;
  end;

  update public.player_state set revision = revision + 1, updated_at = now() where user_id = uid;
  update public.player_profiles set last_online_at = now() where user_id = uid;
  res := private.envelope(uid, extra);
  insert into private.action_requests (user_id, request_id, action, response) values (uid, p_request, p_type, res);
  -- housekeeping: forget this player's request ids older than one day
  delete from private.action_requests where user_id = uid and created_at < now() - interval '1 day';
  return res;
end $$;

-- Tutorial: each step can complete once, in order, and only when the server
-- state proves the player did it. Rewards (cfg_tutorial_steps) pay once.
create or replace function public.complete_tutorial_step(p_step text) returns jsonb
language plpgsql volatile security definer set search_path = '' as $$
declare
  uid uuid := private.require_user();
  st public.player_state;
  cfg_step public.cfg_tutorial_steps;
  ok boolean;
begin
  if not private.rate_ok(uid, 'tutorial', 30, interval '1 minute') then
    return jsonb_build_object('error', 'Too many requests.', 'code', 'rate_limited');
  end if;
  perform private.ensure_player(uid);
  select * into st from public.player_state where user_id = uid for update;
  select * into cfg_step from public.cfg_tutorial_steps c where c.step = p_step;
  if cfg_step.step is null then
    return jsonb_build_object('error', 'Unknown tutorial step.', 'code', 'bad_request');
  end if;
  if exists (select 1 from public.player_tutorial t where t.user_id = uid and t.step = p_step) then
    return private.envelope(uid, jsonb_build_object('reward', 0, 'already', true));
  end if;
  if exists (select 1 from public.cfg_tutorial_steps c where c.sort < cfg_step.sort
             and not exists (select 1 from public.player_tutorial t where t.user_id = uid and t.step = c.step)) then
    return jsonb_build_object('error', 'Finish the previous tutorial step first.', 'code', 'order');
  end if;
  ok := case p_step
    when 'plant'   then st.plants_total > 0
    when 'grow'    then st.collects_total > 0 or exists (select 1 from public.player_plots pl
                          where pl.user_id = uid and pl.mature_at is not null and pl.mature_at <= now())
    when 'collect' then st.collects_total > 0
    when 'roll'    then st.rolls > 0
    else true  -- 'inventory' and 'eggs' are information screens
  end;
  if not ok then
    return jsonb_build_object('error', 'Tutorial step not done yet.', 'code', 'not_done');
  end if;
  insert into public.player_tutorial (user_id, step, reward_coins) values (uid, p_step, cfg_step.reward_coins);
  if cfg_step.reward_coins > 0 then
    -- coins changed: bump the revision so every device reloads the new balance
    perform private.add_coins(uid, cfg_step.reward_coins, 'tutorial', jsonb_build_object('step', p_step));
    update public.player_state set revision = revision + 1, updated_at = now() where user_id = uid;
  end if;
  return private.envelope(uid, jsonb_build_object('reward', cfg_step.reward_coins));
end $$;

-- Presence ping (at most counted once per 30 s).
create or replace function public.heartbeat() returns jsonb
language plpgsql volatile security definer set search_path = '' as $$
declare uid uuid := private.require_user();
begin
  update public.player_profiles set last_online_at = now()
   where user_id = uid and last_online_at < now() - interval '30 seconds';
  return jsonb_build_object('now', private.ms(now()));
end $$;

-- Store an old browser save for owner review. Never changes coins or items.
create or replace function public.submit_legacy_snapshot(p_payload jsonb) returns jsonb
language plpgsql volatile security definer set search_path = '' as $$
declare uid uuid := private.require_user();
begin
  if jsonb_typeof(p_payload) <> 'object' or pg_column_size(p_payload) > 65536 then
    return jsonb_build_object('error', 'Save too large or invalid.', 'code', 'bad_request');
  end if;
  perform private.ensure_player(uid);
  insert into public.legacy_snapshots (user_id, payload) values (uid, p_payload)
  on conflict (user_id) do nothing;
  if not found then
    return jsonb_build_object('error', 'A browser save was already submitted.', 'code', 'already');
  end if;
  return jsonb_build_object('ok', true, 'status', 'pending_review');
end $$;

-- Server-side admin check for future owner tools.
create or replace function private.is_admin(p_uid uuid) returns boolean
language sql stable set search_path = '' as $$
  select exists (select 1 from private.admins a where a.user_id = p_uid)
$$;

-- ---------------------------------------------------------------- function grants
revoke all on all functions in schema private from public;
revoke execute on function public.game_load() from public;
revoke execute on function public.game_action(text, bigint, jsonb, uuid) from public;
revoke execute on function public.complete_tutorial_step(text) from public;
revoke execute on function public.heartbeat() from public;
revoke execute on function public.submit_legacy_snapshot(jsonb) from public;
do $$ begin
  execute 'revoke all on all functions in schema private from anon, authenticated';
  execute 'revoke execute on function public.game_load() from anon';
  execute 'revoke execute on function public.game_action(text, bigint, jsonb, uuid) from anon';
  execute 'revoke execute on function public.complete_tutorial_step(text) from anon';
  execute 'revoke execute on function public.heartbeat() from anon';
  execute 'revoke execute on function public.submit_legacy_snapshot(jsonb) from anon';
  execute 'grant execute on function public.game_load() to authenticated';
  execute 'grant execute on function public.game_action(text, bigint, jsonb, uuid) to authenticated';
  execute 'grant execute on function public.complete_tutorial_step(text) to authenticated';
  execute 'grant execute on function public.heartbeat() to authenticated';
  execute 'grant execute on function public.submit_legacy_snapshot(jsonb) to authenticated';
exception when undefined_object then null; end $$;
