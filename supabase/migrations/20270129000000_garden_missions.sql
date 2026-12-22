-- FRUIT MY · Daily garden missions (owner request 2026-12-23).
-- Three missions a day (the same three for everyone, picked from a pool by the Malaysian
-- date), counted by the server as game actions succeed, each paid once, plus a bonus
-- for finishing all three. Claimed through game_action ('missionClaim'), so coins,
-- revision and duplicate-request protection work as for every other action.

insert into public.cfg_game (key, value) values
  ('garden_missions', '[
     {"id": "collect", "goal": 5,   "reward": 400},
     {"id": "roll",    "goal": 100, "reward": 500},
     {"id": "plant",   "goal": 5,   "reward": 400},
     {"id": "water",   "goal": 5,   "reward": 500},
     {"id": "visitor", "goal": 3,   "reward": 500},
     {"id": "hatch",   "goal": 1,   "reward": 600},
     {"id": "rare",    "goal": 1,   "reward": 800}]'),
  ('garden_mission_bonus', '1000')
on conflict (key) do nothing;

create table if not exists private.garden_mission (
  uid uuid primary key references public.player_state(user_id) on delete cascade,
  day date not null,
  counts jsonb not null default '{}',
  claimed int not null default 0          -- bit 0-2: missions, bit 3: bonus
);
alter table private.garden_mission enable row level security;

-- Today's three pool entries (same for every player).
create or replace function private.gm_today() returns jsonb language sql stable set search_path = '' as $$
  select coalesce(jsonb_agg(m.v order by m.k), '[]') from (
    select e.v, md5(private.my_day()::text || e.i::text) as k
      from jsonb_array_elements(private.cfg('garden_missions')) with ordinality e(v, i)
     order by k limit 3) m
$$;

create or replace function private.gm_json(p_uid uuid) returns jsonb language sql stable set search_path = '' as $$
  with g as (select * from private.garden_mission where uid = p_uid and day = private.my_day())
  select jsonb_build_object(
    'list', (select coalesce(jsonb_agg(jsonb_build_object('id', m.v->>'id', 'goal', (m.v->>'goal')::int,
               'reward', (m.v->>'reward')::int,
               'progress', least((m.v->>'goal')::int, coalesce(((select counts from g)->>(m.v->>'id'))::int, 0)),
               'claimed', coalesce(((select claimed from g) >> (m.i - 1)::int) & 1 = 1, false)) order by m.i), '[]')
             from jsonb_array_elements(private.gm_today()) with ordinality m(v, i)),
    'bonus', (private.cfg('garden_mission_bonus'))::int,
    'bonusClaimed', coalesce(((select claimed from g) >> 3) & 1 = 1, false))
$$;

-- Counts a successful action towards today's missions.
create or replace function private.gm_bump(p_uid uuid, p_type text, extra jsonb) returns void
language plpgsql set search_path = '' as $$
declare k text; n int := 1;
begin
  k := case p_type when 'collect' then 'collect' when 'roll' then 'roll' when 'plant' then 'plant'
         when 'plantAll' then 'plant' when 'swap' then 'plant' when 'water' then 'water'
         when 'visitor' then 'visitor' when 'hatch' then 'hatch' else null end;
  if k is null then return; end if;
  if p_type = 'plantAll' then n := coalesce((extra->>'planted')::int, 0); end if;
  insert into private.garden_mission (uid, day) values (p_uid, private.my_day())
  on conflict (uid) do update set day = excluded.day, counts = '{}', claimed = 0
    where private.garden_mission.day <> excluded.day;
  update private.garden_mission set counts = jsonb_set(counts, array[k], to_jsonb(coalesce((counts->>k)::int, 0) + n))
   where uid = p_uid;
  if p_type = 'roll' and extra->'roll'->>'rarity' in ('rare', 'epic', 'legendary', 'mythic', 'secret') then
    update private.garden_mission set counts = jsonb_set(counts, '{rare}', to_jsonb(coalesce((counts->>'rare')::int, 0) + 1))
     where uid = p_uid;
  end if;
end $$;
revoke all on function private.gm_bump(uuid, text, jsonb) from public;

create or replace function private.gm_claim(p_uid uuid, a jsonb) returns jsonb
language plpgsql set search_path = '' as $$
declare g private.garden_mission; m jsonb; slot int; pay int;
begin
  if jsonb_typeof(a->'slot') <> 'number' or (a->>'slot') !~ '^[0-3]$' then
    raise exception using errcode = 'P0001', message = 'Action unavailable. Refresh your garden.';
  end if;
  slot := (a->>'slot')::int;
  select * into g from private.garden_mission where uid = p_uid and day = private.my_day() for update;
  if g.uid is null then raise exception using errcode = 'P0001', message = 'Misi belum selesai.'; end if;
  if (g.claimed >> slot) & 1 = 1 then raise exception using errcode = 'P0001', message = 'Ganjaran ini sudah dituntut.'; end if;
  if slot = 3 then
    if g.claimed & 7 <> 7 then raise exception using errcode = 'P0001', message = 'Selesaikan dan tuntut ketiga-tiga misi dahulu.'; end if;
    pay := (private.cfg('garden_mission_bonus'))::int;
  else
    m := private.gm_today()->slot;
    if coalesce((g.counts->>(m->>'id'))::int, 0) < (m->>'goal')::int then
      raise exception using errcode = 'P0001', message = 'Misi belum selesai.';
    end if;
    pay := (m->>'reward')::int;
  end if;
  update private.garden_mission set claimed = claimed | (1 << slot) where uid = p_uid;
  perform private.add_coins(p_uid, pay, 'garden_mission', jsonb_build_object('slot', slot, 'day', g.day));
  return jsonb_build_object('missionPaid', pay);
end $$;
revoke all on function private.gm_claim(uuid, jsonb) from public;

-- garden state now carries the missions
create or replace function private.garden_json(p_uid uuid) returns jsonb language sql stable set search_path = '' as $$
  select jsonb_build_object(
    'waterUsed', case when s.water_day = private.my_day() then s.water_used else 0 end,
    'waterMax', (private.cfg('water_daily'))::int,
    'waterCut', (private.cfg('water_cut_pct'))::int,
    'visitorAt', private.ms(s.visitor_at),
    'visitorKind', s.visitor_kind,
    'visitorLeft', greatest(0, (private.cfg('visitor_daily'))::int
                     - case when s.visitor_day = private.my_day() then s.visitor_used else 0 end),
    'decor', private.decor_json(p_uid),
    'missions', private.gm_json(p_uid))
  from public.player_state s where s.user_id = p_uid
$$;

do $$
declare d text; n text;
begin
  d := pg_get_functiondef('private.play(uuid,text,jsonb)'::regprocedure);
  if position('gm_claim' in d) = 0 then
    n := regexp_replace(d, E'(\nbegin[ \t]*\n)',
      E'\\1  if p_type = ''missionClaim'' then return private.gm_claim(p_uid, a); end if;\n');
    if n = d then raise exception 'private.play patch did not apply'; end if;
    execute n;
  end if;

  d := pg_get_functiondef('public.game_action(text,bigint,jsonb,uuid)'::regprocedure);
  if position('gm_bump' in d) = 0 then
    n := replace(d, '''decorPlace'', ''unlock'',', '''decorPlace'', ''missionClaim'', ''unlock'',');
    n := replace(n, E'      extra := private.play(uid, p_type, p_args);\n',
      E'      extra := private.play(uid, p_type, p_args);\n      perform private.gm_bump(uid, p_type, extra);\n');
    if position('missionClaim' in n) = 0 or position('gm_bump' in n) = 0 then raise exception 'game_action patch did not apply'; end if;
    execute n;
  end if;

  -- backups: the day's mission progress is not kept (it restarts daily anyway)
end $$;
