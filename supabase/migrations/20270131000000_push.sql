-- FRUIT MY · Phone notifications (Web Push) (owner request 2026-12-23).
-- Players who allow notifications get at most:
--   * "ripe": a Rare-or-slower fruit finished growing while they were away (once per
--     planting, at most one message an hour), and
--   * "daily": today's login reward is waiting (once a day, 10:00-21:00 Malaysia time).
-- Nothing is sent while the player is in the game. The edge function push-send (called
-- by pg_cron every 5 minutes) asks private.push_due() what to send and delivers it with
-- the VAPID key kept in Supabase Vault. Subscriptions that the push service reports gone
-- are deleted.

create table if not exists private.push_subs (
  endpoint text primary key check (endpoint ~ '^https://' and length(endpoint) < 1000),
  uid uuid not null references public.player_state(user_id) on delete cascade,
  p256dh text not null check (length(p256dh) between 40 and 200),
  auth text not null check (length(auth) between 10 and 100),
  created_at timestamptz not null default now()
);
create index if not exists push_subs_uid on private.push_subs (uid);
alter table private.push_subs enable row level security;

create table if not exists private.push_log (
  uid uuid not null references public.player_state(user_id) on delete cascade,
  kind text not null,
  ref text not null,
  sent_at timestamptz not null default now(),
  primary key (uid, kind, ref)
);
create index if not exists push_log_sent on private.push_log (sent_at);
alter table private.push_log enable row level security;

create or replace function public.push_subscribe(p_sub jsonb) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare u uuid := private.require_user();
begin
  if not private.rate_ok(u, 'push', 10, interval '1 hour') then
    return jsonb_build_object('error', 'Terlalu banyak permintaan. Cuba lagi nanti.');
  end if;
  if jsonb_typeof(p_sub->'keys') <> 'object' or coalesce(p_sub->>'endpoint', '') !~ '^https://' then
    return jsonb_build_object('error', 'Langganan tidak sah.');
  end if;
  perform private.ensure_player(u);
  insert into private.push_subs (endpoint, uid, p256dh, auth) values (p_sub->>'endpoint', u, p_sub->'keys'->>'p256dh', p_sub->'keys'->>'auth')
  on conflict (endpoint) do update set uid = excluded.uid, p256dh = excluded.p256dh, auth = excluded.auth, created_at = now();
  -- a few devices per player at most
  delete from private.push_subs where uid = u and endpoint not in
    (select endpoint from private.push_subs where uid = u order by created_at desc limit 3);
  return jsonb_build_object('ok', true);
end $$;
revoke all on function public.push_subscribe(jsonb) from public, anon;
grant execute on function public.push_subscribe(jsonb) to authenticated;

create or replace function public.push_unsubscribe(p_endpoint text) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare u uuid := private.require_user();
begin
  delete from private.push_subs where uid = u and endpoint = p_endpoint;
  return jsonb_build_object('ok', true);
end $$;
revoke all on function public.push_unsubscribe(text) from public, anon;
grant execute on function public.push_unsubscribe(text) to authenticated;

-- What to send now. Marks it sent, so a second call sends nothing new. Service role only.
create or replace function public.push_due() returns jsonb
language plpgsql security definer set search_path = '' as $$
declare out jsonb := '[]'; r record; hr int := extract(hour from now() at time zone 'Asia/Kuala_Lumpur');
begin
  -- ripe fruit (grow time 3 min or more), for players away from the game
  for r in
    select s.uid, count(*) as n, min(f.name) as fruit, string_agg(pl.plot || '@' || private.ms(pl.planted_at), ',') as refs
      from (select distinct uid from private.push_subs) s
      join public.player_profiles pr on pr.user_id = s.uid
      join public.player_plots pl on pl.user_id = s.uid
      join public.cfg_fruits f on f.id = pl.fruit_id
     where pl.fruit_id is not null and pl.grow_ms >= 180000
       and pl.mature_at <= now() and pl.mature_at > now() - interval '2 hours'
       and pr.last_online_at < now() - interval '3 minutes'
       and not exists (select 1 from private.push_log l where l.uid = s.uid and l.kind = 'ripe' and l.ref = pl.plot || '@' || private.ms(pl.planted_at))
       and not exists (select 1 from private.push_log l where l.uid = s.uid and l.kind = 'ripe' and l.sent_at > now() - interval '1 hour')
     group by s.uid
  loop
    insert into private.push_log (uid, kind, ref) select r.uid, 'ripe', x from unnest(string_to_array(r.refs, ',')) x on conflict do nothing;
    out := out || (select coalesce(jsonb_agg(jsonb_build_object('endpoint', p.endpoint, 'p256dh', p.p256dh, 'auth', p.auth,
      'title', 'FRUIT MY',
      'body', case when r.n = 1 then r.fruit || ' anda sudah masak! Kutip coin di kebun.' else r.n || ' buah anda sudah masak! Kutip coin di kebun.' end,
      'tag', 'ripe')), '[]') from private.push_subs p where p.uid = r.uid);
  end loop;

  -- today's login reward, once a day in the daytime
  if hr between 10 and 20 then
    for r in
      select s.uid, case when ls.last_day = private.my_day() - 1 then ls.streak % 7 + 1 else 1 end as day
        from (select distinct uid from private.push_subs) s
        join public.player_profiles pr on pr.user_id = s.uid
        left join private.login_streak ls on ls.uid = s.uid
       where (ls.last_day is null or ls.last_day < private.my_day())
         and pr.last_online_at < now() - interval '1 hour'
         and not exists (select 1 from private.push_log l where l.uid = s.uid and l.kind = 'daily' and l.ref = private.my_day()::text)
    loop
      insert into private.push_log (uid, kind, ref) values (r.uid, 'daily', private.my_day()::text) on conflict do nothing;
      out := out || (select coalesce(jsonb_agg(jsonb_build_object('endpoint', p.endpoint, 'p256dh', p.p256dh, 'auth', p.auth,
        'title', 'FRUIT MY', 'body', 'Ganjaran harian Hari ' || r.day || ' menunggu anda. Jangan putus rantaian!', 'tag', 'daily')), '[]')
        from private.push_subs p where p.uid = r.uid);
    end loop;
  end if;

  delete from private.push_log where sent_at < now() - interval '3 days';
  return out;
end $$;
revoke all on function public.push_due() from public, anon, authenticated;
grant execute on function public.push_due() to service_role;

-- Subscriptions the push service no longer knows (HTTP 404/410). Service role only.
create or replace function public.push_gone(p_endpoints text[]) returns void
language sql security definer set search_path = '' as $$
  delete from private.push_subs where endpoint = any (p_endpoints)
$$;
revoke all on function public.push_gone(text[]) from public, anon, authenticated;
grant execute on function public.push_gone(text[]) to service_role;

-- The sender's keys live in Supabase Vault (encrypted), never in the repository:
-- push_vapid_public, push_vapid_private, push_cron_token. Only the service role
-- (the edge function) can read them.
do $$
begin
  if to_regclass('vault.decrypted_secrets') is not null then
    execute $f$
      create or replace function public.push_config() returns jsonb
      language sql security definer set search_path = '' as $b$
        select jsonb_object_agg(name, decrypted_secret) from vault.decrypted_secrets
         where name in ('push_vapid_public', 'push_vapid_private', 'push_cron_token')
      $b$;
      revoke all on function public.push_config() from public, anon, authenticated;
      grant execute on function public.push_config() to service_role;
    $f$;
  end if;
end $$;
