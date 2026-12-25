-- ============================================================================
-- FRUIT MY · Kedai: permanent upgrades and daily items (owner approved 2026-12-25)
--
-- * Everything is bought with game coins. No luck, no Legendary or rarer seeds, no real money.
-- * Upgrades, bought once each and kept for ever (three levels):
--     Gudang   garden income while away 8 h -> 9 / 10 / 12 h        5,000 / 25,000 / 150,000
--     Beliung  Gua Kristal rocks a day  30  -> 33 / 36 / 40         4,000 / 20,000 / 100,000
--     Kaunter  Gerai customers a day    6   -> 7 / 8 / 10           3,000 / 15,000 /  80,000
-- * Four daily items, the same for everybody, changing at midnight Malaysia time: one Epic
--   fruit seed, three Uncommon or Rare seeds (both used in Gerai recipes), Baja, a seed pack.
--   Each has a daily limit. Their prices are above what the seeds earn at the stall.
-- * Baja makes one growing plant ripe 30 minutes sooner.
-- * CLOSED until the owner has tried it (cfg 'shop'.open = false: only the owner sees it).
--   To open it for everybody: select private.shop_open();
-- ============================================================================
insert into public.cfg_game (key, value, note) values ('shop', '{
  "open": false,
  "feed_min": 30,
  "stall_extra": ["E","D","E","E"],
  "upgrades": {
    "gudang":  {"add": [1,2,4],  "price": [5000,25000,150000]},
    "beliung": {"add": [3,6,10], "price": [4000,20000,100000]},
    "kaunter": {"add": [1,2,4],  "price": [3000,15000,80000]}
  },
  "daily": [
    [{"kind":"seed","fruit":"cempedak","n":1,"price":1500,"max":2}, {"kind":"seed","fruit":"dabai","n":1,"price":1500,"max":2},
     {"kind":"seed","fruit":"bambangan","n":1,"price":1500,"max":2}, {"kind":"seed","fruit":"tarap","n":1,"price":1500,"max":2}],
    [{"kind":"seed","fruit":"nangka","n":3,"price":300,"max":2}, {"kind":"seed","fruit":"durian-belanda","n":3,"price":600,"max":2},
     {"kind":"seed","fruit":"laici","n":3,"price":300,"max":2}, {"kind":"seed","fruit":"binjai","n":3,"price":600,"max":2},
     {"kind":"seed","fruit":"kedondong","n":3,"price":300,"max":2}, {"kind":"seed","fruit":"cermai","n":3,"price":600,"max":2},
     {"kind":"seed","fruit":"rambutan","n":3,"price":300,"max":2}],
    [{"kind":"feed","n":1,"price":2000,"max":3}, {"kind":"feed","n":4,"price":7000,"max":1}],
    [{"kind":"pack","rarity":"uncommon","n":10,"price":800,"max":2}, {"kind":"pack","rarity":"rare","n":5,"price":1500,"max":2},
     {"kind":"pack","rarity":"epic","n":2,"price":4000,"max":1}]
  ]}'::jsonb,
  'Kedai: open to players, minutes a Baja saves, classes of the extra Gerai customers, upgrades (what each level adds in total, price of each level), daily items (one list per shelf, one item a day in turn).')
on conflict (key) do nothing;

create table if not exists private.shop_player (
  uid    uuid primary key references public.player_state(user_id) on delete cascade,
  up     jsonb not null default '{}',              -- {"gudang": 1..3}
  feed   int   not null default 0 check (feed >= 0),
  day    date,
  bought jsonb not null default '{}'               -- today: {"shelf": times}
);
alter table private.shop_player enable row level security;
revoke all on private.shop_player from public;

create or replace function private.shop_visible(p_uid uuid) returns boolean
language sql stable set search_path = '' as $$
  select coalesce((private.cfg('shop')->>'open')::boolean, false) or coalesce(private.is_admin(p_uid), false)
$$;
-- What an upgrade adds now: hours, rocks or customers.
create or replace function private.shop_add(p_uid uuid, p_key text) returns int
language sql stable set search_path = '' as $$
  select coalesce((select (private.cfg('shop')->'upgrades'->p_key->'add'->>((s.up->>p_key)::int - 1))::int
                     from private.shop_player s where s.uid = p_uid and s.up ? p_key), 0)
$$;
create or replace function private.shop_items(p_day date) returns jsonb
language sql stable set search_path = '' as $$
  select jsonb_agg(l.v->((p_day - date '2026-01-01') % jsonb_array_length(l.v)) order by l.o)
    from jsonb_array_elements(private.cfg('shop')->'daily') with ordinality l(v, o)
$$;
create or replace function private.shop_json(p_uid uuid) returns jsonb
language sql stable set search_path = '' as $$
  select case when private.shop_visible(p_uid) then jsonb_build_object(
    'open', (private.cfg('shop')->>'open')::boolean,
    'up', coalesce((select s.up from private.shop_player s where s.uid = p_uid), '{}'),
    'upgrades', private.cfg('shop')->'upgrades',
    'feed', coalesce((select s.feed from private.shop_player s where s.uid = p_uid), 0),
    'feedMin', (private.cfg('shop')->>'feed_min')::int,
    'day', private.my_day(),
    'items', private.shop_items(private.my_day()),
    'bought', coalesce((select s.bought from private.shop_player s where s.uid = p_uid and s.day = private.my_day()), '{}')) end
$$;

-- shopUpgrade {key, level}; shopBuy {day, slot, price}; shopFeed {plot, plantedAt}
create or replace function private.shop_act(p_uid uuid, p_type text, a jsonb) returns jsonb
language plpgsql volatile set search_path = '' as $$
declare
  now_ms constant bigint := private.ms(now()); k constant jsonb := private.cfg('shop');
  fail constant text := 'Action unavailable. Refresh your garden.';
  today constant date := private.my_day();
  sp private.shop_player; it jsonb; up jsonb; pl public.player_plots; got jsonb := '[]'; one jsonb;
  v_key text; v_lv int; v_slot int; v_price bigint; v_n int; v_cut bigint; v_f text; v_try int;
begin
  if not private.shop_visible(p_uid) then raise exception using errcode = 'P0001', message = 'Kedai belum dibuka.'; end if;
  insert into private.shop_player (uid) values (p_uid) on conflict do nothing;
  select * into strict sp from private.shop_player where uid = p_uid for update;
  if sp.day is distinct from today then sp.day := today; sp.bought := '{}'; end if;

  if p_type = 'shopUpgrade' then
    v_key := a->>'key'; up := k->'upgrades'->v_key; v_lv := coalesce((sp.up->>v_key)::int, 0) + 1;
    if v_key is null or up is null then raise exception using errcode = 'P0001', message = fail; end if;
    v_price := (up->'price'->>(v_lv - 1))::bigint;
    if v_price is null then raise exception using errcode = 'P0001', message = 'Sudah di tahap tertinggi.'; end if;
    if a->>'level' is distinct from v_lv::text then raise exception using errcode = 'P0001', message = fail; end if;
    if (select coins from public.player_state where user_id = p_uid) < v_price then
      raise exception using errcode = 'P0001', message = 'Coin tidak mencukupi.';
    end if;
    perform private.add_coins(p_uid, -v_price, 'shop_upgrade', jsonb_build_object('key', v_key, 'level', v_lv));
    sp.up := sp.up || jsonb_build_object(v_key, v_lv);
    update private.shop_player set up = sp.up where uid = p_uid;
    if v_key = 'gudang' then
      -- Works at once, but never brings back income already lost: a full plot starts at its next collection.
      update public.player_plots p set cap_ms = private.cap_ms(p_uid)
       where p.user_id = p_uid and p.fruit_id is not null
         and now_ms < greatest(coalesce(private.ms(p.mature_at), 0), coalesce(private.ms(p.collected_at), 0))
                      + coalesce(p.cap_ms, (private.cfg('offline_income_cap_sec'))::bigint * 1000);
    end if;
    return jsonb_build_object('upgraded', v_key, 'level', v_lv, 'paid', v_price);
  end if;

  if p_type = 'shopBuy' then
    if coalesce(a->>'slot', '') !~ '^[0-9]$' then raise exception using errcode = 'P0001', message = fail; end if;
    v_slot := (a->>'slot')::int; it := private.shop_items(today)->v_slot;
    if it is null or a->>'day' is distinct from today::text or a->>'price' is distinct from it->>'price' then
      raise exception using errcode = 'P0001', message = 'Barang Kedai sudah bertukar. Buka Kedai semula.';
    end if;
    v_n := coalesce((sp.bought->>v_slot::text)::int, 0);
    if v_n >= (it->>'max')::int then raise exception using errcode = 'P0001', message = 'Had hari ini sudah habis. Cuba esok.'; end if;
    v_price := (it->>'price')::bigint;
    if (select coins from public.player_state where user_id = p_uid) < v_price then
      raise exception using errcode = 'P0001', message = 'Coin tidak mencukupi.';
    end if;
    perform private.add_coins(p_uid, -v_price, 'shop_item', it - 'max' - 'price');
    sp.bought := sp.bought || jsonb_build_object(v_slot::text, v_n + 1);
    v_n := (it->>'n')::int;
    if it->>'kind' = 'feed' then
      sp.feed := sp.feed + v_n;
    elsif it->>'kind' = 'seed' then
      v_f := it->>'fruit';
      if coalesce((select s.count from public.player_seeds s where s.user_id = p_uid and s.fruit_id = v_f and s.mutation = 'normal'), 0) + v_n
         > (private.cfg('seed_max_stack'))::int then
        raise exception using errcode = 'P0001', message = 'Beg untuk benih ini sudah penuh.';
      end if;
      insert into public.player_seeds as s (user_id, fruit_id, mutation, count, last_at) values (p_uid, v_f, 'normal', v_n, now())
      on conflict (user_id, fruit_id, mutation) do update set count = s.count + v_n, last_at = now();
      insert into public.player_discoveries as d (user_id, fruit_id, mutation) values (p_uid, v_f, 'normal')
      on conflict (user_id, fruit_id, mutation) do nothing;
      got := jsonb_build_array(jsonb_build_object('fruit', v_f, 'mutation', 'normal', 'n', v_n));
    else
      -- random fruits of one rarity; the mutation is drawn with the normal odds of every seed
      for i in 1 .. v_n loop
        one := null; v_try := 0;
        while one is null or one ? 'full' loop
          v_try := v_try + 1;
          if v_try > 20 then raise exception using errcode = 'P0001', message = 'Beg untuk benih ini sudah penuh.'; end if;
          select f.id into strict v_f from public.cfg_fruits f where f.rarity = it->>'rarity' and f.source = 'roll' order by private.rand() limit 1;
          one := private.give_exclusive(p_uid, v_f, null)->'seed';
        end loop;
        got := got || jsonb_build_object('fruit', v_f, 'mutation', one->>'mutation', 'n', 1);
      end loop;
    end if;
    update private.shop_player set day = sp.day, bought = sp.bought, feed = sp.feed where uid = p_uid;
    return jsonb_build_object('shop', jsonb_build_object('kind', it->>'kind', 'n', v_n, 'seeds', got));
  end if;

  -- shopFeed
  if coalesce(a->>'plot', '') !~ '^[1-9]$' then raise exception using errcode = 'P0001', message = fail; end if;
  select * into pl from public.player_plots where user_id = p_uid and plot = (a->>'plot')::smallint;
  if pl.plot is null or not pl.unlocked or pl.fruit_id is null or a->>'plantedAt' is distinct from private.ms(pl.planted_at)::text then
    raise exception using errcode = 'P0001', message = fail;
  end if;
  if sp.feed < 1 then raise exception using errcode = 'P0001', message = 'Baja anda sudah habis.'; end if;
  if (private.plot_status(pl, now_ms)).state <> 'growing' then raise exception using errcode = 'P0001', message = 'Pokok ini sudah masak.'; end if;
  v_cut := least((k->>'feed_min')::bigint * 60000, private.ms(pl.mature_at) - now_ms);
  update public.player_plots set mature_at = private.ts(private.ms(mature_at) - v_cut) where user_id = p_uid and plot = pl.plot;
  update private.shop_player set feed = feed - 1 where uid = p_uid;
  return jsonb_build_object('fed', pl.plot, 'cutMs', v_cut);
end $$;

create or replace function private.shop_open() returns void
language sql volatile set search_path = '' as $$
  update public.cfg_game set value = value || '{"open":true}' where key = 'shop';
$$;
revoke all on function private.shop_visible(uuid), private.shop_add(uuid, text), private.shop_items(date), private.shop_json(uuid),
  private.shop_act(uuid, text, jsonb), private.shop_open() from public;

-- Gudang: hours added to the offline income of a plot (a Growth pet still multiplies the total, as before).
create or replace function private.cap_ms(p_uid uuid) returns bigint
language sql stable set search_path = '' as $$
  select round(((private.cfg('offline_income_cap_sec'))::bigint + private.shop_add(p_uid, 'gudang') * 3600) * 1000
    * (100 + coalesce((select a.a_value from private.ability(p_uid) a where a.a_type = 'growth'), 0)) / 100)::bigint
$$;

-- Kaunter: more orders a day. p_have = today's orders so far; only the missing ones are added.
drop function if exists private.stall_day(uuid, int);
create or replace function private.stall_day(u uuid, p_level int, p_have jsonb default '[]') returns jsonb
language plpgsql volatile set search_path = '' as $$
declare k constant jsonb := private.cfg('stall'); o jsonb := p_have; s text; c int; id text; kd text;
  used text[] := array(select x->>'recipe' from jsonb_array_elements(p_have) x);
  guests constant int[] := array(select n from generate_series(0, 4) n order by private.rand());
begin
  for s in
    select e.x from (select x, 0 as part, o1 as ord from jsonb_array_elements_text(k->'slots') with ordinality b(x, o1)
      union all select x, 1, o2 from jsonb_array_elements_text(private.cfg('shop')->'stall_extra') with ordinality b(x, o2)
        where o2 <= private.shop_add(u, 'kaunter')) e
     order by e.part, e.ord offset jsonb_array_length(p_have)
  loop
    id := null;
    for c in reverse ascii(s)..ascii('A') loop
      kd := chr(c); id := private.stall_pick(u, kd, p_level, used);
      exit when id is not null;
    end loop;
    if id is null then  -- a new player who knows very few fruits
      kd := 'A'; id := coalesce(private.stall_pick(u, 'A', p_level, '{}'), 'jus-pisang');
    end if;
    used := used || id;
    o := o || jsonb_build_object('recipe', id, 'kind', kd, 'pay', (k->'pay'->>kd)::int,
      'guest', guests[jsonb_array_length(o) % 5 + 1], 'done', false, 'tip', 0,
      -- a "hold" zone sits near the top, a "sweep" zone anywhere
      'zones', (select jsonb_agg(case when e.v->>'mode' = 'hold' then 60 + floor(private.rand() * 28)::int else 20 + floor(private.rand() * 61)::int end order by e.n)
                  from jsonb_array_elements(k->'steps') with ordinality e(v, n)));
  end loop;
  return o;
end $$;
revoke all on function private.stall_day(uuid, int, jsonb) from public;

-- ------------------------------------------------------------------ wiring (patched in place)
create or replace function pg_temp.patch(f regprocedure, mark text, was text, now_ text) returns void language plpgsql as $$
declare d text := pg_get_functiondef(f); n text;
begin
  if position(mark in d) > 0 then return; end if;
  n := replace(d, was, now_);
  if n = d then raise exception 'shop patch did not apply to %', f; end if;
  execute n;
end $$;
do $w$ begin
perform pg_temp.patch('private.garden_json(uuid)', 'shop_json', '''event'', private.event_json()', '''event'', private.event_json(), ''shop'', private.shop_json(p_uid)');
perform pg_temp.patch('private.play(uuid,text,jsonb)', 'shop_act', '  if p_type in (''cosmeticBuy'', ''cosmeticEquip'')',
  '  if p_type in (''shopUpgrade'', ''shopBuy'', ''shopFeed'') then return private.shop_act(p_uid, p_type, a); end if;
  if p_type in (''cosmeticBuy'', ''cosmeticEquip'')');
perform pg_temp.patch('public.game_action(text,bigint,jsonb,uuid)', 'shopBuy', '''cosmeticBuy'', ''cosmeticEquip'', ''unlock'',', '''cosmeticBuy'', ''cosmeticEquip'', ''shopUpgrade'', ''shopBuy'', ''shopFeed'', ''unlock'',');
-- Beliung: every place that reads the daily rocks
perform pg_temp.patch('public.cave(text,jsonb)', 'shop_add', '(k->>''daily'')::int', '((k->>''daily'')::int + private.shop_add(u, ''beliung''))');
perform pg_temp.patch('public.stall(text,jsonb)', 'c.served), c.orders)', 'c.orders := private.stall_day(u, private.stall_level(c.served));
  end if;', 'c.orders := ''[]''::jsonb;
  end if;
  c.orders := private.stall_day(u, private.stall_level(c.served), c.orders);');
-- Daily backups keep the upgrades and Baja (never today's purchases).
perform pg_temp.patch('private.player_snapshot(uuid)', 'shop_player', '''login_streak'',', '''shop'', (select jsonb_build_object(''up'', x.up, ''feed'', x.feed) from private.shop_player x where x.uid = p_uid),
    ''login_streak'',');
perform pg_temp.patch('private.restore_player(uuid,bigint,uuid)', 'shop_player', '  delete from private.login_streak where uid = p_uid;', '  insert into private.shop_player (uid) values (p_uid) on conflict do nothing;
  update private.shop_player set up = coalesce(d->''shop''->''up'', ''{}''::jsonb), feed = coalesce((d->''shop''->>''feed'')::int, 0) where uid = p_uid;
  delete from private.login_streak where uid = p_uid;');
end $w$;
