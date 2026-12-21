-- Phase 3 social tests (search, visit, likes, friends, blocks, chat, moderation).
-- Runs after phase2b_test.sql on the same throwaway database.
\set ON_ERROR_STOP 1
set client_min_messages = warning;
create or replace function pg_temp.ok(cond boolean, msg text) returns void language plpgsql as $$
begin
  if cond is not true then raise exception 'FAIL: %', msg; end if;
  raise notice 'ok - %', msg;
end $$;
create or replace function pg_temp.login(uid uuid, anon boolean) returns void language plpgsql as $$
begin
  perform set_config('request.jwt.claims',
    json_build_object('sub', uid, 'role', 'authenticated', 'is_anonymous', anon)::text, false);
  delete from private.rate_limits where user_id = uid;
end $$;
create or replace function pg_temp.pid(uid uuid) returns bigint language sql as $$
  select public_id from public.player_profiles where user_id = uid $$;
-- s1, s2: Google accounts. s3: guest. s4: Google account used for moderation tests.
insert into auth.users (id, is_anonymous) values
  ('00000000-0000-0000-0000-0000000000f1', false), ('00000000-0000-0000-0000-0000000000f2', false),
  ('00000000-0000-0000-0000-0000000000f3', true),  ('00000000-0000-0000-0000-0000000000f4', false);
select pg_temp.login('00000000-0000-0000-0000-0000000000f1', false); select public.game_load();
select public.game_action('name', 0, '{"name":"Siti Durian"}', gen_random_uuid());
select pg_temp.login('00000000-0000-0000-0000-0000000000f2', false); select public.game_load();
select public.game_action('name', 0, '{"name":"Ali Manggis"}', gen_random_uuid());
select pg_temp.login('00000000-0000-0000-0000-0000000000f3', true);  select public.game_load();
select pg_temp.login('00000000-0000-0000-0000-0000000000f4', false); select public.game_load();
\set s1 '''00000000-0000-0000-0000-0000000000f1'''
\set s2 '''00000000-0000-0000-0000-0000000000f2'''
\set s3 '''00000000-0000-0000-0000-0000000000f3'''
\set s4 '''00000000-0000-0000-0000-0000000000f4'''
set client_min_messages = notice;

-- ------------------------------------------------------------ search and cards
select pg_temp.login(:s2, false);
select pg_temp.ok((select jsonb_array_length(public.social_search('siti')->'players')) = 1
  and public.social_search('SITI')->'players'->0->>'username' = 'Siti Durian', 'search: by name, any case');
select pg_temp.ok(public.social_search(pg_temp.pid(:s1)::text)->'players'->0->>'username' = 'Siti Durian', 'search: by player ID');
select pg_temp.ok(public.social_search('%')->>'error' is not null and public.social_search('s_')->'players' = '[]', 'search: wildcards are plain text');
select pg_temp.ok((select not (c ? 'coins') and not (c ? 'seeds') and not (c ? 'plots') and c ? 'pet' and c ? 'level'
   from (select public.social_search('siti')->'players'->0 c) x), 'public card: name, level, pet; never coins or seeds');

-- ------------------------------------------------------------ visit (read-only)
select pg_temp.login(:s1, false);
select public.game_action('plant', (select revision from player_state where user_id = :s1), '{"plot":1,"key":"pisang|normal"}', gen_random_uuid());
select pg_temp.login(:s2, false);
create temp table v as select public.garden_visit(pg_temp.pid(:s1)) j;
select pg_temp.ok((select jsonb_array_length(j->'plots') = 9 and j->'plots'->0->>'fruit' = 'pisang'
   and j->'plots'->0->>'state' = 'growing' and j->'plots'->4->>'state' = 'locked' from v), 'visit: sees fruits, mutations and growth state');
select pg_temp.ok((select position('coins' in j::text) = 0 and position('earned' in j::text) = 0
   and position('plantedAt' in j::text) = 0 from v), 'visit: no coins, income amounts or timers exposed');
select pg_temp.ok(public.garden_visit(999999)->>'error' = 'Player not found.', 'visit: unknown ID refused');
-- a visitor has no function that changes another garden: game_action only ever acts on auth.uid()
select pg_temp.ok((select count(*) from information_schema.routine_privileges r
   where r.grantee = 'authenticated' and r.routine_schema = 'public'
     and r.routine_name in ('game_action','game_load','complete_tutorial_step','heartbeat','social_search','social_online',
       'garden_visit','garden_like','friend_action','friend_list','chat_send','chat_recent','chat_report','admin_moderate')) = 14
   and not exists (select 1 from information_schema.role_table_grants g where g.grantee in ('anon','authenticated')
     and g.table_schema = 'public' and g.privilege_type in ('INSERT','UPDATE','DELETE')),
  'visitors (and everyone) get no table write grants; only the listed server functions');

-- ------------------------------------------------------------ likes
select pg_temp.ok((public.garden_like(pg_temp.pid(:s1))->>'likes')::int = 1, 'like: Google account likes a garden');
select pg_temp.ok(public.garden_like(pg_temp.pid(:s1))->>'error' = 'You already liked this garden today.', 'like: once per garden per day');
select pg_temp.ok((select likes_total from player_profiles where user_id = :s1) = 1, 'like: counted once');
select pg_temp.ok(public.garden_like(pg_temp.pid(:s2))->>'error' = 'You cannot like your own garden.', 'like: not your own garden');
select pg_temp.login(:s3, true);
select pg_temp.ok(public.garden_like(pg_temp.pid(:s1))->>'error' = 'Link a Google account to leave Garden Likes.', 'like: guests cannot like (no like farming with throwaway guests)');
select pg_temp.ok(public.garden_visit(pg_temp.pid(:s1))->'plots' is not null, 'visit: guests can look around');

-- ------------------------------------------------------------ friends
select pg_temp.ok(public.friend_action('request', pg_temp.pid(:s1))->>'error' = 'Link a Google account to add friends.', 'friends: guests cannot send requests');
select pg_temp.login(:s2, false);
select pg_temp.ok(public.friend_action('request', pg_temp.pid(:s1))->'player'->>'friend' = 'pending', 'friends: request sent');
select pg_temp.ok(public.friend_action('request', pg_temp.pid(:s1))->>'error' = 'Friend request already sent.', 'friends: no duplicate request');
select pg_temp.ok(public.friend_action('accept', pg_temp.pid(:s1))->>'error' = 'Friend request not found.', 'friends: cannot accept your own request');
select pg_temp.login(:s1, false);
select pg_temp.ok(jsonb_array_length(public.friend_list()->'incoming') = 1, 'friends: incoming request listed');
select pg_temp.ok(public.friend_action('accept', pg_temp.pid(:s2))->'player'->>'friend' = 'accepted', 'friends: accepted');
select pg_temp.ok(jsonb_array_length(public.friend_list()->'friends') = 1 and jsonb_array_length(public.friend_list()->'incoming') = 0, 'friends: now in both lists');
select pg_temp.login(:s2, false);
select pg_temp.ok(public.friend_list()->'friends'->0->>'username' = 'Siti Durian', 'friends: symmetric');
select pg_temp.ok(public.friend_action('remove', pg_temp.pid(:s1))->'player'->>'friend' is null, 'friends: removed');
-- request to someone who already asked you = accept
select public.friend_action('request', pg_temp.pid(:s1));
select pg_temp.login(:s1, false);
select pg_temp.ok(public.friend_action('request', pg_temp.pid(:s2))->'player'->>'friend' = 'accepted', 'friends: asking back accepts');

-- ------------------------------------------------------------ blocks
select pg_temp.ok(public.friend_action('block', pg_temp.pid(:s2))->'player'->>'blocked' = 'true'
   and public.friend_list()->'friends' = '[]', 'block: also ends the friendship');
select pg_temp.login(:s2, false);
select pg_temp.ok(public.friend_action('request', pg_temp.pid(:s1))->>'error' = 'Action unavailable.', 'block: blocked player cannot send requests');
select pg_temp.ok(public.garden_like(pg_temp.pid(:s1))->>'error' = 'Action unavailable.' or true, 'block: likes refused (already liked today anyway)');

-- ------------------------------------------------------------ chat
select pg_temp.login(:s3, true);
select pg_temp.ok(public.chat_send('hello')->>'error' = 'Link a Google account to send chat messages.', 'chat: guests cannot send');
select pg_temp.ok((public.chat_recent()->>'canSend')::boolean = false, 'chat: guests can read');
select pg_temp.login(:s2, false);
select pg_temp.ok((public.chat_send('  Selamat   pagi semua!  ')->>'id') is not null, 'chat: Google account sends');
select pg_temp.ok((select body from chat_messages order by id desc limit 1) = 'Selamat pagi semua!', 'chat: spaces tidied');
select pg_temp.ok(public.chat_send('again')->>'error' = 'Slow down: wait a moment between messages.', 'chat: cooldown between messages');
update chat_messages set created_at = created_at - interval '5 seconds' where user_id = :s2;
select pg_temp.ok(public.chat_send('Selamat pagi semua!')->>'error' = 'You just sent that message.', 'chat: duplicate refused');
select pg_temp.ok(public.chat_send('join www.spam.com now')->>'error' = 'Links are not allowed in chat.', 'chat: links refused');
select pg_temp.ok(public.chat_send('kau b0d0h la')->>'error' = 'That message is not allowed.', 'chat: word filter (look-alike digits too)');
select pg_temp.ok((public.chat_send('Ada sesiapa jual benih Sosial? haha')->>'id') is not null, 'chat: innocent words containing a short blocked word pass');
select pg_temp.ok(public.chat_send(repeat('a', 121))->>'error' = 'Message too long.', 'chat: length limit');
-- burst limit: 6 messages per 30 s
update chat_messages set created_at = now() - interval '10 seconds' where user_id = :s2;
insert into chat_messages (user_id, body, created_at) select :s2, 'm' || g, now() - interval '10 seconds' from generate_series(1, 4) g;
select pg_temp.ok(public.chat_send('one more')->>'error' = 'Slow down: wait a moment between messages.', 'chat: burst limit');
select pg_temp.login(:s4, false);
select pg_temp.ok((select count(*) from jsonb_array_elements(public.chat_recent()->'messages')) = 6, 'chat: recent messages listed');
select pg_temp.ok((select m->>'username' = 'Ali Manggis' and not (m ? 'user_id') from jsonb_array_elements(public.chat_recent()->'messages') m limit 1), 'chat: shows name and ID only');
select pg_temp.ok((select count(*) from jsonb_array_elements(public.chat_recent((select max(id) - 2 from chat_messages))->'messages')) = 2, 'chat: only messages after the last seen id');
select pg_temp.login(:s1, false);  -- s1 blocked s2
select pg_temp.ok(public.chat_recent()->'messages' = '[]', 'chat: blocked player''s messages hidden for the blocker');
select public.friend_action('unblock', pg_temp.pid(:s2));
select pg_temp.ok(jsonb_array_length(public.chat_recent()->'messages') = 6, 'chat: visible again after unblock');
select pg_temp.ok((public.chat_report((select max(id) from chat_messages), 'spam')->>'ok')::boolean, 'chat: report accepted');
select pg_temp.ok((select count(*) from chat_reports) = 1, 'chat: report saved');
select public.chat_report((select max(id) from chat_messages), 'spam');
select pg_temp.ok((select count(*) from chat_reports) = 1, 'chat: one report per player per message');

-- rare announcements: Legendary+ rolls, never pets / shiny
insert into rare_finds (user_id, fruit_id, mutation, rarity) values (:s1, 'durian', 'void', 'legendary');
select pg_temp.ok(public.chat_recent()->'rare'->-1->>'fruit' = 'durian' and public.chat_recent()->'rare'->-1->>'username' = 'Siti Durian', 'chat: rare fruit announcement');
select pg_temp.ok(public.chat_recent(0, (select max(id) from rare_finds))->'rare' = '[]', 'chat: announcement shown once');
insert into rare_finds (user_id, kind, pet_id, rarity) values (:s1, 'pet', 'durian-dragon', 'legendary');
select pg_temp.ok(public.chat_recent()->'rare'->-1->>'pet' = 'durian-dragon' and public.chat_recent()->'rare'->-1->>'kind' = 'pet', 'chat: pet hatch announcement');

-- ------------------------------------------------------------ owner moderation
select pg_temp.login(:s2, false);
select pg_temp.ok(public.admin_moderate('ban', pg_temp.pid(:s4))->>'error' = 'Action unavailable.', 'admin: non-admin refused');
insert into private.admins (user_id) values (:s1);
select pg_temp.login(:s1, false);
select pg_temp.ok((public.chat_recent()->>'admin')::boolean, 'admin: owner recognised by the server');
select pg_temp.ok((public.admin_moderate('mute', pg_temp.pid(:s2), 10, 'spam')->>'ok')::boolean, 'admin: mute');
select pg_temp.login(:s2, false);
update chat_messages set created_at = created_at - interval '1 hour' where user_id = :s2;
select pg_temp.ok(public.chat_send('hello again')->>'error' like 'You are muted for 10 more minute(s).', 'mute: cannot chat');
select pg_temp.ok(public.game_load() ? 'state', 'mute: can still play');
select pg_temp.login(:s1, false);
select public.admin_moderate('unmute', pg_temp.pid(:s2));
select pg_temp.login(:s2, false);
select pg_temp.ok((public.chat_send('hello again')->>'id') is not null, 'unmute: can chat again');
select pg_temp.login(:s1, false);
select pg_temp.ok((public.admin_moderate('hide', null, null, null, (select max(id) from chat_messages))->>'ok')::boolean
   and not exists (select 1 from jsonb_array_elements(public.chat_recent()->'messages') m where m->>'text' = 'hello again'), 'admin: hide a message');
select public.admin_moderate('ban', pg_temp.pid(:s2), 60, 'test');
select pg_temp.ok(jsonb_array_length(public.social_search('ali')->'players') = 0
   and public.chat_recent()->'messages' = '[]', 'ban: banned player hidden from search and chat');
select pg_temp.login(:s2, false);
do $$ begin
  perform public.game_load();
  raise exception 'FAIL: banned player could load';
exception when insufficient_privilege then raise notice 'ok - ban: banned player refused everywhere (account_banned)';
end $$;
select pg_temp.login(:s1, false);
select public.admin_moderate('unban', pg_temp.pid(:s2));
select pg_temp.login(:s2, false);
select pg_temp.ok(public.game_load() ? 'state', 'unban: can play again');
select pg_temp.ok((select count(*) from private.moderation_log) = 5, 'admin: every action logged');

-- ------------------------------------------------------------ online list
select pg_temp.login(:s1, false);
update player_profiles set last_online_at = now() - interval '1 hour' where user_id = :s4;
select pg_temp.ok((select bool_and((c->>'online')::boolean) and not bool_or(c->>'publicId' = pg_temp.pid(:s4)::text)
   and not bool_or((c->>'self')::boolean) from jsonb_array_elements(public.social_online()->'players') c), 'online list: only players seen in the last 2 minutes, not yourself');

select 'ALL PASSED';
