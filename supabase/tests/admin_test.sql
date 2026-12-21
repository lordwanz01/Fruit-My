-- Throwaway test DB only: owner admin panel, announcements, maintenance (20270101000000_admin_panel.sql).
begin;
do $$
declare
 o uuid:=gen_random_uuid(); p uuid:=gen_random_uuid(); r jsonb; po bigint; pp bigint; failed boolean;
begin
 assert not has_function_privilege('anon','public.admin(text,jsonb)','execute');
 assert has_function_privilege('anon','public.server_status()','execute');
 insert into auth.users(id, is_anonymous) values(o,false),(p,true);
 perform set_config('request.jwt.claims',json_build_object('sub',p,'role','authenticated')::text,true); perform public.game_load();
 perform set_config('request.jwt.claims',json_build_object('sub',o,'role','authenticated')::text,true); perform public.game_load();
 select public_id into po from public.player_profiles where user_id=o; select public_id into pp from public.player_profiles where user_id=p;

 -- a normal player is refused everything but whoami, and cannot change anything
 perform set_config('request.jwt.claims',json_build_object('sub',p,'role','authenticated')::text,true);
 assert public.admin('whoami')->>'admin'='false';
 assert public.admin('overview')->>'error' is not null;
 assert public.admin('maintenance', '{"on":true}')->>'error' is not null;
 assert public.admin('announce', '{"text":"hack"}')->>'error' is not null;
 assert public.admin('test_flag', jsonb_build_object('publicId',pp,'on',true))->>'error' is not null;
 assert (private.cfg('maintenance')->>'on')::boolean = false;
 assert not exists (select 1 from private.server_notices);
 assert not (select is_test from public.player_profiles where user_id=p);

 -- the owner
 insert into private.admins(user_id) values (o);
 perform set_config('request.jwt.claims',json_build_object('sub',o,'role','authenticated')::text,true);
 assert public.admin('whoami')->>'admin'='true';
 r:=public.admin('overview');
 assert (r->>'players')::int>=2 and r ? 'reasons24h' and r ? 'topEarners24h' and r#>>'{status,maintenance,on}'='false', r::text;
 r:=public.admin('search', jsonb_build_object('q',pp::text));
 assert jsonb_array_length(r->'rows')=1 and r#>>'{rows,0,guest}'='true', r::text;
 r:=public.admin('player', jsonb_build_object('publicId',pp));
 assert r->>'coins'='0' and jsonb_array_length(r->'seeds')=1 and jsonb_array_length(r->'plots')=9 and r ? 'transactions', r::text;
 assert public.admin('player', '{"publicId":999999999}')->>'error' is not null;
 failed:=false; begin perform public.admin('player', '{"publicId":"1 or 1=1"}'); exception when others then failed:=true; end; assert failed;
 failed:=false; begin perform public.admin('nope'); exception when others then failed:=true; end; assert failed;
 assert jsonb_typeof(public.admin('transactions')->'rows')='array';
 assert jsonb_typeof(public.admin('reports')->'rows')='array';

 -- announcement: shown by server_status, then cleared
 assert public.admin('announce', '{"text":""}')->>'error' is not null;
 r:=public.admin('announce', '{"text":"Event durian malam ini!","minutes":30}');
 assert r->>'ok'='true' and r#>>'{status,notice,text}'='Event durian malam ini!', r::text;
 assert public.server_status()#>>'{notice,text}'='Event durian malam ini!';
 perform public.admin('clear_notice');
 assert public.server_status()->'notice'='null'::jsonb or public.server_status()->>'notice' is null;

 -- test flag hides a player from rankings
 r:=public.admin('test_flag', jsonb_build_object('publicId',pp,'on',true));
 assert r#>>'{player,test}'='true' and (select is_test from public.player_profiles where user_id=p);
 perform public.admin('test_flag', jsonb_build_object('publicId',pp,'on',false));

 -- maintenance: players are refused, the owner still works, then back to normal
 perform public.admin('maintenance', '{"on":true,"message":"Kemas kini server, 10 minit"}');
 assert public.server_status()#>>'{maintenance,message}'='Kemas kini server, 10 minit';
 assert public.game_load() ? 'state';            -- owner
 perform set_config('request.jwt.claims',json_build_object('sub',p,'role','authenticated')::text,true);
 failed:=false; begin perform public.game_load(); exception when others then failed:=sqlerrm='maintenance'; end; assert failed;
 failed:=false; begin perform public.heartbeat(); exception when others then failed:=sqlerrm='maintenance'; end; assert failed;
 perform set_config('request.jwt.claims',json_build_object('sub',o,'role','authenticated')::text,true);
 perform public.admin('maintenance', '{"on":false}');
 perform set_config('request.jwt.claims',json_build_object('sub',p,'role','authenticated')::text,true);
 assert public.game_load() ? 'state';

 -- every change is in the log
 assert (select count(*) from private.moderation_log where admin_id=o and action in
   ('announce','clear_notice','test_flag','test_on','test_off','maintenance_on','maintenance_off'))=6;
 perform set_config('request.jwt.claims',json_build_object('sub',o,'role','authenticated')::text,true);
 assert jsonb_array_length(public.admin('log')->'rows')>=6;
 raise notice 'ok - admin panel: owner only, read tools, announcements, test flag, maintenance mode, all logged';
end $$;
rollback;
