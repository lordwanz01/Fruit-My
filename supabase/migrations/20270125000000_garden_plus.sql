-- FRUIT MY · Garden extras (owner request 2026-12-23)
--   plantAll   : plant the best unlocked seed (highest income) in every empty plot
--   swap       : replace a plant with a better seed in one step (old seed comes back)
--   water      : once per planting, a growing plant matures 10% of its grow time sooner
--                (daily limit, Malaysia time)
--   visitor    : a small animal visits the garden every 4-8 min; tapping it gives
--                30 s of garden income (min 3 coins) or one Common seed (daily limit)
--   decorBuy / decorPlace : cosmetic garden decorations bought with coins, shown on
--                six spots in the garden and to visitors
-- All are server actions through game_action (revision, request id, rate limit, atomic).

insert into public.cfg_game (key, value) values
  ('water_daily', '30'), ('water_cut_pct', '10'),
  ('visitor_daily', '40'), ('visitor_min_sec', '240'), ('visitor_max_sec', '480'),
  ('visitor_income_sec', '30'), ('visitor_min_coins', '3'), ('visitor_seed_pct', '30')
on conflict (key) do nothing;

alter table public.player_plots add column if not exists watered boolean default false;
alter table public.player_state add column if not exists water_day date;
alter table public.player_state add column if not exists water_used int not null default 0;
alter table public.player_state add column if not exists visitor_at timestamptz not null default now() + interval '2 minutes';
alter table public.player_state add column if not exists visitor_kind smallint not null default 0;
alter table public.player_state add column if not exists visitor_day date;
alter table public.player_state add column if not exists visitor_used int not null default 0;

-- A new planting is never watered (covers plant, swap and remove).
create or replace function private.plot_planted() returns trigger language plpgsql set search_path = '' as $$
begin
  if new.planted_at is distinct from old.planted_at then new.watered := false; end if;
  return new;
end $$;
drop trigger if exists plot_planted on public.player_plots;
create trigger plot_planted before update on public.player_plots for each row execute function private.plot_planted();

-- ------------------------------------------------------------------ decorations
create table if not exists public.cfg_decor (
  id text primary key,
  name text not null,
  price bigint not null check (price > 0),
  sort int not null
);
alter table public.cfg_decor enable row level security;
drop policy if exists "anyone can read" on public.cfg_decor;
create policy "anyone can read" on public.cfg_decor for select to anon, authenticated using (true);
insert into public.cfg_decor (id, name, price, sort) values
  ('pelita',   'Pelita Buluh',        1500, 1),
  ('pasu',     'Pasu Bunga Raya',     4000, 2),
  ('wau',      'Wau Bulan',          15000, 3),
  ('tanglung', 'Tanglung Merah',     40000, 4),
  ('buaian',   'Buaian Rotan',      120000, 5),
  ('arca',     'Arca Durian Emas',  400000, 6),
  ('pancut',   'Air Pancut Batu',  1500000, 7),
  ('gerbang',  'Gerbang Bunga',    5000000, 8)
on conflict (id) do nothing;

create table if not exists public.player_decor (
  user_id uuid not null references public.player_state(user_id) on delete cascade,
  decor_id text not null references public.cfg_decor(id),
  slot smallint check (slot between 1 and 6),
  bought_at timestamptz not null default now(),
  primary key (user_id, decor_id)
);
create unique index if not exists player_decor_slot on public.player_decor (user_id, slot) where slot is not null;
alter table public.player_decor enable row level security;
drop policy if exists "owner can read" on public.player_decor;
create policy "owner can read" on public.player_decor for select to authenticated using (user_id = (select auth.uid()));
revoke insert, update, delete on public.player_decor from anon, authenticated;
revoke insert, update, delete on public.cfg_decor from anon, authenticated;

create or replace function private.decor_json(p_uid uuid) returns jsonb language sql stable set search_path = '' as $$
  select coalesce(jsonb_agg(jsonb_build_object('id', d.decor_id, 'slot', d.slot) order by c.sort), '[]'::jsonb)
  from public.player_decor d join public.cfg_decor c on c.id = d.decor_id where d.user_id = p_uid
$$;

create or replace function private.my_day() returns date language sql stable set search_path = '' as $$
  select (now() at time zone 'Asia/Kuala_Lumpur')::date
$$;

create or replace function private.garden_json(p_uid uuid) returns jsonb language sql stable set search_path = '' as $$
  select jsonb_build_object(
    'waterUsed', case when s.water_day = private.my_day() then s.water_used else 0 end,
    'waterMax', (private.cfg('water_daily'))::int,
    'waterCut', (private.cfg('water_cut_pct'))::int,
    'visitorAt', private.ms(s.visitor_at),
    'visitorKind', s.visitor_kind,
    'visitorLeft', greatest(0, (private.cfg('visitor_daily'))::int
                     - case when s.visitor_day = private.my_day() then s.visitor_used else 0 end),
    'decor', private.decor_json(p_uid))
  from public.player_state s where s.user_id = p_uid
$$;

-- ------------------------------------------------------------------ the actions
create or replace function private.garden_plus(p_uid uuid, p_type text, a jsonb) returns jsonb
language plpgsql set search_path = '' as $$
declare
  now_ms constant bigint := private.ms(now());
  fail constant text := 'Action unavailable. Refresh your garden.';
  st public.player_state; pl public.player_plots; ab record; c record;
  v_plot smallint; v_key text; v_n int := 0; v_gain bigint := 0; v_cut bigint; v_res jsonb;
  v_used int; v_sum numeric; v_fruit text; v_price bigint; v_slot smallint;
begin
  select * into st from public.player_state where user_id = p_uid;
  if a ? 'plot' then
    if jsonb_typeof(a->'plot') <> 'number' or (a->>'plot') !~ '^[1-9]$' then
      raise exception using errcode = 'P0001', message = fail;
    end if;
    v_plot := (a->>'plot')::smallint;
    select * into pl from public.player_plots where user_id = p_uid and plot = v_plot;
  end if;

  case p_type
  when 'plantAll' then
    select * into ab from private.ability(p_uid);
    for pl in select * from public.player_plots p where p.user_id = p_uid and p.unlocked and p.fruit_id is null order by p.plot loop
      select s.fruit_id || '|' || s.mutation into v_key
        from public.player_seeds s join public.cfg_fruits f on f.id = s.fruit_id
        join public.cfg_rarities r on r.rarity = f.rarity join public.cfg_mutations m on m.mutation = s.mutation
       where s.user_id = p_uid and s.count > 0 and not s.locked
       order by private.rate(s.fruit_id, s.mutation, ab.a_type, ab.a_value) desc, r.sort desc, m.sort desc, f.idx
       limit 1;
      exit when v_key is null;
      perform private.play_core(p_uid, 'plant', jsonb_build_object('plot', pl.plot, 'key', v_key));
      v_n := v_n + 1; v_key := null;
    end loop;
    if v_n = 0 then
      raise exception using errcode = 'P0001', message = 'Tiada petak kosong atau benih yang boleh ditanam.';
    end if;
    return jsonb_build_object('planted', v_n);

  when 'swap' then
    if jsonb_typeof(a->'newKey') <> 'string' or (a->>'newKey') !~ '^[a-z-]+\|[a-z]+$' or a->>'newKey' = a->>'key' then
      raise exception using errcode = 'P0001', message = fail;
    end if;
    v_res := private.play_core(p_uid, 'removePlant', jsonb_build_object('plot', a->'plot', 'plantedAt', a->'plantedAt', 'key', a->'key'));
    perform private.play_core(p_uid, 'plant', jsonb_build_object('plot', a->'plot', 'key', a->'newKey'));
    return jsonb_build_object('gain', coalesce((v_res->>'gain')::bigint, 0));

  when 'water' then
    if pl.plot is null or not pl.unlocked or pl.fruit_id is null then
      raise exception using errcode = 'P0001', message = fail;
    end if;
    if coalesce(pl.watered, false) then
      raise exception using errcode = 'P0001', message = 'Pokok ini sudah disiram.';
    end if;
    if (private.plot_status(pl, now_ms)).state <> 'growing' then
      raise exception using errcode = 'P0001', message = 'Pokok ini sudah masak.';
    end if;
    v_used := case when st.water_day = private.my_day() then st.water_used else 0 end;
    if v_used >= (private.cfg('water_daily'))::int then
      raise exception using errcode = 'P0001', message = 'Had siram hari ini sudah habis. Cuba esok.';
    end if;
    v_cut := round(coalesce(pl.grow_ms, private.grow_ms(pl.fruit_id, null, 0)) * (private.cfg('water_cut_pct'))::numeric / 100);
    update public.player_plots set watered = true,
      mature_at = private.ts(greatest(now_ms, private.ms(mature_at) - v_cut))
     where user_id = p_uid and plot = v_plot;
    update public.player_state set water_day = private.my_day(), water_used = v_used + 1 where user_id = p_uid;
    return jsonb_build_object('watered', v_plot, 'cutMs', v_cut);

  when 'visitor' then
    if now() < st.visitor_at then
      raise exception using errcode = 'P0001', message = 'Belum ada pelawat di kebun.';
    end if;
    v_used := case when st.visitor_day = private.my_day() then st.visitor_used else 0 end;
    if v_used >= (private.cfg('visitor_daily'))::int then
      raise exception using errcode = 'P0001', message = 'Pelawat sudah habis untuk hari ini.';
    end if;
    if private.rand() * 100 < (private.cfg('visitor_seed_pct'))::numeric then
      select f.id into v_fruit from public.cfg_fruits f where f.rarity = 'common' and f.source = 'roll'
       order by f.idx offset floor(private.rand() * (select count(*) from public.cfg_fruits x where x.rarity = 'common' and x.source = 'roll'))::int limit 1;
      if exists (select 1 from public.player_seeds s where s.user_id = p_uid and s.fruit_id = v_fruit and s.mutation = 'normal'
                   and s.count >= (private.cfg('seed_max_stack'))::int) then
        v_fruit := null;
      end if;
    end if;
    if v_fruit is not null then
      insert into public.player_seeds as s (user_id, fruit_id, mutation, count, last_at)
      values (p_uid, v_fruit, 'normal', 1, now())
      on conflict (user_id, fruit_id, mutation) do update set count = s.count + 1, last_at = now();
    else
      select coalesce(sum(p.rate), 0) into v_sum from public.player_plots p
       where p.user_id = p_uid and p.fruit_id is not null and (private.plot_status(p, now_ms)).state = 'mature';
      v_gain := greatest((private.cfg('visitor_min_coins'))::bigint,
                         floor(v_sum * (private.cfg('visitor_income_sec'))::numeric / 10)::bigint);
      perform private.add_coins(p_uid, v_gain, 'visitor', jsonb_build_object('kind', st.visitor_kind));
    end if;
    update public.player_state set visitor_day = private.my_day(), visitor_used = v_used + 1,
      visitor_kind = floor(private.rand() * 3)::smallint,
      visitor_at = now() + make_interval(secs => (private.cfg('visitor_min_sec'))::int
        + floor(private.rand() * ((private.cfg('visitor_max_sec'))::int - (private.cfg('visitor_min_sec'))::int)))
     where user_id = p_uid;
    return jsonb_build_object('visitor', jsonb_build_object('kind', st.visitor_kind, 'coins', v_gain, 'seed', v_fruit));

  when 'decorBuy' then
    select * into c from public.cfg_decor d where d.id = a->>'id';
    if jsonb_typeof(a->'id') <> 'string' or c.id is null then
      raise exception using errcode = 'P0001', message = fail;
    end if;
    if exists (select 1 from public.player_decor d where d.user_id = p_uid and d.decor_id = c.id) then
      raise exception using errcode = 'P0001', message = 'Anda sudah memiliki hiasan ini.';
    end if;
    if st.coins < c.price then
      raise exception using errcode = 'P0001', message = 'Not enough coins';
    end if;
    perform private.add_coins(p_uid, -c.price, 'decor', jsonb_build_object('id', c.id));
    select min(x) into v_slot from generate_series(1, 6) x
     where not exists (select 1 from public.player_decor d where d.user_id = p_uid and d.slot = x);
    insert into public.player_decor (user_id, decor_id, slot) values (p_uid, c.id, v_slot);
    return jsonb_build_object('bought', c.id, 'slot', v_slot);

  when 'decorPlace' then
    if jsonb_typeof(a->'id') <> 'string' or jsonb_typeof(a->'slot') <> 'number' or (a->>'slot') !~ '^[0-6]$'
       or not exists (select 1 from public.player_decor d where d.user_id = p_uid and d.decor_id = a->>'id') then
      raise exception using errcode = 'P0001', message = fail;
    end if;
    v_slot := nullif((a->>'slot')::smallint, 0);
    if v_slot is not null then
      update public.player_decor set slot = null where user_id = p_uid and slot = v_slot and decor_id <> a->>'id';
    end if;
    update public.player_decor set slot = v_slot where user_id = p_uid and decor_id = a->>'id';
    return '{}'::jsonb;

  else
    raise exception using errcode = 'P0001', message = fail;
  end case;
end $$;
revoke all on function private.garden_plus(uuid, text, jsonb) from public;

-- ------------------------------------------------------------------ wiring (patched in place)
do $$
declare d text; n text;
begin
  -- private.play: route the new actions
  d := pg_get_functiondef('private.play(uuid,text,jsonb)'::regprocedure);
  if position('garden_plus' in d) = 0 then
    n := regexp_replace(d, E'(\nbegin[ \t]*\n)',
      E'\\1  if p_type in (''plantAll'', ''swap'', ''water'', ''visitor'', ''decorBuy'', ''decorPlace'') then return private.garden_plus(p_uid, p_type, a); end if;\n');
    if n = d then raise exception 'private.play patch did not apply'; end if;
    execute n;
  end if;

  -- game_action: allow them
  d := pg_get_functiondef('public.game_action(text,bigint,jsonb,uuid)'::regprocedure);
  if position('''plantAll''' in d) = 0 then
    n := replace(d, '''sellMany'', ''unlock'',', '''sellMany'', ''plantAll'', ''swap'', ''water'', ''visitor'', ''decorBuy'', ''decorPlace'', ''unlock'',');
    if n = d then raise exception 'game_action patch did not apply'; end if;
    execute n;
  end if;

  -- state: garden extras and the watered flag
  d := pg_get_functiondef('private.state_json(uuid)'::regprocedure);
  if position('garden_json' in d) = 0 then
    n := replace(d, '''fastRoll'',', '''garden'', private.garden_json(p_uid), ''fastRoll'',');
    n := replace(n, '''capMs'', pl.cap_ms,', '''capMs'', pl.cap_ms, ''watered'', coalesce(pl.watered, false),');
    if n = d or position('watered' in n) = 0 then raise exception 'state_json patch did not apply'; end if;
    execute n;
  end if;

  -- garden visit: visitors see the decorations
  d := pg_get_functiondef('public.garden_visit(bigint)'::regprocedure);
  if position('decor_json' in d) = 0 then
    n := replace(d, '''plots'', (select jsonb_agg(', '''decor'', private.decor_json(t), ''plots'', (select jsonb_agg(');
    if n = d then raise exception 'garden_visit patch did not apply'; end if;
    execute n;
  end if;

  -- backups include the decorations
  d := pg_get_functiondef('private.player_snapshot(uuid)'::regprocedure);
  if position('player_decor' in d) = 0 then
    n := replace(d, '''login_streak'', (select to_jsonb(x)',
      '''decor'', (select coalesce(jsonb_agg(to_jsonb(x)), ''[]'') from public.player_decor x where x.user_id = p_uid),
    ''login_streak'', (select to_jsonb(x)');
    if n = d then raise exception 'player_snapshot patch did not apply'; end if;
    execute n;
  end if;
  d := pg_get_functiondef('private.restore_player(uuid,bigint,uuid)'::regprocedure);
  if position('player_decor' in d) = 0 then
    n := replace(d, 'delete from private.login_streak where uid = p_uid;',
      'delete from public.player_decor where user_id = p_uid;
  if jsonb_typeof(d->''decor'') = ''array'' then
    insert into public.player_decor select * from jsonb_populate_recordset(null::public.player_decor, d->''decor'');
  end if;
  delete from private.login_streak where uid = p_uid;');
    if n = d then raise exception 'restore_player patch did not apply'; end if;
    execute n;
  end if;
end $$;
