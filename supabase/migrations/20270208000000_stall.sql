-- ============================================================================
-- FRUIT MY · Resipi dan Gerai (owner approved 2026-12-25)
--
-- * 6 customers a day (Malaysia time), each with one order. An order takes Normal seeds of
--   Common to Epic fruits and pays 80 / 80 / 120 / 170 / 200 / 350 = 1,000 coins a day.
--   A dish lifted at the right moment earns a 10 % tip (1,100 at most).
-- * Locked seeds, mutated seeds and Legendary or rarer fruits are never used.
-- * An order only asks for fruits the player has had. If no recipe of its class fits, the
--   order comes from the next cheaper class and pays that class's price.
-- * One order a day can be swapped for another of the same class.
-- * 20 recipes: 14 from the start, 6 more with the stall level (customers served). The level
--   never changes the pay.
-- * CLOSED until the artwork is ready: only the owner sees it (cfg 'stall'.open = false).
--   To open it for everybody: select private.stall_open();
-- ============================================================================
insert into public.cfg_game (key, value, note) values ('stall',
  '{"open":false,"slots":["A","A","B","C","D","E"],"pay":{"A":80,"B":120,"C":170,"D":200,"E":350},"tip":10,"window":12,"period":1600,"levels":[0,10,25,50,90,150,250]}',
  'Gerai: open to players, order classes of a day, pay per class, tip in %, half width of the good zone (0-100), marker sweep in ms, customers served for each level.')
on conflict (key) do nothing;

create table if not exists private.stall_recipe (
  id   text primary key,
  idx  int not null unique,
  kind text not null check (kind in ('A', 'B', 'C', 'D', 'E')),
  lvl  int not null default 1,
  need jsonb not null            -- {"fruit id": seeds}
);
insert into private.stall_recipe (id, idx, kind, lvl, need) values
  ('jus-pisang',         0, 'A', 1, '{"pisang":5}'),
  ('jus-tembikai',       1, 'A', 1, '{"tembikai":5}'),
  ('jus-oren',           2, 'A', 1, '{"oren":5}'),
  ('air-kelapa',         3, 'A', 1, '{"kelapa":5}'),
  ('jus-epal',           4, 'A', 2, '{"epal":5}'),
  ('jus-jambu-batu',     5, 'A', 3, '{"jambu-batu":5}'),
  ('rojak-buah',         6, 'B', 1, '{"nanas":3,"mangga":3,"jambu-batu":3}'),
  ('salad-buah',         7, 'B', 1, '{"epal":3,"anggur":3,"oren":3}'),
  ('abc-buah',           8, 'B', 4, '{"tembikai":3,"betik":3,"kelapa":3}'),
  ('jem-nangka',         9, 'C', 1, '{"nangka":3}'),
  ('laici-kang',        10, 'C', 1, '{"laici":3}'),
  ('asam-kedondong',    11, 'C', 1, '{"kedondong":3}'),
  ('sirap-rambutan',    12, 'C', 5, '{"rambutan":3}'),
  ('jus-durian-belanda',13, 'D', 1, '{"durian-belanda":2}'),
  ('sambal-binjai',     14, 'D', 1, '{"binjai":2}'),
  ('jeruk-cermai',      15, 'D', 6, '{"cermai":2}'),
  ('aiskrim-cempedak',  16, 'E', 1, '{"cempedak":1}'),
  ('dabai-masin',       17, 'E', 1, '{"dabai":1}'),
  ('jeruk-bambangan',   18, 'E', 1, '{"bambangan":1}'),
  ('cekodok-tarap',     19, 'E', 7, '{"tarap":1}')
on conflict (id) do nothing;

create table if not exists private.stall_player (
  uid          uuid primary key references public.player_state(user_id) on delete cascade,
  day          date,
  orders       jsonb not null default '[]',   -- [{recipe, kind, pay, zone, done, tip}]
  swapped      boolean not null default false,
  served       bigint not null default 0,
  made         jsonb not null default '{}',   -- {"recipe id": times}
  last_request uuid,
  last_reply   jsonb
);
revoke all on private.stall_recipe, private.stall_player from public;

create or replace function private.stall_level(p_served bigint) returns int
language sql stable set search_path = '' as $$
  select count(*)::int from jsonb_array_elements_text(private.cfg('stall')->'levels') x where x::bigint <= p_served
$$;

-- A random recipe of one class whose fruits the player has all had; null when there is none.
create or replace function private.stall_pick(u uuid, p_kind text, p_level int, p_skip text[]) returns text
language sql volatile set search_path = '' as $$
  select r.id from private.stall_recipe r
   where r.kind = p_kind and r.lvl <= p_level and r.id <> all (p_skip)
     and not exists (select 1 from jsonb_object_keys(r.need) f
       where not exists (select 1 from public.player_discoveries d where d.user_id = u and d.fruit_id = f)
         and not exists (select 1 from public.player_seeds s where s.user_id = u and s.fruit_id = f))
   order by private.rand() limit 1
$$;

create or replace function private.stall_day(u uuid, p_level int) returns jsonb
language plpgsql volatile set search_path = '' as $$
declare k constant jsonb := private.cfg('stall'); o jsonb := '[]'; used text[] := '{}'; s text; c int; id text; kd text;
begin
  for s in select x from jsonb_array_elements_text(k->'slots') x loop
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
      'zone', 20 + floor(private.rand() * 61)::int, 'done', false, 'tip', 0);
  end loop;
  return o;
end $$;

-- 'load'; 'cook' {request, day, slot, recipe, at}; 'swap' {request, day, slot, recipe};
-- 'renew' {request} (owner only: new orders for testing).
create or replace function public.stall(p_action text, p_args jsonb default '{}'::jsonb) returns jsonb
language plpgsql volatile security definer set search_path = '' as $$
declare
  u uuid := private.require_user(); c private.stall_player; k constant jsonb := private.cfg('stall');
  today constant date := (now() at time zone 'Asia/Kuala_Lumpur')::date;
  boss constant boolean := private.is_admin(u);
  req uuid; result jsonb := '{}'; o jsonb; i int; t int; x numeric; tip int := 0; per int; id text; lv int; f text; n int; missing jsonb;
begin
  if not (coalesce((k->>'open')::boolean, false) or boss) then return jsonb_build_object('closed', true); end if;
  if not private.rate_ok(u, 'stall', 60, interval '1 minute') then
    return jsonb_build_object('error', 'Terlalu banyak permintaan. Perlahan sedikit.');
  end if;
  if p_action is null or p_action not in ('load', 'cook', 'swap', 'renew') then raise exception 'invalid_request'; end if;
  if not private.session_ok(u, p_args->>'session') then
    return jsonb_build_object('error', 'Akaun anda sedang dibuka di peranti atau tab lain.', 'code', 'session_moved');
  end if;
  perform 1 from public.player_state where user_id = u for update;
  insert into private.stall_player (uid) values (u) on conflict do nothing;
  select * into strict c from private.stall_player where uid = u for update;
  if p_action <> 'load' then
    if coalesce(p_args->>'request', '') !~ '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$' then raise exception 'invalid_request'; end if;
    req := (p_args->>'request')::uuid;
    if c.last_request = req then return c.last_reply; end if;  -- a resent request gets the same answer
  end if;
  if c.day is distinct from today or (p_action = 'renew' and boss) then
    c.day := today; c.swapped := false; c.orders := private.stall_day(u, private.stall_level(c.served));
  end if;

  if p_action in ('cook', 'swap') then
    if coalesce(p_args->>'slot', '') !~ '^[0-9]$' then raise exception 'invalid_request'; end if;
    i := (p_args->>'slot')::int; o := c.orders->i;
    if o is null or (o->>'done')::boolean or p_args->>'day' is distinct from c.day::text or p_args->>'recipe' is distinct from o->>'recipe' then
      result := jsonb_build_object('error', 'Pesanan ini sudah berubah.', 'code', 'stale');
    elsif p_action = 'swap' then
      id := case when not c.swapped then private.stall_pick(u, o->>'kind', private.stall_level(c.served),
        array(select e->>'recipe' from jsonb_array_elements(c.orders) e)) end;
      if id is null then
        result := jsonb_build_object('error', case when c.swapped then 'Tukar percuma hari ini sudah digunakan.' else 'Tiada resipi lain untuk pesanan ini.' end);
      else
        c.swapped := true;
        c.orders := jsonb_set(c.orders, array[i::text, 'recipe'], to_jsonb(id));
      end if;
    else
      if coalesce(p_args->>'at', '') !~ '^[0-9]{1,8}$' then raise exception 'invalid_request'; end if;
      select jsonb_agg(e.key) into missing from private.stall_recipe r, jsonb_each_text(r.need) e
       where r.id = o->>'recipe' and not exists (select 1 from public.player_seeds s
         where s.user_id = u and s.fruit_id = e.key and s.mutation = 'normal' and not s.locked and s.count >= e.value::int);
      if missing is not null then
        result := jsonb_build_object('error', 'Benih tidak cukup untuk pesanan ini.', 'code', 'short');
      else
        for f, n in select e.key, e.value::int from private.stall_recipe r, jsonb_each_text(r.need) e where r.id = o->>'recipe' loop
          update public.player_seeds set count = count - n where user_id = u and fruit_id = f and mutation = 'normal';
        end loop;
        -- the marker runs 0 -> 100 -> 0 once per period (same rule as the cave)
        per := (k->>'period')::int; t := (p_args->>'at')::int;
        x := (t % per)::numeric / per; x := case when x < 0.5 then 200 * x else 200 * (1 - x) end;
        if abs(x - (o->>'zone')::numeric) <= (k->>'window')::numeric then tip := round((o->>'pay')::numeric * (k->>'tip')::numeric / 100); end if;
        lv := private.stall_level(c.served);
        c.served := c.served + 1;
        c.made := c.made || jsonb_build_object(o->>'recipe', coalesce((c.made->>(o->>'recipe'))::int, 0) + 1);
        c.orders := jsonb_set(c.orders, array[i::text], o || jsonb_build_object('done', true, 'tip', tip));
        perform private.add_coins(u, (o->>'pay')::bigint + tip, 'stall_order', jsonb_build_object('recipe', o->>'recipe', 'tip', tip), req);
        update public.player_state set revision = revision + 1 where user_id = u;
        result := jsonb_build_object('dish', jsonb_build_object('recipe', o->>'recipe', 'pay', (o->>'pay')::int, 'tip', tip,
          'first', (c.made->>(o->>'recipe'))::int = 1, 'levelUp', private.stall_level(c.served) > lv));
      end if;
    end if;
  end if;

  lv := private.stall_level(c.served);
  result := result || jsonb_build_object('day', c.day::text, 'swap', not c.swapped, 'served', c.served, 'level', lv,
    'next', k->'levels'->lv, 'floor', k->'levels'->(lv - 1), 'window', k->'window', 'period', k->'period', 'owner', boss,
    'coins', (select s.coins from public.player_state s where s.user_id = u),
    'orders', (select jsonb_agg(e.v || jsonb_build_object('need', (
        select jsonb_agg(jsonb_build_object('fruit', w.key, 'n', w.value::int, 'have', coalesce(s.count, 0), 'locked', coalesce(s.locked, false)) order by fr.idx)
          from private.stall_recipe r cross join lateral jsonb_each_text(r.need) w join public.cfg_fruits fr on fr.id = w.key
          left join public.player_seeds s on s.user_id = u and s.fruit_id = w.key and s.mutation = 'normal'
         where r.id = e.v->>'recipe')) order by e.o)
      from jsonb_array_elements(c.orders) with ordinality e(v, o)),
    'book', (select jsonb_agg(jsonb_build_object('id', r.id, 'lvl', r.lvl, 'pay', k->'pay'->r.kind, 'need', r.need,
      'made', coalesce((c.made->>r.id)::int, 0)) order by r.idx) from private.stall_recipe r));
  update private.stall_player p set day = c.day, orders = c.orders, swapped = c.swapped, served = c.served, made = c.made,
    last_request = coalesce(req, c.last_request), last_reply = case when req is null then c.last_reply else result end
   where p.uid = u;
  return result;
end $$;
revoke all on function private.stall_level(bigint), private.stall_pick(uuid, text, int, text[]), private.stall_day(uuid, int), public.stall(text, jsonb) from public;
do $$ begin
  execute 'revoke all on function public.stall(text, jsonb) from anon';
  execute 'grant execute on function public.stall(text, jsonb) to authenticated';
exception when undefined_object then null; end $$;

-- The game asks once at the start whether to show the stall (open to all, or the owner).
create or replace function public.stall_visible() returns boolean
language sql stable security definer set search_path = '' as $$
  select coalesce((private.cfg('stall')->>'open')::boolean, false) or coalesce(private.is_admin(auth.uid()), false)
$$;
revoke all on function public.stall_visible() from public;
do $$ begin
  execute 'revoke all on function public.stall_visible() from anon';
  execute 'grant execute on function public.stall_visible() to authenticated';
exception when undefined_object then null; end $$;

-- Opens the stall for everybody and adds its achievements and titles.
create or replace function private.stall_open() returns void
language sql volatile set search_path = '' as $$
  update public.cfg_game set value = value || '{"open":true}' where key = 'stall';
  update public.cfg_game set value = value || '[{"id":"stall_10","metric":"stall_served","goal":10},{"id":"stall_100","metric":"stall_served","goal":100,"title":true},{"id":"recipes_20","metric":"stall_recipes","goal":20,"title":true}]'::jsonb
   where key = 'achievements' and not value @> '[{"id":"stall_10"}]'::jsonb;
$$;
revoke all on function private.stall_open() from public;

-- Achievements, daily backups and restore know the stall.
do $$
declare d text; n text;
begin
  d := pg_get_functiondef('private.ach_stats(uuid)'::regprocedure);
  if position('stall_served' in d) = 0 then
    n := replace(d, '''likes'', p.likes_total,', '''likes'', p.likes_total, ''stall_served'', coalesce((select sp.served from private.stall_player sp where sp.uid = u), 0), ''stall_recipes'', (select count(*) from private.stall_player sp, jsonb_object_keys(sp.made) m where sp.uid = u),');
    if n = d then raise exception 'ach_stats stall patch did not apply'; end if;
    execute n;
  end if;
  d := pg_get_functiondef('private.player_snapshot(uuid)'::regprocedure);
  if position('stall_player' in d) = 0 then
    n := replace(d, '''login_streak'',', '''stall'', (select jsonb_build_object(''served'', x.served, ''made'', x.made) from private.stall_player x where x.uid = p_uid),
    ''login_streak'',');
    if n = d then raise exception 'player_snapshot stall patch did not apply'; end if;
    execute n;
  end if;
  d := pg_get_functiondef('private.restore_player(uuid,bigint,uuid)'::regprocedure);
  if position('stall_player' in d) = 0 then
    -- today's orders stay as they are, so a restore never gives a second set of paid orders
    n := replace(d, '  delete from private.login_streak where uid = p_uid;', '  if jsonb_typeof(d->''stall'') = ''object'' then
    insert into private.stall_player (uid) values (p_uid) on conflict do nothing;
    update private.stall_player set served = (d->''stall''->>''served'')::bigint, made = d->''stall''->''made'' where uid = p_uid;
  end if;
  delete from private.login_streak where uid = p_uid;');
    if n = d then raise exception 'restore_player stall patch did not apply'; end if;
    execute n;
  end if;
end $$;
