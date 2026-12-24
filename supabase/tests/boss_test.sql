-- Weekly boss fish: schedule, tries, server-side damage, shared health, ranking, rewards once.
\set ON_ERROR_STOP 1
begin;
create or replace function pg_temp.ok(cond boolean, msg text) returns void language plpgsql as $$
begin
  if cond is not true then raise exception 'FAIL: %', msg; end if;
  raise notice 'ok - %', msg;
end $$;
create or replace function pg_temp.act(u uuid, a text, args jsonb default '{}') returns jsonb language plpgsql as $$
begin
  perform set_config('request.jwt.claims', json_build_object('sub', u, 'role', 'authenticated')::text, true);
  return public.boss(a, jsonb_build_object('request', gen_random_uuid()) || args);
end $$;
-- one full try with a trace of alternating holds, sent at the right time
create or replace function pg_temp.fight(u uuid, tr text) returns jsonb language plpgsql as $$
declare r jsonb := pg_temp.act(u, 'start');
begin
  if r ? 'error' then return r; end if;
  update private.boss_fight set hook_at = clock_timestamp() - (length(tr) * 100 + 100) * interval '1 millisecond' where uid = u;
  return pg_temp.act(u, 'finish', jsonb_build_object('token', r->>'token', 'trace', tr));
end $$;
do $$
declare a uuid := gen_random_uuid(); b uuid := gen_random_uuid(); t uuid := gen_random_uuid(); r jsonb; r2 jsonb; ev bigint; before bigint; id uuid; tr text := repeat('10', 40); x int;
begin
  insert into auth.users(id) values (a), (b), (t);
  foreach id in array array[a, b, t] loop
    perform set_config('request.jwt.claims', json_build_object('sub', id, 'role', 'authenticated')::text, true); perform public.game_load();
  end loop;
  update public.player_profiles set is_test = true where user_id = t;
  perform pg_temp.ok(private.boss_week('2026-12-24 12:00+08') = '2026-12-25 22:00+08' and private.boss_week('2026-12-27 21:59+08') = '2026-12-25 22:00+08'
    and private.boss_week('2026-12-28 00:00+08') = '2027-01-01 22:00+08', 'boss: Friday 22:00 Malaysia time, same boss until Sunday 22:00');
  -- closed
  update public.cfg_game set value = jsonb_set(value, '{open}', 'false') where key = 'boss';
  perform pg_temp.ok(pg_temp.act(a, 'start')->>'error' = 'Bos Ikan belum muncul.' and pg_temp.act(a, 'status')->>'open' = 'false', 'boss: cannot be fought while closed');
  insert into private.boss_event (starts_at, ends_at, item, hp) values (now() - interval '1 hour', now() + interval '1 hour', 29, 50) returning boss_event.id into ev;
  r := pg_temp.act(a, 'start');
  perform pg_temp.ok(r ? 'token' and (r->>'tries')::int = 1, 'boss: a try is used when the fight starts');
  perform pg_temp.ok(pg_temp.act(a, 'finish', jsonb_build_object('token', r->>'token', 'trace', repeat('1', 300)))->>'error' is not null, 'boss: a trace longer than the time passed is refused');
  perform pg_temp.ok(pg_temp.act(a, 'finish', jsonb_build_object('token', gen_random_uuid(), 'trace', '1'))->>'error' is not null, 'boss: a wrong token is refused');
  update private.boss_fight set hook_at = clock_timestamp() - interval '9 seconds' where uid = a;
  id := gen_random_uuid();
  r2 := pg_temp.act(a, 'finish', jsonb_build_object('token', r->>'token', 'trace', tr, 'request', id, 'damage', 99999));
  perform pg_temp.ok((r2->>'damage')::int = private.boss_damage(4, (r->>'token')::uuid, tr) and (r2->>'damage')::int between 5 and 100, 'boss: damage is worked out by the server, 5 to 100');
  perform pg_temp.ok(pg_temp.act(a, 'finish', jsonb_build_object('token', r->>'token', 'trace', tr, 'request', id)) = r2
    and (select damage from private.boss_event where boss_event.id = ev) = (r2->>'damage')::int, 'boss: the same request again gives the same answer and no extra damage');
  perform pg_temp.ok(pg_temp.act(a, 'finish', jsonb_build_object('token', r->>'token', 'trace', tr))->>'error' is not null, 'boss: a fight counts once');
  for x in 1..4 loop r := pg_temp.fight(a, tr); end loop;
  perform pg_temp.ok((r->>'tries')::int = 5 and pg_temp.act(a, 'start')->>'error' = 'Cubaan anda sudah habis untuk bos ini.', 'boss: five tries, no more');
  update private.boss_event set damage = 0, beaten_at = null where boss_event.id = ev;
  r := pg_temp.fight(t, tr);
  perform pg_temp.ok((select damage from private.boss_event where boss_event.id = ev) = 0 and r->>'rank' is null, 'boss: test accounts do not touch health or ranking');
  update private.boss_event set damage = 49 where boss_event.id = ev;
  r := pg_temp.fight(b, tr);
  perform pg_temp.ok((r->>'beaten')::boolean and (r->>'left')::int = 0, 'boss: falls when the shared health runs out');
  perform pg_temp.ok(not pg_temp.fight(b, tr) ? 'error', 'boss: late players can still fight after it falls');
  update private.boss_player set total = case uid when a then 500 when b then 100 else total end where event_id = ev;
  r := pg_temp.act(b, 'status');
  perform pg_temp.ok((r->>'rank')::int = 2 and (r->>'players')::int = 2 and (r->'top'->0->>'total')::int = 500 and jsonb_array_length(r->'top') = 2, 'boss: ranking by total damage');
  update private.boss_player set total = 500, steps = case uid when a then 400 when b then 300 else 0 end where event_id = ev and uid in (a, b);
  perform pg_temp.ok((select k.uid from private.boss_ranks(ev) k where k.pos = 1) = b, 'boss: on a tie the faster fights win');
  update private.boss_player set total = 100 where event_id = ev and uid = b;
  perform pg_temp.ok(pg_temp.act(a, 'claim')->>'error' = 'Tiada ganjaran untuk dituntut.', 'boss: no reward before the event ends');
  update private.boss_event set starts_at = now() - interval '3 hours', ends_at = now() - interval '3 minutes' where boss_event.id = ev;
  before := (select coins from public.player_state where user_id = a);
  r := pg_temp.act(a, 'claim');
  perform pg_temp.ok((r->>'gain')::int = 6000 and (select coins from public.player_state where user_id = a) = before + 6000, 'boss: first place gets 300 + 700 + 5,000');
  perform pg_temp.ok(pg_temp.act(a, 'claim')->>'error' is not null and (select coins from public.player_state where user_id = a) = before + 6000, 'boss: a reward is paid once');
  perform pg_temp.ok((pg_temp.act(b, 'claim')->>'gain')::int = 4000 and (pg_temp.act(t, 'claim')->>'gain')::int = 1000, 'boss: second gets 4,000, a test account only the shared part');
  perform set_config('request.jwt.claims', json_build_object('sub', a, 'role', 'authenticated')::text, true);
  perform pg_temp.ok(public.achievements()->'new' ? 'boss_champion' and public.set_title('boss_champion')->>'ok' = 'true', 'boss: first place unlocks the title');
  update public.cfg_game set value = value || jsonb_build_object('open', true, 'hours', 168, 'hour', 0, 'day', 0) where key = 'boss';
  perform pg_temp.ok((pg_temp.act(a, 'status')->>'hp')::int = 3000, 'boss: next health follows the players of the last boss (minimum 3,000)');
  perform pg_temp.ok(not has_function_privilege('anon', 'public.boss(text,jsonb)', 'execute') and has_function_privilege('authenticated', 'public.boss(text,jsonb)', 'execute')
    and not has_table_privilege('authenticated', 'private.boss_event', 'update'), 'boss: players cannot write boss tables');
end $$;
rollback;
