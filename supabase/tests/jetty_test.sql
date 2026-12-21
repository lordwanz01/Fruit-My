-- Throwaway test DB only, after supabase_stub.sql and all migrations (Jeti: 20261229000000_jeti_rimba.sql).
begin;
do $$
declare
 u uuid:=gen_random_uuid(); r jsonb; a jsonb; resp jsonb; k int;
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
 raise notice 'ok - jetty: server prize, replayed trace, catch, sale to coins, rank, news, global chat';
end $$;
rollback;
