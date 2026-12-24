-- Audit: functions the API runs read-only (stable/immutable) must not write, directly or through a volatile helper.
do $$
declare bad text; s int; p int; d text;
begin
  select string_agg(a.proname, ', ') into bad from pg_proc a join pg_namespace n on n.oid = a.pronamespace
   where n.nspname = 'public' and a.provolatile <> 'v' and (a.prosrc ~* '\m(insert into|update (public|private)\.|delete from)\M'
     or exists (select 1 from pg_proc b join pg_namespace m on m.oid = b.pronamespace
                 where m.nspname = 'private' and b.provolatile = 'v' and position('private.' || b.proname || '(' in a.prosrc) > 0));
  if bad is not null then raise exception 'FAIL read-only functions that write: %', bad; end if;
  raise notice 'ok - audit: no read-only API function writes';
  d := pg_get_functiondef('public.heartbeat()'::regprocedure);
  s := position('update public.player_state' in d); p := position('update public.player_profiles' in d);
  if not (s > 0 and s < p) then raise exception 'FAIL heartbeat lock order'; end if;
  raise notice 'ok - audit: heartbeat locks in the same order as game actions';
end $$;
