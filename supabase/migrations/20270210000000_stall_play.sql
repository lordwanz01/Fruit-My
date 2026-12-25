-- ============================================================================
-- FRUIT MY · Gerai gameplay with the finished artwork (owner request 2026-12-25)
--
-- * Every dish has three steps: a moving marker, a "hold and let go", and a faster marker.
--   0 / 1 / 2 / 3 good steps = 0 / 1 / 2 / 3 stars = 0 / 3 / 6 / 10 % tip. The price of a
--   dish and the most a day can pay (1,000 + 100 coins) stay as approved.
-- * Each order belongs to one of five customers. Serving gives them 1 heart, plus 1 per star.
--   Hearts only change what they say; they never pay.
-- * The stall stays CLOSED for players (cfg 'stall'.open) until private.stall_open().
-- ============================================================================
update public.cfg_game set value = (value - 'tip' - 'window' - 'period') ||
  '{"tips":[0,3,6,10],"steps":[{"mode":"sweep","period":1700,"window":13},{"mode":"hold","period":1500,"window":10},{"mode":"sweep","period":1300,"window":13}]}'::jsonb,
  note = 'Gerai: open to players, order classes of a day, pay per class, tip in % for 0-3 good steps, the three steps (sweep period or fill time in ms, half width of the good zone), customers served for each level.'
 where key = 'stall';
alter table private.stall_player add column if not exists friends jsonb not null default '{}';  -- {"0".."4": hearts}

create or replace function private.stall_day(u uuid, p_level int) returns jsonb
language plpgsql volatile set search_path = '' as $$
declare k constant jsonb := private.cfg('stall'); o jsonb := '[]'; used text[] := '{}'; s text; c int; id text; kd text;
  guests constant int[] := array(select n from generate_series(0, 4) n order by private.rand());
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
      'guest', guests[jsonb_array_length(o) % 5 + 1], 'done', false, 'tip', 0,
      -- a "hold" zone sits near the top, a "sweep" zone anywhere
      'zones', (select jsonb_agg(case when e.v->>'mode' = 'hold' then 60 + floor(private.rand() * 28)::int else 20 + floor(private.rand() * 61)::int end order by e.n)
                  from jsonb_array_elements(k->'steps') with ordinality e(v, n)));
  end loop;
  return o;
end $$;

-- Orders made before this version have one zone only: they are made again on the next visit.
update private.stall_player set day = null, last_request = null, last_reply = null
 where exists (select 1 from jsonb_array_elements(orders) o where not o ? 'zones');

-- 'load'; 'cook' {request, day, slot, recipe, at: [ms, ms, ms]}; 'swap' {request, day, slot, recipe};
-- 'renew' {request} (owner only: new orders for testing).
create or replace function public.stall(p_action text, p_args jsonb default '{}'::jsonb) returns jsonb
language plpgsql volatile security definer set search_path = '' as $$
declare
  u uuid := private.require_user(); c private.stall_player; k constant jsonb := private.cfg('stall');
  today constant date := (now() at time zone 'Asia/Kuala_Lumpur')::date;
  boss constant boolean := private.is_admin(u);
  req uuid; result jsonb := '{}'; o jsonb; st jsonb; i int; x numeric; tip int := 0; hits int := 0; g text; id text; lv int; f text; n int; missing jsonb;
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
      if jsonb_typeof(p_args->'at') is distinct from 'array' or jsonb_array_length(p_args->'at') <> jsonb_array_length(k->'steps')
         or exists (select 1 from jsonb_array_elements_text(p_args->'at') e where coalesce(e, '') !~ '^[0-9]{1,8}$') then raise exception 'invalid_request'; end if;
      select jsonb_agg(e.key) into missing from private.stall_recipe r, jsonb_each_text(r.need) e
       where r.id = o->>'recipe' and not exists (select 1 from public.player_seeds s
         where s.user_id = u and s.fruit_id = e.key and s.mutation = 'normal' and not s.locked and s.count >= e.value::int);
      if missing is not null then
        result := jsonb_build_object('error', 'Benih tidak cukup untuk pesanan ini.', 'code', 'short');
      else
        for f, n in select e.key, e.value::int from private.stall_recipe r, jsonb_each_text(r.need) e where r.id = o->>'recipe' loop
          update public.player_seeds set count = count - n where user_id = u and fruit_id = f and mutation = 'normal';
        end loop;
        -- 'sweep': the marker runs 0 -> 100 -> 0 once per period. 'hold': it fills 0 -> 100 while pressed.
        for j in 0 .. jsonb_array_length(k->'steps') - 1 loop
          st := k->'steps'->j;
          if st->>'mode' = 'hold' then
            x := least(100, (p_args->'at'->>j)::numeric * 100 / (st->>'period')::int);
          else
            x := ((p_args->'at'->>j)::int % (st->>'period')::int)::numeric / (st->>'period')::int;
            x := case when x < 0.5 then 200 * x else 200 * (1 - x) end;
          end if;
          if abs(x - (o->'zones'->>j)::numeric) <= (st->>'window')::numeric then hits := hits + 1; end if;
        end loop;
        tip := round((o->>'pay')::numeric * (k->'tips'->>hits)::numeric / 100);
        g := o->>'guest';
        lv := private.stall_level(c.served);
        c.served := c.served + 1;
        c.made := c.made || jsonb_build_object(o->>'recipe', coalesce((c.made->>(o->>'recipe'))::int, 0) + 1);
        c.orders := jsonb_set(c.orders, array[i::text], o || jsonb_build_object('done', true, 'tip', tip, 'stars', hits));
        c.friends := c.friends || jsonb_build_object(g, coalesce((c.friends->>g)::int, 0) + 1 + hits);
        perform private.add_coins(u, (o->>'pay')::bigint + tip, 'stall_order', jsonb_build_object('recipe', o->>'recipe', 'tip', tip), req);
        update public.player_state set revision = revision + 1 where user_id = u;
        result := jsonb_build_object('dish', jsonb_build_object('recipe', o->>'recipe', 'pay', (o->>'pay')::int, 'tip', tip,
          'stars', hits, 'hearts', 1 + hits, 'guest', g::int, 'first', (c.made->>(o->>'recipe'))::int = 1, 'levelUp', private.stall_level(c.served) > lv));
      end if;
    end if;
  end if;

  lv := private.stall_level(c.served);
  result := result || jsonb_build_object('day', c.day::text, 'swap', not c.swapped, 'served', c.served, 'level', lv,
    'next', k->'levels'->lv, 'floor', k->'levels'->(lv - 1), 'steps', k->'steps', 'friends', c.friends, 'owner', boss,
    'coins', (select s.coins from public.player_state s where s.user_id = u),
    'orders', (select jsonb_agg(e.v || jsonb_build_object('need', (
        select jsonb_agg(jsonb_build_object('fruit', w.key, 'n', w.value::int, 'have', coalesce(s.count, 0), 'locked', coalesce(s.locked, false)) order by fr.idx)
          from private.stall_recipe r cross join lateral jsonb_each_text(r.need) w join public.cfg_fruits fr on fr.id = w.key
          left join public.player_seeds s on s.user_id = u and s.fruit_id = w.key and s.mutation = 'normal'
         where r.id = e.v->>'recipe')) order by e.o)
      from jsonb_array_elements(c.orders) with ordinality e(v, o)),
    'book', (select jsonb_agg(jsonb_build_object('id', r.id, 'lvl', r.lvl, 'pay', k->'pay'->r.kind, 'need', r.need,
      'made', coalesce((c.made->>r.id)::int, 0)) order by r.idx) from private.stall_recipe r));
  update private.stall_player p set day = c.day, orders = c.orders, swapped = c.swapped, served = c.served, made = c.made, friends = c.friends,
    last_request = coalesce(req, c.last_request), last_reply = case when req is null then c.last_reply else result end
   where p.uid = u;
  return result;
end $$;

-- Backup and restore know the hearts.
do $$
declare d text; n text;
begin
  d := pg_get_functiondef('private.player_snapshot(uuid)'::regprocedure);
  if position('x.friends' in d) = 0 then
    n := replace(d, '''made'', x.made)', '''made'', x.made, ''friends'', x.friends)');
    if n = d then raise exception 'player_snapshot friends patch did not apply'; end if;
    execute n;
  end if;
  d := pg_get_functiondef('private.restore_player(uuid,bigint,uuid)'::regprocedure);
  if position('friends = coalesce' in d) = 0 then
    n := replace(d, 'made = d->''stall''->''made'' where uid', 'made = d->''stall''->''made'', friends = coalesce(d->''stall''->''friends'', ''{}''::jsonb) where uid');
    if n = d then raise exception 'restore_player friends patch did not apply'; end if;
    execute n;
  end if;
end $$;
