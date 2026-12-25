-- FRUIT MY · Laut Dalam, second version (owner: "macam senang sangat dan tak menarik", 2026-12-25).
-- 300 m in three zones, sharks, gates, currents, pearls, power-ups; faster. Traps: catches run out of the trap
-- and the player taps them, so 'lift' takes how many were kept (never more than the trap held, never less than one).
update public.cfg_game set value = value || '{"pearl":2,"pearlCap":1000}' where key = 'sea' and not value ? 'pearlCap';
alter table private.sea_player add column if not exists pearl_day date, add column if not exists pearl_coins int not null default 0;

-- One dive, replayed exactly like diveState() in play/v1/jeti/dive.js (integer steps of 50 ms).
create or replace function private.sea_dive(p_token uuid, p_trace text)
returns jsonb language plpgsql immutable set search_path = '' as $$
declare
  seed bigint := (('x' || lpad(substr(replace(p_token::text, '-', ''), 1, 7), 8, '0'))::bit(32)::int % 9973) + 1;
  kinds constant int[] := array[0,0,0,0,1,1,2,2,3,3, 0,4,4,1,2,3,3,3,5,5, 4,4,4,3,3,3,3,5,5,5];
  tall constant int[] := array[70,75,75,75,70,60];
  rk int[] := '{}'; rx int[] := '{}'; rw int[] := '{}'; ra int[] := '{}'; rp int[] := '{}'; rg int[] := '{}'; rh int[] := '{}'; rd int[] := '{}';
  gt int[] := '{}'; gx int[] := '{}'; gd int[] := '{}'; gi int[] := '{}'; gp int[] := '{}';   -- gap: 0 empty, 1 pearls, 2 fish, 3 power-up
  wy int[] := '{}'; wp int[] := '{}'; taken boolean[] := array_fill(false, array[260]); fish int[] := '{}';
  x int := 500; y int := 0; n int; k int; i int; j int; c text; z int; t int; m int; jx int; flow int; free boolean; room int; row_y int;
  lives int := 3; safe int := 0; hits int := 0; pearls int := 0; near int := 0; shield boolean := false; magnet int := 0; boost int := 0; pass int := 0; outcome text := 'up';
begin
  for k in 0..51 loop
    y := 1400 + 540 * k; z := case when y < 10000 then 0 when y < 20000 then 1 else 2 end;
    rk := rk || case when k < 2 then 0 else kinds[10 * z + private.sea_rnd(seed, 7 * k, 10) + 1] end;
    rx := rx || (120 + private.sea_rnd(seed, 7 * k + 1, 761));
    rw := rw || ((array[260,300,330])[z + 1] + private.sea_rnd(seed, 7 * k + 2, 181));
    ra := ra || (array[5,7,9])[z + 1];
    rp := rp || private.sea_rnd(seed, 7 * k + 3, 64);
    rg := rg || (240 + private.sea_rnd(seed, 7 * k + 4, 521));
    rh := rh || (array[215,195,180])[z + 1];
    rd := rd || case when private.sea_rnd(seed, 7 * k + 5, 2) = 1 then 1 else -1 end;
    gt := gt || (private.sea_rnd(seed, 500 + 3 * k, 10) < 5)::int;
    gx := gx || (200 + private.sea_rnd(seed, 501 + 3 * k, 601));
    gd := gd || (array[-45,0,45])[private.sea_rnd(seed, 502 + 3 * k, 3) + 1];
    gi := gi || 0; gp := gp || 0;
  end loop;
  for i in 0..4 loop
    k := (array[4,12,20,29,39])[i + 1] + private.sea_rnd(seed, 400 + i, 3) + 1;
    gt[k] := 2; gi[k] := i + 1; gx[k] := 200 + private.sea_rnd(seed, 410 + i, 601); gp[k] := private.sea_rnd(seed, 415 + i, 64);
  end loop;
  for i in 0..2 loop
    k := (array[8,24,35])[i + 1] + private.sea_rnd(seed, 420 + i, 3) + 1;
    gt[k] := 3; gi[k] := private.sea_rnd(seed, 425 + i, 3); gx[k] := 180 + private.sea_rnd(seed, 430 + i, 641);
    wy := wy || (10500 + 3200 * i + private.sea_rnd(seed, 440 + i, 1200));
    wp := wp || case when private.sea_rnd(seed, 445 + i, 2) = 1 then 17 else -17 end;
  end loop;
  y := 0;
  for n in 1..length(p_trace) loop
    c := substr(p_trace, n, 1);
    y := y + 26 + y / 1000 + case when boost > 0 then 40 else 0 end;
    flow := 0;
    for i in 1..3 loop if y >= wy[i] and y < wy[i] + 1300 then flow := wp[i]; end if; end loop;
    x := greatest(40, least(960, x + case c when '1' then -52 when '2' then 52 else 0 end + flow));
    free := n > safe and boost = 0;
    if boost > 0 then boost := boost - 1; end if;
    if magnet > 0 then magnet := magnet - 1; end if;
    -- i = 0: the row the hook is touching; i = 1: the row it has just passed (near miss)
    for i in 0..1 loop
      if i = 0 then
        k := case when y >= 1130 then (y - 1130) / 540 + 1 else 0 end;
        if k not between 1 and 52 or not free then continue; end if;
        row_y := 860 + 540 * k;
        if abs(y - row_y) >= tall[rk[k] + 1] then continue; end if;
      else
        k := pass + 1; if k > 52 then continue; end if;
        row_y := 860 + 540 * k;
        if y < row_y then continue; end if;
        pass := pass + 1;
        if not (free and n > safe) then continue; end if;
      end if;
      t := (n + rp[k]) % 64; jx := greatest(60, least(940, rx[k] + ra[k] * case when t < 32 then t - 16 else 48 - t end));
      room := case rk[k] when 0 then abs(x - jx) - 85
        when 4 then least(abs(x - jx), abs(x - 1000 + jx)) - 85
        when 1 then x - rw[k] - 30 when 2 then 970 - rw[k] - x
        when 3 then rh[k] - 30 - abs(x - rg[k])
        else abs(x - rx[k] - rd[k] * ((y - row_y) * 3 / 5)) - 130 end;
      if i = 1 then
        if room >= 0 and room < 45 then near := near + 1; pearls := pearls + 2; end if;
      elsif room < 0 then
        if shield then shield := false; safe := n + 14;
        else
          lives := lives - 1; hits := hits + 1; safe := n + 24;
          if lives = 0 then
            m := coalesce(array_length(fish, 1), 0); fish := fish[1:m - m / 2]; pearls := pearls / 2; outcome := 'snap'; exit;
          end if;
        end if;
      end if;
    end loop;
    exit when outcome = 'snap';
    if y >= 1400 and y < 29480 then
      k := (y - 1400) / 540 + 1;
      if gt[k] = 1 then
        for j in 0..4 loop
          if not taken[(k - 1) * 5 + j + 1] and abs(y - (1485 + 540 * (k - 1) + 92 * j)) <= 50
             and abs(x - greatest(60, least(940, gx[k] + gd[k] * (j - 2)))) < (case when magnet > 0 then 340 else 72 end) then
            taken[(k - 1) * 5 + j + 1] := true; pearls := pearls + 1;
          end if;
        end loop;
      elsif gt[k] > 1 and not taken[(k - 1) * 5 + 1] and abs(y - (1670 + 540 * (k - 1))) < 80 then
        if gt[k] = 2 then
          t := (n + gp[k]) % 64;
          if abs(x - greatest(60, least(940, gx[k] + 11 * case when t < 32 then t - 16 else 48 - t end))) < 120 then
            taken[(k - 1) * 5 + 1] := true; fish := fish || gi[k];
          end if;
        elsif abs(x - gx[k]) < 95 then
          taken[(k - 1) * 5 + 1] := true;
          if gi[k] = 0 then shield := true; elsif gi[k] = 1 then magnet := 120; else boost := 26; end if;
        end if;
      end if;
    end if;
    if y >= 30000 then y := 30000; outcome := 'floor'; exit; end if;
  end loop;
  return jsonb_build_object('outcome', outcome, 'depth', y, 'fish', to_jsonb(fish), 'hits', hits, 'x', x, 'pearls', pearls, 'near', near);
end $$;

create or replace function pg_temp.patch(f regprocedure, mark text, was text, now_ text) returns void language plpgsql as $$
declare d text := pg_get_functiondef(f); n text;
begin
  if position(mark in d) > 0 then return; end if;
  n := replace(d, was, now_);
  if n = d then raise exception 'sea patch did not apply to %: %', f, was; end if;
  execute n;
end $$;
do $w$ begin
perform pg_temp.patch('private.sea_json(uuid)', 'pearlLeft', '''hot'', to_jsonb(', '''pearl'', (k.c->>''pearl'')::int, ''pearlLeft'', (k.c->>''pearlCap'')::int - case when s.pearl_day = private.my_day() then s.pearl_coins else 0 end,
    ''hot'', to_jsonb(');
perform pg_temp.patch('public.sea(text,jsonb)', '> 800', 'length(trace) > 520', 'length(trace) > 800');
perform pg_temp.patch('public.sea(text,jsonb)', '::int / 300', '(o->>''depth'')::int / 100', '(o->>''depth'')::int / 300');
perform pg_temp.patch('public.sea(text,jsonb)', 'sea_pearls', '    update private.sea_player set token = null, best_depth', '    cost := least((o->>''pearls'')::int * (k->>''pearl'')::int, greatest(0, (k->>''pearlCap'')::int - case when s.pearl_day = today then s.pearl_coins else 0 end));
    if cost > 0 then
      perform private.add_coins(u, cost, ''sea_pearls'', jsonb_build_object(''pearls'', o->''pearls''), req);
      update private.sea_player set pearl_coins = cost + case when pearl_day = today then pearl_coins else 0 end, pearl_day = today where uid = u;
    end if;
    r := r || jsonb_build_object(''pearls'', o->''pearls'', ''pearlCoins'', cost);
    update private.sea_player set token = null, best_depth');
perform pg_temp.patch('public.sea(text,jsonb)', '''pearlCoins'')::int > 0', 'if (r->>''chest'')::int > 0 or', 'if (r->>''chest'')::int > 0 or (r->>''pearlCoins'')::int > 0 or');
perform pg_temp.patch('public.sea(text,jsonb)', '''kept''', 'for n in 1..coalesce((k->''hours''->>tr.hours::text)::int, 1) + tr.hot::int loop', 'n := coalesce((k->''hours''->>tr.hours::text)::int, 1) + tr.hot::int;
      if coalesce(p_args->>''kept'', '''') ~ ''^[0-9]{1,2}$'' then n := least(n, greatest(1, (p_args->>''kept'')::int)); end if;
      for n in 1..n loop');
end $w$;
