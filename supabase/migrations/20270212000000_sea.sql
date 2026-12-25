-- FRUIT MY · Pengembaraan Laut, phase 1 (owner approved 2026-12-25): sea map, Laut Dalam (dive), Paya Bakau (traps), boat.
-- Owner only until cfg 'sea'.open is true (private.sea_open()). Catches live in the Jeti bag as items 30-45
-- (30-37 Laut Dalam, 38-45 Paya Bakau), so selling, the collection and the aquarium stay one system.
-- Rarity odds and selling prices are the ones the jetty already uses.
insert into public.cfg_game values ('sea',
  '{"open":false,"boats":[0,10000,75000],"slots":[2,3,4],"need":{"paya":3,"dalam":6},"chest":500,"hours":{"1":1,"4":2,"8":3}}',
  'Pengembaraan Laut: open; boat prices and trap slots by boat level; kinds of catch needed to open a place; once-a-day chest at 100 m; catches per trap by hours')
on conflict (key) do nothing;

create table if not exists private.sea_player (
  uid uuid primary key references private.jetty_player(uid) on delete cascade,
  boat int not null default 1 check (boat between 1 and 3),
  token uuid, dive_at timestamptz, best_depth int not null default 0, chest_day date,
  last_request uuid, last_reply jsonb
);
create table if not exists private.sea_trap (
  uid uuid not null references private.sea_player(uid) on delete cascade,
  spot int not null check (spot between 0 and 5),
  hours int not null, hot boolean not null default false,
  set_at timestamptz not null default now(), ready_at timestamptz not null,
  primary key (uid, spot)
);
create index if not exists sea_trap_ready on private.sea_trap (ready_at);
alter table private.sea_player enable row level security;
alter table private.sea_trap enable row level security;
revoke all on private.sea_player, private.sea_trap from public, anon, authenticated;

alter table private.jetty_bag drop constraint if exists jetty_bag_item_check;
alter table private.jetty_bag add constraint jetty_bag_item_check check (item between 0 and 45);
alter table public.rare_finds drop constraint if exists rare_finds_jetty_item_check;
alter table public.rare_finds add constraint rare_finds_jetty_item_check check (jetty_item between 0 and 45);

-- Tier of any catch (0 Common ... 6 Secret), as tier() in play/v1/jeti/catalog.js.
create or replace function private.jetty_tier(i int) returns int language sql immutable set search_path = '' as $$
  select case when i < 20 then i / 4 when i < 24 then 5 + (i - 20) / 2 when i < 30 then 4 + (i - 24) / 2
    else (array[0,0,1,2,3,4,5,6])[(i - 30) % 8 + 1] end $$;
create or replace function private.sea_visible(p_uid uuid) returns boolean language sql stable set search_path = '' as $$
  select coalesce((private.cfg('sea')->>'open')::boolean, false) or coalesce(private.is_admin(p_uid), false) $$;
create or replace function private.sea_open(p_open boolean default true) returns void language sql set search_path = '' as $$
  update public.cfg_game set value = value || jsonb_build_object('open', p_open) where key = 'sea' $$;
-- Two bubbling spots a day in the swamp give one more catch.
create or replace function private.sea_hot(p_day date) returns int[] language sql stable set search_path = '' as $$
  select array_agg(s order by s) from (select s from generate_series(0, 5) s order by md5('paya|' || p_day || '|' || s) limit 2) x $$;

create or replace function private.sea_json(p_uid uuid) returns jsonb language sql stable set search_path = '' as $$
  select case when private.sea_visible(p_uid) then jsonb_build_object(
    'open', (k.c->>'open')::boolean, 'now', private.ms(now()),
    'kinds', (select count(*) from private.jetty_bag b where b.uid = p_uid), 'need', k.c->'need',
    'boat', coalesce(s.boat, 1), 'boats', k.c->'boats', 'slots', k.c->'slots', 'hours', k.c->'hours',
    'best', coalesce(s.best_depth, 0), 'chest', case when s.chest_day = private.my_day() then 0 else (k.c->>'chest')::int end,
    'hot', to_jsonb(private.sea_hot(private.my_day())),
    'traps', (select coalesce(jsonb_agg(jsonb_build_object('spot', t.spot, 'hours', t.hours, 'hot', t.hot,
        'setAt', private.ms(t.set_at), 'readyAt', private.ms(t.ready_at)) order by t.spot), '[]') from private.sea_trap t where t.uid = p_uid)) end
  from (select private.cfg('sea') c) k left join private.sea_player s on s.uid = p_uid $$;

-- One dive, replayed exactly like diveState() in play/v1/jeti/dive.js. Units: 1/1000 of the width, 1 cm of depth.
-- Trace: one character per 50 ms, 0 straight, 1 left, 2 right. Three hits end the dive and lose the last fish.
create or replace function private.sea_dive(p_token uuid, p_trace text)
returns jsonb language plpgsql immutable set search_path = '' as $$
declare
  seed bigint := (('x' || lpad(substr(replace(p_token::text, '-', ''), 1, 7), 8, '0'))::bit(32)::int % 9973) + 1;
  rk int[] := '{}'; rx int[] := '{}'; rw int[] := '{}'; ra int[] := '{}'; rp int[] := '{}';
  fy int[] := '{}'; fx int[] := '{}'; fp int[] := '{}'; got int[] := '{}';
  x int := 500; y int := 0; n int; k int; i int; c text; lives int := 3; safe int := 0; hit boolean; t int; outcome text := 'up'; row_y int; hits int := 0;
begin
  for k in 0..21 loop
    t := private.sea_rnd(seed, 5 * k, 10);
    rk := rk || case when k < 2 or t < 5 then 0 when t < 7 then 1 when t < 9 then 2 else 0 end;  -- 0 jellyfish, 1 coral left, 2 coral right
    rx := rx || (120 + private.sea_rnd(seed, 5 * k + 1, 761));
    rw := rw || (240 + private.sea_rnd(seed, 5 * k + 2, 201));
    ra := ra || (3 + least(k, 10));
    rp := rp || private.sea_rnd(seed, 5 * k + 3, 64);
  end loop;
  for i in 0..2 loop
    fy := fy || (1110 + 420 * (3 + 7 * i + private.sea_rnd(seed, 200 + i, 3)));
    fx := fx || (140 + private.sea_rnd(seed, 210 + i, 721));
    fp := fp || private.sea_rnd(seed, 220 + i, 64);
  end loop;
  for n in 1..length(p_trace) loop
    c := substr(p_trace, n, 1);
    x := greatest(40, least(960, x + case c when '1' then -40 when '2' then 40 else 0 end));
    y := 14 * n + n * n / 50;
    if n > safe then
      k := (y - 900 + 210) / 420; row_y := 900 + 420 * k;
      if y >= 690 and k between 0 and 21 then
        if rk[k + 1] = 0 then
          t := (n + rp[k + 1]) % 64;
          hit := abs(y - row_y) < 80 and abs(x - greatest(60, least(940, rx[k + 1] + ra[k + 1] * case when t < 32 then t - 16 else 48 - t end))) < 95;
        else
          hit := abs(y - row_y) < 90 and case when rk[k + 1] = 1 then x < rw[k + 1] + 30 else x > 970 - rw[k + 1] end;
        end if;
        if hit then
          lives := lives - 1; hits := hits + 1; safe := n + 20;
          if lives = 0 then
            outcome := 'snap'; got := got[1:coalesce(array_length(got, 1), 0) - 1]; exit;
          end if;
        end if;
      end if;
    end if;
    for i in 1..3 loop
      if abs(y - fy[i]) < 90 and not i = any(got) then
        t := (n + fp[i]) % 64;
        if abs(x - (fx[i] + 6 * case when t < 32 then t - 16 else 48 - t end)) < 110 then got := got || i; end if;
      end if;
    end loop;
    if y >= 10000 then y := 10000; outcome := 'floor'; exit; end if;
  end loop;
  return jsonb_build_object('outcome', outcome, 'depth', y, 'fish', to_jsonb(got), 'hits', hits, 'x', x);
end $$;
create or replace function private.sea_rnd(p_seed bigint, i int, m int) returns int language sql immutable set search_path = '' as $$
  select (((p_seed * (37 * i::bigint * i + 101 * i + 17)) % 9973) % m)::int $$;

-- One catch of a place (0 Laut Dalam, 1 Paya Bakau) into the bag. p_deep: 0-100, deeper fish grow heavier.
create or replace function private.sea_catch(u uuid, p_place int, p_deep int) returns jsonb
language plpgsql set search_path = '' as $$
declare n int := floor(private.rand() * 10000); lvl int; idx int; w int; price int; first boolean; old int;
  names constant text[] := array['common','uncommon','rare','epic','legendary','mythic','secret'];
begin
  -- the jetty's tiers: 50 / 27 / 15 / 6 / 1.5 / 0.3 / 0.05 % (its 0.15 % exclusives are Common here)
  lvl := case when n < 5000 then 0 when n < 7700 then 1 when n < 9200 then 2 when n < 9800 then 3
    when n < 9950 then 4 when n < 9980 then 5 when n < 9985 then 6 else 0 end;
  idx := 30 + 8 * p_place + case when lvl = 0 then floor(private.rand() * 2)::int else lvl + 1 end;
  w := 1 + floor(private.rand() * (array[40,35,900,12000,1500,9000,600,30000, 8,6,60,50,250,400,500,900])[idx - 29] * (50 + p_deep / 2) / 100)::int;
  price := (private.cfg('jetty_fish_coins') ->> lvl)::int;
  select b.best into old from private.jetty_bag b where b.uid = u and b.item = idx; first := not found;
  insert into private.jetty_bag as b (uid, item, qty, best, worth) values (u, idx, 1, w, price)
    on conflict (uid, item) do update set qty = b.qty + 1, best = greatest(b.best, excluded.best), worth = b.worth + price;
  update private.jetty_player set version = version + 1, caught_today = caught_today + 1, rare_today = rare_today + (lvl >= 2)::int where uid = u;
  if lvl >= 4 then insert into public.rare_finds (user_id, kind, jetty_item, rarity) values (u, 'jetty', idx, names[lvl + 1]); end if;
  return jsonb_build_object('id', idx, 'weight', w, 'first', first, 'record', case when old > 0 and w > old then old else 0 end);
end $$;

create or replace function public.sea(p_action text, p_args jsonb) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  u uuid := private.require_user(); s private.sea_player%rowtype; tr private.sea_trap%rowtype; k jsonb := private.cfg('sea');
  req uuid; r jsonb := '{}'; o jsonb; got jsonb := '[]'; n int; h int; cost bigint; trace text := p_args->>'trace';
  today date := private.my_day(); ms numeric;
begin
  if not private.rate_ok(u, 'sea', 60, interval '1 minute') then return jsonb_build_object('error', 'Terlalu banyak permintaan. Perlahan sedikit.'); end if;
  if p_action is null or p_action not in ('load', 'dive', 'finish', 'set', 'lift', 'cancel', 'boat', 'ready')
     or coalesce(p_args->>'request', '') !~ '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$' then
    raise exception 'invalid_request';
  end if;
  if not private.sea_visible(u) then return jsonb_build_object('error', 'Peta laut belum dibuka.'); end if;
  if p_action = 'load' then return jsonb_build_object('sea', private.sea_json(u)); end if;
  if not private.session_ok(u, p_args->>'session') then
    return jsonb_build_object('error', 'Akaun anda sedang dibuka di peranti atau tab lain.', 'code', 'session_moved');
  end if;
  req := (p_args->>'request')::uuid;
  insert into private.jetty_player (uid) values (u) on conflict do nothing;
  perform 1 from private.jetty_player where uid = u for update;
  insert into private.sea_player (uid) values (u) on conflict do nothing;
  select * into s from private.sea_player where uid = u for update;
  if s.last_request = req then return s.last_reply; end if;
  update private.jetty_player set day = today, caught_today = 0, rare_today = 0, best_combo_today = 0, claimed = 0, combo_bonus_today = 0
   where uid = u and day is distinct from today;
  n := (select count(*) from private.jetty_bag where uid = u);

  if p_action in ('dive', 'finish') and n < (k#>>'{need,dalam}')::int then return jsonb_build_object('error', 'Laut Dalam belum dibuka.'); end if;
  if p_action = 'set' and n < (k#>>'{need,paya}')::int then return jsonb_build_object('error', 'Paya Bakau belum dibuka.'); end if;

  if p_action = 'dive' then
    update private.sea_player set token = gen_random_uuid(), dive_at = clock_timestamp() where uid = u returning * into s;
    r := jsonb_build_object('token', s.token);

  elsif p_action = 'finish' then
    ms := extract(epoch from clock_timestamp() - s.dive_at) * 1000;
    if s.token is null or s.token::text is distinct from p_args->>'token' or trace is null or trace !~ '^[012]+$' or length(trace) > 520
       or ms < length(trace) * 50 - 100 or ms > length(trace) * 50 + 90000 then
      return jsonb_build_object('error', 'Selaman tamat. Cuba lagi.');
    end if;
    o := private.sea_dive(s.token, trace);
    for n in 1..jsonb_array_length(o->'fish') loop
      got := got || private.sea_catch(u, 0, (o->>'depth')::int / 100);
    end loop;
    r := jsonb_build_object('outcome', o->>'outcome', 'depth', (o->>'depth')::int, 'catches', got, 'chest', 0, 'record', (o->>'depth')::int > s.best_depth);
    if o->>'outcome' = 'floor' and s.chest_day is distinct from today and (k->>'chest')::int > 0 then
      perform private.add_coins(u, (k->>'chest')::int, 'sea_chest', jsonb_build_object('day', today), req);
      r := r || jsonb_build_object('chest', (k->>'chest')::int);
      update private.sea_player set chest_day = today where uid = u;
    end if;
    update private.sea_player set token = null, best_depth = greatest(best_depth, (o->>'depth')::int) where uid = u;

  elsif p_action = 'set' then
    if coalesce(p_args->>'spot', '') !~ '^[0-5]$' or not (k->'hours') ? coalesce(p_args->>'hours', '') then raise exception 'invalid_request'; end if;
    n := (p_args->>'spot')::int; h := (p_args->>'hours')::int;
    if exists (select 1 from private.sea_trap where uid = u and spot = n) then return jsonb_build_object('error', 'Sudah ada bubu di situ.'); end if;
    if (select count(*) from private.sea_trap where uid = u) >= (k->'slots'->>(s.boat - 1))::int then return jsonb_build_object('error', 'Semua bubu sudah dipasang.'); end if;
    insert into private.sea_trap (uid, spot, hours, hot, ready_at) values (u, n, h, n = any(private.sea_hot(today)), now() + h * interval '1 hour');

  elsif p_action in ('lift', 'cancel') then
    if coalesce(p_args->>'spot', '') !~ '^[0-5]$' then raise exception 'invalid_request'; end if;
    select * into tr from private.sea_trap where uid = u and spot = (p_args->>'spot')::int;
    if not found then return jsonb_build_object('error', 'Tiada bubu di situ.'); end if;
    if p_action = 'lift' then
      if tr.ready_at > now() then return jsonb_build_object('error', 'Bubu belum penuh.'); end if;
      for n in 1..coalesce((k->'hours'->>tr.hours::text)::int, 1) + tr.hot::int loop got := got || private.sea_catch(u, 1, 100); end loop;
    end if;
    delete from private.sea_trap where uid = u and spot = tr.spot;
    r := jsonb_build_object('catches', got);

  elsif p_action = 'boat' then
    -- The next level only, at the price the player saw.
    if s.boat >= jsonb_array_length(k->'boats') then return jsonb_build_object('error', 'Bot sudah tahap tertinggi.'); end if;
    cost := (k->'boats'->>s.boat)::bigint;
    if p_args->>'level' is distinct from (s.boat + 1)::text or p_args->>'price' is distinct from cost::text then return jsonb_build_object('error', 'Harga berubah. Cuba lagi.'); end if;
    if (select coins from public.player_state where user_id = u for update) < cost then return jsonb_build_object('error', 'Coin tidak cukup.'); end if;
    perform private.add_coins(u, -cost, 'sea_boat', jsonb_build_object('level', s.boat + 1), req);
    update private.sea_player set boat = boat + 1 where uid = u;

  elsif p_action = 'ready' then
    -- Owner only: fill the traps now, to try the swamp without waiting.
    if not coalesce(private.is_admin(u), false) then raise exception 'invalid_request'; end if;
    update private.sea_trap set ready_at = now() where uid = u and ready_at > now();
  end if;

  if (r->>'chest')::int > 0 or p_action = 'boat' then update public.player_state set revision = revision + 1 where user_id = u; end if;
  if p_action <> 'dive' then
    select r || jsonb_build_object('sea', private.sea_json(u), 'coins', st.coins, 'version', f.version,
      'value', (select coalesce(sum(worth), 0) from private.jetty_bag where uid = u),
      'bag', (select coalesce(jsonb_object_agg(item, jsonb_build_object('qty', qty, 'best', best, 'worth', worth)), '{}') from private.jetty_bag where uid = u),
      'caught', f.caught_today, 'rare', f.rare_today)
      into r from private.jetty_player f join public.player_state st on st.user_id = f.uid where f.uid = u;
  end if;
  update private.sea_player set last_request = req, last_reply = r where uid = u;
  return r;
end $$;
revoke all on function public.sea(text, jsonb) from public, anon;
grant execute on function public.sea(text, jsonb) to authenticated;
revoke all on function private.jetty_tier(int), private.sea_visible(uuid), private.sea_open(boolean), private.sea_hot(date), private.sea_json(uuid),
  private.sea_dive(uuid, text), private.sea_rnd(bigint, int, int), private.sea_catch(uuid, int, int) from public, anon, authenticated;

-- ------------------------------------------------------------------ wiring (patched in place)
create or replace function pg_temp.patch(f regprocedure, mark text, was text, now_ text) returns void language plpgsql as $$
declare d text := pg_get_functiondef(f); n text;
begin
  if position(mark in d) > 0 then return; end if;
  n := replace(d, was, now_);
  if n = d then raise exception 'sea patch did not apply to %: %', f, was; end if;
  execute n;
end $$;
do $w$ begin
-- selling: sea catches are fish too; the exclusive Jeti fruit and pets (24-29) still never sell here
perform pg_temp.patch('public.jetty(text,jsonb)', 'x::int not between 0 and 23', 'x::int > 23', 'x::int not between 0 and 23 and x::int not between 30 and 45');
perform pg_temp.patch('public.jetty(text,jsonb)', 'not between 1 and 40', 'not between 1 and 24', 'not between 1 and 40');
perform pg_temp.patch('public.jetty(text,jsonb)', 'where uid = u and (item < 24 or item >= 30)', 'where uid = u and item < 24', 'where uid = u and (item < 24 or item >= 30)');
perform pg_temp.patch('public.jetty(text,jsonb)', 'sea_json', '''badges'', private.jetty_badges(u),', '''badges'', private.jetty_badges(u), ''sea'', private.sea_json(u),');
perform pg_temp.patch('private.jetty_tank(uuid)', 'jetty_tier', 'case when item < 20 then item / 4 when item < 24 then 5 + (item - 20) / 2
             else 4 + (item - 24) / 2 end', 'private.jetty_tier(item)');
perform pg_temp.patch('private.ach_stats(uuid)', 'b.item between 24 and 29', 'b.item >= 24', 'b.item between 24 and 29');
perform pg_temp.patch('public.admin_grant(text,text,text,boolean)', '> 45', 'p_item::int > 29', 'p_item::int > 45');
perform pg_temp.patch('private.player_snapshot(uuid)', 'sea_player', '''login_streak'',', '''sea'', (select jsonb_build_object(''boat'', x.boat, ''best'', x.best_depth) from private.sea_player x where x.uid = p_uid),
    ''login_streak'',');
perform pg_temp.patch('private.restore_player(uuid,bigint,uuid)', 'sea_player', '  delete from private.login_streak where uid = p_uid;', '  insert into private.sea_player (uid) values (p_uid) on conflict do nothing;
  delete from private.sea_trap where uid = p_uid;
  update private.sea_player set token = null, boat = coalesce((d->''sea''->>''boat'')::int, 1), best_depth = coalesce((d->''sea''->>''best'')::int, 0) where uid = p_uid;
  delete from private.login_streak where uid = p_uid;');
-- phone notification: a trap is full
perform pg_temp.patch('public.push_due()', 'sea_trap', '  delete from private.push_log where sent_at < now() - interval ''3 days'';', '  for r in
    select t.uid, count(*) as n, string_agg(t.spot || ''@'' || private.ms(t.set_at), '','') as refs
      from (select distinct uid from private.push_subs) s
      join private.sea_trap t on t.uid = s.uid
      join public.player_profiles pr on pr.user_id = t.uid
     where t.ready_at <= now() and t.ready_at > now() - interval ''2 hours'' and pr.last_online_at < now() - interval ''3 minutes''
       and not exists (select 1 from private.push_log l where l.uid = t.uid and l.kind = ''bubu'' and l.ref = t.spot || ''@'' || private.ms(t.set_at))
     group by t.uid
  loop
    insert into private.push_log (uid, kind, ref) select r.uid, ''bubu'', x from unnest(string_to_array(r.refs, '','')) x on conflict do nothing;
    out := out || (select coalesce(jsonb_agg(jsonb_build_object(''endpoint'', p.endpoint, ''p256dh'', p.p256dh, ''auth'', p.auth,
      ''title'', ''FRUIT MY'', ''body'', case when r.n = 1 then ''Bubu anda sudah penuh! Angkat di Paya Bakau.'' else r.n || '' bubu anda sudah penuh! Angkat di Paya Bakau.'' end, ''tag'', ''bubu'')), ''[]'')
      from private.push_subs p where p.uid = r.uid);
  end loop;

  delete from private.push_log where sent_at < now() - interval ''3 days'';');
end $w$;
