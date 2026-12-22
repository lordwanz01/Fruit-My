-- Achievements: worked out from verified data, recorded once, no coins; titles only when
-- unlocked; title shown on the card, in chat and in rankings.
\set ON_ERROR_STOP 1
create or replace function pg_temp.ok(cond boolean, msg text) returns void language plpgsql as $$
begin
  if cond is not true then raise exception 'FAIL: %', msg; end if;
  raise notice 'ok - %', msg;
end $$;
do $$
declare u uuid := gen_random_uuid(); v uuid := gen_random_uuid(); r jsonb; c0 bigint; at0 bigint;
begin
  update public.cfg_game set value = '{"on":false}' where key = 'beta';  -- Beta tested below
  insert into auth.users(id) values (u), (v);
  perform set_config('request.jwt.claims', json_build_object('sub', v, 'role', 'authenticated')::text, true); perform public.game_load();
  perform set_config('request.jwt.claims', json_build_object('sub', u, 'role', 'authenticated')::text, true); perform public.game_load();
  r := public.achievements();
  perform pg_temp.ok(jsonb_array_length(r->'list') = jsonb_array_length(private.cfg('achievements'))
     and not exists (select 1 from jsonb_array_elements(r->'list') x where x->>'at' is not null), 'achievements: new player has none');
  perform pg_temp.ok(public.set_title('roll_10k')->>'error' = 'Unlock this achievement first.', 'achievements: locked title refused');
  -- reach some goals through the real counters
  update public.player_state set rolls = 10000, plants_total = 50 where user_id = u;
  insert into public.player_discoveries (user_id, fruit_id, mutation)
    select u, f.id, 'void' from public.cfg_fruits f where f.rarity = 'secret' limit 1;
  c0 := (select coins from public.player_state where user_id = u);
  r := public.achievements();
  perform pg_temp.ok(r->'new' @> '["roll_100","roll_1k","roll_10k","plant_50","fruit_secret","mutation_void"]'::jsonb
     and not (r->'new' ? 'collect_500'), 'achievements: unlocked from verified counters');
  perform pg_temp.ok((select coins from public.player_state where user_id = u) = c0, 'achievements: no coins paid');
  at0 := (select (x->>'at')::bigint from jsonb_array_elements(r->'list') x where x->>'id' = 'roll_10k');
  r := public.achievements();
  perform pg_temp.ok(jsonb_array_length(r->'new') = 0
     and (select (x->>'at')::bigint from jsonb_array_elements(r->'list') x where x->>'id' = 'roll_10k') = at0, 'achievements: recorded once');
  perform pg_temp.ok((select (x->>'value')::numeric from jsonb_array_elements(r->'list') x where x->>'id' = 'collect_500') = 0
     and (select (x->>'value')::numeric from jsonb_array_elements(r->'list') x where x->>'id' = 'roll_10k') = 10000, 'achievements: progress shown');
  -- titles
  perform pg_temp.ok(public.set_title('roll_1k')->>'error' = 'Unlock this achievement first.', 'achievements: only title achievements give titles');
  perform pg_temp.ok(public.set_title('roll_10k')->>'title' = 'roll_10k', 'achievements: unlocked title set');
  insert into public.chat_messages (user_id, body) values (u, 'hai');
  perform set_config('request.jwt.claims', json_build_object('sub', v, 'role', 'authenticated')::text, true);
  perform pg_temp.ok(private.card(u, v)->>'title' = 'roll_10k' and (private.card(u, v)->>'badges')::int >= 6, 'achievements: title and count on the card');
  perform pg_temp.ok(exists (select 1 from jsonb_array_elements(public.chat_recent()->'messages') x where x->>'title' = 'roll_10k'), 'achievements: title in chat');
  perform pg_temp.ok(exists (select 1 from jsonb_array_elements(public.leaderboard('rolls')->'rows') x where x->>'title' = 'roll_10k'), 'achievements: title in rankings');
  perform set_config('request.jwt.claims', json_build_object('sub', u, 'role', 'authenticated')::text, true);
  r := public.set_title(null);
  perform pg_temp.ok(r->>'ok' = 'true' and (select title from public.player_profiles where user_id = u) is null, 'achievements: title removed');
  perform pg_temp.ok(not has_table_privilege('authenticated', 'public.player_achievements', 'insert'), 'achievements: players cannot write the table');
end $$;
-- Beta: everyone who plays the Beta earns the cosmetic title Perintis Beta (no coins).
do $$
declare u uuid := gen_random_uuid(); r jsonb; c0 bigint;
begin
  insert into auth.users(id) values (u);
  perform set_config('request.jwt.claims', json_build_object('sub', u, 'role', 'authenticated')::text, true); perform public.game_load();
  perform pg_temp.ok(public.server_status()->>'beta' = 'false' and not (public.achievements()->'new' ? 'beta_pioneer'), 'beta: no title while the Beta is off');
  update public.cfg_game set value = '{"on":true}' where key = 'beta';
  c0 := (select coins from public.player_state where user_id = u);
  r := public.achievements();
  perform pg_temp.ok(public.server_status()->>'beta' = 'true' and r->'new' ? 'beta_pioneer', 'beta: Perintis Beta earned while the Beta runs');
  perform pg_temp.ok(public.set_title('beta_pioneer')->>'title' = 'beta_pioneer', 'beta: Perintis Beta can be shown as a title');
  perform pg_temp.ok((select coins from public.player_state where user_id = u) = c0, 'beta: no coins paid');
  update public.cfg_game set value = '{"on":false}' where key = 'beta';
  perform pg_temp.ok(exists (select 1 from public.player_achievements where user_id = u and id = 'beta_pioneer'), 'beta: title kept after the Beta ends');
end $$;
