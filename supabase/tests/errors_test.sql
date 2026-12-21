-- Throwaway test DB only: browser error reports (20270102000000_error_reports.sql).
begin;
do $$
declare o uuid:=gen_random_uuid(); p uuid:=gen_random_uuid(); r jsonb; i int; failed boolean;
begin
 assert not has_function_privilege('anon','public.report_error(text,text,text,text,text,text)','execute');
 insert into auth.users(id) values(o),(p);
 perform set_config('request.jwt.claims',json_build_object('sub',p,'role','authenticated')::text,true);
 perform public.game_load();
 -- the same error 3 times is one row with 3 hits; long text is cut
 for i in 1..3 loop perform public.report_error('error','TypeError: x is undefined','hud.js:10:5','at a\nat b','/play/','UA'); end loop;
 assert (select hits from private.client_errors where user_id=p)=3;
 perform public.report_error('weird-kind',repeat('z',900));
 assert (select kind from private.client_errors where length(message)=300)='error';
 assert public.report_error('error','')->>'ok'='false';
 -- 30 per 10 minutes
 for i in 1..40 loop perform public.report_error('error','spam '||i); end loop;
 assert (select count(*) from private.client_errors where user_id=p) < 32;
 -- players cannot read them through the admin tools
 assert public.admin('errors')->>'error' is not null;
 -- the owner can, grouped, and can clear them (logged)
 insert into private.admins(user_id) values (o);
 perform set_config('request.jwt.claims',json_build_object('sub',o,'role','authenticated')::text,true);
 perform public.game_load();
 r:=public.admin('errors');
 assert (select (e->>'hits')::int from jsonb_array_elements(r->'rows') e where e->>'message'='TypeError: x is undefined')=3, r::text;
 assert (public.admin('overview')->>'errors24h')::int>=3;
 perform public.admin('clear_errors');
 assert not exists (select 1 from private.client_errors);
 assert exists (select 1 from private.moderation_log where action='clear_errors');
 raise notice 'ok - error reports: grouped repeats, length and rate limits, owner-only view, clear logged';
end $$;
rollback;
