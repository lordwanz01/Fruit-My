-- ============================================================================
-- FRUIT MY · Rankings and the 7-day login reward (owner request 2026-12-21)
--
-- Rankings (public.leaderboard): best garden (current income of mature
-- fruit per 10 s), most rolls, rarest collection (points per distinct fruit
-- by rarity), pet collection (distinct pets), richest (coins minus any
-- admin-granted coins) and the Jeti weekly heaviest fish. Test accounts and
-- banned players are left out. Results are cached for 60 seconds so a busy
-- server does not rescan every player on each view.
-- The best of each finished week earns the "Juara Mingguan" Jeti badge (id 8).
--
-- Login reward (public.daily_reward): days 1-7 of cfg 'daily_login_rewards',
-- once per Malaysian calendar day. Missing a day starts again at day 1;
-- after day 7 the cycle restarts. Paid through the coin ledger
-- ('daily_login'), concurrent claims pay once.
-- ============================================================================

create or replace function private.jetty_week_start() returns date
language sql stable set search_path = '' as $$
  select date_trunc('week', now() at time zone 'Asia/Kuala_Lumpur')::date
$$;

create table private.jetty_week (
  uid  uuid references private.jetty_player on delete cascade,
  week date not null,
  best int not null check (best > 0),
  item int not null check (item between 0 and 23),
  primary key (uid, week)
);
create index jetty_week_best on private.jetty_week (week, best desc);
alter table private.jetty_week enable row level security;
revoke all on private.jetty_week from public;
do $$ begin execute 'revoke all on private.jetty_week from anon, authenticated';
exception when undefined_object then null; end $$;
-- Records from before this migration count for the current week.
insert into private.jetty_week (uid, week, best, item)
select distinct on (uid) uid, private.jetty_week_start(), best, item from private.jetty_bag
 where item < 24 and best > 0 order by uid, best desc
on conflict do nothing;

-- Badge 8: best fish of any finished week (ties share it). Cosmetic.
create or replace function private.jetty_badges(p_uid uuid) returns jsonb
language sql stable set search_path = '' as $$
  select coalesce(jsonb_agg(s order by s), '[]'::jsonb) from (
    select v.s from (values (0, 0, 3), (1, 4, 7), (2, 8, 11), (3, 12, 15), (4, 16, 19), (5, 20, 21), (6, 22, 23), (7, 24, 29)) v(s, lo, hi)
     where (select count(*) from private.jetty_bag b where b.uid = p_uid and b.item between v.lo and v.hi) = v.hi - v.lo + 1
    union all
    select 8 where exists (
      select 1 from private.jetty_week w where w.uid = p_uid and w.week < private.jetty_week_start()
         and w.best = (select max(x.best) from private.jetty_week x join public.player_profiles p on p.user_id = x.uid
                        where x.week = w.week and not p.is_test and not private.is_banned(x.uid)))
  ) z
$$;
revoke all on function private.jetty_badges(uuid) from public;

insert into public.cfg_game values
  ('daily_login_rewards', '[50,75,100,150,200,250,500]', 'Coins for login days 1-7 (a missed day restarts at day 1)'),
  ('rank_collection_points', '{"common":1,"uncommon":2,"rare":5,"epic":20,"legendary":100,"mythic":300,"secret":1000}', 'Rarest collection ranking: points per distinct fruit')
on conflict (key) do nothing;

-- ------------------------------------------------------------------ rankings
create table private.leaderboard_cache (
  board   text primary key,
  made_at timestamptz not null,
  rows    jsonb not null   -- top 100: [{uid, value, extra}] in rank order
);
alter table private.leaderboard_cache enable row level security;
revoke all on private.leaderboard_cache from public;
do $$ begin execute 'revoke all on private.leaderboard_cache from anon, authenticated';
exception when undefined_object then null; end $$;

-- Every eligible player's score for one board (value > 0), best first.
create or replace function private.board_scores(p_board text)
returns table (uid uuid, value numeric, extra jsonb)
language sql stable set search_path = '' as $$
  with ok as (
    select p.user_id from public.player_profiles p
     where not p.is_test and not private.is_banned(p.user_id)
  )
  select * from (
    select pl.user_id, sum(pl.rate), null::jsonb from public.player_plots pl join ok on ok.user_id = pl.user_id
     where p_board = 'income' and pl.fruit_id is not null and pl.mature_at <= now() and pl.rate > 0
     group by pl.user_id
    union all
    select s.user_id, s.rolls, null from public.player_state s join ok on ok.user_id = s.user_id
     where p_board = 'rolls' and s.rolls > 0
    union all
    select d.user_id, sum((private.cfg('rank_collection_points') ->> f.rarity)::numeric),
           jsonb_build_object('fruits', count(*))
      from (select distinct user_id, fruit_id from public.player_discoveries) d
      join ok on ok.user_id = d.user_id join public.cfg_fruits f on f.id = d.fruit_id
     where p_board = 'collection' group by d.user_id
    union all
    select x.user_id, count(distinct x.pet_id), jsonb_build_object('shiny', count(*) filter (where x.shiny))
      from public.player_pets x join ok on ok.user_id = x.user_id
     where p_board = 'pets' group by x.user_id
    union all
    select s.user_id, s.coins - coalesce((select sum(t.delta) from public.coin_transactions t
                                           where t.user_id = s.user_id and t.admin_grant and t.delta > 0), 0), null
      from public.player_state s join ok on ok.user_id = s.user_id
     where p_board = 'richest'
    union all
    select w.uid, w.best, jsonb_build_object('item', w.item) from private.jetty_week w join ok on ok.user_id = w.uid
     where p_board = 'jetty' and w.week = private.jetty_week_start()
  ) t(uid, value, extra)
  where t.value > 0
  order by t.value desc, t.uid
$$;
revoke all on function private.board_scores(text) from public;

create or replace function public.leaderboard(p_board text) returns jsonb
language plpgsql volatile security definer set search_path = '' as $$
declare
  u uuid := private.require_user(); c private.leaderboard_cache%rowtype; me jsonb; my numeric;
begin
  if p_board is null or p_board not in ('income', 'rolls', 'collection', 'pets', 'richest', 'jetty') then
    raise exception 'invalid_request';
  end if;
  if not private.rate_ok(u, 'rank', 40, interval '1 minute') then
    return jsonb_build_object('error', 'Terlalu banyak permintaan. Perlahan sedikit.');
  end if;
  select * into c from private.leaderboard_cache where board = p_board;
  if c.board is null or c.made_at < now() - interval '60 seconds' then
    insert into private.leaderboard_cache as k (board, made_at, rows)
    select p_board, now(), coalesce((select jsonb_agg(jsonb_build_object('uid', s.uid, 'value', s.value, 'extra', s.extra))
                                      from (select * from private.board_scores(p_board) limit 100) s), '[]')
    on conflict (board) do update set made_at = excluded.made_at, rows = excluded.rows
    returning * into c;
  end if;
  -- Your own place: from the cached top 100, otherwise your live score without a rank.
  select jsonb_build_object('rank', e.n, 'value', e.r->'value', 'extra', e.r->'extra') into me
    from jsonb_array_elements(c.rows) with ordinality e(r, n) where (e.r->>'uid')::uuid = u;
  if me is null then
    select s.value into my from private.board_scores(p_board) s where s.uid = u;
    me := jsonb_build_object('rank', null, 'value', my);
  end if;
  return jsonb_build_object(
    'board', p_board, 'at', private.ms(c.made_at),
    'weekEnds', case when p_board = 'jetty' then private.ms((private.jetty_week_start() + 7)::timestamp at time zone 'Asia/Kuala_Lumpur') end,
    'me', me,
    'rows', coalesce((select jsonb_agg(jsonb_build_object('rank', e.n, 'publicId', p.public_id, 'username', p.username,
                       'value', e.r->'value', 'extra', e.r->'extra', 'self', p.user_id = u) order by e.n)
                       from jsonb_array_elements(c.rows) with ordinality e(r, n)
                       join public.player_profiles p on p.user_id = (e.r->>'uid')::uuid
                      where e.n <= 50), '[]'));
end $$;
revoke all on function public.leaderboard(text) from public;
do $$ begin
  execute 'revoke all on function public.leaderboard(text) from anon';
  execute 'grant execute on function public.leaderboard(text) to authenticated';
exception when undefined_object then null; end $$;

-- ------------------------------------------------------------ login reward
create table private.login_streak (
  uid      uuid primary key references public.player_state(user_id) on delete cascade,
  last_day date,
  streak   int not null default 0 check (streak >= 0)
);
alter table private.login_streak enable row level security;
revoke all on private.login_streak from public;
do $$ begin execute 'revoke all on private.login_streak from anon, authenticated';
exception when undefined_object then null; end $$;

-- p_claim false: status only. true: claim today's reward (once per day).
create or replace function public.daily_reward(p_claim boolean, p_request uuid default null) returns jsonb
language plpgsql volatile security definer set search_path = '' as $$
declare
  u uuid := private.require_user(); r private.login_streak%rowtype;
  today date := (now() at time zone 'Asia/Kuala_Lumpur')::date;
  rewards jsonb := private.cfg('daily_login_rewards'); days int := jsonb_array_length(private.cfg('daily_login_rewards'));
  day int; amount int; claimed boolean; gained int := 0;
begin
  if not private.rate_ok(u, 'daily', 20, interval '1 minute') then
    return jsonb_build_object('error', 'Terlalu banyak permintaan. Perlahan sedikit.');
  end if;
  perform private.ensure_player(u);
  insert into private.login_streak (uid) values (u) on conflict do nothing;
  select * into r from private.login_streak where uid = u for update;
  claimed := coalesce(r.last_day = today, false);
  -- The day shown/claimable today: continues yesterday's streak, otherwise day 1.
  day := case when claimed then ((r.streak - 1) % days) + 1
              when r.last_day = today - 1 then (r.streak % days) + 1 else 1 end;
  if p_claim and not claimed then
    amount := (rewards ->> (day - 1))::int;
    perform private.add_coins(u, amount, 'daily_login', jsonb_build_object('day', day, 'date', today), p_request);
    update public.player_state set revision = revision + 1 where user_id = u;
    update private.login_streak set last_day = today,
      streak = case when r.last_day = today - 1 then r.streak + 1 else 1 end where uid = u;
    claimed := true; gained := amount;
  end if;
  return jsonb_build_object('rewards', rewards, 'day', day, 'claimed', claimed, 'gained', gained,
    'coins', (select coins from public.player_state where user_id = u));
end $$;
revoke all on function public.daily_reward(boolean, uuid) from public;
do $$ begin
  execute 'revoke all on function public.daily_reward(boolean, uuid) from anon';
  execute 'grant execute on function public.daily_reward(boolean, uuid) to authenticated';
exception when undefined_object then null; end $$;

-- ------------------------------------------- Jeti: record the weekly best
create or replace function public.jetty(p_action text, p_args jsonb) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  u uuid := private.require_user(); j private.jetty_player%rowtype;
  req uuid; result jsonb := '{}'; rows_json jsonb;
  n int; idx int; lvl int; wait_ms int; w int; price int; gain bigint; i int;
  pos numeric := 50; good int := 0; trace text := p_args->>'trace';
  tier_names constant text[] := array['common','uncommon','rare','epic','legendary','mythic','secret'];
  today date := (now() at time zone 'Asia/Kuala_Lumpur')::date;
  m jsonb; slot int; progress int; reward int; bonus int := 0; target uuid;
begin
  if not private.rate_ok(u, 'jetty', 120, interval '1 minute') then
    return jsonb_build_object('error', 'Terlalu banyak permintaan. Perlahan sedikit.');
  end if;
  if p_action = 'ready' then
    return jsonb_build_object('ok', true, 'after',
      (select coalesce(max(id), 0) from public.rare_finds where kind = 'jetty'));
  elsif p_action = 'news' then
    select jsonb_agg(x order by x.seq) into rows_json from (
      select r.id as seq, p.username as name, r.jetty_item as id from public.rare_finds r
        join public.player_profiles p on p.user_id = r.user_id
       where r.kind = 'jetty' and r.id > coalesce((p_args->>'after')::bigint, 0)
         and r.found_at > now() - interval '5 minutes'
         and not p.is_test and not private.is_banned(r.user_id) and not private.blocked_between(u, r.user_id)
       order by r.id limit 10
    ) x;
    return jsonb_build_object('news', coalesce(rows_json, '[]'));
  elsif p_action = 'rank' then
    select jsonb_agg(x order by x.weight desc, x.name) into rows_json from (
      select p.username as name, b.item as id, b.best as weight from (
        select distinct on (uid) uid, item, best from private.jetty_bag where item < 24 and best > 0
         order by uid, best desc, item
      ) b join public.player_profiles p on p.user_id = b.uid
      where not p.is_test and not private.is_banned(b.uid) and not private.blocked_between(u, b.uid)
      order by weight desc, name limit 20
    ) x;
    return jsonb_build_object('rank', coalesce(rows_json, '[]'));
  elsif p_action = 'badges' then
    -- Collection badges of any player (public, cosmetic), or your own.
    if p_args ? 'publicId' then
      if coalesce(p_args->>'publicId', '') !~ '^[0-9]{1,12}$' then raise exception 'invalid_request'; end if;
      select user_id into target from public.player_profiles where public_id = (p_args->>'publicId')::bigint;
    else target := u; end if;
    return jsonb_build_object('badges', case when target is null then '[]'::jsonb else private.jetty_badges(target) end);
  end if;

  if p_action is null or p_action not in ('load', 'cast', 'finish', 'sell', 'claim')
     or coalesce(p_args->>'request', '') !~ '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$' then
    raise exception 'invalid_request';
  end if;
  req := (p_args->>'request')::uuid;
  insert into private.jetty_player (uid) values (u) on conflict do nothing;
  select * into j from private.jetty_player where uid = u for update;
  if j.last_request = req then return j.last_reply; end if;
  -- Daily missions and the combo bonus cap restart at midnight, Malaysia time.
  if j.day is distinct from today then
    update private.jetty_player set day = today, caught_today = 0, rare_today = 0, best_combo_today = 0,
      claimed = 0, combo_bonus_today = 0 where uid = u returning * into j;
  end if;

  if p_action = 'cast' then
    if j.hook_at > clock_timestamp() - interval '5 seconds' then
      return jsonb_build_object('error', 'Tunggu sebentar sebelum baling lagi.');
    end if;
    -- tiers 50 / 27 / 15 / 6 / 1.5 / 0.3 / 0.05 %; exclusive fruit 0.10 %, pet 0.05 %
    n := floor(private.rand() * 10000);
    lvl := case when n < 5000 then 0 when n < 7700 then 1 when n < 9200 then 2 when n < 9800 then 3
      when n < 9950 then 4 when n < 9980 then 5 when n < 9985 then 6
      else 4 + (array[0,0,0,0,0,0,0,1,1,2])[1 + floor(private.rand() * 10)::int] end;
    idx := case when n >= 9985 then 24 + (lvl - 4) * 2 + (n >= 9995)::int
      when lvl < 5 then lvl * 4 + floor(private.rand() * 4)::int else 20 + (lvl - 5) * 2 + floor(private.rand() * 2)::int end;
    wait_ms := 1200 + floor(private.rand() * 1300)::int;
    -- A cast left unfinished (no strike, fish lost, page closed) breaks the combo.
    update private.jetty_player set token = gen_random_uuid(), prize = idx, difficulty = lvl,
      combo = case when j.token is null then combo else 0 end,
      hook_at = clock_timestamp() + wait_ms * interval '1 millisecond' where uid = u returning * into j;
    result := jsonb_build_object('token', j.token, 'wait', wait_ms, 'level', lvl);

  elsif p_action = 'finish' then
    if j.token is null or coalesce(p_args->>'token', '') !~ '^[0-9a-f-]{36}$'
       or j.token is distinct from (p_args->>'token')::uuid
       or trace is null or trace !~ '^[01]{26,50}$'
       or clock_timestamp() < j.hook_at + (length(trace) * 100 - 50) * interval '1 millisecond'
       or clock_timestamp() > j.hook_at + interval '35 seconds' then
      return jsonb_build_object('error', 'Balingan tamat. Cuba lagi.');
    end if;
    update private.jetty_player set token = null where uid = u;
    idx := j.prize; lvl := j.difficulty;
    -- replay the tension bar exactly like the client (play/v1/jeti/catalog.js)
    for i in 1..length(trace) loop
      pos := greatest(0, least(100, pos + (case when substr(trace, i, 1) = '1' then 1 else -1 end) * (3 + 0.5 * lvl)));
      if abs(pos - 50 - round((4 + 2 * lvl) * sin(i * (0.09 + 0.018 * lvl)))) <= 16 - 1.5 * lvl then good := good + 1; end if;
    end loop;
    if good >= 26 + round(1.5 * lvl) then
      w := case when idx >= 24 then 0 else 1 + floor(private.rand() * (array[60,300,170,30,10,180,95,250,620,980,2000,2400,1750,3300,650,4200,850,2500,1400,2000,8000,3100,2200,9500])[idx + 1])::int end;
      price := case when idx >= 24 then 0 else (array[1,2,4,8,24,60,150])[lvl + 1] end;
      insert into private.jetty_bag as b (uid, item, qty, best, worth) values (u, idx, 1, w, price)
        on conflict (uid, item) do update set qty = b.qty + 1, best = greatest(b.best, w), worth = b.worth + price;
      update private.jetty_player set version = version + 1, combo = combo + 1,
        caught_today = caught_today + 1, rare_today = rare_today + (lvl >= 2)::int,
        best_combo_today = greatest(best_combo_today, combo + 1)
       where uid = u returning * into j;
      -- Combo milestones pay a small bonus straight into the coin balance, capped per day.
      bonus := coalesce((private.cfg('jetty_combo_bonus') ->> j.combo::text)::int, 0);
      bonus := least(bonus, greatest(0, coalesce((private.cfg('jetty_combo_daily_cap') #>> '{}')::int, 0) - j.combo_bonus_today));
      if bonus > 0 then
        perform private.add_coins(u, bonus, 'jetty_combo', jsonb_build_object('combo', j.combo), req);
        update public.player_state set revision = revision + 1 where user_id = u;
        update private.jetty_player set combo_bonus_today = combo_bonus_today + bonus where uid = u;
      end if;
      -- Weekly heaviest fish (Monday 00:00 Malaysia time) for the Jeti ranking.
      if idx < 24 then
        insert into private.jetty_week as k (uid, week, best, item) values (u, private.jetty_week_start(), w, idx)
          on conflict (uid, week) do update set best = greatest(k.best, excluded.best),
            item = case when excluded.best > k.best then excluded.item else k.item end;
      end if;
      if lvl >= 4 then  -- Legendary, Mythic, Secret: global announcement
        insert into public.rare_finds (user_id, kind, jetty_item, rarity) values (u, 'jetty', idx, tier_names[lvl + 1]);
      end if;
      result := jsonb_build_object('catch', jsonb_build_object('id', idx, 'weight', w), 'bonus', bonus);
    else
      update private.jetty_player set combo = 0 where uid = u;
    end if;

  elsif p_action = 'sell' then
    if j.version is distinct from (p_args->>'version')::bigint then
      return jsonb_build_object('error', 'Beg berubah. Buka semula Jeti.');
    end if;
    select coalesce(sum(worth), 0) into gain from private.jetty_bag where uid = u and item < 24;
    if gain > 0 then
      perform private.add_coins(u, gain, 'jetty_sale', jsonb_build_object('version', j.version), req);
      update public.player_state set revision = revision + 1 where user_id = u;
      update private.jetty_bag set qty = 0, worth = 0 where uid = u and item < 24;
      update private.jetty_player set version = version + 1 where uid = u;
    end if;
    result := jsonb_build_object('gain', gain);

  elsif p_action = 'claim' then
    select e.v, e.n - 1 into m, slot from jsonb_array_elements(private.cfg('jetty_missions')) with ordinality e(v, n)
     where e.v->>'id' = p_args->>'mission';
    if m is null then return jsonb_build_object('error', 'Misi tidak wujud.'); end if;
    if (j.claimed >> slot) & 1 = 1 then return jsonb_build_object('error', 'Ganjaran misi ini sudah dituntut hari ini.'); end if;
    progress := case m->>'id' when 'catch' then j.caught_today when 'rare' then j.rare_today
      when 'combo' then j.best_combo_today else 0 end;
    if progress < (m->>'goal')::int then return jsonb_build_object('error', 'Misi belum selesai.'); end if;
    reward := (m->>'reward')::int;
    perform private.add_coins(u, reward, 'jetty_mission', jsonb_build_object('mission', m->>'id', 'day', today), req);
    update public.player_state set revision = revision + 1 where user_id = u;
    update private.jetty_player set claimed = claimed | (1 << slot) where uid = u;
    result := jsonb_build_object('reward', reward);
  end if;

  if p_action <> 'cast' then
    select result || jsonb_build_object('coins', s.coins, 'version', f.version, 'combo', f.combo,
      'daily', jsonb_build_object('catch', f.caught_today, 'rare', f.rare_today, 'combo', f.best_combo_today,
        'claimed', f.claimed, 'missions', private.cfg('jetty_missions'), 'comboBonus', private.cfg('jetty_combo_bonus')),
      'badges', private.jetty_badges(u),
      'value', (select coalesce(sum(worth), 0) from private.jetty_bag where uid = u),
      'bag', (select coalesce(jsonb_object_agg(item, jsonb_build_object('qty', qty, 'best', best)), '{}') from private.jetty_bag where uid = u))
    into result from private.jetty_player f join public.player_state s on s.user_id = f.uid where f.uid = u;
  end if;
  if p_action <> 'load' then
    update private.jetty_player set last_request = req, last_reply = result where uid = u;
  end if;
  return result;
end $$;

revoke all on function public.jetty(text, jsonb) from public;
do $$ begin
  execute 'revoke all on function public.jetty(text, jsonb) from anon';
  execute 'grant execute on function public.jetty(text, jsonb) to authenticated';
exception when undefined_object then null; end $$;
