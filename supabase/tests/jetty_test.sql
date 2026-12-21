-- Throwaway test DB only, after supabase_stub.sql and all migrations (Jeti: 20261229000000_jeti_rimba.sql, 20261230000000_jeti_daily.sql).
begin;
do $$
declare
 u uuid:=gen_random_uuid(); r jsonb; a jsonb; resp jsonb; k int; c0 bigint; n int;
begin
 assert not has_function_privilege('anon','public.jetty(text,jsonb)','execute');
 assert has_function_privilege('authenticated','public.jetty(text,jsonb)','execute');
 insert into auth.users(id) values(u);
 perform set_config('request.jwt.claims',json_build_object('sub',u,'role','authenticated')::text,true);
 perform public.game_load();
 assert public.jetty('ready','{}')->>'ok'='true';
 r:=public.jetty('load',jsonb_build_object('request',gen_random_uuid()));
 assert r->'bag'='{}'::jsonb;
 foreach k in array array[0,22,24,29,1] loop
   r:=public.jetty('cast',jsonb_build_object('request',gen_random_uuid()));
   assert (r->>'wait')::int between 4000 and 8999, 'bite wait 4-9 s: '||r::text;
   a:=jsonb_build_object('request',gen_random_uuid(),'token',r->>'token','trace',case when k=0 then repeat('01',13) when k=1 then repeat('0',50) when k=24 then '11001111001100001100001100001100111100111100111100' when k in (22,29) then '11001111001100000011000011001111110011110011000000' else repeat('01',25) end);
   assert public.jetty('finish',a) ? 'error';
   update private.jetty_player set hook_at=clock_timestamp()-(case when k=0 then 2.7 else 6 end)*interval '1 second',prize=k,
     difficulty=case when k=0 then 0 when k=24 then 4 else 6 end where uid=u;
   resp:=public.jetty('finish',a);
   assert (resp ? 'catch')=(k<>1);
   assert public.jetty('finish',a)=resp;
   assert public.jetty('finish',a||jsonb_build_object('request',gen_random_uuid())) ? 'error';
   update private.jetty_player set hook_at=clock_timestamp()-interval '6 seconds' where uid=u;
 end loop;
 assert jsonb_array_length(public.jetty('rank','{}')->'rank')>0;
 assert jsonb_array_length(public.jetty('news','{"after":0}')->'news')>=3;
 a:=jsonb_build_object('request',gen_random_uuid(),'version',4);
 r:=public.jetty('sell',a);
 assert r->>'gain'='151';
 assert public.jetty('sell',a)=r;
 assert r#>>'{bag,22,qty}'='0' and r#>>'{bag,24,qty}'='1' and r#>>'{bag,29,qty}'='1';
 assert (select count(*) from public.coin_transactions where user_id=u and reason='jetty_sale')=1;
 assert jsonb_array_length(public.jetty('rank','{}')->'rank')>0;
 -- Legendary+ catches also reach the global chat
 assert (select count(*) from public.rare_finds where user_id=u and kind='jetty')>=3;
 assert public.chat_recent()->'rare'->-1->>'kind'='jetty';

 -- ---- daily missions, combo, badges
 r:=public.jetty('load',jsonb_build_object('request',gen_random_uuid()));
 assert r#>>'{daily,catch}'='4' and r#>>'{daily,rare}'='3' and r#>>'{daily,combo}'='4' and r->>'combo'='0', r::text;
 assert r#>>'{badges}'='[]';
 c0:=(select coins from public.player_state where user_id=u);
 a:=jsonb_build_object('request',gen_random_uuid(),'mission','rare');
 r:=public.jetty('claim',a);
 assert r->>'reward'='30' and (r->>'coins')::bigint=c0+30, r::text;
 assert public.jetty('claim',a)=r;                                   -- replay: same answer, paid once
 assert public.jetty('claim',a||jsonb_build_object('request',gen_random_uuid()))->>'error' like '%sudah dituntut%';
 assert public.jetty('claim',jsonb_build_object('request',gen_random_uuid(),'mission','catch'))->>'error'='Misi belum selesai.';
 assert public.jetty('claim',jsonb_build_object('request',gen_random_uuid(),'mission','coins'))->>'error'='Misi tidak wujud.';
 assert (select count(*) from public.coin_transactions where user_id=u and reason='jetty_mission')=1;
 -- five Common catches in a row: combo 5 pays the milestone bonus (3 coins) once
 for n in 1..5 loop
   update private.jetty_player set hook_at=clock_timestamp()-interval '6 seconds' where uid=u;
   r:=public.jetty('cast',jsonb_build_object('request',gen_random_uuid()));
   update private.jetty_player set hook_at=clock_timestamp()-interval '2.7 seconds',prize=0,difficulty=0 where uid=u;
   resp:=public.jetty('finish',jsonb_build_object('request',gen_random_uuid(),'token',r->>'token','trace',repeat('01',13)));
   assert resp->>'combo'=n::text and resp->>'bonus'=case when n=5 then '3' else '0' end, resp::text;
 end loop;
 assert (select sum(delta) from public.coin_transactions where user_id=u and reason='jetty_combo')=3;
 assert public.jetty('claim',jsonb_build_object('request',gen_random_uuid(),'mission','combo'))->>'reward'='40';
 -- an abandoned cast (no finish) breaks the combo
 update private.jetty_player set hook_at=clock_timestamp()-interval '6 seconds' where uid=u;
 perform public.jetty('cast',jsonb_build_object('request',gen_random_uuid()));
 update private.jetty_player set hook_at=clock_timestamp()-interval '6 seconds' where uid=u;
 perform public.jetty('cast',jsonb_build_object('request',gen_random_uuid()));
 assert (select combo from private.jetty_player where uid=u)=0;
 -- daily cap on combo bonuses
 update private.jetty_player set combo=9,combo_bonus_today=149,token=null where uid=u;
 update private.jetty_player set hook_at=clock_timestamp()-interval '6 seconds' where uid=u;
 r:=public.jetty('cast',jsonb_build_object('request',gen_random_uuid()));
 update private.jetty_player set hook_at=clock_timestamp()-interval '2.7 seconds',prize=0,difficulty=0 where uid=u;
 resp:=public.jetty('finish',jsonb_build_object('request',gen_random_uuid(),'token',r->>'token','trace',repeat('01',13)));
 assert resp->>'combo'='10' and resp->>'bonus'='1', resp::text;
 -- next day: missions and the cap start again
 update private.jetty_player set day=day-1 where uid=u;
 r:=public.jetty('load',jsonb_build_object('request',gen_random_uuid()));
 assert r#>>'{daily,catch}'='0' and r#>>'{daily,claimed}'='0' and r->>'combo'='10', r::text;
 -- collection badges: complete the Common set (ids 0-3), visible to other players by public id
 insert into private.jetty_bag(uid,item,qty,best,worth) values(u,2,1,5,0),(u,3,1,5,0) on conflict do nothing;
 insert into private.jetty_bag(uid,item,qty,best,worth) values(u,1,1,5,0) on conflict do nothing;
 assert public.jetty('badges','{}')->'badges'='[0]'::jsonb, public.jetty('badges','{}')::text;
 assert public.jetty('badges',jsonb_build_object('publicId',(select public_id from public.player_profiles where user_id=u)::text))->'badges'='[0]'::jsonb;
 assert public.jetty('badges','{"publicId":"999999999"}')->'badges'='[]'::jsonb;
 raise notice 'ok - jetty daily: missions once per day, combo milestones with cap, abandoned cast resets combo, badges';
 raise notice 'ok - jetty: bite comes after 4 to 9 seconds';
 raise notice 'ok - jetty: server prize, replayed trace, catch, sale to coins, rank, news, global chat';
end $$;
rollback;
