-- FRUIT MY · Audit fixes 2026-12-24 (owner request). No player data is changed.
-- 1. player_stats and coin_history count their calls (private.rate_ok writes), so they
--    cannot be STABLE: the API runs those read-only and answered 405 to players.
alter function public.player_stats() volatile;
alter function public.coin_history(bigint) volatile;

-- 2. heartbeat locked the profile and then the state; every action locks them the other
--    way round, so a beat during an action could deadlock. Same order everywhere now.
create or replace function public.heartbeat() returns jsonb
language plpgsql security definer set search_path = '' as $$
declare uid uuid := private.require_user();
begin
  -- a beat within 2 minutes of the last one adds the time between them (at most 2 min)
  update public.player_state set
    play_seconds = play_seconds + case when last_beat_at > now() - interval '120 seconds'
                     then least(120, extract(epoch from now() - last_beat_at))::bigint else 0 end,
    last_beat_at = now()
   where user_id = uid and (last_beat_at is null or last_beat_at < now() - interval '45 seconds');
  update public.player_profiles set last_online_at = now()
   where user_id = uid and last_online_at < now() - interval '30 seconds';
  return jsonb_build_object('now', private.ms(now()));
end $$;

-- 3. The same index existed twice.
drop index if exists public.coin_transactions_user_id_idx;
