create table private.cave_player (
 uid uuid primary key references auth.users(id) on delete cascade,
 taps bigint not null default 0,
 counts bigint[] not null default array_fill(0::bigint,array[11]),
 last_item int
);
alter table private.cave_player enable row level security;
revoke all on private.cave_player from public,anon,authenticated;
create function public.cave_step(p_session uuid,p_taps bigint)
returns jsonb language plpgsql security definer set search_path='' as $$
declare u uuid:=private.require_user(); r private.cave_player; i int;
begin
 if p_session is null or not private.session_ok(u,p_session::text) then
   return jsonb_build_object('code','session_moved');
 end if;
 if not private.rate_ok(u,'cave',180,interval '1 minute') then
   return jsonb_build_object('error','Tunggu sebentar sebelum cuba lagi.');
 end if;
 insert into private.cave_player(uid) values(u) on conflict do nothing;
 select * into strict r from private.cave_player where uid=u for update;
 -- A stale counter only reads the current state, including after a lost response.
 if p_taps=r.taps then
   r.taps:=r.taps+1;
   if r.taps%3=0 then
     i:=1+width_bucket(floor(random()*1000)::int,array[400,650,800,880,920,945,957,960,985,997]);
     r.counts[i]:=r.counts[i]+1;
     r.last_item:=i-1;
   end if;
   update private.cave_player set taps=r.taps,counts=r.counts,last_item=r.last_item where uid=u;
 end if;
 return jsonb_build_object('taps',r.taps,'counts',r.counts,'item',r.last_item);
end $$;
revoke all on function public.cave_step(uuid,bigint) from public,anon;
grant execute on function public.cave_step(uuid,bigint) to authenticated;