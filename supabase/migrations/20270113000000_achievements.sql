-- ============================================================================
-- FRUIT MY · Achievements and titles (owner request 2026-12-21)
--
-- Achievements are worked out by the server from verified data only (rolls,
-- plantings, collections, income, plots, discoveries, hatches, pets, Jeti
-- catches, friends, likes, login streak). Nothing the client sends counts.
-- Unlocking is recorded once with its time; it never pays coins or items.
-- Some achievements unlock a title; a player may show one title. Others see the
-- title in chat, rankings and on the player card. Titles are stored as an
-- achievement id, so no free text is ever shown.
-- The list lives in cfg_game 'achievements' (id, metric, goal, title).
-- ============================================================================
insert into public.cfg_game values
  ('achievements', '[{"id":"roll_100","metric":"rolls","goal":100},{"id":"roll_1k","metric":"rolls","goal":1000},{"id":"roll_10k","metric":"rolls","goal":10000,"title":true},{"id":"plant_50","metric":"plants","goal":50},{"id":"collect_500","metric":"collects","goal":500},{"id":"income_10k","metric":"income","goal":10000},{"id":"income_1m","metric":"income","goal":1000000,"title":true},{"id":"plots_9","metric":"plots","goal":9,"title":true},{"id":"level_10","metric":"level","goal":10},{"id":"fruits_24","metric":"fruits","goal":24},{"id":"fruits_48","metric":"fruits","goal":48,"title":true},{"id":"fruit_legendary","metric":"top_fruit","goal":4},{"id":"fruit_mythic","metric":"top_fruit","goal":5},{"id":"fruit_secret","metric":"top_fruit","goal":6,"title":true},{"id":"mutations_7","metric":"mutations","goal":7},{"id":"mutation_void","metric":"void","goal":1,"title":true},{"id":"hatch_10","metric":"hatches","goal":10},{"id":"hatch_100","metric":"hatches","goal":100,"title":true},{"id":"pets_14","metric":"pet_kinds","goal":14,"title":true},{"id":"pet_legendary","metric":"top_pet","goal":4},{"id":"pet_secret","metric":"top_pet","goal":6,"title":true},{"id":"pet_shiny","metric":"shiny","goal":1,"title":true},{"id":"fish_10","metric":"fish_kinds","goal":10},{"id":"fish_24","metric":"fish_kinds","goal":24,"title":true},{"id":"fish_rare","metric":"fish_rare","goal":1},{"id":"fish_prize","metric":"fish_prize","goal":1,"title":true},{"id":"friends_5","metric":"friends","goal":5},{"id":"likes_50","metric":"likes","goal":50,"title":true},{"id":"streak_7","metric":"streak","goal":7,"title":true}]', 'Achievements: metric from private.ach_stats reaching goal. title = unlocks a title.')
on conflict (key) do update set value = excluded.value, note = excluded.note;

create table if not exists public.player_achievements (
  user_id     uuid not null references public.player_state(user_id) on delete cascade,
  id          text not null,
  unlocked_at timestamptz not null default now(),
  primary key (user_id, id)
);
alter table public.player_achievements enable row level security;
revoke all on public.player_achievements from public;
do $$ begin
  execute 'revoke all on public.player_achievements from anon, authenticated';
exception when undefined_object then null; end $$;

alter table public.player_profiles add column if not exists title text;

-- Verified numbers per player for the achievement goals.
create or replace function private.ach_stats(u uuid) returns jsonb
language sql stable set search_path = '' as $$
  select jsonb_build_object(
    'rolls', st.rolls, 'plants', st.plants_total, 'collects', st.collects_total,
    'income', st.income_total, 'level', st.level,
    'plots', (select count(*) from public.player_plots x where x.user_id = u and x.unlocked),
    'fruits', (select count(distinct d.fruit_id) from public.player_discoveries d where d.user_id = u),
    'mutations', (select count(distinct d.mutation) from public.player_discoveries d where d.user_id = u),
    'top_fruit', coalesce((select max(r.sort) from public.player_discoveries d join public.cfg_fruits f on f.id = d.fruit_id
                            join public.cfg_rarities r on r.rarity = f.rarity where d.user_id = u), -1),
    'void', (select count(*) from public.player_discoveries d where d.user_id = u and d.mutation = 'void'),
    'hatches', (select count(*) from public.coin_transactions c where c.user_id = u and c.reason = 'hatch_egg'),
    'pet_kinds', (select count(distinct x.pet_id) from public.player_pets x where x.user_id = u),
    'top_pet', coalesce((select max(r.sort) from public.player_pets x join public.cfg_pets c on c.id = x.pet_id
                          join public.cfg_rarities r on r.rarity = c.rarity where x.user_id = u), -1),
    'shiny', (select count(*) from public.player_pets x where x.user_id = u and x.shiny),
    'fish_kinds', (select count(*) from private.jetty_bag b where b.uid = u and b.item < 24),
    'fish_prize', (select count(*) from private.jetty_bag b where b.uid = u and b.item >= 24),
    'fish_rare', (select count(*) from public.rare_finds r where r.user_id = u and r.kind = 'jetty'),
    'friends', (select count(*) from public.friendships f where f.status = 'accepted' and (f.user_lo = u or f.user_hi = u)),
    'likes', p.likes_total,
    'streak', coalesce((select l.streak from private.login_streak l where l.uid = u), 0))
  from public.player_state st join public.player_profiles p on p.user_id = st.user_id
  where st.user_id = u
$$;
revoke all on function private.ach_stats(uuid) from public;

-- Your achievements: records anything newly reached, returns the list with progress.
create or replace function public.achievements() returns jsonb
language plpgsql volatile security definer set search_path = '' as $$
declare u uuid := private.require_user(); s jsonb; fresh jsonb;
begin
  if not private.rate_ok(u, 'achievements', 30, interval '1 minute') then
    return jsonb_build_object('error', 'Too many requests. Please slow down.');
  end if;
  s := private.ach_stats(u);
  if s is null then return jsonb_build_object('error', 'Action unavailable. Refresh your garden.'); end if;
  with defs as (
    select x->>'id' as id, x->>'metric' as metric, (x->>'goal')::numeric as goal
      from jsonb_array_elements(private.cfg('achievements')) x),
  ins as (
    insert into public.player_achievements (user_id, id)
    select u, d.id from defs d where coalesce((s->>d.metric)::numeric, 0) >= d.goal
    on conflict do nothing returning id)
  select coalesce(jsonb_agg(ins.id), '[]') into fresh from ins;
  return jsonb_build_object(
    'new', fresh,
    'title', (select p.title from public.player_profiles p where p.user_id = u),
    'list', (select jsonb_agg(jsonb_build_object('id', x.v->>'id', 'metric', x.v->>'metric',
               'goal', (x.v->>'goal')::numeric, 'title', coalesce((x.v->>'title')::boolean, false),
               'value', least(coalesce((s->>(x.v->>'metric'))::numeric, 0), (x.v->>'goal')::numeric),
               'at', private.ms(a.unlocked_at)) order by x.n)
             from jsonb_array_elements(private.cfg('achievements')) with ordinality x(v, n)
             left join public.player_achievements a on a.user_id = u and a.id = x.v->>'id'));
end $$;

-- Show one unlocked title (null = none).
create or replace function public.set_title(p_id text) returns jsonb
language plpgsql volatile security definer set search_path = '' as $$
declare u uuid := private.require_user();
begin
  if not private.rate_ok(u, 'set_title', 20, interval '1 minute') then
    return jsonb_build_object('error', 'Too many requests. Please slow down.');
  end if;
  if p_id is not null and not (
       exists (select 1 from jsonb_array_elements(private.cfg('achievements')) x
                where x->>'id' = p_id and coalesce((x->>'title')::boolean, false))
       and exists (select 1 from public.player_achievements a where a.user_id = u and a.id = p_id)) then
    return jsonb_build_object('error', 'Unlock this achievement first.');
  end if;
  update public.player_profiles set title = p_id where user_id = u;
  return jsonb_build_object('ok', true, 'title', p_id);
end $$;

-- Player card: title and number of achievements (otherwise unchanged).
create or replace function private.card(p_uid uuid, p_viewer uuid) returns jsonb
language sql stable set search_path = '' as $$
  select jsonb_build_object(
    'publicId', p.public_id, 'username', p.username, 'level', st.level,
    'gender', coalesce(p.character ->> 'gender', 'male'),
    'pet', (select jsonb_build_object('id', x.pet_id, 'shiny', x.shiny, 'nick', x.nickname)
              from public.player_pets x where x.user_id = p.user_id and x.id = st.equipped_pet),
    'title', p.title,
    'badges', (select count(*) from public.player_achievements a where a.user_id = p.user_id),
    'online', p.last_online_at > now() - make_interval(secs => (private.cfg('online_window_sec'))::int),
    'likes', p.likes_total,
    'guest', private.is_guest(p.user_id),
    'self', p.user_id = p_viewer,
    'friend', (select f.status from public.friendships f
                where f.user_lo = least(p.user_id, p_viewer) and f.user_hi = greatest(p.user_id, p_viewer)),
    'requestedByMe', exists (select 1 from public.friendships f
                where f.user_lo = least(p.user_id, p_viewer) and f.user_hi = greatest(p.user_id, p_viewer)
                  and f.status = 'pending' and f.requested_by = p_viewer),
    'blocked', exists (select 1 from public.player_blocks k where k.blocker_id = p_viewer and k.blocked_id = p.user_id))
  from public.player_profiles p join public.player_state st on st.user_id = p.user_id
  where p.user_id = p_uid
$$;

-- Chat lines carry the writer's title (otherwise unchanged).
create or replace function public.chat_recent(p_after bigint default 0, p_after_rare bigint default 0) returns jsonb
language plpgsql volatile security definer set search_path = '' as $$
declare uid uuid := private.require_user(); s private.sanctions; cut timestamptz := private.chat_cutoff();
begin
  if not private.rate_ok(uid, 'chat_read', 60, interval '1 minute') then
    return jsonb_build_object('error', 'Too many requests. Please slow down.');
  end if;
  select * into s from private.sanctions where user_id = uid;
  return jsonb_build_object(
    'messages', coalesce((select jsonb_agg(x.j order by x.id) from (
      select m.id, jsonb_build_object('id', m.id, 'publicId', p.public_id, 'username', p.username, 'title', p.title,
               'text', m.body, 'at', private.ms(m.created_at), 'mine', m.user_id = uid) j
        from public.chat_messages m join public.player_profiles p on p.user_id = m.user_id
       where m.id > coalesce(p_after, 0) and m.created_at > cut and not m.hidden and not private.is_banned(m.user_id)
         and not exists (select 1 from public.player_blocks k where k.blocker_id = uid and k.blocked_id = m.user_id)
       order by m.id desc limit 50) x), '[]'::jsonb),
    'rare', coalesce((select jsonb_agg(x.j order by x.id) from (
      select r.id, jsonb_build_object('id', r.id, 'publicId', p.public_id, 'username', p.username, 'kind', r.kind,
               'fruit', r.fruit_id, 'mutation', r.mutation, 'pet', r.pet_id, 'item', r.jetty_item,
               'rarity', r.rarity, 'at', private.ms(r.found_at)) j
        from public.rare_finds r join public.player_profiles p on p.user_id = r.user_id
       where r.id > coalesce(p_after_rare, 0) and r.found_at > greatest(now() - interval '24 hours', cut)
         and not p.is_test and not private.is_banned(r.user_id)
       order by r.id desc limit 20) x), '[]'::jsonb),
    'clearedAt', private.ms(cut),
    'canSend', not private.is_guest(uid),
    'mutedUntil', private.ms(case when s.muted_until > now() then s.muted_until end),
    'admin', private.is_admin(uid));
end $$;

-- Ranking rows carry the player's title (otherwise unchanged).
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
    'rows', coalesce((select jsonb_agg(jsonb_build_object('rank', e.n, 'publicId', p.public_id, 'username', p.username, 'title', p.title,
                       'value', e.r->'value', 'extra', e.r->'extra', 'self', p.user_id = u) order by e.n)
                       from jsonb_array_elements(c.rows) with ordinality e(r, n)
                       join public.player_profiles p on p.user_id = (e.r->>'uid')::uuid
                      where e.n <= 50), '[]'));
end $$;

revoke all on function public.achievements() from public;
revoke all on function public.set_title(text) from public;
revoke execute on function public.chat_recent(bigint, bigint) from public;
revoke all on function public.leaderboard(text) from public;
do $$ begin
  execute 'revoke all on function public.achievements() from anon';
  execute 'grant execute on function public.achievements() to authenticated';
  execute 'revoke all on function public.set_title(text) from anon';
  execute 'grant execute on function public.set_title(text) to authenticated';
  execute 'revoke execute on function public.chat_recent(bigint, bigint) from anon';
  execute 'grant execute on function public.chat_recent(bigint, bigint) to authenticated';
  execute 'revoke all on function public.leaderboard(text) from anon';
  execute 'grant execute on function public.leaderboard(text) to authenticated';
exception when undefined_object then null; end $$;
