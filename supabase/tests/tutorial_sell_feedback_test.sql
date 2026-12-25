-- Tutorial steps auto / equip / rename, sell many (seeds + pets, all or nothing),
-- sell chosen fish, player feedback (rate limit, owner only).
\set ON_ERROR_STOP 1
create or replace function pg_temp.ok(cond boolean, msg text) returns void language plpgsql as $$
begin
  if cond is not true then raise exception 'FAIL: %', msg; end if;
  raise notice 'ok - %', msg;
end $$;
do $$
declare u uuid := gen_random_uuid(); r jsonb; rev bigint; c0 bigint; n int; i int;
  rv constant text := '(select revision from public.player_state where user_id = ''%s'')';
begin
  insert into auth.users(id) values (u);
  perform set_config('request.jwt.claims', json_build_object('sub', u, 'role', 'authenticated')::text, true);
  perform public.game_load();
  perform pg_temp.ok((select string_agg(step, ',' order by sort) from public.cfg_tutorial_steps)
    = 'plant,grow,collect,roll,eggs,hatch,inventory,equip,auto,rename,fish', 'tutorial: 11 steps, the six needed ones first');
  -- auto needs a second roll
  insert into public.player_tutorial (user_id, step) select u, step from public.cfg_tutorial_steps where sort < 5;
  update public.player_state set rolls = 1 where user_id = u;
  r := public.complete_tutorial_step('auto');
  perform pg_temp.ok(r->>'code' = 'not_done', 'tutorial: auto refused after only one roll');
  update public.player_state set rolls = 2 where user_id = u;
  r := public.complete_tutorial_step('auto');
  perform pg_temp.ok(r->>'error' is null, 'tutorial: auto accepted after a second roll');
  r := public.complete_tutorial_step('hatch');
  perform pg_temp.ok(r->>'code' = 'order', 'tutorial: hatch refused before earlier steps');
  insert into public.player_tutorial (user_id, step) values (u, 'inventory'), (u, 'eggs'), (u, 'hatch');
  r := public.complete_tutorial_step('equip');
  perform pg_temp.ok(r->>'code' = 'not_done', 'tutorial: equip refused with no pet worn');
  insert into public.player_pets (user_id, pet_id) values (u, 'banana-monkey'), (u, 'banana-monkey'), (u, 'coconut-bunny'), (u, 'lychee-cat');
  update public.player_state set equipped_pet = (select min(id) from public.player_pets where user_id = u) where user_id = u;
  r := public.complete_tutorial_step('equip');
  perform pg_temp.ok(r->>'error' is null, 'tutorial: equip accepted with a pet worn');
  r := public.complete_tutorial_step('rename');
  perform pg_temp.ok(r->>'code' = 'not_done', 'tutorial: rename refused with the default FarmerNNN name');
  rev := (select revision from public.player_state where user_id = u);
  r := public.game_action('name', rev, '{"name":"Petani Uji"}', gen_random_uuid());
  r := public.complete_tutorial_step('rename');
  perform pg_temp.ok(r->>'error' is null, 'tutorial: rename accepted after a new name');

  -- sell many: seeds
  insert into public.player_seeds (user_id, fruit_id, mutation, count, locked) values
    (u, 'pisang', 'normal', 25, false), (u, 'nanas', 'normal', 30, true)
    on conflict (user_id, fruit_id, mutation) do update set count = excluded.count, locked = excluded.locked;
  c0 := (select coins from public.player_state where user_id = u);
  rev := (select revision from public.player_state where user_id = u);
  r := public.game_action('sellMany', rev, '{"seeds":[{"key":"pisang|normal","qty":20},{"key":"nanas|normal","qty":30}]}', gen_random_uuid());
  perform pg_temp.ok(r->>'code' = 'rejected', 'sellMany: a locked stack in the batch refuses the whole sale');
  perform pg_temp.ok((select count from public.player_seeds where user_id = u and fruit_id = 'pisang') = 25
    and (select coins from public.player_state where user_id = u) = c0, 'sellMany: nothing sold when refused');
  r := public.game_action('sellMany', rev, '{"seeds":[{"key":"pisang|normal","qty":20}]}', gen_random_uuid());
  perform pg_temp.ok((r->>'gain')::int = 2 and (select count from public.player_seeds where user_id = u and fruit_id = 'pisang') = 5,
    'sellMany: 20 Common seeds sell for 2 coins, 5 kept');
  -- sell many: pets (equipped refused, others sold from the top down)
  rev := (select revision from public.player_state where user_id = u);
  r := public.game_action('sellMany', rev, '{"pets":[{"pet":0,"petId":"banana-monkey"},{"pet":1,"petId":"banana-monkey"}]}', gen_random_uuid());
  perform pg_temp.ok(r->>'code' = 'rejected' and (select count(*) from public.player_pets where user_id = u) = 4,
    'sellMany: the equipped pet refuses the whole sale');
  r := public.game_action('sellMany', rev, '{"pets":[{"pet":1,"petId":"banana-monkey"},{"pet":2,"petId":"coconut-bunny"},{"pet":3,"petId":"lychee-cat"}]}', gen_random_uuid());
  perform pg_temp.ok(r->>'error' is null and (r->>'count')::int = 3 and (select count(*) from public.player_pets where user_id = u) = 1
    and (select equipped_pet from public.player_state where user_id = u) = (select id from public.player_pets where user_id = u),
    'sellMany: 3 pets sold, equipped pet kept');
  rev := (select revision from public.player_state where user_id = u);
  r := public.game_action('sellMany', rev, '{"pets":[{"pet":5,"petId":"lychee-cat"}]}', gen_random_uuid());
  perform pg_temp.ok(r->>'code' = 'rejected', 'sellMany: a pet not owned is refused');
  r := public.game_action('sellMany', rev, '{}', gen_random_uuid());
  perform pg_temp.ok(r->>'code' = 'rejected', 'sellMany: an empty request is refused');

  -- fish: chosen kinds only
  insert into private.jetty_player (uid) values (u) on conflict do nothing;
  insert into private.jetty_bag (uid, item, qty, best, worth) values (u, 0, 3, 50, 60), (u, 1, 2, 90, 80);
  c0 := (select coins from public.player_state where user_id = u);
  r := public.jetty('sell', jsonb_build_object('request', gen_random_uuid(), 'version', (select version from private.jetty_player where uid = u), 'items', '[0]'::jsonb));
  perform pg_temp.ok((r->>'gain')::int = 60 and (select qty from private.jetty_bag where uid = u and item = 1) = 2
    and (select coins from public.player_state where user_id = u) = c0 + 60, 'jetty sell: only the chosen fish kind is sold');
  r := public.jetty('sell', jsonb_build_object('request', gen_random_uuid(), 'version', (select version from private.jetty_player where uid = u), 'items', '[46]'::jsonb));  -- 30-45 are sea catches since 20270212
  perform pg_temp.ok(r->>'error' is not null, 'jetty sell: an invalid fish id is refused');

  -- feedback
  r := public.feedback_send('bug', 'abc', 'kebun', '{}');
  perform pg_temp.ok(r->>'error' is not null, 'feedback: too short refused');
  r := public.feedback_send('hack', 'hello world', 'kebun', '{}');
  perform pg_temp.ok(r->>'error' is not null, 'feedback: unknown kind refused');
  n := 0;
  for i in 1..5 loop
    r := public.feedback_send('lag', 'Lag di kebun ' || i, 'kebun', '{"fps":30}');
    if r ? 'ok' then n := n + 1; end if;
  end loop;
  perform pg_temp.ok(n = 3, 'feedback: 3 messages per 10 minutes');
  r := public.admin_feedback('list', '{}');
  perform pg_temp.ok(r->>'error' is not null, 'feedback: players cannot read the list');
  insert into private.admins (user_id) values (u);
  r := public.admin_feedback('list', '{"status":"open","kind":"lag"}');
  perform pg_temp.ok(jsonb_array_length(r->'items') = 3 and (r->'counts'->>'new')::int >= 3, 'feedback: owner reads the list');
  r := public.admin_feedback('set', jsonb_build_object('id', (r->'items'->0->>'id')::bigint, 'status', 'done'));
  perform pg_temp.ok((select count(*) from private.feedback where user_id = u and status = 'done') = 1, 'feedback: owner marks done');
  delete from private.admins where user_id = u;
end $$;
select 'ALL PASSED';
