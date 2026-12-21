-- ============================================================================
-- FRUIT MY · Owner can clear the global chat (owner request 2026-12-21)
--
-- Panel Admin -> Server -> "Kosongkan chat global". Everything sent before that
-- moment disappears from every player's chat: messages and rare-find
-- announcements. Messages nobody reported are deleted; reported ones are kept
-- (hidden from chat) so the Reports tab still has the evidence. Rare finds are
-- not deleted: they are only hidden from chat by the cut-off time.
-- chat_recent returns 'clearedAt' so open games wipe their chat at the next poll.
-- ============================================================================
insert into public.cfg_game values
  ('chat_cleared_at', '0', 'Unix ms. Chat lines and announcements from before this are not shown (set by the owner panel).')
on conflict (key) do nothing;

create or replace function private.chat_cutoff() returns timestamptz
language sql stable set search_path = '' as $$
  select to_timestamp(coalesce((private.cfg('chat_cleared_at') #>> '{}')::numeric, 0) / 1000.0)
$$;
revoke all on function private.chat_cutoff() from public;

create or replace function private.admin_chat(p_uid uuid, p_action text) returns jsonb
language plpgsql volatile set search_path = '' as $$
declare cut timestamptz := private.chat_cutoff(); n_del int; n_keep int;
begin
  if p_action = 'chat_info' then
    return jsonb_build_object(
      'messages', (select count(*) from public.chat_messages m where m.created_at > cut and not m.hidden),
      'announcements', (select count(*) from public.rare_finds r where r.found_at > greatest(now() - interval '24 hours', cut)),
      'clearedAt', nullif(private.ms(cut), 0));
  end if;
  -- clear_chat
  delete from public.chat_messages m
   where m.created_at <= now()
     and not exists (select 1 from public.chat_reports r where r.message_id = m.id);
  get diagnostics n_del = row_count;
  select count(*) into n_keep from public.chat_messages m where m.created_at > cut and m.created_at <= now();
  update public.cfg_game set value = to_jsonb(private.ms(now())) where key = 'chat_cleared_at';
  insert into private.moderation_log (admin_id, action, reason)
  values (p_uid, 'clear_chat', n_del || ' mesej dipadam, ' || n_keep || ' mesej dilaporkan disimpan');
  return jsonb_build_object('ok', true, 'deleted', n_del, 'kept', n_keep);
end $$;
revoke all on function private.admin_chat(uuid, text) from public;

-- public.admin() gains chat_info and clear_chat (otherwise unchanged).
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

  when 'chat_info', 'clear_chat' then
    return private.admin_chat(uid, p_action);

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

-- chat_recent hides what came before the owner's clear (otherwise unchanged).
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
      select m.id, jsonb_build_object('id', m.id, 'publicId', p.public_id, 'username', p.username,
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

revoke all on function public.admin(text, jsonb) from public;
do $$ begin
  execute 'revoke all on function public.admin(text, jsonb) from anon';
  execute 'grant execute on function public.admin(text, jsonb) to authenticated';
  execute 'revoke execute on function public.chat_recent(bigint, bigint) from anon';
  execute 'grant execute on function public.chat_recent(bigint, bigint) to authenticated';
exception when undefined_object then null; end $$;
revoke execute on function public.chat_recent(bigint, bigint) from public;
