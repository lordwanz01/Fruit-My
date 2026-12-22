-- Test fixture: the original Phase 2B values (eggs 10, Common grows 30 s, old prices),
-- so the mechanics tests that follow do not depend on today's prices.
-- Economy v2 values themselves are checked in economy_v2_test.sql, before this runs.
update public.cfg_plots set unlock_price = case plot when 5 then 10000 when 6 then 50000 when 7 then 250000
  when 8 then 1000000 when 9 then 100000000 else unlock_price end;
update public.cfg_eggs set price = 10;
update public.cfg_rarities set growth_sec = case rarity when 'common' then 30 when 'uncommon' then 60 when 'rare' then 180
  when 'epic' then 900 when 'legendary' then 3600 when 'mythic' then 7200 when 'secret' then 21600 end;
update public.cfg_tutorial_steps set reward_coins = 10 where step = 'eggs';
update public.cfg_game set value = '{"common":2,"uncommon":3,"rare":5,"epic":10,"legendary":30,"mythic":100,"secret":500}' where key = 'pet_sell_coins';
update public.cfg_game set value = '[1,2,4,8,24,60,150]' where key = 'jetty_fish_coins';
update public.cfg_game set value = '[50,75,100,150,200,250,500]' where key = 'daily_login_rewards';
update public.cfg_game set value = '[{"id":"catch","goal":10,"reward":20},{"id":"rare","goal":1,"reward":30},{"id":"combo","goal":5,"reward":40}]' where key = 'jetty_missions';
update public.cfg_game set value = '{"5":3,"10":8,"20":20,"30":30}' where key = 'jetty_combo_bonus';
update public.cfg_game set value = '150' where key = 'jetty_combo_daily_cap';
update public.cfg_game set value = 'false' where key = 'first_egg_free';
select 'ok - fixture: original Phase 2B values loaded for the mechanics tests below';
