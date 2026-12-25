-- FRUIT MY · easier start (owner approved 2026-12-25: friends did not understand the game).
-- 1. Tutorial: only plant, grow, collect, roll, eggs, hatch are needed, in that order. The other steps stay valid
--    (older open games may still send them) but no longer hold anything up.
-- 2. The very first plant of a player carries one whole coin, so the first coin is there as soon as the fruit is ripe.
-- 3. my_firsts(): what this player has already tried, for the "next goal" card in the garden.
update public.cfg_tutorial_steps c set sort = v.n + 100 from (values
  ('plant', 1), ('grow', 2), ('collect', 3), ('roll', 4), ('eggs', 5), ('hatch', 6),
  ('inventory', 7), ('equip', 8), ('auto', 9), ('rename', 10), ('fish', 11)) v(step, n) where c.step = v.step;
update public.cfg_tutorial_steps set sort = sort - 100 where sort > 100;

create or replace function pg_temp.patch(f regprocedure, mark text, was text, now_ text) returns void language plpgsql as $$
declare d text := pg_get_functiondef(f); n text;
begin
  if position(mark in d) > 0 then return; end if;
  n := replace(d, was, now_);
  if n = d then raise exception 'patch did not apply to %: %', f, was; end if;
  execute n;
end $$;
do $w$ begin
perform pg_temp.patch('public.complete_tutorial_step(text)', 'cfg_step.sort <= 6',
  'if exists (select 1 from public.cfg_tutorial_steps c where c.sort < cfg_step.sort',
  'if cfg_step.sort <= 6 and exists (select 1 from public.cfg_tutorial_steps c where c.sort < cfg_step.sort');
perform pg_temp.patch('private.play_core(uuid,text,jsonb)', 'st.plants_total = 0',
  'mature_at = private.ts(now_ms + private.grow_ms(sd.fruit_id, ab.a_type, ab.a_value)),
      accrual_at = null, earned = 0, partial = 0',
  'mature_at = private.ts(now_ms + private.grow_ms(sd.fruit_id, ab.a_type, ab.a_value)),
      accrual_at = null, partial = 0,
      earned = case when st.plants_total = 0 then (private.cfg(''income_basis_sec''))::bigint * 1000 * 1000 else 0 end');
end $w$;

create or replace function public.my_firsts() returns jsonb language plpgsql stable security definer set search_path = '' as $$
declare u uuid := private.require_user();
begin
  return jsonb_build_object(
    'fish', exists (select 1 from private.jetty_bag where uid = u),
    'cave', exists (select 1 from private.cave_player where uid = u and taps > 0),
    'stall', exists (select 1 from private.stall_player where uid = u and served > 0));
end $$;
revoke all on function public.my_firsts() from public, anon;
grant execute on function public.my_firsts() to authenticated;
