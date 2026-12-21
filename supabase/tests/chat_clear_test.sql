-- Owner clears the global chat: older lines vanish for everyone, reported lines are
-- kept for the Reports tab, newer lines still show, players cannot do it.
\set ON_ERROR_STOP 1
create or replace function pg_temp.ok(cond boolean, msg text) returns void language plpgsql as $$
begin
  if cond is not true then raise exception 'FAIL: %', msg; end if;
  raise notice 'ok - %', msg;
end $$;
do $$
declare o uuid := gen_random_uuid(); p uuid := gen_random_uuid(); r jsonb; m1 bigint; m2 bigint;
begin
  insert into auth.users(id) values (o), (p);
  perform set_config('request.jwt.claims', json_build_object('sub', p, 'role', 'authenticated')::text, true); perform public.game_load();
  perform set_config('request.jwt.claims', json_build_object('sub', o, 'role', 'authenticated')::text, true); perform public.game_load();
  insert into private.admins(user_id) values (o);
  insert into public.chat_messages (user_id, body, created_at) values (p, 'lama satu', now() - interval '1 minute') returning id into m1;
  insert into public.chat_messages (user_id, body, created_at) values (p, 'lama dilaporkan', now() - interval '1 minute') returning id into m2;
  insert into public.chat_reports (message_id, reporter_id, reason) values (m2, o, 'kasar');
  -- a player cannot clear the chat
  perform set_config('request.jwt.claims', json_build_object('sub', p, 'role', 'authenticated')::text, true);
  perform pg_temp.ok(public.admin('clear_chat')->>'error' = 'Action unavailable.'
     and (select count(*) from public.chat_messages where id in (m1, m2)) = 2, 'chat clear: players refused');
  perform pg_temp.ok((select count(*) from jsonb_array_elements(public.chat_recent()->'messages') x where (x->>'id')::bigint in (m1, m2)) = 2, 'chat clear: lines shown before');
  -- the owner clears
  perform set_config('request.jwt.claims', json_build_object('sub', o, 'role', 'authenticated')::text, true);
  perform pg_temp.ok((public.admin('chat_info')->>'messages')::int >= 2, 'chat clear: panel shows the count');
  r := public.admin('clear_chat');
  perform pg_temp.ok((r->>'deleted')::int >= 1 and (r->>'kept')::int >= 1, 'chat clear: unreported deleted, reported kept');
  perform pg_temp.ok(not exists (select 1 from public.chat_messages where id = m1) and exists (select 1 from public.chat_messages where id = m2),
     'chat clear: reported line kept as evidence');
  perform pg_temp.ok(exists (select 1 from jsonb_array_elements(public.admin('reports')->'rows') x where (x->>'messageId')::bigint = m2), 'chat clear: still in the Reports tab');
  perform pg_temp.ok(exists (select 1 from private.moderation_log where action = 'clear_chat' and admin_id = o), 'chat clear: logged');
  -- players no longer see anything from before; a new line shows; clearedAt tells open games to wipe
  perform set_config('request.jwt.claims', json_build_object('sub', p, 'role', 'authenticated')::text, true);
  r := public.chat_recent();
  perform pg_temp.ok(jsonb_array_length(r->'messages') = 0 and jsonb_array_length(r->'rare') = 0 and (r->>'clearedAt')::bigint > 0,
     'chat clear: everything before is gone for players');
  insert into public.chat_messages (user_id, body, created_at) values (p, 'baru', now() + interval '1 second');
  perform pg_temp.ok(jsonb_array_length(public.chat_recent()->'messages') = 1, 'chat clear: new lines show again');
end $$;
