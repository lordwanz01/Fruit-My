-- ============================================================================
-- FRUIT MY · Weekly boss fish at the jetty (approved by the owner 2026-12-24)
--
-- Friday 22:00 to Sunday 22:00 Malaysia time. Everyone shares one health bar.
-- Each player has 5 tries. A try is a normal Jeti fight; the server replays the
-- button trace step by step and works out the damage (5 to 100) from the highest
-- point the catch meter reached. Nothing the client says about damage counts.
-- A try is used when it starts, so a bad fight cannot be abandoned and repeated.
-- The boss can still be fought after it falls: late players join and rank too.
-- Rewards are claimed once, after the event: joining, boss beaten, top 10.
-- Test and banned accounts never touch the health bar or the ranking.
-- ============================================================================
insert into public.cfg_game values ('boss',
  '{"open":true,"day":4,"hour":22,"hours":48,"tries":5,"level":4,"item":29,"hp":6000,"hp_per_player":200,"hp_min":3000,"hp_max":60000,
    "join":300,"win":700,"top":[5000,3000,3000,1500,1500,1500,1500,1500,1500,1500]}',
  'Weekly boss fish: day = days after Monday, hour in Malaysia time, health of the first boss, later health = players of the last boss x hp_per_player.')
on conflict (key) do update set value = excluded.value, note = excluded.note;

create table if not exists private.boss_event (
  id         bigint generated always as identity primary key,
  starts_at  timestamptz not null unique,
  ends_at    timestamptz not null,
  item       int not null,
  hp         int not null check (hp > 0),
  damage     bigint not null default 0 check (damage >= 0),
  beaten_at  timestamptz,
  check (ends_at > starts_at)
);
create table if not exists private.boss_player (
  event_id   bigint not null references private.boss_event(id) on delete cascade,
  uid        uuid not null references public.player_state(user_id) on delete cascade,
  tries      int not null default 0,
  total      int not null default 0,
  best       int not null default 0,
  steps      int not null default 0,  -- fight time in 0.1 s, breaks ties
  last_hit   timestamptz,
  rank       int,
  claimed_at timestamptz,
  primary key (event_id, uid)
);
create index if not exists boss_player_total on private.boss_player (event_id, total desc, steps, last_hit);
create index if not exists boss_player_uid on private.boss_player (uid);
-- The fight in progress and the last answer (a repeated request gets the same answer).
create table if not exists private.boss_fight (
  uid          uuid primary key references public.player_state(user_id) on delete cascade,
  event_id     bigint references private.boss_event(id) on delete set null,
  token        uuid,
  level        int,
  hook_at      timestamptz,
  last_request uuid,
  last_reply   jsonb
);
alter table private.boss_event enable row level security;
alter table private.boss_player enable row level security;
alter table private.boss_fight enable row level security;
revoke all on private.boss_event, private.boss_player, private.boss_fight from public;

-- Start of this week's boss (Malaysia time), whether it has begun or not.
create or replace function private.boss_week(p_at timestamptz) returns timestamptz
language sql stable set search_path = '' as $$
  select (date_trunc('week', p_at at time zone 'Asia/Kuala_Lumpur')
          + (private.cfg('boss')->>'day')::int * interval '1 day'
          + (private.cfg('boss')->>'hour')::int * interval '1 hour') at time zone 'Asia/Kuala_Lumpur'
$$;

-- The boss that is open now; the first visitor of the week creates it.
create or replace function private.boss_open() returns private.boss_event
language plpgsql volatile set search_path = '' as $$
declare e private.boss_event%rowtype; c jsonb := private.cfg('boss'); s timestamptz; n int; v_hp int;
begin
  select * into e from private.boss_event where starts_at <= now() and ends_at > now() order by starts_at desc limit 1;
  if e.id is not null then return e; end if;
  s := private.boss_week(now());
  if not coalesce((c->>'open')::boolean, false) or now() < s or now() >= s + (c->>'hours')::int * interval '1 hour' then return null; end if;
  select count(*) into n from private.boss_player p join public.player_profiles pp on pp.user_id = p.uid
   where p.event_id = (select id from private.boss_event order by starts_at desc limit 1) and p.total > 0 and not pp.is_test;
  v_hp := case when n = 0 then (c->>'hp')::int
    else greatest((c->>'hp_min')::int, least((c->>'hp_max')::int, n * (c->>'hp_per_player')::int)) end;
  insert into private.boss_event (starts_at, ends_at, item, hp)
  values (s, s + (c->>'hours')::int * interval '1 hour', (c->>'item')::int, v_hp) on conflict (starts_at) do nothing;
  select * into e from private.boss_event where starts_at = s and ends_at > now();
  return e;
end $$;

-- Ranking of one boss: total damage; on a tie the faster fights win, then the earlier last hit.
create or replace function private.boss_ranks(p_event bigint) returns table (uid uuid, total int, pos int)
language sql stable set search_path = '' as $$
  select p.uid, p.total, (row_number() over (order by p.total desc, p.steps, p.last_hit, p.uid))::int
    from private.boss_player p join public.player_profiles pp on pp.user_id = p.uid
   where p.event_id = p_event and p.total > 0 and not pp.is_test and not private.is_banned(p.uid)
$$;

-- Damage of a fight: the same steps as fightState() in play/v1/jeti/catalog.js.
create or replace function private.boss_damage(p_level int, p_token uuid, p_trace text) returns int
language plpgsql immutable set search_path = '' as $$
declare
  lvl int := p_level; pos numeric := 50; tension int := 0; meter int := 300; peak int := 300;
  h text := replace(p_token::text, '-', ''); seg int; k int; i int; off int; surge boolean; held boolean;
  s_start int[] := '{}'; s_dir int[] := '{}';
begin
  seg := case when lvl < 2 then 0 when lvl = 2 then 36 when lvl = 3 then 30 else 26 end;
  if seg > 0 then
    k := 0;
    while 6 + k * seg <= 600 loop
      s_start := s_start || (6 + k * seg + (position(substr(h, k % 8 + 1, 1) in '0123456789abcdef') - 1) % (seg - 5));
      s_dir := s_dir || (case when (position(substr(h, k % 8 + 9, 1) in '0123456789abcdef') - 1) % 2 = 1 then -1 else 1 end);
      k := k + 1;
    end loop;
  end if;
  for i in 1..length(p_trace) loop
    held := substr(p_trace, i, 1) = '1';
    pos := greatest(0, least(100, pos + (case when held then 1 else -1 end) * (3 + 0.5 * lvl)));
    off := 0; surge := false;
    for k in 1 .. coalesce(array_length(s_start, 1), 0) loop
      if i >= s_start[k] and i < s_start[k] + 5 then
        surge := true; off := s_dir[k] * (((8 + lvl) * (array[1,2,2,2,1])[i - s_start[k] + 1]) / 2);
      end if;
    end loop;
    tension := greatest(0, least(100, tension + case when held then 4 + lvl / 2 + case when surge then 3 else 0 end else -(9 + lvl) end));
    exit when tension >= 100;
    meter := greatest(0, least(1000, meter + case
      when abs(pos - greatest(16, least(84, 50 + round((4 + 2 * lvl) * sin(i * (0.09 + 0.018 * lvl))) + off)))
           <= (case when lvl < 4 then 16 - 1.5 * lvl else 15 - lvl end)
      then (case when lvl < 4 then 24 - 3 * lvl else 15 - lvl end)
      else -(case when lvl < 4 then 8 + lvl else 6 end) end));
    peak := greatest(peak, meter);
    exit when meter >= 1000 or meter <= 0;
  end loop;
  return greatest(5, (peak - 300) / 7);
end $$;

-- What the panel shows. A finished boss stays visible until the next one.
create or replace function private.boss_json(u uuid) returns jsonb
language plpgsql volatile set search_path = '' as $$
declare e private.boss_event%rowtype; me private.boss_player%rowtype; c jsonb := private.cfg('boss'); s timestamptz; is_open boolean;
begin
  e := private.boss_open(); is_open := e.id is not null;
  if not is_open then select * into e from private.boss_event where ends_at <= now() order by starts_at desc limit 1; end if;
  s := private.boss_week(now());
  if s + (c->>'hours')::int * interval '1 hour' <= now() then s := private.boss_week(now() + interval '7 days'); end if;
  if e.id is not null then select * into me from private.boss_player where event_id = e.id and uid = u; end if;
  return jsonb_build_object('open', is_open, 'enabled', coalesce((c->>'open')::boolean, false), 'now', private.ms(now()),
    'nextAt', private.ms(s), 'level', (c->>'level')::int, 'item', coalesce(e.item, (c->>'item')::int),
    'rewards', jsonb_build_object('join', c->'join', 'win', c->'win', 'top', c->'top'),
    'maxTries', (c->>'tries')::int, 'coins', (select coins from public.player_state where user_id = u),
    'claim', (select count(*) from private.boss_player p join private.boss_event x on x.id = p.event_id
               where p.uid = u and p.claimed_at is null and p.total > 0 and x.ends_at + interval '2 minutes' < now()))
  || case when e.id is null then '{}'::jsonb else jsonb_build_object(
    'endsAt', private.ms(e.ends_at), 'hp', e.hp, 'left', greatest(0, e.hp - e.damage), 'beaten', e.beaten_at is not null,
    'tries', coalesce(me.tries, 0), 'total', coalesce(me.total, 0), 'best', coalesce(me.best, 0),
    'rank', (select r.pos from private.boss_ranks(e.id) r where r.uid = u),
    'players', (select count(*) from private.boss_ranks(e.id)),
    'top', (select coalesce(jsonb_agg(jsonb_build_object('pos', r.pos, 'name', pp.username, 'nameColor', pp.name_color, 'total', r.total, 'me', r.uid = u) order by r.pos), '[]')
              from private.boss_ranks(e.id) r join public.player_profiles pp on pp.user_id = r.uid
             where r.pos <= 10 and not private.blocked_between(u, r.uid))) end;
end $$;

create or replace function public.boss(p_action text, p_args jsonb default '{}') returns jsonb
language plpgsql volatile security definer set search_path = '' as $$
declare
  u uuid := private.require_user(); f private.boss_fight%rowtype; e private.boss_event%rowtype; r record;
  c jsonb := private.cfg('boss'); req uuid; result jsonb := '{}'; trace text := p_args->>'trace'; dmg int; n int; pos int; coins bigint; total bigint := 0;
  paid jsonb := '[]';
begin
  if not private.rate_ok(u, 'boss', 60, interval '1 minute') then
    return jsonb_build_object('error', 'Terlalu banyak permintaan. Perlahan sedikit.');
  end if;
  if p_action = 'status' then return private.boss_json(u); end if;
  if p_action is null or p_action not in ('start', 'finish', 'claim')
     or coalesce(p_args->>'request', '') !~ '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$' then
    raise exception 'invalid_request';
  end if;
  req := (p_args->>'request')::uuid;
  if private.is_banned(u) then return jsonb_build_object('error', 'Akaun ini tidak boleh menyertai Bos Ikan.'); end if;
  if not private.session_ok(u, p_args->>'session') then
    return jsonb_build_object('error', 'Akaun anda sedang dibuka di peranti atau tab lain.', 'code', 'session_moved');
  end if;
  insert into private.boss_fight (uid) values (u) on conflict do nothing;
  select * into f from private.boss_fight where uid = u for update;
  if f.last_request = req then return f.last_reply; end if;

  if p_action = 'start' then
    e := private.boss_open();
    if e.id is null then return jsonb_build_object('error', 'Bos Ikan belum muncul.'); end if;
    insert into private.boss_player (event_id, uid) values (e.id, u) on conflict do nothing;
    update private.boss_player set tries = tries + 1 where event_id = e.id and uid = u and tries < (c->>'tries')::int returning tries into n;
    if n is null then return jsonb_build_object('error', 'Cubaan anda sudah habis untuk bos ini.'); end if;
    update private.boss_fight set event_id = e.id, token = gen_random_uuid(), level = (c->>'level')::int,
      hook_at = clock_timestamp() + interval '2500 milliseconds' where uid = u returning * into f;
    result := jsonb_build_object('token', f.token, 'level', f.level, 'wait', 2500, 'tries', n, 'item', e.item);

  elsif p_action = 'finish' then
    if f.token is null or f.event_id is null or coalesce(p_args->>'token', '') is distinct from f.token::text
       or trace is null or trace !~ '^[01]+$' or length(trace) > 600
       or clock_timestamp() < f.hook_at + (length(trace) * 100 - 50) * interval '1 millisecond'
       or clock_timestamp() > f.hook_at + (length(trace) * 100 + 30000) * interval '1 millisecond' then
      return jsonb_build_object('error', 'Cubaan tamat. Cuba lagi.');
    end if;
    dmg := private.boss_damage(f.level, f.token, trace);
    update private.boss_fight set token = null where uid = u;
    update private.boss_player bp set total = bp.total + dmg, best = greatest(bp.best, dmg), steps = bp.steps + length(trace), last_hit = clock_timestamp()
     where bp.event_id = f.event_id and bp.uid = u;
    -- Short lock on the shared health bar, last of all.
    if not (select is_test from public.player_profiles where user_id = u) then
      update private.boss_event set damage = damage + dmg,
        beaten_at = case when beaten_at is null and damage + dmg >= hp then clock_timestamp() else beaten_at end
       where id = f.event_id;
    end if;
    result := jsonb_build_object('damage', dmg) || private.boss_json(u);

  else
    -- Pays every finished boss not claimed yet. The two minutes let the last fights arrive.
    perform 1 from public.player_state where user_id = u for update;
    for r in select p.event_id, p.total as dealt, x.beaten_at from private.boss_player p join private.boss_event x on x.id = p.event_id
              where p.uid = u and p.claimed_at is null and p.total > 0 and x.ends_at + interval '2 minutes' < now()
              order by p.event_id for update of p loop
      select k.pos into pos from private.boss_ranks(r.event_id) k where k.uid = u;
      coins := (c->>'join')::bigint + case when r.beaten_at is not null then (c->>'win')::bigint else 0 end
        + coalesce((c->'top'->>(pos - 1))::bigint, 0);
      update private.boss_player set claimed_at = now(), rank = pos where event_id = r.event_id and uid = u;
      perform private.add_coins(u, coins, 'boss', jsonb_build_object('boss', r.event_id, 'rank', pos, 'beaten', r.beaten_at is not null), req);
      total := total + coins;
      paid := paid || jsonb_build_object('coins', coins, 'rank', pos, 'beaten', r.beaten_at is not null, 'damage', r.dealt);
    end loop;
    if total = 0 then return jsonb_build_object('error', 'Tiada ganjaran untuk dituntut.'); end if;
    update public.player_state set revision = revision + 1 where user_id = u;
    result := jsonb_build_object('gain', total, 'paid', paid) || private.boss_json(u);
  end if;
  update private.boss_fight set last_request = req, last_reply = result where uid = u;
  return result;
end $$;

revoke all on function private.boss_week(timestamptz), private.boss_open(), private.boss_ranks(bigint),
  private.boss_damage(int, uuid, text), private.boss_json(uuid) from public;
revoke all on function public.boss(text, jsonb) from public;
do $$ begin
  execute 'revoke all on function public.boss(text, jsonb) from anon';
  execute 'grant execute on function public.boss(text, jsonb) to authenticated';
exception when undefined_object then null; end $$;

-- Title "Penakluk Bos" for a first place (counted when the reward is claimed).
update public.cfg_game set value = value || '[{"id":"boss_champion","metric":"boss_wins","goal":1,"title":true}]'::jsonb
 where key = 'achievements' and not value @> '[{"id":"boss_champion"}]'::jsonb;
do $$
declare d text; n text;
begin
  d := pg_get_functiondef('private.ach_stats(uuid)'::regprocedure);
  if position('boss_wins' in d) = 0 then
    n := replace(d, '''likes'', p.likes_total,', '''likes'', p.likes_total, ''boss_wins'', (select count(*) from private.boss_player bp where bp.uid = u and bp.rank = 1),');
    if n = d then raise exception 'ach_stats boss patch did not apply'; end if;
    execute n;
  end if;
end $$;
