-- FRUIT MY · Player requests (owner asked 2026-12-26): a fairer fight, fishing rod upgrades, hatching 5 or 10 eggs.
-- * Fight: one replay for the jetty and the boss. "gear" is fixed when the line is cast: 0 = a game page from before
--   this change (old rules), 1 = the plain rod, 2-4 = rod levels 1-3. Rarity odds never change.
-- * Joran (Kedai upgrade): only a wider fish zone and a stronger line.
-- * hatchMany: 5 or 10 eggs, each paid and drawn exactly like a single one; all or nothing.
update public.cfg_game set value = jsonb_set(value, '{upgrades,joran}', '{"add":[1,2,3],"price":[4000,20000,120000]}')
 where key = 'shop' and not value->'upgrades' ? 'joran';
alter table private.jetty_player add column if not exists gear int not null default 0;
alter table private.boss_fight add column if not exists gear int not null default 0;

create or replace function private.fight_gear(p_uid uuid, p_args jsonb) returns int language sql stable set search_path = '' as $$
  select case when p_args->>'v' = '2' then 1 + private.shop_add(p_uid, 'joran') else 0 end $$;

-- The same steps as fightState() in play/v1/jeti/catalog.js: float, surging target, line tension (100 snaps the
-- line) and the catch meter (starts at 300 of 1000; fills inside the fish zone, drains outside).
create or replace function private.fight_play(p_level int, p_token uuid, p_trace text, p_gear int, out outcome text, out peak int)
language plpgsql immutable set search_path = '' as $$
declare
  lvl int := p_level; pos numeric := 50; tension int := 0; meter int := 300; h text := replace(p_token::text, '-', '');
  seg int := case when lvl < 2 then 0 when lvl = 2 then 36 when lvl = 3 then 30 else 26 end;
  move numeric := case when p_gear > 0 and lvl > 3 then 4.5 else 3 + 0.5 * lvl end;
  half numeric := case when lvl < 4 then 16 - 1.5 * lvl else 15 - lvl end
    + case when p_gear > 0 then case when lvl < 4 then 1 else 2 end + (array[0,1,2,3.5])[p_gear] else 0 end;
  pull int := 4 + lvl / 2 - case when p_gear > 2 then 1 else 0 end;
  gain int := case when lvl < 4 then 24 - 3 * lvl else 15 - lvl end; loss int := case when lvl < 4 then 8 + lvl else 6 end;
  k int; at int; dir int; off int; surge boolean;
begin
  outcome := 'escape'; peak := 300;
  for i in 1..length(p_trace) loop
    pos := greatest(0, least(100, pos + case when substr(p_trace, i, 1) = '1' then move else -move end));
    off := 0; surge := false;
    if seg > 0 and i >= 6 then
      -- one surge in every stretch of the fight, placed by the token
      k := (i - 6) / seg;
      at := i - (6 + k * seg + (position(substr(h, k % 8 + 1, 1) in '0123456789abcdef') - 1) % (seg - 5));
      if at between 0 and 4 then
        dir := case when (position(substr(h, k % 8 + 9, 1) in '0123456789abcdef') - 1) % 2 = 1 then -1 else 1 end;
        surge := true; off := dir * (((8 + lvl) * (array[1,2,2,2,1])[at + 1]) / 2);
      end if;
    end if;
    tension := greatest(0, least(100, tension + case when substr(p_trace, i, 1) = '1' then pull + case when surge then 3 else 0 end else -(9 + lvl) end));
    if tension >= 100 then outcome := 'snap'; return; end if;
    meter := greatest(0, least(1000, meter + case
      when abs(pos - greatest(16, least(84, 50 + round((4 + 2 * lvl) * sin(i * (0.09 + 0.018 * lvl))) + off))) <= half then gain
      when p_gear > 0 and i <= 10 then 0 else -loss end));
    peak := greatest(peak, meter);
    if meter >= 1000 then outcome := 'catch'; return; end if;
    if meter <= 0 then return; end if;
  end loop;
end $$;
drop function if exists private.boss_damage(int, uuid, text);
create or replace function private.boss_damage(p_level int, p_token uuid, p_trace text, p_gear int default 0) returns int
language sql immutable set search_path = '' as $$
  select greatest(5, (f.peak - 300) / 7) from private.fight_play(p_level, p_token, p_trace, p_gear) f $$;

create or replace function private.hatch_many(p_uid uuid, a jsonb) returns jsonb language plpgsql set search_path = '' as $$
declare n int; v_price bigint; st public.player_state; fail constant text := 'Action unavailable. Refresh your garden.';
begin
  n := case when a->>'n' in ('5', '10') then (a->>'n')::int end;
  select e.price into v_price from public.cfg_eggs e where e.egg = a->>'egg' and e.shop;
  if n is null or v_price is null or private.free_egg(p_uid) then raise exception using errcode = 'P0001', message = fail; end if;
  select * into strict st from public.player_state where user_id = p_uid for update;
  if now() < st.next_hatch_at then raise exception using errcode = 'P0001', message = 'Hatch cooling down'; end if;
  if st.coins < v_price * n then raise exception using errcode = 'P0001', message = 'Not enough coins'; end if;
  if (select count(*) from public.player_pets p where p.user_id = p_uid) + n > (private.cfg('pet_max_owned'))::int then
    raise exception using errcode = 'P0001', message = 'Nursery full';
  end if;
  for i in 1..n loop
    update public.player_state set next_hatch_at = now() where user_id = p_uid;
    perform private.play_core(p_uid, 'hatch', jsonb_build_object('egg', a->'egg'));
  end loop;
  return jsonb_build_object('hatchedMany', n);
end $$;
revoke all on function private.fight_gear(uuid, jsonb), private.fight_play(int, uuid, text, int), private.boss_damage(int, uuid, text, int),
  private.hatch_many(uuid, jsonb) from public, anon, authenticated;

create or replace function pg_temp.patch(f regprocedure, mark text, was text, now_ text) returns void language plpgsql as $$
declare d text := pg_get_functiondef(f); n text;
begin
  if position(mark in d) > 0 then return; end if;
  n := replace(d, was, now_);
  if n = d then raise exception 'rod patch did not apply to %: %', f, was; end if;
  execute n;
end $$;
do $w$
declare d text; a int; z int;
begin
-- the fight written out inside public.jetty becomes the shared one
d := pg_get_functiondef('public.jetty(text,jsonb)'::regprocedure);
if position('fight_play' in d) = 0 then
  a := position('seg := case when lvl < 2' in d); z := position('if outcome = ''catch'' then' in d);
  if a = 0 or z < a then raise exception 'rod patch: the fight was not found in public.jetty'; end if;
  execute substr(d, 1, a - 1) || 'outcome := (private.fight_play(lvl, j.token, trace, j.gear)).outcome;' || E'\n    ' || substr(d, z);
end if;
perform pg_temp.patch('public.jetty(text,jsonb)', 'fight_gear', 'set token = gen_random_uuid(), prize = idx,', 'set token = gen_random_uuid(), gear = private.fight_gear(u, p_args), prize = idx,');
perform pg_temp.patch('public.jetty(text,jsonb)', '''gear'', j.gear, ''resumed''', '''resumed'', true', '''gear'', j.gear, ''resumed'', true');
perform pg_temp.patch('public.jetty(text,jsonb)', '''level'', lvl, ''gear''', '''wait'', wait_ms, ''level'', lvl)', '''wait'', wait_ms, ''level'', lvl, ''gear'', j.gear)');
perform pg_temp.patch('public.jetty(text,jsonb)', 'comboLeft', '''comboBonus'', private.cfg(''jetty_combo_bonus''))',
  '''comboBonus'', private.cfg(''jetty_combo_bonus''), ''comboLeft'', greatest(0, (private.cfg(''jetty_combo_daily_cap'') #>> ''{}'')::int - f.combo_bonus_today)), ''rod'', private.shop_add(u, ''joran'')');
perform pg_temp.patch('public.boss(text,jsonb)', 'fight_gear', 'set event_id = e.id, token = gen_random_uuid(),', 'set event_id = e.id, gear = private.fight_gear(u, p_args), token = gen_random_uuid(),');
perform pg_temp.patch('public.boss(text,jsonb)', '''gear''', '''level'', f.level,', '''level'', f.level, ''gear'', f.gear,');
perform pg_temp.patch('public.boss(text,jsonb)', 'trace, f.gear)', 'private.boss_damage(f.level, f.token, trace)', 'private.boss_damage(f.level, f.token, trace, f.gear)');
perform pg_temp.patch('private.play(uuid,text,jsonb)', 'hatchMany', '  if p_type = ''sellMany'' then', '  if p_type = ''hatchMany'' then return private.hatch_many(p_uid, a); end if;
  if p_type = ''sellMany'' then');
perform pg_temp.patch('public.game_action(text,bigint,jsonb,uuid)', 'hatchMany', '''collect'', ''hatch'', ''equip''', '''collect'', ''hatch'', ''hatchMany'', ''equip''');
perform pg_temp.patch('private.gm_bump(uuid,text,jsonb)', 'hatchMany', 'when ''hatch'' then ''hatch''', 'when ''hatch'' then ''hatch'' when ''hatchMany'' then ''hatch''');
perform pg_temp.patch('private.gm_bump(uuid,text,jsonb)', 'hatchedMany', '  if p_type = ''plantAll'' then', '  if p_type = ''hatchMany'' then n := (extra->>''hatchedMany'')::int; end if;
  if p_type = ''plantAll'' then');
end $w$;
