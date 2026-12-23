-- FRUIT MY · Coin history for the player (owner request 2026-12-23).
-- Read-only: a player sees their own coin movements, newest first, 30 at a time.
-- Owner test grants are shown too (it is the player's own balance).
create index if not exists coin_transactions_user_id_idx on public.coin_transactions (user_id, id desc);

create or replace function public.coin_history(p_before bigint default null) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare u uuid := private.require_user();
begin
  if not private.rate_ok(u, 'coin_history', 30, interval '1 minute') then
    return jsonb_build_object('error', 'Terlalu banyak permintaan. Perlahan sedikit.');
  end if;
  return jsonb_build_object('list', (select coalesce(jsonb_agg(jsonb_build_object(
      'id', t.id, 'delta', t.delta, 'balance', t.balance_after, 'reason', t.reason,
      'at', private.ms(t.created_at)) order by t.id desc), '[]')
    from (select * from public.coin_transactions
           where user_id = u and (p_before is null or id < p_before)
           order by id desc limit 30) t));
end $$;
revoke all on function public.coin_history(bigint) from public, anon;
grant execute on function public.coin_history(bigint) to authenticated;
