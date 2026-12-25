-- Kedai: closed until opened, upgrades (pay once, effect, no lost income returned), daily items, limits, Baja, backup.
\set ON_ERROR_STOP 1
create or replace function pg_temp.ok(c boolean, m text) returns void language plpgsql as $$ begin if c is not true then raise exception 'FAIL %', m; end if; raise notice 'ok - %', m; end $$;
create or replace function pg_temp.act(t text, a jsonb, q uuid default gen_random_uuid()) returns jsonb language sql volatile as $$
  delete from private.rate_limits where true;
  select public.game_action(t, (select revision from public.player_state where user_id = (current_setting('request.jwt.claims')::jsonb->>'sub')::uuid), a, q) $$;
create or replace function pg_temp.coins(u uuid) returns bigint language sql volatile as $$ select coins from public.player_state where user_id = u $$;
do $$
declare u uuid := gen_random_uuid(); s uuid := gen_random_uuid(); r jsonb; r2 jsonb; b bigint; q uuid; d date; bk bigint; n int; i int; it jsonb; rev bigint; c0 bigint; m0 bigint; bad int; k jsonb := private.cfg('shop'); a jsonb;
begin
  insert into auth.users(id) values (u); perform private.ensure_player(u);
  perform set_config('request.jwt.claims', jsonb_build_object('sub', u, 'role', 'authenticated')::text, true);
  perform public.game_load(); perform public.session_claim(s); a := jsonb_build_object('session', s);
  update public.player_state set coins = 1000000 where user_id = u;
  r := public.game_load();
  perform pg_temp.ok(jsonb_typeof(r->'state'->'garden'->'shop') is distinct from 'object', 'shop: hidden from players until it is opened');
  r := pg_temp.act('shopUpgrade', a || '{"key":"gudang","level":1}');
  perform pg_temp.ok(r->>'error' = 'Kedai belum dibuka.' and pg_temp.coins(u) = 1000000, 'shop: closed shop sells nothing');
  perform private.shop_open();

  -- the pool
  select count(*) into bad from jsonb_array_elements(k->'daily') l, jsonb_array_elements(l) x left join public.cfg_fruits c on c.id = x->>'fruit'
   where (x->>'price')::int < 1 or (x->>'max')::int < 1 or (x->>'n')::int < 1 or x->>'kind' not in ('seed','feed','pack')
      or x->>'kind' = 'seed' and (c.id is null or c.source <> 'roll' or c.rarity not in ('uncommon','rare','epic'))
      or x->>'kind' = 'pack' and x->>'rarity' not in ('uncommon','rare','epic');
  perform pg_temp.ok(bad = 0 and jsonb_array_length(k->'daily') = 4, 'shop: four shelves, never Legendary or rarer');
  select count(*) into bad from generate_series(0, 400) g where exists (select 1 from jsonb_array_elements(private.shop_items(private.my_day() + g)) x where jsonb_typeof(x) <> 'object');
  perform pg_temp.ok(bad = 0 and private.shop_items(private.my_day()) <> private.shop_items(private.my_day() + 1), 'shop: every day has four items and they change daily');

  -- upgrades
  update public.player_plots set fruit_id = 'pisang', mutation = 'normal', planted_at = now() - interval '7 hours', mature_at = now() - interval '7 hours', collected_at = null where user_id = u and plot = 1;
  update public.player_plots set fruit_id = 'pisang', mutation = 'normal', planted_at = now() - interval '20 hours', mature_at = now() - interval '20 hours', collected_at = null where user_id = u and plot = 2;
  b := (select pending from private.plot_status((select p from public.player_plots p where user_id = u and plot = 2), private.ms(now())));
  r := pg_temp.act('shopUpgrade', a || '{"key":"gudang","level":2}');
  perform pg_temp.ok(r ? 'error' and pg_temp.coins(u) = 1000000, 'shop: a level cannot be skipped');
  q := gen_random_uuid(); rev := (select revision from public.player_state where user_id = u);
  r := public.game_action('shopUpgrade', rev, a || '{"key":"gudang","level":1}', q);
  perform pg_temp.ok(not r ? 'error' and pg_temp.coins(u) = 995000 and (r->'state'->'garden'->'shop'->'up'->>'gudang')::int = 1, 'shop: Gudang 1 costs 5,000');
  r2 := public.game_action('shopUpgrade', rev, a || '{"key":"gudang","level":1}', q);
  perform pg_temp.ok((r2->>'duplicate')::boolean and pg_temp.coins(u) = 995000, 'shop: a resent request pays once');
  r2 := pg_temp.act('shopUpgrade', a || '{"key":"gudang","level":1}');
  perform pg_temp.ok(r2 ? 'error' and pg_temp.coins(u) = 995000, 'shop: a second tap on the same level is refused');
  perform pg_temp.ok((select cap_ms from public.player_plots where user_id = u and plot = 1) = 9 * 3600000, 'shop: Gudang works at once on a plot that is still earning');
  perform pg_temp.ok((select pending from private.plot_status((select p from public.player_plots p where user_id = u and plot = 2), private.ms(now()))) = b, 'shop: Gudang never pays income that was already lost');
  perform pg_temp.act('shopUpgrade', a || '{"key":"gudang","level":2}'); r := pg_temp.act('shopUpgrade', a || '{"key":"gudang","level":3}');
  perform pg_temp.ok(pg_temp.coins(u) = 820000 and private.cap_ms(u) = 12 * 3600000, 'shop: Gudang 3 keeps 12 hours');
  r := pg_temp.act('shopUpgrade', a || '{"key":"gudang","level":4}');
  perform pg_temp.ok(r->>'error' = 'Sudah di tahap tertinggi.', 'shop: three levels only');
  perform pg_temp.ok(pg_temp.act('shopUpgrade', a || '{"key":"luck","level":1}') ? 'error' and pg_temp.act('shopUpgrade', a) ? 'error', 'shop: unknown upgrades are refused');
  perform pg_temp.act('collect', a || '{"plot":0}');
  perform pg_temp.ok((select min(cap_ms) from public.player_plots where user_id = u and fruit_id is not null) = 12 * 3600000, 'shop: a full plot uses the new Gudang after collecting');

  -- cave and stall
  perform pg_temp.ok((public.cave('load', a)->>'daily')::int = 30, 'shop: 30 rocks without Beliung');
  update private.cave_player set used = 30, rock = null where uid = u;
  perform pg_temp.act('shopUpgrade', a || '{"key":"beliung","level":1}'); r := public.cave('load', a);
  perform pg_temp.ok((r->>'left')::int = 3 and (r->>'daily')::int = 33 and r->'rock' is not null and r->'rock' <> 'null', 'shop: Beliung adds rocks on the same day');
  if exists (select 1 from public.cfg_game where key = 'stall' and coalesce((value->>'open')::boolean, false) = false) then perform private.stall_open(); end if;
  r := public.stall('load', a);
  perform pg_temp.act('shopUpgrade', a || '{"key":"kaunter","level":1}'); r2 := public.stall('load', a);
  perform pg_temp.ok(jsonb_array_length(r->'orders') = 6 and jsonb_array_length(r2->'orders') = 7
    and (select jsonb_agg(x->'recipe') from jsonb_array_elements(r->'orders') x) = (select jsonb_agg(x.v->'recipe' order by o) from jsonb_array_elements(r2->'orders') with ordinality x(v, o) where o <= 6), 'shop: Kaunter adds a customer today and keeps the other orders');
  perform pg_temp.act('shopUpgrade', a || '{"key":"kaunter","level":2}'); perform pg_temp.act('shopUpgrade', a || '{"key":"kaunter","level":3}');
  perform pg_temp.ok(jsonb_array_length(public.stall('load', a)->'orders') = 10 and jsonb_array_length(public.stall('load', a)->'orders') = 10, 'shop: ten customers at the top level');

  -- daily items: every kind, priced and limited
  d := private.my_day();
  for i in 0 .. 3 loop
    it := private.shop_items(d)->i; delete from public.player_seeds where user_id = u; b := pg_temp.coins(u);
    c0 := (select count(*) from public.coin_transactions where user_id = u and reason = 'shop_item');
    for n in 1 .. (it->>'max')::int + 1 loop
      r := pg_temp.act('shopBuy', a || jsonb_build_object('day', d, 'slot', i, 'price', it->'price'));
    end loop;
    perform pg_temp.ok(r->>'error' = 'Had hari ini sudah habis. Cuba esok.' and pg_temp.coins(u) = b - (it->>'max')::int * (it->>'price')::int
      and (select count(*) from public.coin_transactions where user_id = u and reason = 'shop_item') = c0 + (it->>'max')::int, 'shop: shelf ' || i || ' is paid and limited');
    if it->>'kind' <> 'feed' then
      perform pg_temp.ok((select sum(count) from public.player_seeds where user_id = u) = (it->>'max')::int * (it->>'n')::int
        and not exists (select 1 from public.player_seeds x join public.cfg_fruits f on f.id = x.fruit_id where x.user_id = u and (f.rarity in ('legendary','mythic','secret') or f.source <> 'roll')), 'shop: shelf ' || i || ' gives exactly its seeds');
    end if;
  end loop;
  r := pg_temp.act('shopBuy', a || jsonb_build_object('day', d - 1, 'slot', 0, 'price', it->'price'));
  r2 := pg_temp.act('shopBuy', a || jsonb_build_object('day', d, 'slot', 3, 'price', 1));
  perform pg_temp.ok(r->>'error' like 'Barang Kedai%' and r2->>'error' like 'Barang Kedai%', 'shop: an old day or another price is refused');
  perform pg_temp.ok(pg_temp.act('shopBuy', a || jsonb_build_object('day', d, 'slot', 9, 'price', 1)) ? 'error' and pg_temp.act('shopBuy', a || '{"slot":"x"}') ? 'error', 'shop: a wrong shelf is refused');
  -- a new day clears the limits; full bag and empty purse take nothing
  update private.shop_player set day = d - 1 where uid = u;
  perform pg_temp.ok(public.game_load()->'state'->'garden'->'shop'->'bought' = '{}', 'shop: limits start again the next day');
  it := private.shop_items(d)->0;
  insert into public.player_seeds(user_id, fruit_id, mutation, count) values (u, it->>'fruit', 'normal', 999) on conflict (user_id, fruit_id, mutation) do update set count = 999;
  b := pg_temp.coins(u); r := pg_temp.act('shopBuy', a || jsonb_build_object('day', d, 'slot', 0, 'price', it->'price'));
  perform pg_temp.ok(r->>'error' = 'Beg untuk benih ini sudah penuh.' and pg_temp.coins(u) = b and (select day from private.shop_player where uid = u) = d - 1, 'shop: a full stack takes no coins');
  delete from public.player_seeds where user_id = u; update public.player_state set coins = 10 where user_id = u;
  r := pg_temp.act('shopBuy', a || jsonb_build_object('day', d, 'slot', 0, 'price', it->'price'));
  perform pg_temp.ok(r->>'error' = 'Coin tidak mencukupi.' and pg_temp.coins(u) = 10 and not exists (select 1 from public.player_seeds where user_id = u), 'shop: not enough coins, nothing given');

  -- packs of every rarity
  update public.player_state set coins = 1000000 where user_id = u;
  update public.cfg_game set value = jsonb_set(value, '{daily}', '[[{"kind":"pack","rarity":"epic","n":9,"price":1,"max":9}],[{"kind":"feed","n":2,"price":1,"max":9}]]') where key = 'shop';
  r := pg_temp.act('shopBuy', a || jsonb_build_object('day', d, 'slot', 0, 'price', 1));
  perform pg_temp.ok(jsonb_array_length(r->'shop'->'seeds') = 9 and (select sum(x.count) from public.player_seeds x join public.cfg_fruits f on f.id = x.fruit_id where x.user_id = u and f.rarity = 'epic') = 9, 'shop: an Epic pack holds only Epic seeds');

  -- Baja
  update private.shop_player set feed = 0 where uid = u; perform pg_temp.act('shopBuy', a || jsonb_build_object('day', d, 'slot', 1, 'price', 1));
  perform pg_temp.ok((select feed from private.shop_player where uid = u) = 2, 'shop: Baja is kept');
  update public.player_plots set fruit_id = 'pisang', mutation = 'normal', planted_at = now(), grow_ms = 7200000, mature_at = now() + interval '2 hours', collected_at = null where user_id = u and plot = 3;
  m0 := (select private.ms(mature_at) from public.player_plots where user_id = u and plot = 3);
  r := pg_temp.act('shopFeed', a || jsonb_build_object('plot', 3, 'plantedAt', 1));
  perform pg_temp.ok(r ? 'error' and (select feed from private.shop_player where uid = u) = 2, 'shop: Baja for another planting is refused');
  r := pg_temp.act('shopFeed', a || jsonb_build_object('plot', 3, 'plantedAt', (select private.ms(planted_at) from public.player_plots where user_id = u and plot = 3)));
  perform pg_temp.ok((r->>'cutMs')::int = 1800000 and (select private.ms(mature_at) from public.player_plots where user_id = u and plot = 3) = m0 - 1800000 and (select feed from private.shop_player where uid = u) = 1, 'shop: Baja saves 30 minutes');
  update public.player_plots set mature_at = now() + interval '5 minutes' where user_id = u and plot = 3;
  r := pg_temp.act('shopFeed', a || jsonb_build_object('plot', 3, 'plantedAt', (select private.ms(planted_at) from public.player_plots where user_id = u and plot = 3)));
  perform pg_temp.ok((select mature_at from public.player_plots where user_id = u and plot = 3) >= now() - interval '1 second'
    and coalesce((select pending from private.plot_status((select p from public.player_plots p where user_id = u and plot = 3), private.ms(now()))), 0) = 0, 'shop: Baja never makes a plant ripe in the past');
  update public.player_plots set mature_at = now() + interval '1 hour' where user_id = u and plot = 3;
  r := pg_temp.act('shopFeed', a || jsonb_build_object('plot', 3, 'plantedAt', (select private.ms(planted_at) from public.player_plots where user_id = u and plot = 3)));
  perform pg_temp.ok(r->>'error' = 'Baja anda sudah habis.', 'shop: no Baja left');

  -- backup
  update private.shop_player set feed = 5 where uid = u;
  bk := private.take_backup('manual');
  update private.shop_player set feed = 0, up = '{}' where uid = u; perform private.restore_player(u, bk, u);
  perform pg_temp.ok((select feed = 5 and up = '{"gudang":3,"beliung":1,"kaunter":3}' from private.shop_player where uid = u), 'shop: a restored player keeps upgrades and Baja');
  update public.cfg_game set value = k where key = 'shop';
end $$;
select pg_temp.ok(not has_function_privilege('authenticated', 'private.shop_act(uuid,text,jsonb)', 'execute') and not has_function_privilege('authenticated', 'private.shop_open()', 'execute')
  and not has_table_privilege('authenticated', 'private.shop_player', 'select'), 'shop: players cannot reach the server parts');
