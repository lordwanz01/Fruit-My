-- Apply once to Fruit My SG after Phase 3. No changes to auth or existing reward pools.
begin;
create table private.jetty_player(
 uid uuid primary key references public.player_state(user_id) on delete cascade,
 version bigint not null default 0, token uuid, hook_at timestamptz, prize int, difficulty int,
 last_request uuid, last_reply jsonb
);
create table private.jetty_bag(
 uid uuid references private.jetty_player on delete cascade,
 item int check(item between 0 and 29), qty int not null check(qty>=0),
 best int not null check(best>=0), worth bigint not null check(worth>=0),
 primary key(uid,item)
);
create index jetty_heaviest on private.jetty_bag(best desc) where item<24;
create table private.jetty_news(
 seq bigint generated always as identity primary key,
 uid uuid references private.jetty_player on delete cascade, item int not null,
 created_at timestamptz not null default now()
);
alter table private.jetty_player enable row level security;
alter table private.jetty_bag enable row level security;
alter table private.jetty_news enable row level security;
revoke all on private.jetty_player,private.jetty_bag,private.jetty_news from public,anon,authenticated;

create function public.jetty(p_action text,p_args jsonb) returns jsonb
language plpgsql security definer set search_path='' as $$
declare
 u uuid:=private.require_user(); j private.jetty_player%rowtype;
 req uuid:=(p_args->>'request')::uuid; result jsonb:='{}'; rows_json jsonb;
 n int; idx int; lvl int; wait_ms int; w int; price int; gain bigint; i int;
 pos numeric:=50; good int:=0; trace text:=p_args->>'trace';
begin
 if p_action='ready' then
   return jsonb_build_object('ok',true,'after',(select coalesce(max(seq),0) from private.jetty_news));
 elsif p_action='news' then
   select jsonb_agg(x order by x.seq) into rows_json from (
     select n1.seq,p.username as name,n1.item as id from private.jetty_news n1
     join public.player_profiles p on p.user_id=n1.uid
     where n1.seq>(p_args->>'after')::bigint and n1.created_at>now()-interval '5 minutes'
       and not private.is_banned(n1.uid) and not private.blocked_between(u,n1.uid)
     order by seq limit 10
   ) x;
   return jsonb_build_object('news',coalesce(rows_json,'[]'));
 elsif p_action='rank' then
   select jsonb_agg(x order by x.weight desc,x.name) into rows_json from (
     select p.username as name,b.item as id,b.best as weight from (
       select distinct on (uid) uid,item,best from private.jetty_bag where item<24 order by uid,best desc,item
     ) b join public.player_profiles p on p.user_id=b.uid
     where not private.is_banned(b.uid) and not private.blocked_between(u,b.uid)
     order by weight desc,name limit 20
   ) x;
   return jsonb_build_object('rank',coalesce(rows_json,'[]'));
 end if;
 if req is null or p_action is null or p_action not in ('load','cast','finish','sell') then raise exception 'invalid_request'; end if;
 insert into private.jetty_player(uid) values(u) on conflict do nothing;
 select * into j from private.jetty_player where uid=u for update;
 if j.last_request=req then return j.last_reply; end if;
 if p_action='cast' then
   if j.hook_at>clock_timestamp()-interval '5 seconds' then
     return jsonb_build_object('error','Tunggu sebentar sebelum baling lagi.');
   end if;
   n:=floor(random()*10000);
   lvl:=case when n<5000 then 0 when n<7700 then 1 when n<9200 then 2 when n<9800 then 3
     when n<9950 then 4 when n<9980 then 5 when n<9985 then 6
     else 4+(array[0,0,0,0,0,0,0,1,1,2])[1+floor(random()*10)::int] end;
   idx:=case when n>=9985 then 24+(lvl-4)*2+(n>=9995)::int
     when lvl<5 then lvl*4+floor(random()*4)::int else 20+(lvl-5)*2+floor(random()*2)::int end;
   wait_ms:=1200+floor(random()*1300)::int;
   update private.jetty_player set token=gen_random_uuid(),prize=idx,difficulty=lvl,
     hook_at=clock_timestamp()+wait_ms*interval '1 millisecond' where uid=u returning * into j;
   result:=jsonb_build_object('token',j.token,'wait',wait_ms,'level',lvl);
 elsif p_action='finish' then
   if j.token is null or j.token is distinct from (p_args->>'token')::uuid
      or trace is null or trace!~'^[01]{26,50}$' or clock_timestamp()<j.hook_at+(length(trace)*100-50)*interval '1 millisecond'
      or clock_timestamp()>j.hook_at+interval '35 seconds' then
     return jsonb_build_object('error','Balingan tamat. Cuba lagi.');
   end if;
   update private.jetty_player set token=null where uid=u;
   idx:=j.prize; lvl:=j.difficulty;
   for i in 1..length(trace) loop
     pos:=greatest(0,least(100,pos+(case when substr(trace,i,1)='1' then 1 else -1 end)*(3+0.5*lvl)));
     if abs(pos-50-round((4+2*lvl)*sin(i*(0.09+0.018*lvl))))<=16-1.5*lvl then good:=good+1; end if;
   end loop;
   if good>=26+round(1.5*lvl) then
     w:=case when idx>=24 then 0 else 1+floor(random()*(array[60,300,170,30,10,180,95,250,620,980,2000,2400,1750,3300,650,4200,850,2500,1400,2000,8000,3100,2200,9500])[idx+1])::int end;
     price:=case when idx>=24 then 0 else (array[1,2,4,8,24,60,150])[lvl+1] end;
     insert into private.jetty_bag as b(uid,item,qty,best,worth) values(u,idx,1,w,price)
       on conflict(uid,item) do update set qty=b.qty+1,best=greatest(b.best,w),worth=b.worth+price;
     update private.jetty_player set version=version+1 where uid=u;
     if lvl>=4 then
       insert into private.jetty_news(uid,item) values(u,idx);
       delete from private.jetty_news where created_at<now()-interval '1 day';
     end if;
     result:=jsonb_build_object('catch',jsonb_build_object('id',idx,'weight',w));
   end if;
 elsif p_action='sell' then
   if j.version is distinct from (p_args->>'version')::bigint then
     return jsonb_build_object('error','Beg berubah. Buka semula Jeti.');
   end if;
   select coalesce(sum(worth),0) into gain from private.jetty_bag where uid=u and item<24;
   if gain>0 then
     perform private.add_coins(u,gain,'jetty_sale',jsonb_build_object('version',j.version),req);
     update public.player_state set revision=revision+1 where user_id=u;
     update private.jetty_bag set qty=0,worth=0 where uid=u and item<24;
     update private.jetty_player set version=version+1 where uid=u;
   end if;
   result:=jsonb_build_object('gain',gain);
 end if;
 if p_action<>'cast' then
   select result||jsonb_build_object('coins',s.coins,'version',f.version,
     'value',(select coalesce(sum(worth),0) from private.jetty_bag where uid=u),
     'bag',(select coalesce(jsonb_object_agg(item,jsonb_build_object('qty',qty,'best',best)),'{}') from private.jetty_bag where uid=u))
   into result from private.jetty_player f join public.player_state s on s.user_id=f.uid where f.uid=u;
 end if;
 if p_action<>'load' then
   update private.jetty_player set last_request=req,last_reply=result where uid=u;
 end if;
 return result;
end $$;
revoke all on function public.jetty(text,jsonb) from public,anon;
grant execute on function public.jetty(text,jsonb) to authenticated;
notify pgrst,'reload schema';
commit;
