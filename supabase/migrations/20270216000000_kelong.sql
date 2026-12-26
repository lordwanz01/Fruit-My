-- FRUIT MY · Pengembaraan Laut, phase 2 (owner approved 2026-12-26): Kelong Malam (squid jigging in time with
-- a song) and fruit bait. Owner only until private.kelong_open(). Catches are items 46-53 of the Jeti bag.
-- Rarity odds and selling prices stay the jetty's. Bait changes which creature of the rolled rarity comes
-- (one the player does not have yet), never the rarity.
insert into public.cfg_game values ('kelong',
  '{"open":false,"need":10,"chest":500,"bait":{"common":10,"uncommon":5,"rare":2}}',
  'Kelong Malam: open; kinds of catch needed; once-a-day chest for rank S; Normal seeds used as one bait, by rarity')
on conflict (key) do nothing;

alter table private.sea_player add column if not exists night_token uuid, add column if not exists night_at timestamptz,
  add column if not exists night_bait text, add column if not exists night_best int not null default 0, add column if not exists night_day date;
alter table private.jetty_bag drop constraint if exists jetty_bag_item_check;
alter table private.jetty_bag add constraint jetty_bag_item_check check (item between 0 and 53);
alter table public.rare_finds drop constraint if exists rare_finds_jetty_item_check;
alter table public.rare_finds add constraint rare_finds_jetty_item_check check (jetty_item between 0 and 53);

create or replace function private.kelong_visible(p_uid uuid) returns boolean language sql stable set search_path = '' as $$
  select private.sea_visible(p_uid) and (coalesce((private.cfg('kelong')->>'open')::boolean, false) or coalesce(private.is_admin(p_uid), false)) $$;
create or replace function private.kelong_open(p_open boolean default true) returns void language sql set search_path = '' as $$
  update public.cfg_game set value = value || jsonb_build_object('open', p_open) where key = 'kelong' $$;
create or replace function private.kelong_json(p_uid uuid) returns jsonb language sql stable set search_path = '' as $$
  select case when private.kelong_visible(p_uid) then jsonb_build_object('open', (k.c->>'open')::boolean, 'need', (k.c->>'need')::int,
    'bait', k.c->'bait', 'best', coalesce(s.night_best, 0), 'chest', case when s.night_day = private.my_day() then 0 else (k.c->>'chest')::int end) end
  from (select private.cfg('kelong') c) k left join private.sea_player s on s.uid = p_uid $$;

-- One song, built and judged exactly like nightState() in play/v1/jeti/kelong.js.
-- p_taps: [time in ms * 4 + lamp (0-2), ...] in order of time.
create or replace function private.kelong_play(p_token uuid, p_taps jsonb) returns jsonb
language plpgsql immutable set search_path = '' as $$
declare
  s bigint := (('x' || lpad(substr(replace(p_token::text, '-', ''), 1, 7), 8, '0'))::bit(32)::int % 9973) + 1;
  beat constant int[] := array[600,520,450]; beats constant int[] := array[24,28,32];
  p_on constant int[] := array[80,88,92]; p_off constant int[] := array[8,28,42]; p_puff constant int[] := array[0,24,32];
  nt int[] := '{}'; nl int[] := '{}'; nk int[] := '{}'; done boolean[]; cnt int := 0;
  v int; b int; h int; i int := 0; k int; t0 int := 2600; t int; l int; g boolean; gold int; prev int := 0; last int := -9;
  at int := 1; j int; d int; x jsonb; hit boolean; lamp int := 80; dark boolean := false; mx int := 0;
  combo int := 0; best int := 0; score int := 0; perfect int := 0; good int := 0; miss int := 0; pct int; n int;
begin
  for v in 1..3 loop
    gold := 10 + private.sea_rnd(s, 1199 + v, 10);
    for b in 0..beats[v] - 1 loop
      for h in 0..1 loop
        if h = 0 or b < beats[v] - 1 then
          t := t0 + b * beat[v] + h * beat[v] / 2; k := 6 * i; g := h = 0 and b = gold;
          if not g and private.sea_rnd(s, k, 100) >= (case when h = 1 then p_off[v] else p_on[v] end) then
            if private.sea_rnd(s, k + 1, 100) < p_puff[v] then nt := nt || t; nl := nl || private.sea_rnd(s, k + 2, 3); nk := nk || 2; end if;
          else
            l := case when last = i - 1 then (prev + 1 + private.sea_rnd(s, k + 3, 2)) % 3 else private.sea_rnd(s, k + 3, 3) end;
            prev := l; last := i; nt := nt || t; nl := nl || l; nk := nk || g::int; mx := mx + case when g then 6 else 2 end;
            if v > 1 and h = 0 and not g and private.sea_rnd(s, k + 4, 100) < 14 then
              nt := nt || t; nl := nl || (l + 1 + private.sea_rnd(s, k + 5, 2)) % 3; nk := nk || 0; mx := mx + 2;
            end if;
          end if;
        end if;
        i := i + 1;
      end loop;
    end loop;
    t0 := t0 + beat[v] * beats[v];
  end loop;
  cnt := array_length(nt, 1); done := array_fill(false, array[cnt]);
  for x in select value from jsonb_array_elements(p_taps || '[-1]') loop
    -- the last round (-1) only lets the rest of the song pass
    t := case when x::int < 0 then 1000000 else x::int / 4 end; l := x::int % 4;
    while not dark and at <= cnt and nt[at] + case when nk[at] = 2 then 110 else 150 end < t loop
      if not done[at] and nk[at] < 2 then
        miss := miss + 1; combo := 0; lamp := greatest(0, lamp - 7); dark := lamp = 0;
      end if;
      at := at + 1;
    end loop;
    exit when dark or t = 1000000;
    hit := false; j := at;
    while j <= cnt and nt[j] - t <= 150 loop
      d := abs(t - nt[j]);
      if nl[j] = l and not done[j] and d <= (case when nk[j] = 2 then 110 else 150 end) then
        hit := true; done[j] := true;
        if nk[j] = 2 then combo := 0; lamp := greatest(0, lamp - 15); dark := lamp = 0;
        else
          score := score + case when d <= 70 then 2 else 1 end * case when nk[j] = 1 then 3 else 1 end;
          if d <= 70 then perfect := perfect + 1; else good := good + 1; end if;
          combo := combo + 1; best := greatest(best, combo); lamp := least(100, lamp + case when d <= 70 then 3 else 2 end);
        end if;
        exit;
      end if;
      j := j + 1;
    end loop;
    if not hit then combo := 0; lamp := greatest(0, lamp - 3); dark := lamp = 0; end if;
    exit when dark;
  end loop;
  pct := 100 * score / mx;
  n := case when pct >= 90 then 4 when pct >= 75 then 3 when pct >= 55 then 2 when pct >= 30 then 1 else 0 end;
  return jsonb_build_object('pct', pct, 'perfect', perfect, 'good', good, 'miss', miss, 'combo', best, 'out', dark, 'catches', greatest(n, case when dark then 0 else 1 end));
end $$;

-- One catch of a place (0 Laut Dalam, 1 Paya Bakau, 2 Kelong Malam). p_new (bait): of the rolled rarity, a sea
-- creature the player does not have yet comes first.
drop function if exists private.sea_catch(uuid, int, int);
create or replace function private.sea_catch(u uuid, p_place int, p_deep int, p_new boolean default false) returns jsonb
language plpgsql set search_path = '' as $$
declare n int := floor(private.rand() * 10000); lvl int; idx int; w int; price int; first boolean; old int; pool int[];
  names constant text[] := array['common','uncommon','rare','epic','legendary','mythic','secret'];
begin
  -- the jetty's tiers: 50 / 27 / 15 / 6 / 1.5 / 0.3 / 0.05 % (its 0.15 % exclusives are Common here)
  lvl := case when n < 5000 then 0 when n < 7700 then 1 when n < 9200 then 2 when n < 9800 then 3
    when n < 9950 then 4 when n < 9980 then 5 when n < 9985 then 6 else 0 end;
  idx := 30 + 8 * p_place + case when lvl = 0 then floor(private.rand() * 2)::int else lvl + 1 end;
  if p_new then
    select array_agg(i) into pool from generate_series(30, 53) i
     where private.jetty_tier(i) = lvl and not exists (select 1 from private.jetty_bag b where b.uid = u and b.item = i);
    if pool is not null then idx := pool[1 + floor(private.rand() * array_length(pool, 1))::int]; end if;
  end if;
  w := 1 + floor(private.rand() * (array[40,35,900,12000,1500,9000,600,30000, 8,6,60,50,250,400,500,900, 15,20,90,350,900,700,2500,40000])[idx - 29] * (50 + p_deep / 2) / 100)::int;
  price := (private.cfg('jetty_fish_coins') ->> lvl)::int;
  select b.best into old from private.jetty_bag b where b.uid = u and b.item = idx; first := not found;
  insert into private.jetty_bag as b (uid, item, qty, best, worth) values (u, idx, 1, w, price)
    on conflict (uid, item) do update set qty = b.qty + 1, best = greatest(b.best, excluded.best), worth = b.worth + price;
  update private.jetty_player set version = version + 1, caught_today = caught_today + 1, rare_today = rare_today + (lvl >= 2)::int where uid = u;
  if lvl >= 4 then insert into public.rare_finds (user_id, kind, jetty_item, rarity) values (u, 'jetty', idx, names[lvl + 1]); end if;
  return jsonb_build_object('id', idx, 'weight', w, 'first', first, 'record', case when old > 0 and w > old then old else 0 end);
end $$;

revoke all on function private.kelong_visible(uuid), private.kelong_open(boolean), private.kelong_json(uuid), private.kelong_play(uuid, jsonb),
  private.sea_catch(uuid, int, int, boolean) from public, anon, authenticated;

create or replace function pg_temp.patch(f regprocedure, mark text, was text, now_ text) returns void language plpgsql as $$
declare d text := pg_get_functiondef(f); n text;
begin
  if position(mark in d) > 0 then return; end if;
  n := replace(d, was, now_);
  if n = d then raise exception 'kelong patch did not apply to %: %', f, was; end if;
  execute n;
end $$;
do $w$ begin
perform pg_temp.patch('public.jetty(text,jsonb)', 'not between 30 and 53', 'not between 30 and 45', 'not between 30 and 53');
perform pg_temp.patch('public.jetty(text,jsonb)', 'not between 1 and 48', 'not between 1 and 40', 'not between 1 and 48');
perform pg_temp.patch('public.admin_grant(text,text,text,boolean)', '> 53', 'p_item::int > 45', 'p_item::int > 53');
perform pg_temp.patch('private.player_snapshot(uuid)', 'night_best', '''best'', x.best_depth)', '''best'', x.best_depth, ''night'', x.night_best)');
perform pg_temp.patch('private.restore_player(uuid,bigint,uuid)', 'night_best', 'best_depth = coalesce((d->''sea''->>''best'')::int, 0)',
  'night_token = null, night_best = coalesce((d->''sea''->>''night'')::int, 0), best_depth = coalesce((d->''sea''->>''best'')::int, 0)');
perform pg_temp.patch('private.sea_json(uuid)', 'kelong_json', '''best'', coalesce(s.best_depth, 0),', '''best'', coalesce(s.best_depth, 0), ''kelong'', private.kelong_json(p_uid),');
perform pg_temp.patch('public.sea(text,jsonb)', '''nightend''', '''cancel'', ''boat'', ''ready'')', '''cancel'', ''boat'', ''ready'', ''night'', ''nightend'')');
perform pg_temp.patch('public.sea(text,jsonb)', 'bf text', 'got jsonb := ''[]'';', 'got jsonb := ''[]''; bf text; bn int; taps jsonb;');
perform pg_temp.patch('public.sea(text,jsonb)', '''dive'', ''night''', 'if p_action <> ''dive'' then', 'if p_action not in (''dive'', ''night'') then');
perform pg_temp.patch('public.sea(text,jsonb)', 'kelong_play', '  elsif p_action = ''set'' then', $p$  elsif p_action = 'night' then
    -- A song starts. The bait is chosen now and used up only when something is caught.
    if not private.kelong_visible(u) or n < (private.cfg('kelong')->>'need')::int then return jsonb_build_object('error', 'Kelong Malam belum dibuka.'); end if;
    bf := nullif(p_args->>'bait', '');
    if bf is not null then
      select (private.cfg('kelong')->'bait'->>f.rarity)::int into bn from public.cfg_fruits f where f.id = bf;
      if bn is null then raise exception 'invalid_request'; end if;
      if not exists (select 1 from public.player_seeds where user_id = u and fruit_id = bf and mutation = 'normal' and not locked and count >= bn) then
        return jsonb_build_object('error', 'Benih umpan tidak cukup atau berkunci.');
      end if;
    end if;
    update private.sea_player set night_token = gen_random_uuid(), night_at = clock_timestamp(), night_bait = bf where uid = u returning * into s;
    r := jsonb_build_object('token', s.night_token);

  elsif p_action = 'nightend' then
    taps := p_args->'taps'; ms := extract(epoch from clock_timestamp() - s.night_at) * 1000;
    if s.night_token is null or s.night_token::text is distinct from p_args->>'token' or jsonb_typeof(taps) is distinct from 'array' then
      return jsonb_build_object('error', 'Lagu tamat. Cuba lagi.');
    end if;
    if jsonb_array_length(taps) > 400 or ms > 600000 or taps::text !~ '^\[([0-9]{1,6}(, [0-9]{1,6})*)?\]$'
       or coalesce((select max(e::int) from jsonb_array_elements_text(taps) e), 0) / 4 > least(ms + 300, 47000)
       or exists (select 1 from (select e::int / 4 as t, lag(e::int / 4) over (order by nr) as was from jsonb_array_elements_text(taps) with ordinality z(e, nr)) q where t < was) then
      return jsonb_build_object('error', 'Lagu tamat. Cuba lagi.');
    end if;
    o := private.kelong_play(s.night_token, taps);
    -- A song that was not lost lasts to its end.
    if not (o->>'out')::boolean and ms < 45000 then return jsonb_build_object('error', 'Lagu tamat. Cuba lagi.'); end if;
    bn := 0;
    if s.night_bait is not null and (o->>'catches')::int > 0 then
      select (private.cfg('kelong')->'bait'->>f.rarity)::int into bn from public.cfg_fruits f where f.id = s.night_bait;
      perform 1 from public.player_state where user_id = u for update;
      update public.player_seeds set count = count - bn where user_id = u and fruit_id = s.night_bait and mutation = 'normal' and not locked and count >= bn;
      if found then update public.player_state set revision = revision + 1 where user_id = u; else bn := 0; end if;
    end if;
    for n in 1..(o->>'catches')::int loop got := got || private.sea_catch(u, 2, (o->>'pct')::int, bn > 0); end loop;
    r := o || jsonb_build_object('catches', got, 'baited', bn, 'chest', 0, 'record', (o->>'pct')::int > s.night_best);
    if (o->>'pct')::int >= 90 and s.night_day is distinct from today and (private.cfg('kelong')->>'chest')::int > 0 then
      perform private.add_coins(u, (private.cfg('kelong')->>'chest')::int, 'sea_night', jsonb_build_object('day', today), req);
      r := r || jsonb_build_object('chest', (private.cfg('kelong')->>'chest')::int);
      update private.sea_player set night_day = today where uid = u;
    end if;
    update private.sea_player set night_token = null, night_bait = null, night_best = greatest(night_best, (o->>'pct')::int) where uid = u;

  elsif p_action = 'set' then$p$);
end $w$;
