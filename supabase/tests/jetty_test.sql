-- Throwaway test DB only, after supabase_stub.sql and all migrations (Jeti: 20261229000000_jeti_rimba.sql, 20261230000000_jeti_daily.sql).
begin;
-- Plays a fight well (follows the target, eases off before the line snaps), like play/v1/jeti/catalog.js.
create function pg_temp.win_trace(tok uuid, lvl int) returns text language plpgsql as $f$
-- A careful player: follows the target, eases off before the line snaps, stops when the meter is full.
declare h text := replace(tok::text, '-', ''); seg int := case when lvl < 2 then 0 when lvl = 2 then 36 when lvl = 3 then 30 else 26 end;
  k int; ss int[] := '{}'; sd int[] := '{}'; pos numeric := 50; ten int := 0; meter int := 300; tr text := '';
  off int; surge boolean; held boolean; tgt numeric; i int;
begin
  if seg > 0 then
    k := 0;
    while 6 + k * seg <= 600 loop
      ss := ss || (6 + k * seg + (position(substr(h, k % 8 + 1, 1) in '0123456789abcdef') - 1) % (seg - 5));
      sd := sd || (case when (position(substr(h, k % 8 + 9, 1) in '0123456789abcdef') - 1) % 2 = 1 then -1 else 1 end);
      k := k + 1;
    end loop;
  end if;
  for i in 1 .. 600 loop
    exit when meter >= 1000;
    off := 0; surge := false;
    for k in 1 .. coalesce(array_length(ss, 1), 0) loop
      if i >= ss[k] and i < ss[k] + 5 then surge := true; off := sd[k] * (((8 + lvl) * (array[1,2,2,2,1])[i - ss[k] + 1]) / 2); end if;
    end loop;
    tgt := greatest(16, least(84, 50 + round((4 + 2 * lvl) * sin(i * (0.09 + 0.018 * lvl))) + off));
    held := pos < tgt and ten + 10 + lvl < 100;
    tr := tr || case when held then '1' else '0' end;
    pos := greatest(0, least(100, pos + (case when held then 1 else -1 end) * (3 + 0.5 * lvl)));
    ten := greatest(0, least(100, ten + case when held then 4 + lvl / 2 + case when surge then 3 else 0 end else -(9 + lvl) end));
    meter := greatest(0, least(1000, meter + case when abs(pos - tgt) <= (case when lvl < 4 then 16 - 1.5 * lvl else 15 - lvl end)
      then (case when lvl < 4 then 24 - 3 * lvl else 15 - lvl end) else -(case when lvl < 4 then 8 + lvl else 6 end) end));
  end loop;
  return tr;
end $f$;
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
   a:=jsonb_build_object('request',gen_random_uuid(),'token',r->>'token','trace',case when k=0 then repeat('01',15) when k=1 then repeat('0',50) when k=24 then pg_temp.win_trace((r->>'token')::uuid,4) when k in (22,29) then pg_temp.win_trace((r->>'token')::uuid,6) else repeat('01',25) end);
   assert public.jetty('finish',a) ? 'error';
   update private.jetty_player set hook_at=clock_timestamp()-(length(a->>'trace')*100+100)*interval '1 millisecond',prize=k,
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
   update private.jetty_player set hook_at=clock_timestamp()-interval '3.1 seconds',prize=0,difficulty=0 where uid=u;
   resp:=public.jetty('finish',jsonb_build_object('request',gen_random_uuid(),'token',r->>'token','trace',repeat('01',15)));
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
 update private.jetty_player set hook_at=clock_timestamp()-interval '3.1 seconds',prize=0,difficulty=0 where uid=u;
 resp:=public.jetty('finish',jsonb_build_object('request',gen_random_uuid(),'token',r->>'token','trace',repeat('01',15)));
 assert resp->>'combo'='10' and resp->>'bonus'='1', resp::text;
 -- no rest after a fight: cast again at once; but not again while that cast waits for its bite
 r:=public.jetty('cast',jsonb_build_object('request',gen_random_uuid()));
 assert not r ? 'error';
 -- casting again while it waits for the bite resumes the same cast (no reroll)
 resp:=public.jetty('cast',jsonb_build_object('request',gen_random_uuid()));
 assert resp->>'token'=r->>'token' and resp->>'level'=r->>'level' and resp->>'resumed'='true' and (resp->>'wait')::int<=(r->>'wait')::int, resp::text;
 update private.jetty_player set hook_at=clock_timestamp()-interval '0.1 seconds' where uid=u;
 assert not public.jetty('cast',jsonb_build_object('request',gen_random_uuid())) ? 'error';
 assert (select combo from private.jetty_player where uid=u)=0;  -- that cast was abandoned
 update private.jetty_player set token=null,combo=10 where uid=u;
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
 -- aquarium: up to 3 different caught items, shown to anyone by public id
 assert public.jetty('aquarium',jsonb_build_object('request',gen_random_uuid(),'items','[0,0]'::jsonb)) ? 'error';
 assert public.jetty('aquarium',jsonb_build_object('request',gen_random_uuid(),'items','[0,1,2,3]'::jsonb)) ? 'error';
 assert public.jetty('aquarium',jsonb_build_object('request',gen_random_uuid(),'items','[5]'::jsonb)) ? 'error';
 assert public.jetty('aquarium',jsonb_build_object('request',gen_random_uuid(),'items','["x"]'::jsonb)) ? 'error';
 r:=public.jetty('aquarium',jsonb_build_object('request',gen_random_uuid(),'items','[22,0]'::jsonb));
 assert r->'aquarium'->0->>'id'='22' and r->'aquarium'->1->>'id'='0' and (r->'aquarium'->0->>'best')::int>0, r->>'aquarium';
 assert public.jetty('tank',jsonb_build_object('publicId',(select public_id from public.player_profiles where user_id=u)::text))->'aquarium'=r->'aquarium';
 assert public.jetty('tank','{"publicId":"999999999"}')->'aquarium'='[]'::jsonb;
 -- nothing chosen: the 3 rarest catches are shown (Secret 22 heaviest first, Secret 29, Legendary 24)
 r:=public.jetty('aquarium',jsonb_build_object('request',gen_random_uuid(),'items','[]'::jsonb));
 assert (select jsonb_agg(x->'id') from jsonb_array_elements(r->'aquarium') x)='[22,29,24]'::jsonb, r->>'aquarium';
 assert public.jetty('tank',jsonb_build_object('publicId',(select public_id from public.player_profiles where user_id=u)::text))->'aquarium'=r->'aquarium';
 raise notice 'ok - jetty: no rest between casts (a cast before the bite resumes it); aquarium of up to 3 caught items or the 3 rarest, public by id';
 raise notice 'ok - jetty daily: missions once per day, combo milestones with cap, abandoned cast resets combo, badges';
 raise notice 'ok - jetty: bite comes after 4 to 9 seconds';
 raise notice 'ok - jetty: server prize, replayed trace, catch, sale to coins, rank, news, global chat';
end $$;
rollback;
