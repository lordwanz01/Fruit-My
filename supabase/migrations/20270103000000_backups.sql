-- ============================================================================
-- FRUIT MY · Daily player backups (owner request 2026-12-21)
--
-- The Supabase Free plan keeps no database backups. This adds our own:
--   * private.take_backup(kind): copies every player's game data (garden,
--     seeds, pets, discoveries, coins and counters, Jeti bag, login streak)
--     into private.backup_rows, one JSON document per player.
--   * pg_cron runs it every day at 04:17 Malaysia time; 7 daily backups are
--     kept (cfg 'backup_keep_days'). The owner can also take one by hand.
--   * The owner can restore ONE player from a backup (admin panel), e.g.
--     after a bug or an exploit. The coin change is written to the ledger
--     as 'admin_restore' (admin_grant, so it never counts in rankings).
--   * The owner can download a backup as a file (off-site copy).
-- Not included: the coin ledger and chat (history, not game state), and
-- sign-in accounts (kept by Supabase Auth).
-- ============================================================================

insert into public.cfg_game values ('backup_keep_days', '7', 'Daily player backups kept (days)')
on conflict (key) do nothing;

create table private.backups (
  id       bigint generated always as identity primary key,
  taken_at timestamptz not null default now(),
  kind     text not null check (kind in ('auto', 'manual')),
  players  integer not null default 0,
  bytes    bigint not null default 0
);
create table private.backup_rows (
  backup_id bigint not null references private.backups on delete cascade,
  user_id   uuid not null,
  data      jsonb not null,
  primary key (backup_id, user_id)
);
do $$
declare t text;
begin
  foreach t in array array['backups', 'backup_rows'] loop
    execute format('alter table private.%I enable row level security', t);
    execute format('revoke all on private.%I from public', t);
    begin execute format('revoke all on private.%I from anon, authenticated', t);
    exception when undefined_object then null; end;
  end loop;
end $$;

-- One player's game data as a single JSON document.
create or replace function private.player_snapshot(p_uid uuid) returns jsonb
language sql stable set search_path = '' as $$
  select jsonb_build_object(
    'v', 1,
    'state', (select to_jsonb(s) from public.player_state s where s.user_id = p_uid),
    'profile', (select jsonb_build_object('public_id', p.public_id, 'username', p.username, 'character', p.character)
                  from public.player_profiles p where p.user_id = p_uid),
    'plots', (select coalesce(jsonb_agg(to_jsonb(x) order by x.plot), '[]') from public.player_plots x where x.user_id = p_uid),
    'seeds', (select coalesce(jsonb_agg(to_jsonb(x)), '[]') from public.player_seeds x where x.user_id = p_uid),
    'pets', (select coalesce(jsonb_agg(to_jsonb(x) order by x.id), '[]') from public.player_pets x where x.user_id = p_uid),
    'discoveries', (select coalesce(jsonb_agg(to_jsonb(x)), '[]') from public.player_discoveries x where x.user_id = p_uid),
    'tutorial', (select coalesce(jsonb_agg(to_jsonb(x)), '[]') from public.player_tutorial x where x.user_id = p_uid),
    'entitlements', (select coalesce(jsonb_agg(to_jsonb(x)), '[]') from public.entitlements x where x.user_id = p_uid),
    'jetty_bag', (select coalesce(jsonb_agg(to_jsonb(x)), '[]') from private.jetty_bag x where x.uid = p_uid),
    'jetty_week', (select coalesce(jsonb_agg(to_jsonb(x)), '[]') from private.jetty_week x where x.uid = p_uid),
    'login_streak', (select to_jsonb(x) from private.login_streak x where x.uid = p_uid))
$$;

create or replace function private.take_backup(p_kind text default 'auto') returns bigint
language plpgsql volatile set search_path = '' as $$
declare b bigint; keep int := greatest(1, coalesce((private.cfg('backup_keep_days') #>> '{}')::int, 7));
begin
  insert into private.backups (kind) values (p_kind) returning id into b;
  insert into private.backup_rows (backup_id, user_id, data)
  select b, s.user_id, private.player_snapshot(s.user_id) from public.player_state s;
  update private.backups set players = (select count(*) from private.backup_rows where backup_id = b),
    bytes = (select coalesce(sum(pg_column_size(data)), 0) from private.backup_rows where backup_id = b)
   where id = b;
  -- keep the newest automatic backups, and manual ones for the same number of days
  delete from private.backups where id in (
    select id from private.backups where kind = 'auto' order by id desc offset keep);
  delete from private.backups where kind = 'manual' and taken_at < now() - make_interval(days => keep);
  return b;
end $$;

-- Replace one player's game data with a backup copy. Owner-only (via public.admin).
create or replace function private.restore_player(p_uid uuid, p_backup bigint, p_admin uuid) returns jsonb
language plpgsql volatile set search_path = '' as $$
declare d jsonb; s jsonb; old_coins bigint;
begin
  select data into d from private.backup_rows where backup_id = p_backup and user_id = p_uid;
  if d is null then return jsonb_build_object('error', 'Pemain ini tiada dalam sandaran itu.'); end if;
  s := d->'state';
  select coins into old_coins from public.player_state where user_id = p_uid for update;
  if old_coins is null then return jsonb_build_object('error', 'Akaun pemain ini sudah tiada.'); end if;

  delete from public.player_plots where user_id = p_uid;
  delete from public.player_seeds where user_id = p_uid;
  delete from public.player_pets where user_id = p_uid;          -- also clears equipped_pet
  delete from public.player_discoveries where user_id = p_uid;
  delete from public.player_tutorial where user_id = p_uid;
  delete from public.entitlements where user_id = p_uid;
  insert into public.player_plots select * from jsonb_populate_recordset(null::public.player_plots, d->'plots');
  insert into public.player_seeds select * from jsonb_populate_recordset(null::public.player_seeds, d->'seeds');
  insert into public.player_pets overriding system value select * from jsonb_populate_recordset(null::public.player_pets, d->'pets');
  insert into public.player_discoveries select * from jsonb_populate_recordset(null::public.player_discoveries, d->'discoveries');
  insert into public.player_tutorial select * from jsonb_populate_recordset(null::public.player_tutorial, d->'tutorial');
  insert into public.entitlements select * from jsonb_populate_recordset(null::public.entitlements, d->'entitlements');

  insert into private.jetty_player (uid) values (p_uid) on conflict do nothing;
  delete from private.jetty_bag where uid = p_uid;
  delete from private.jetty_week where uid = p_uid;
  insert into private.jetty_bag select * from jsonb_populate_recordset(null::private.jetty_bag, d->'jetty_bag');
  insert into private.jetty_week select * from jsonb_populate_recordset(null::private.jetty_week, d->'jetty_week');
  update private.jetty_player set version = version + 1, token = null where uid = p_uid;
  delete from private.login_streak where uid = p_uid;
  if d->'login_streak' is not null and d->'login_streak' <> 'null'::jsonb then
    insert into private.login_streak select * from jsonb_populate_record(null::private.login_streak, d->'login_streak');
  end if;

  -- Coins through the ledger, so the change is visible and audited.
  if (s->>'coins')::bigint <> old_coins then
    perform private.add_coins(p_uid, (s->>'coins')::bigint - old_coins, 'admin_restore',
      jsonb_build_object('backup', p_backup), null, true);
  end if;
  update public.player_state set rolls = (s->>'rolls')::bigint, level = (s->>'level')::int,
    equipped_pet = (s->>'equipped_pet')::bigint, plants_total = (s->>'plants_total')::bigint,
    collects_total = (s->>'collects_total')::bigint, income_total = (s->>'income_total')::bigint,
    revision = revision + 1, updated_at = now()
   where user_id = p_uid;
  delete from private.leaderboard_cache;
  insert into private.moderation_log (admin_id, action, target_id, reason)
  values (p_admin, 'restore', p_uid, 'Sandaran #' || p_backup);
  return jsonb_build_object('ok', true, 'coins', (select coins from public.player_state where user_id = p_uid));
end $$;
revoke all on function private.player_snapshot(uuid), private.take_backup(text), private.restore_player(uuid, bigint, uuid) from public;

create or replace function private.backup_scheduled() returns boolean
language plpgsql stable set search_path = '' as $$
declare ok boolean := false;
begin
  if to_regclass('cron.job') is not null then
    execute 'select exists (select 1 from cron.job where jobname = $1 and active)' into ok using 'fruitmy-daily-backup';
  end if;
  return ok;
end $$;
revoke all on function private.backup_scheduled() from public;

-- Owner tools, called from public.admin().
create or replace function private.admin_backup(p_uid uuid, p_action text, a jsonb, t uuid) returns jsonb
language plpgsql volatile set search_path = '' as $$
declare b bigint; r jsonb;
begin
  case p_action
  when 'backups' then
    return jsonb_build_object(
      'rows', coalesce((select jsonb_agg(jsonb_build_object('id', id, 'at', private.ms(taken_at), 'kind', kind,
                'players', players, 'bytes', bytes) order by id desc) from private.backups), '[]'),
      'keepDays', coalesce((private.cfg('backup_keep_days') #>> '{}')::int, 7),
      'scheduled', private.backup_scheduled(),
      'dbBytes', pg_database_size(current_database()));
  when 'backup_now' then
    if exists (select 1 from private.backups where kind = 'manual' and taken_at > now() - interval '5 minutes') then
      return jsonb_build_object('error', 'Sandaran baru sahaja diambil. Cuba lagi selepas 5 minit.');
    end if;
    b := private.take_backup('manual');
    insert into private.moderation_log (admin_id, action, reason) values (p_uid, 'backup_now', 'Sandaran #' || b);
    return jsonb_build_object('ok', true, 'id', b);
  when 'backup_download' then
    b := (a->>'backup')::bigint;
    if not exists (select 1 from private.backups where id = b) then return jsonb_build_object('error', 'Sandaran tidak dijumpai.'); end if;
    insert into private.moderation_log (admin_id, action, reason) values (p_uid, 'backup_download', 'Sandaran #' || b);
    return jsonb_build_object('game', 'FRUIT MY', 'backup', b,
      'takenAt', (select taken_at from private.backups where id = b),
      'players', coalesce((select jsonb_agg(jsonb_build_object('user_id', r2.user_id, 'data', r2.data)) from private.backup_rows r2 where r2.backup_id = b), '[]'));
  when 'backup_player' then
    -- which backups hold this player, with their coins then (to choose one)
    if t is null then return jsonb_build_object('error', 'Pemain tidak dijumpai.'); end if;
    return jsonb_build_object('rows', coalesce((select jsonb_agg(jsonb_build_object('id', k.id, 'at', private.ms(k.taken_at),
        'coins', r2.data#>'{state,coins}', 'rolls', r2.data#>'{state,rolls}', 'pets', jsonb_array_length(r2.data->'pets'),
        'seeds', jsonb_array_length(r2.data->'seeds')) order by k.id desc)
      from private.backups k join private.backup_rows r2 on r2.backup_id = k.id and r2.user_id = t), '[]'));
  when 'restore' then
    if t is null then return jsonb_build_object('error', 'Pemain tidak dijumpai.'); end if;
    r := private.restore_player(t, (a->>'backup')::bigint, p_uid);
    return r || case when r ? 'error' then '{}'::jsonb else jsonb_build_object('player', private.admin_row(t)) end;
  end case;
  return null;
end $$;
revoke all on function private.admin_backup(uuid, text, jsonb, uuid) from public;

-- public.admin() gains the backup actions (otherwise unchanged).
create or replace function public.admin(p_action text, p_args jsonb default '{}') returns jsonb
language plpgsql volatile security definer set search_path = '' as $$
declare
  uid uuid := private.require_user(); a jsonb := coalesce(p_args, '{}'); t uuid; q text; txt text; mins int;
  lim int; day0 timestamptz := (date_trunc('day', now() at time zone 'Asia/Kuala_Lumpur')) at time zone 'Asia/Kuala_Lumpur';
begin
  if p_action = 'whoami' then return jsonb_build_object('admin', private.is_admin(uid)); end if;
  if not private.is_admin(uid) then return jsonb_build_object('error', 'Action unavailable.'); end if;
  if not private.rate_ok(uid, 'admin', 120, interval '1 minute') then
    return jsonb_build_object('error', 'Terlalu banyak permintaan. Perlahan sedikit.');
  end if;
  if a ? 'publicId' then
    if coalesce(a->>'publicId', '') !~ '^[0-9]{1,12}$' then raise exception 'invalid_request'; end if;
    t := private.uid_of((a->>'publicId')::bigint);
  end if;

  case p_action
  when 'overview' then
    return jsonb_build_object(
      'players', (select count(*) from public.player_profiles where not is_test),
      'google', (select count(*) from public.player_profiles p join auth.users u on u.id = p.user_id where not p.is_test and not u.is_anonymous),
      'testAccounts', (select count(*) from public.player_profiles where is_test),
      'online', (select count(*) from public.player_profiles where last_online_at > now()
                  - make_interval(secs => coalesce((private.cfg('online_window_sec') #>> '{}')::int, 120))),
      'newToday', (select count(*) from public.player_profiles where created_at >= day0 and not is_test),
      'active7d', (select count(*) from public.player_profiles where last_online_at > now() - interval '7 days' and not is_test),
      'coinsTotal', (select coalesce(sum(s.coins), 0) from public.player_state s join public.player_profiles p on p.user_id = s.user_id where not p.is_test),
      'rollsTotal', (select coalesce(sum(s.rolls), 0) from public.player_state s join public.player_profiles p on p.user_id = s.user_id where not p.is_test),
      'petsTotal', (select count(*) from public.player_pets),
      'in24h', (select coalesce(sum(delta), 0) from public.coin_transactions where delta > 0 and created_at > now() - interval '24 hours'),
      'out24h', (select coalesce(-sum(delta), 0) from public.coin_transactions where delta < 0 and created_at > now() - interval '24 hours'),
      'reasons24h', (select coalesce(jsonb_agg(r order by r.total desc), '[]') from (
          select reason, count(*) as n, sum(delta) as total from public.coin_transactions
           where created_at > now() - interval '24 hours' group by reason) r),
      'topEarners24h', (select coalesce(jsonb_agg(e order by e.gained desc), '[]') from (
          select p.public_id as "publicId", p.username, sum(t2.delta) as gained from public.coin_transactions t2
            join public.player_profiles p on p.user_id = t2.user_id
           where t2.delta > 0 and t2.created_at > now() - interval '24 hours'
           group by p.public_id, p.username order by gained desc limit 10) e),
      'banned', (select count(*) from private.sanctions where banned_until > now()),
      'muted', (select count(*) from private.sanctions where muted_until > now()),
      'reports7d', (select count(*) from public.chat_reports r join public.chat_messages m on m.id = r.message_id
                     where r.created_at > now() - interval '7 days' and not m.hidden),
      'errors24h', (select coalesce(sum(hits), 0) from private.client_errors where last_at > now() - interval '24 hours'),
      'status', public.server_status());

  when 'errors' then
    -- Browser errors of the last 7 days, grouped by message and place.
    return jsonb_build_object('rows', coalesce((select jsonb_agg(x order by x.last desc) from (
      select e.kind, e.message, e.source, sum(e.hits) as hits, count(distinct e.user_id) as players,
             private.ms(max(e.last_at)) as last, (array_agg(e.stack order by e.last_at desc))[1] as stack,
             (array_agg(e.ua order by e.last_at desc))[1] as ua, (array_agg(e.page order by e.last_at desc))[1] as page
        from private.client_errors e where e.last_at > now() - interval '7 days'
       group by e.kind, e.message, e.source order by max(e.last_at) desc limit 60) x), '[]'));

  when 'clear_errors' then
    delete from private.client_errors;
    insert into private.moderation_log (admin_id, action) values (uid, 'clear_errors');

  when 'backups', 'backup_now', 'backup_download', 'backup_player', 'restore' then
    return private.admin_backup(uid, p_action, a, t);

  when 'search' then
    q := lower(btrim(coalesce(a->>'q', '')));
    return jsonb_build_object('rows', coalesce((select jsonb_agg(private.admin_row(x.user_id) order by x.last_online_at desc nulls last)
      from (select p.user_id, p.last_online_at from public.player_profiles p
             where (q = '') or (q ~ '^[0-9]{1,12}$' and p.public_id = q::bigint)
                or (q !~ '^[0-9]+$' and p.username_key like replace(replace(q, '%', ''), '_', '\_') || '%')
             order by p.last_online_at desc nulls last limit 30) x), '[]'));

  when 'player' then
    if t is null then return jsonb_build_object('error', 'Pemain tidak dijumpai.'); end if;
    return private.admin_row(t) || jsonb_build_object(
      'character', (select character from public.player_profiles where user_id = t),
      'likes', (select likes_total from public.player_profiles where user_id = t),
      'incomeTotal', (select income_total from public.player_state where user_id = t),
      'plantsTotal', (select plants_total from public.player_state where user_id = t),
      'collectsTotal', (select collects_total from public.player_state where user_id = t),
      'sanctionReason', (select reason from private.sanctions where user_id = t),
      'plots', (select coalesce(jsonb_agg(jsonb_build_object('plot', pl.plot, 'unlocked', pl.unlocked, 'fruit', pl.fruit_id,
                  'mutation', pl.mutation, 'rate', pl.rate, 'mature', pl.mature_at <= now()) order by pl.plot), '[]')
                  from public.player_plots pl where pl.user_id = t),
      'seeds', (select coalesce(jsonb_agg(jsonb_build_object('fruit', s.fruit_id, 'name', f.name, 'rarity', f.rarity,
                  'mutation', s.mutation, 'count', s.count, 'locked', s.locked) order by r.sort desc, s.count desc), '[]')
                  from public.player_seeds s join public.cfg_fruits f on f.id = s.fruit_id join public.cfg_rarities r on r.rarity = f.rarity
                 where s.user_id = t and s.count > 0),
      'pets', (select coalesce(jsonb_agg(jsonb_build_object('pet', x.pet_id, 'name', c.name, 'rarity', c.rarity, 'shiny', x.shiny,
                  'equipped', x.id = st.equipped_pet, 'at', private.ms(x.hatched_at)) order by r.sort desc, x.id), '[]')
                 from public.player_pets x join public.cfg_pets c on c.id = x.pet_id join public.cfg_rarities r on r.rarity = c.rarity
                 left join public.player_state st on st.user_id = x.user_id
                where x.user_id = t),
      'jetty', (select jsonb_build_object('caught', coalesce(sum(b.qty), 0), 'kinds', count(*), 'unsold', coalesce(sum(b.worth), 0))
                  from private.jetty_bag b where b.uid = t),
      'streak', (select jsonb_build_object('lastDay', l.last_day, 'streak', l.streak) from private.login_streak l where l.uid = t),
      'transactions', (select coalesce(jsonb_agg(jsonb_build_object('id', c.id, 'delta', c.delta, 'balance', c.balance_after,
                  'reason', c.reason, 'ref', c.ref, 'admin', c.admin_grant, 'at', private.ms(c.created_at)) order by c.id desc), '[]')
                  from (select * from public.coin_transactions where user_id = t order by id desc limit 50) c));

  when 'transactions' then
    lim := greatest(1, least(coalesce((a->>'limit')::int, 100), 200));
    return jsonb_build_object('rows', coalesce((select jsonb_agg(jsonb_build_object('id', c.id, 'publicId', p.public_id,
              'username', p.username, 'delta', c.delta, 'balance', c.balance_after, 'reason', c.reason, 'ref', c.ref,
              'admin', c.admin_grant, 'at', private.ms(c.created_at)) order by c.id desc)
      from (select * from public.coin_transactions c0
             where (t is null or c0.user_id = t) and (coalesce(a->>'reason', '') = '' or c0.reason = a->>'reason')
             order by c0.id desc limit lim) c
      join public.player_profiles p on p.user_id = c.user_id), '[]'));

  when 'reports' then
    return jsonb_build_object('rows', coalesce((select jsonb_agg(x order by x.id desc) from (
      select r.id, r.message_id as "messageId", m.body, m.hidden, r.reason, private.ms(r.created_at) as at,
             pa.public_id as "authorId", pa.username as author, pr.public_id as "reporterId", pr.username as reporter
        from public.chat_reports r join public.chat_messages m on m.id = r.message_id
        join public.player_profiles pa on pa.user_id = m.user_id
        join public.player_profiles pr on pr.user_id = r.reporter_id
       order by r.id desc limit 50) x), '[]'));

  when 'log' then
    return jsonb_build_object('rows', coalesce((select jsonb_agg(x order by x.id desc) from (
      select l.id, l.action, l.minutes, l.reason, l.message_id as "messageId", private.ms(l.created_at) as at,
             pt.public_id as "targetId", pt.username as target
        from private.moderation_log l left join public.player_profiles pt on pt.user_id = l.target_id
       order by l.id desc limit 60) x), '[]'));

  when 'announce' then
    txt := btrim(coalesce(a->>'text', ''));
    if char_length(txt) not between 1 and 200 then return jsonb_build_object('error', 'Pengumuman mesti 1 hingga 200 aksara.'); end if;
    mins := greatest(5, least(coalesce((a->>'minutes')::int, 60), 10080));
    insert into private.server_notices (body, created_by, expires_at) values (txt, uid, now() + make_interval(mins => mins));
    insert into private.moderation_log (admin_id, action, minutes, reason) values (uid, 'announce', mins, txt);

  when 'clear_notice' then
    update private.server_notices set expires_at = now() where expires_at > now();
    insert into private.moderation_log (admin_id, action) values (uid, 'clear_notice');

  when 'maintenance' then
    txt := left(btrim(coalesce(a->>'message', '')), 200);
    update public.cfg_game set value = jsonb_build_object('on', coalesce((a->>'on')::boolean, false), 'message', txt)
     where key = 'maintenance';
    insert into private.moderation_log (admin_id, action, reason)
    values (uid, case when coalesce((a->>'on')::boolean, false) then 'maintenance_on' else 'maintenance_off' end, nullif(txt, ''));

  when 'test_flag' then
    if t is null then return jsonb_build_object('error', 'Pemain tidak dijumpai.'); end if;
    update public.player_profiles set is_test = coalesce((a->>'on')::boolean, false) where user_id = t;
    delete from private.leaderboard_cache;  -- rankings refresh straight away
    insert into private.moderation_log (admin_id, action, target_id)
    values (uid, case when coalesce((a->>'on')::boolean, false) then 'test_on' else 'test_off' end, t);
    return jsonb_build_object('ok', true, 'player', private.admin_row(t));

  else
    raise exception 'invalid_request';
  end case;
  return jsonb_build_object('ok', true, 'status', public.server_status());
end $$;
revoke all on function public.admin(text, jsonb) from public;
do $$ begin
  execute 'revoke all on function public.admin(text, jsonb) from anon';
  execute 'grant execute on function public.admin(text, jsonb) to authenticated';
exception when undefined_object then null; end $$;

-- Daily at 04:17 Malaysia time (20:17 UTC), where pg_cron is available (Supabase).
do $$
begin
  if exists (select 1 from pg_available_extensions where name = 'pg_cron') then
    create extension if not exists pg_cron;
    perform cron.unschedule(jobid) from cron.job where jobname = 'fruitmy-daily-backup';
    perform cron.schedule('fruitmy-daily-backup', '17 20 * * *', 'select private.take_backup(''auto'')');
  end if;
end $$;
-- The first backup, straight away.
select private.take_backup('auto');
