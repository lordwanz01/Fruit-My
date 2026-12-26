-- FRUIT MY · Goal card: sea steps (owner approved 2026-12-26). my_firsts also tells how many kinds of
-- catch the player has and whether they have set a trap and dived. Nothing about the sea while it is closed.
create or replace function public.my_firsts() returns jsonb language plpgsql stable security definer set search_path = '' as $$
declare u uuid := private.require_user();
begin
  return jsonb_build_object(
    'fish', exists (select 1 from private.jetty_bag where uid = u),
    'cave', exists (select 1 from private.cave_player where uid = u and taps > 0),
    'stall', exists (select 1 from private.stall_player where uid = u and served > 0))
  || case when private.sea_visible(u) then jsonb_build_object(
    'kinds', (select count(*) from private.jetty_bag where uid = u),
    'trap', exists (select 1 from private.sea_trap where uid = u) or exists (select 1 from private.jetty_bag where uid = u and item between 38 and 45),
    'dive', exists (select 1 from private.sea_player where uid = u and best_depth > 0)) else '{}' end;
end $$;
revoke all on function public.my_firsts() from public, anon;
grant execute on function public.my_firsts() to authenticated;
