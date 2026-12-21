-- Throwaway test DB only: rankings and the 7-day login reward (20261231000000_ranking_daily.sql).
begin;
do $$
declare
 a uuid:=gen_random_uuid(); b uuid:=gen_random_uuid(); t uuid:=gen_random_uuid(); x uuid:=gen_random_uuid();
 r jsonb; req uuid; c0 bigint; pa bigint; pb bigint; pt bigint; px bigint;
 rk jsonb;
begin
 assert not has_function_privilege('anon','public.leaderboard(text)','execute');
 assert not has_function_privilege('anon','public.daily_reward(boolean,uuid)','execute');
 insert into auth.users(id) values(a),(b),(t),(x);
 foreach req in array array[a,b,t,x] loop
   perform set_config('request.jwt.claims',json_build_object('sub',req,'role','authenticated')::text,true);
   perform public.game_load();
 end loop;
 update public.player_profiles set is_test=true where user_id=t;
 select public_id into pa from public.player_profiles where user_id=a; select public_id into pb from public.player_profiles where user_id=b;
 select public_id into pt from public.player_profiles where user_id=t; select public_id into px from public.player_profiles where user_id=x;
 delete from private.leaderboard_cache;
 update public.player_state set rolls=500, coins=900 where user_id=a;
 update public.player_state set rolls=300, coins=100000 where user_id=b;
 update public.player_state set rolls=9999, coins=9999999 where user_id=t;         -- test account: hidden
 update public.player_state set rolls=7000 where user_id=x;
 insert into private.sanctions(user_id, banned_until) values (x, now()+interval '1 day');  -- banned: hidden
 -- b's coins are mostly an admin grant: only earned coins count
 perform private.add_coins(b, 99950, 'admin_grant', null, null, true);
 perform set_config('request.jwt.claims',json_build_object('sub',a,'role','authenticated')::text,true);
 r:=public.leaderboard('rolls');
 -- rank of a public id on a board answer (null = not listed)
 rk:=(select jsonb_object_agg(e->>'publicId',e) from jsonb_array_elements(r->'rows') e);
 assert rk ? pa::text and rk ? pb::text and not rk ? pt::text and not rk ? px::text, r::text;
 assert (rk->pa::text->>'rank')::int < (rk->pb::text->>'rank')::int and (rk->pa::text->>'self')::boolean;
 assert r#>>'{me,rank}'=rk->pa::text->>'rank';
 r:=public.leaderboard('richest');
 rk:=(select jsonb_object_agg(e->>'publicId',e) from jsonb_array_elements(r->'rows') e);
 assert (rk->pa::text->>'value')::numeric=900 and (rk->pb::text->>'value')::numeric=100000 and not rk ? pt::text, r::text;
 -- the cache serves the same answer for a minute, then refreshes
 update public.player_state set rolls=100 where user_id=a;
 r:=public.leaderboard('rolls');
 assert (select e->>'value' from jsonb_array_elements(r->'rows') e where e->>'publicId'=pa::text)='500';
 update private.leaderboard_cache set made_at=now()-interval '2 minutes' where board='rolls';
 r:=public.leaderboard('rolls');
 assert (select e->>'value' from jsonb_array_elements(r->'rows') e where e->>'publicId'=pa::text)='100';
 -- collection: points by fruit rarity; pets: distinct pets
 insert into public.player_discoveries(user_id,fruit_id,mutation) select a,id,'normal' from public.cfg_fruits where rarity in ('common','epic') limit 3;
 assert public.leaderboard('collection')#>>'{me,rank}' is not null;
 assert public.leaderboard('pets')#>>'{me,rank}' is null;
 begin perform public.leaderboard('coins_hack'); assert false; exception when others then assert sqlerrm='invalid_request'; end;
 -- Jeti weekly board and the champion badge for a finished week
 insert into private.jetty_player(uid) values(a),(b);
 insert into private.jetty_week(uid,week,best,item) values(a,private.jetty_week_start(),700,9),(b,private.jetty_week_start(),400,3),
   (b,private.jetty_week_start()-7,999,12),(a,private.jetty_week_start()-7,500,2);
 r:=public.leaderboard('jetty');
 assert (select e#>>'{extra,item}' from jsonb_array_elements(r->'rows') e where e->>'publicId'=pa::text)='9' and r->'weekEnds' is not null, r::text;
 assert not (private.jetty_badges(a) @> '[8]') and private.jetty_badges(b) @> '[8]';
 -- login reward: day 1 once per day, then the streak, reset after a missed day, cycle after day 7
 c0:=(select coins from public.player_state where user_id=a);
 r:=public.daily_reward(false);
 assert r->>'day'='1' and r->>'claimed'='false', r::text;
 req:=gen_random_uuid();
 r:=public.daily_reward(true,req);
 assert r->>'gained'='50' and (r->>'coins')::bigint=c0+50, r::text;
 r:=public.daily_reward(true,gen_random_uuid());
 assert r->>'gained'='0' and r->>'claimed'='true' and r->>'day'='1';
 update private.login_streak set last_day=last_day-1 where uid=a;            -- next day
 assert public.daily_reward(true,gen_random_uuid())->>'gained'='75';
 update private.login_streak set last_day=last_day-2 where uid=a;            -- missed a day
 r:=public.daily_reward(true,gen_random_uuid());
 assert r->>'day'='1' and r->>'gained'='50', r::text;
 update private.login_streak set last_day=last_day-1, streak=7 where uid=a;  -- after day 7
 assert public.daily_reward(true,gen_random_uuid())->>'day'='1';
 assert (select count(*) from public.coin_transactions where user_id=a and reason='daily_login')=4;
 raise notice 'ok - rankings: test/banned hidden, admin coins excluded, 60 s cache, weekly Jeti champion; login reward once a day with streak';
end $$;
rollback;
