-- FRUIT MY · Economy monitoring for the owner (owner request 2026-12-23).
-- Admin tab "Ekonomi": 14 days of coins in/out, new and active players, where coins
-- come from and go to (7 days), the richest players, and warning flags for players
-- whose garden income is above what their garden can produce. Test accounts excluded.

create index if not exists coin_transactions_created_idx on public.coin_transactions (created_at);

create or replace function private.admin_economy() returns jsonb
language sql stable set search_path = '' as $$
  with real_players as (select user_id, public_id, username, created_at from public.player_profiles where not is_test),
  days as (
    select generate_series(((now() at time zone 'Asia/Kuala_Lumpur')::date - 13), (now() at time zone 'Asia/Kuala_Lumpur')::date, interval '1 day')::date as d
  ),
  tx as (
    select (t.created_at at time zone 'Asia/Kuala_Lumpur')::date as d, t.user_id, t.delta, t.reason, t.admin_grant
      from public.coin_transactions t join real_players p on p.user_id = t.user_id
     where t.created_at > now() - interval '15 days'
  ),
  harvest24 as (
    select user_id, sum(delta) as got from public.coin_transactions
     where reason = 'harvest' and created_at > now() - interval '24 hours' group by user_id
  ),
  garden as (
    select user_id, sum(rate) as rate10 from public.player_plots where fruit_id is not null group by user_id
  )
  select jsonb_build_object(
    'days', (select jsonb_agg(jsonb_build_object(
        'day', d.d,
        'newPlayers', (select count(*) from real_players p where (p.created_at at time zone 'Asia/Kuala_Lumpur')::date = d.d),
        'active', (select count(distinct user_id) from tx where tx.d = d.d),
        'in', (select coalesce(sum(delta), 0) from tx where tx.d = d.d and delta > 0 and not admin_grant),
        'out', (select coalesce(-sum(delta), 0) from tx where tx.d = d.d and delta < 0)) order by d.d desc) from days d),
    'reasons7d', (select coalesce(jsonb_agg(r order by abs(r.total) desc), '[]') from (
        select reason, count(*) as n, sum(delta) as total from tx where d > (now() at time zone 'Asia/Kuala_Lumpur')::date - 7
         group by reason) r),
    'richest', (select coalesce(jsonb_agg(x order by x.coins desc), '[]') from (
        select p.public_id as "publicId", p.username, s.coins, s.rolls,
               floor(extract(epoch from now() - p.created_at) / 3600)::int as "ageHours"
          from public.player_state s join real_players p on p.user_id = s.user_id order by s.coins desc limit 10) x),
    'median', (select coalesce(percentile_disc(0.5) within group (order by s.coins), 0)
                 from public.player_state s join real_players p on p.user_id = s.user_id),
    'flags', (select coalesce(jsonb_agg(f order by f.ratio desc), '[]') from (
        select p.public_id as "publicId", p.username, h.got,
               round(coalesce(g.rate10, 0) * 8640)::bigint as "maxDay",
               round(h.got / greatest(coalesce(g.rate10, 0) * 8640, 1), 2) as ratio
          from harvest24 h join real_players p on p.user_id = h.user_id left join garden g on g.user_id = h.user_id
         where h.got > greatest(coalesce(g.rate10, 0) * 8640 * 1.5, 500)
         order by ratio desc limit 20) f))
$$;
revoke all on function private.admin_economy() from public;

do $$
declare d text; n text;
begin
  d := pg_get_functiondef('public.admin(text,jsonb)'::regprocedure);
  if position('admin_economy' in d) = 0 then
    n := replace(d, E'  when ''errors'' then\n', E'  when ''economy'' then\n    return private.admin_economy();\n  when ''errors'' then\n');
    if n = d then raise exception 'admin patch did not apply'; end if;
    execute n;
  end if;
end $$;
