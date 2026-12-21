-- ============================================================================
-- FRUIT MY · Phase 3 · social (approved by the owner 2026-12-21; leaderboards
-- are NOT part of this migration, on the owner's instruction)
--
--   * player search (username or ID), public player card, online player list
--   * garden visits (read-only: no coins, seeds or inventory are ever shown,
--     and visitors have no write path into another garden at all)
--   * garden likes (Google accounts, once per garden per day)
--   * friends (request / accept / decline / remove) and blocking
--   * global chat: Google accounts send, guests read; cooldown, rate limit,
--     duplicate and link blocking, word filter, reports, blocks
--   * rare fruit announcements (Legendary, Mythic, Secret rolls). Shiny pets
--     are never announced (pets are not in rare_finds).
--   * owner-only moderation: mute, unmute, ban, unban, hide a message
--
-- Same security model as Phase 2: RLS on every table, no table grants to
-- browsers, every read and write through SECURITY DEFINER functions that use
-- the verified JWT (auth.uid()).
-- ============================================================================

-- ---------------------------------------------------------------- settings
insert into public.cfg_game values
  ('online_window_sec',     '120', 'A player counts as online if seen in the last 2 minutes (heartbeat every 60 s)'),
  ('chat_max_length',       '120', 'Characters per chat message'),
  ('chat_cooldown_sec',     '3',   'Minimum seconds between two messages from one player'),
  ('chat_burst',            '6',   'At most this many messages per player in chat_burst_window_sec'),
  ('chat_burst_window_sec', '30',  null),
  ('chat_duplicate_sec',    '60',  'The same text from the same player is refused within this time'),
  ('friend_max',            '200', 'Friends per player'),
  ('friend_pending_max',    '50',  'Outgoing friend requests waiting at once')
on conflict (key) do update set value = excluded.value, note = excluded.note;

-- ---------------------------------------------------------------- tables
alter table public.player_profiles add column likes_total bigint not null default 0 check (likes_total >= 0);

create table public.garden_likes (
  owner_id   uuid not null references public.player_profiles(user_id) on delete cascade,
  liker_id   uuid not null references public.player_profiles(user_id) on delete cascade,
  day        date not null default (now() at time zone 'utc')::date,
  created_at timestamptz not null default now(),
  primary key (owner_id, liker_id, day),
  check (owner_id <> liker_id)
);

-- One row per pair (user_lo < user_hi).
create table public.friendships (
  user_lo      uuid not null references public.player_profiles(user_id) on delete cascade,
  user_hi      uuid not null references public.player_profiles(user_id) on delete cascade,
  requested_by uuid not null,
  status       text not null check (status in ('pending', 'accepted')),
  created_at   timestamptz not null default now(),
  accepted_at  timestamptz,
  primary key (user_lo, user_hi),
  check (user_lo < user_hi),
  check (requested_by in (user_lo, user_hi))
);
create index on public.friendships (user_hi);

create table public.player_blocks (
  blocker_id uuid not null references public.player_profiles(user_id) on delete cascade,
  blocked_id uuid not null references public.player_profiles(user_id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (blocker_id, blocked_id),
  check (blocker_id <> blocked_id)
);

create table public.chat_messages (
  id         bigint generated always as identity primary key,
  user_id    uuid not null references public.player_profiles(user_id) on delete cascade,
  body       text not null check (char_length(body) between 1 and 200),
  created_at timestamptz not null default now(),
  hidden     boolean not null default false,
  hidden_by  uuid
);
create index on public.chat_messages (user_id, id desc);

create table public.chat_reports (
  id          bigint generated always as identity primary key,
  message_id  bigint not null references public.chat_messages(id) on delete cascade,
  reporter_id uuid not null references public.player_profiles(user_id) on delete cascade,
  reason      text not null check (char_length(reason) <= 200),
  created_at  timestamptz not null default now(),
  unique (message_id, reporter_id)
);

create table private.sanctions (
  user_id      uuid primary key references auth.users(id) on delete cascade,
  muted_until  timestamptz,
  banned_until timestamptz,
  reason       text,
  updated_by   uuid,
  updated_at   timestamptz not null default now()
);

create table private.moderation_log (
  id         bigint generated always as identity primary key,
  admin_id   uuid not null,
  action     text not null,
  target_id  uuid,
  message_id bigint,
  minutes    integer,
  reason     text,
  created_at timestamptz not null default now()
);

do $$
declare t text;
begin
  foreach t in array array['garden_likes','friendships','player_blocks','chat_messages','chat_reports'] loop
    execute format('alter table public.%I enable row level security', t);
    execute format('revoke all on table public.%I from public', t);
    begin execute format('revoke all on table public.%I from anon, authenticated', t);
    exception when undefined_object then null; end;
  end loop;
end $$;
revoke all on table private.sanctions, private.moderation_log from public;
do $$ begin
  execute 'revoke all on table private.sanctions, private.moderation_log from anon, authenticated';
exception when undefined_object then null; end $$;

-- ---------------------------------------------------------------- bans
-- Every player function starts with require_user(): a banned account is
-- refused everywhere (load, actions, social, chat).
create or replace function private.require_user() returns uuid
language plpgsql stable set search_path = '' as $$
declare uid uuid := auth.uid();
begin
  if uid is null then
    raise exception 'not_authenticated' using errcode = '28000';
  end if;
  if exists (select 1 from private.sanctions s where s.user_id = uid and s.banned_until > now()) then
    raise exception 'account_banned' using errcode = '42501';
  end if;
  return uid;
end $$;

-- ---------------------------------------------------------------- helpers
create or replace function private.uid_of(p_public_id bigint) returns uuid
language sql stable set search_path = '' as $$
  select p.user_id from public.player_profiles p where p.public_id = p_public_id
$$;

create or replace function private.is_guest(p_uid uuid) returns boolean
language sql stable set search_path = '' as $$
  select coalesce((select u.is_anonymous from auth.users u where u.id = p_uid), true)
$$;

create or replace function private.require_google(p_uid uuid, p_what text) returns void
language plpgsql stable set search_path = '' as $$
begin
  if private.is_guest(p_uid) then
    raise exception using errcode = 'P0001', message = 'Link a Google account to ' || p_what || '.';
  end if;
end $$;

create or replace function private.blocked_between(a uuid, b uuid) returns boolean
language sql stable set search_path = '' as $$
  select exists (select 1 from public.player_blocks k
                  where (k.blocker_id = a and k.blocked_id = b) or (k.blocker_id = b and k.blocked_id = a))
$$;

create or replace function private.is_banned(p_uid uuid) returns boolean
language sql stable set search_path = '' as $$
  select exists (select 1 from private.sanctions s where s.user_id = p_uid and s.banned_until > now())
$$;

-- What anyone may see about a player. Never coins, seeds or inventory.
create or replace function private.card(p_uid uuid, p_viewer uuid) returns jsonb
language sql stable set search_path = '' as $$
  select jsonb_build_object(
    'publicId', p.public_id, 'username', p.username, 'level', st.level,
    'gender', coalesce(p.character ->> 'gender', 'male'),
    'pet', (select jsonb_build_object('id', x.pet_id, 'shiny', x.shiny)
              from public.player_pets x where x.user_id = p.user_id and x.id = st.equipped_pet),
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

-- Lower-case and undo look-alike characters, then check the blocked word list
-- (same list as usernames). Words are split on anything that is not a letter.
create or replace function private.text_is_blocked(p_text text) returns boolean
language sql stable set search_path = '' as $$
  with n as (select translate(lower(p_text), '0134578@$', 'oieastbas') as t)
  select exists (
    select 1 from private.blocked_words b, n
    where (not b.whole_word and regexp_replace(n.t, '[^a-z]', '', 'g') like '%' || b.word || '%')
       or (b.whole_word and b.word = any (regexp_split_to_array(n.t, '[^a-z]+')))
  )
$$;

-- Common error answer for the social functions: business-rule failures come
-- back as {error} (shown to the player), never as an HTTP error.
create or replace function private.target(p_public_id bigint, p_viewer uuid) returns uuid
language plpgsql stable set search_path = '' as $$
declare t uuid := private.uid_of(p_public_id);
begin
  if t is null or private.is_banned(t) then
    raise exception using errcode = 'P0001', message = 'Player not found.';
  end if;
  return t;
end $$;

-- ---------------------------------------------------------------- search, online, visit
create or replace function public.social_search(p_query text) returns jsonb
language plpgsql volatile security definer set search_path = '' as $$
declare uid uuid := private.require_user(); q text := btrim(coalesce(p_query, ''));
begin
  if not private.rate_ok(uid, 'social', 60, interval '1 minute') then
    return jsonb_build_object('error', 'Too many requests. Please slow down.');
  end if;
  if q ~ '^[0-9]{1,12}$' then
    return jsonb_build_object('players', coalesce((
      select jsonb_agg(private.card(p.user_id, uid)) from public.player_profiles p
       where p.public_id = q::bigint and not private.is_banned(p.user_id)), '[]'::jsonb));
  end if;
  if char_length(q) < 2 or char_length(q) > 16 then
    return jsonb_build_object('error', 'Type at least 2 letters of a name, or a player ID.');
  end if;
  q := lower(regexp_replace(q, '([%_\\])', '\\\1', 'g'));
  return jsonb_build_object('players', coalesce((
    select jsonb_agg(private.card(x.user_id, uid) order by x.exact desc, x.last_online_at desc) from (
      select p.user_id, p.username_key = q as exact, p.last_online_at from public.player_profiles p
       where p.username_key like q || '%' and not private.is_banned(p.user_id)
       order by p.username_key = q desc, p.last_online_at desc limit 20) x), '[]'::jsonb));
end $$;

create or replace function public.social_online() returns jsonb
language plpgsql volatile security definer set search_path = '' as $$
declare uid uuid := private.require_user();
begin
  if not private.rate_ok(uid, 'social', 60, interval '1 minute') then
    return jsonb_build_object('error', 'Too many requests. Please slow down.');
  end if;
  update public.player_profiles set last_online_at = now()
   where user_id = uid and last_online_at < now() - interval '30 seconds';
  return jsonb_build_object('players', coalesce((
    select jsonb_agg(private.card(x.user_id, uid) order by x.last_online_at desc) from (
      select p.user_id, p.last_online_at from public.player_profiles p
       where p.last_online_at > now() - make_interval(secs => (private.cfg('online_window_sec'))::int)
         and p.user_id <> uid and not p.is_test and not private.is_banned(p.user_id)
         and not private.blocked_between(uid, p.user_id)
       order by p.last_online_at desc limit 30) x), '[]'::jsonb));
end $$;

-- A read-only look at another garden. Visitors get no ids, timers or amounts
-- that could be used to act on it, and there is no function that changes
-- another player's garden.
create or replace function public.garden_visit(p_public_id bigint) returns jsonb
language plpgsql volatile security definer set search_path = '' as $$
declare uid uuid := private.require_user(); t uuid; now_ms bigint := private.ms(now());
begin
  if not private.rate_ok(uid, 'social', 60, interval '1 minute') then
    return jsonb_build_object('error', 'Too many requests. Please slow down.');
  end if;
  begin
    t := private.target(p_public_id, uid);
  exception when sqlstate 'P0001' then return jsonb_build_object('error', sqlerrm); end;
  return jsonb_build_object(
    'player', private.card(t, uid),
    'likedToday', exists (select 1 from public.garden_likes l where l.owner_id = t and l.liker_id = uid
                            and l.day = (now() at time zone 'utc')::date),
    'plots', (select jsonb_agg(jsonb_build_object('plot', pl.plot, 'unlocked', pl.unlocked,
                'fruit', pl.fruit_id, 'mutation', pl.mutation,
                'state', case when not pl.unlocked then 'locked' else (private.plot_status(pl, now_ms)).state end)
              order by pl.plot) from public.player_plots pl where pl.user_id = t));
end $$;

create or replace function public.garden_like(p_public_id bigint) returns jsonb
language plpgsql volatile security definer set search_path = '' as $$
declare uid uuid := private.require_user(); t uuid;
begin
  if not private.rate_ok(uid, 'like', 30, interval '1 minute') then
    return jsonb_build_object('error', 'Too many requests. Please slow down.');
  end if;
  begin
    perform private.require_google(uid, 'leave Garden Likes');
    t := private.target(p_public_id, uid);
    if t = uid then raise exception using errcode = 'P0001', message = 'You cannot like your own garden.'; end if;
    if private.blocked_between(uid, t) then raise exception using errcode = 'P0001', message = 'Action unavailable.'; end if;
  exception when sqlstate 'P0001' then return jsonb_build_object('error', sqlerrm); end;
  insert into public.garden_likes (owner_id, liker_id) values (t, uid) on conflict do nothing;
  if not found then
    return jsonb_build_object('error', 'You already liked this garden today.');
  end if;
  update public.player_profiles set likes_total = likes_total + 1 where user_id = t;
  return jsonb_build_object('likes', (select likes_total from public.player_profiles where user_id = t), 'likedToday', true);
end $$;

-- ---------------------------------------------------------------- friends and blocks
create or replace function public.friend_action(p_action text, p_public_id bigint) returns jsonb
language plpgsql volatile security definer set search_path = '' as $$
declare uid uuid := private.require_user(); t uuid; f public.friendships; lo uuid; hi uuid;
begin
  if not private.rate_ok(uid, 'friend', 30, interval '1 minute') then
    return jsonb_build_object('error', 'Too many requests. Please slow down.');
  end if;
  begin
    t := private.target(p_public_id, uid);
    if t = uid then raise exception using errcode = 'P0001', message = 'Action unavailable.'; end if;
    lo := least(uid, t); hi := greatest(uid, t);
    -- both rows of the pair are locked, so two devices cannot race
    perform 1 from public.player_profiles where user_id in (lo, hi) order by user_id for update;
    select * into f from public.friendships where user_lo = lo and user_hi = hi;

    case p_action
    when 'request' then
      perform private.require_google(uid, 'add friends');
      if private.blocked_between(uid, t) then raise exception using errcode = 'P0001', message = 'Action unavailable.'; end if;
      if f.status = 'accepted' then raise exception using errcode = 'P0001', message = 'You are already friends.'; end if;
      if f.status = 'pending' and f.requested_by = uid then raise exception using errcode = 'P0001', message = 'Friend request already sent.'; end if;
      if (select count(*) from public.friendships x where uid in (x.user_lo, x.user_hi) and x.status = 'accepted')
         >= (private.cfg('friend_max'))::int then
        raise exception using errcode = 'P0001', message = 'Your friend list is full.';
      end if;
      if f.status = 'pending' then  -- they already asked: this accepts
        update public.friendships set status = 'accepted', accepted_at = now() where user_lo = lo and user_hi = hi;
      else
        if (select count(*) from public.friendships x where x.requested_by = uid and x.status = 'pending')
           >= (private.cfg('friend_pending_max'))::int then
          raise exception using errcode = 'P0001', message = 'Too many friend requests waiting. Try again later.';
        end if;
        insert into public.friendships (user_lo, user_hi, requested_by, status) values (lo, hi, uid, 'pending');
      end if;
    when 'accept' then
      if f.status is distinct from 'pending' or f.requested_by = uid then
        raise exception using errcode = 'P0001', message = 'Friend request not found.';
      end if;
      if (select count(*) from public.friendships x where uid in (x.user_lo, x.user_hi) and x.status = 'accepted')
         >= (private.cfg('friend_max'))::int then
        raise exception using errcode = 'P0001', message = 'Your friend list is full.';
      end if;
      update public.friendships set status = 'accepted', accepted_at = now() where user_lo = lo and user_hi = hi;
    when 'decline', 'remove' then
      delete from public.friendships where user_lo = lo and user_hi = hi;
    when 'block' then
      insert into public.player_blocks (blocker_id, blocked_id) values (uid, t) on conflict do nothing;
      delete from public.friendships where user_lo = lo and user_hi = hi;
    when 'unblock' then
      delete from public.player_blocks where blocker_id = uid and blocked_id = t;
    else
      raise exception using errcode = 'P0001', message = 'Action unavailable.';
    end case;
  exception when sqlstate 'P0001' then return jsonb_build_object('error', sqlerrm); end;
  return jsonb_build_object('player', private.card(t, uid));
end $$;

create or replace function public.friend_list() returns jsonb
language plpgsql volatile security definer set search_path = '' as $$
declare uid uuid := private.require_user();
begin
  if not private.rate_ok(uid, 'social', 60, interval '1 minute') then
    return jsonb_build_object('error', 'Too many requests. Please slow down.');
  end if;
  return (
    with mine as (
      select case when f.user_lo = uid then f.user_hi else f.user_lo end as other, f.status, f.requested_by, f.created_at
        from public.friendships f where uid in (f.user_lo, f.user_hi))
    select jsonb_build_object(
      'friends',  coalesce(jsonb_agg(private.card(m.other, uid) order by p.last_online_at desc) filter (where m.status = 'accepted'), '[]'::jsonb),
      'incoming', coalesce(jsonb_agg(private.card(m.other, uid) order by m.created_at desc) filter (where m.status = 'pending' and m.requested_by <> uid), '[]'::jsonb),
      'outgoing', coalesce(jsonb_agg(private.card(m.other, uid) order by m.created_at desc) filter (where m.status = 'pending' and m.requested_by = uid), '[]'::jsonb),
      'blocked',  coalesce((select jsonb_agg(private.card(k.blocked_id, uid)) from public.player_blocks k where k.blocker_id = uid), '[]'::jsonb))
    from mine m join public.player_profiles p on p.user_id = m.other
    where not private.is_banned(m.other));
end $$;

-- ---------------------------------------------------------------- chat
create or replace function public.chat_send(p_body text) returns jsonb
language plpgsql volatile security definer set search_path = '' as $$
declare
  uid uuid := private.require_user();
  b text := regexp_replace(btrim(regexp_replace(coalesce(p_body, ''), '[[:cntrl:]]', ' ', 'g')), '\s+', ' ', 'g');
  s private.sanctions; v_id bigint; last_at timestamptz;
begin
  begin
    perform private.require_google(uid, 'send chat messages');
    select * into s from private.sanctions where user_id = uid;
    if s.muted_until > now() then
      raise exception using errcode = 'P0001', message = format('You are muted for %s more minute(s).',
        ceil(extract(epoch from s.muted_until - now()) / 60)::int);
    end if;
    if char_length(b) < 1 then raise exception using errcode = 'P0001', message = 'Type a message first.'; end if;
    if char_length(b) > (private.cfg('chat_max_length'))::int then
      raise exception using errcode = 'P0001', message = 'Message too long.';
    end if;
    if b ~* '(https?://|www\.|\.(com|net|org|my|io|gg|xyz|ly)(/|\s|$))' then
      raise exception using errcode = 'P0001', message = 'Links are not allowed in chat.';
    end if;
    if private.text_is_blocked(b) then
      raise exception using errcode = 'P0001', message = 'That message is not allowed.';
    end if;
    -- one message at a time per player
    perform 1 from public.player_profiles where user_id = uid for update;
    select max(created_at) into last_at from public.chat_messages where user_id = uid;
    if last_at > now() - make_interval(secs => (private.cfg('chat_cooldown_sec'))::int) then
      raise exception using errcode = 'P0001', message = 'Slow down: wait a moment between messages.';
    end if;
    if (select count(*) from public.chat_messages m where m.user_id = uid
          and m.created_at > now() - make_interval(secs => (private.cfg('chat_burst_window_sec'))::int))
       >= (private.cfg('chat_burst'))::int then
      raise exception using errcode = 'P0001', message = 'Slow down: wait a moment between messages.';
    end if;
    if exists (select 1 from public.chat_messages m where m.user_id = uid and lower(m.body) = lower(b)
                 and m.created_at > now() - make_interval(secs => (private.cfg('chat_duplicate_sec'))::int)) then
      raise exception using errcode = 'P0001', message = 'You just sent that message.';
    end if;
  exception when sqlstate 'P0001' then return jsonb_build_object('error', sqlerrm); end;
  insert into public.chat_messages (user_id, body) values (uid, b) returning id into v_id;
  update public.player_profiles set last_online_at = now()
   where user_id = uid and last_online_at < now() - interval '30 seconds';
  return jsonb_build_object('id', v_id);
end $$;

-- New chat messages after p_after and rare-find announcements after
-- p_after_rare (both 0 on first open: the latest 50 of each, last 24 h for
-- announcements). Messages from players the viewer blocked, hidden messages
-- and banned players are left out.
create or replace function public.chat_recent(p_after bigint default 0, p_after_rare bigint default 0) returns jsonb
language plpgsql volatile security definer set search_path = '' as $$
declare uid uuid := private.require_user(); s private.sanctions;
begin
  if not private.rate_ok(uid, 'chat_read', 60, interval '1 minute') then
    return jsonb_build_object('error', 'Too many requests. Please slow down.');
  end if;
  select * into s from private.sanctions where user_id = uid;
  return jsonb_build_object(
    'messages', coalesce((select jsonb_agg(x.j order by x.id) from (
      select m.id, jsonb_build_object('id', m.id, 'publicId', p.public_id, 'username', p.username,
               'text', m.body, 'at', private.ms(m.created_at), 'mine', m.user_id = uid) j
        from public.chat_messages m join public.player_profiles p on p.user_id = m.user_id
       where m.id > coalesce(p_after, 0) and not m.hidden and not private.is_banned(m.user_id)
         and not exists (select 1 from public.player_blocks k where k.blocker_id = uid and k.blocked_id = m.user_id)
       order by m.id desc limit 50) x), '[]'::jsonb),
    'rare', coalesce((select jsonb_agg(x.j order by x.id) from (
      select r.id, jsonb_build_object('id', r.id, 'publicId', p.public_id, 'username', p.username,
               'fruit', r.fruit_id, 'mutation', r.mutation, 'rarity', r.rarity, 'at', private.ms(r.found_at)) j
        from public.rare_finds r join public.player_profiles p on p.user_id = r.user_id
       where r.id > coalesce(p_after_rare, 0) and r.found_at > now() - interval '24 hours'
         and not p.is_test and not private.is_banned(r.user_id)
       order by r.id desc limit 20) x), '[]'::jsonb),
    'canSend', not private.is_guest(uid),
    'mutedUntil', private.ms(case when s.muted_until > now() then s.muted_until end),
    'admin', private.is_admin(uid));
end $$;

create or replace function public.chat_report(p_message_id bigint, p_reason text default '') returns jsonb
language plpgsql volatile security definer set search_path = '' as $$
declare uid uuid := private.require_user();
begin
  if not private.rate_ok(uid, 'report', 10, interval '10 minutes') then
    return jsonb_build_object('error', 'Too many reports. Try again later.');
  end if;
  if not exists (select 1 from public.chat_messages m where m.id = p_message_id and m.user_id <> uid) then
    return jsonb_build_object('error', 'Message not found.');
  end if;
  insert into public.chat_reports (message_id, reporter_id, reason)
  values (p_message_id, uid, left(btrim(coalesce(p_reason, '')), 200)) on conflict do nothing;
  return jsonb_build_object('ok', true);
end $$;

-- ---------------------------------------------------------------- owner moderation
-- Only accounts in private.admins (the owner) may call this; checked here on
-- the server, never in the browser. Every action is logged.
create or replace function public.admin_moderate(p_action text, p_public_id bigint default null,
  p_minutes integer default null, p_reason text default null, p_message_id bigint default null) returns jsonb
language plpgsql volatile security definer set search_path = '' as $$
declare uid uuid := private.require_user(); t uuid; until timestamptz;
begin
  if not private.is_admin(uid) then
    return jsonb_build_object('error', 'Action unavailable.');
  end if;
  if p_action = 'hide' then
    select m.user_id into t from public.chat_messages m where m.id = p_message_id;
    if t is null then return jsonb_build_object('error', 'Message not found.'); end if;
    update public.chat_messages set hidden = true, hidden_by = uid where id = p_message_id;
  else
    t := private.uid_of(p_public_id);
    if t is null then return jsonb_build_object('error', 'Player not found.'); end if;
    if t = uid then return jsonb_build_object('error', 'Action unavailable.'); end if;
    until := now() + make_interval(mins => greatest(1, least(coalesce(p_minutes, 60), 525600)));
    insert into private.sanctions (user_id) values (t) on conflict do nothing;
    case p_action
    when 'mute'   then update private.sanctions set muted_until = until, reason = p_reason, updated_by = uid, updated_at = now() where user_id = t;
    when 'unmute' then update private.sanctions set muted_until = null, updated_by = uid, updated_at = now() where user_id = t;
    when 'ban'    then update private.sanctions set banned_until = until, reason = p_reason, updated_by = uid, updated_at = now() where user_id = t;
    when 'unban'  then update private.sanctions set banned_until = null, updated_by = uid, updated_at = now() where user_id = t;
    else return jsonb_build_object('error', 'Action unavailable.');
    end case;
  end if;
  insert into private.moderation_log (admin_id, action, target_id, message_id, minutes, reason)
  values (uid, p_action, t, p_message_id, p_minutes, p_reason);
  return jsonb_build_object('ok', true);
end $$;

-- ---------------------------------------------------------------- grants
revoke all on all functions in schema private from public;
do $$ begin
  execute 'revoke all on all functions in schema private from anon, authenticated';
exception when undefined_object then null; end $$;
do $$
declare f text;
begin
  foreach f in array array['public.social_search(text)', 'public.social_online()', 'public.garden_visit(bigint)',
    'public.garden_like(bigint)', 'public.friend_action(text, bigint)', 'public.friend_list()',
    'public.chat_send(text)', 'public.chat_recent(bigint, bigint)', 'public.chat_report(bigint, text)',
    'public.admin_moderate(text, bigint, integer, text, bigint)'] loop
    execute format('revoke execute on function %s from public', f);
    begin
      execute format('revoke execute on function %s from anon', f);
      execute format('grant execute on function %s to authenticated', f);
    exception when undefined_object then null; end;
  end loop;
end $$;
