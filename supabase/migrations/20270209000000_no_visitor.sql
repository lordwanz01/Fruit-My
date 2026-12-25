-- ============================================================================
-- FRUIT MY · No more garden visitor (owner request 2026-12-25)
-- The animals left the garden, so their mission leaves the daily pool too, and the
-- server action behind them gives nothing any more. Other missions keep goal and reward.
-- ============================================================================
update public.cfg_game
   set value = (select jsonb_agg(e.v order by e.i) from jsonb_array_elements(value) with ordinality e(v, i) where e.v->>'id' <> 'visitor')
 where key = 'garden_missions' and value @> '[{"id":"visitor"}]'::jsonb;
update public.cfg_game set value = '0' where key = 'visitor_daily';
