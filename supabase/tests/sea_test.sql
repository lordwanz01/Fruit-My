-- Pengembaraan Laut: closed until opened, places by collection, dive rules, traps, boat, selling, aquarium, backup, push.
\set ON_ERROR_STOP 1
create or replace function pg_temp.ok(c boolean, m text) returns void language plpgsql as $$ begin if c is not true then raise exception 'FAIL %', m; end if; raise notice 'ok - %', m; end $$;
create or replace function pg_temp.sea(t text, a jsonb, q uuid default gen_random_uuid()) returns jsonb language plpgsql as $$
begin delete from private.rate_limits where true; return public.sea(t, a || jsonb_build_object('request', q)); end $$;
do $$
declare u uuid := gen_random_uuid(); s uuid := gen_random_uuid(); r jsonb; r2 jsonb; q uuid; a jsonb; c0 bigint; tok uuid; n int; i int; bk bigint; tr text; bad boolean := false;
begin
  insert into auth.users(id) values (u); perform private.ensure_player(u);
  perform set_config('request.jwt.claims', jsonb_build_object('sub', u, 'role', 'authenticated')::text, true);
  perform public.game_load(); perform public.session_claim(s); a := jsonb_build_object('session', s);
  r := public.jetty('load', a || jsonb_build_object('request', gen_random_uuid()));
  perform pg_temp.ok(r ? 'bag' and r->>'sea' is null and pg_temp.sea('dive', a) ? 'error', 'sea: hidden and closed for players until it is opened');
  perform private.sea_open();
  perform pg_temp.ok(pg_temp.sea('dive', a)->>'error' = 'Laut Dalam belum dibuka.' and pg_temp.sea('set', a || '{"spot":0,"hours":1}')->>'error' = 'Paya Bakau belum dibuka.', 'sea: places need a collection');
  insert into private.jetty_bag select u, x, 1, 10, 0 from generate_series(0, 5) x;

  -- dive
  r := pg_temp.sea('dive', a); tok := (r->>'token')::uuid;
  perform pg_temp.ok(tok is not null and not r ? 'fish', 'sea: a dive starts and tells no prize');
  perform pg_temp.ok(pg_temp.sea('finish', a || jsonb_build_object('token', tok, 'trace', repeat('0', 300))) ? 'error', 'sea: a dive faster than the clock is refused');
  -- a dive that catches something: try tokens until going straight down touches a shadow and lives
  tr := repeat('0', 170);
  for i in 1..5000 loop
    tok := gen_random_uuid(); r2 := private.sea_dive(tok, tr);
    exit when r2->>'outcome' = 'up' and jsonb_array_length(r2->'fish') >= 1 and (r2->>'pearls')::int > 0;
  end loop;
  perform pg_temp.ok(jsonb_array_length(r2->'fish') >= 1 and r2->>'outcome' = 'up', 'sea: a dive that catches something was found');
  update private.sea_player set token = tok, dive_at = clock_timestamp() - interval '10 seconds' where uid = u;
  c0 := (select coins from public.player_state where user_id = u); q := gen_random_uuid(); n := (r2->>'pearls')::int * 2;
  r := pg_temp.sea('finish', a || jsonb_build_object('token', tok, 'trace', tr), q);
  perform pg_temp.ok(r->>'outcome' = 'up' and jsonb_array_length(r->'catches') = jsonb_array_length(r2->'fish') and (r->>'chest')::int = 0 and (r->>'pearlCoins')::int = n
    and (select coins from public.player_state where user_id = u) = c0 + n, 'sea: pulling up pays the catch and 2 coins a pearl, no chest');
  perform pg_temp.ok((select bool_and((x->>'id')::int between 30 and 37) from jsonb_array_elements(r->'catches') x), 'sea: Laut Dalam gives only its own fish');
  r2 := pg_temp.sea('finish', a || jsonb_build_object('token', tok, 'trace', tr), q);
  perform pg_temp.ok(r2 = r and (select coins from public.player_state where user_id = u) = c0 + n, 'sea: a resent dive pays once');
  perform pg_temp.ok(pg_temp.sea('finish', a || jsonb_build_object('token', tok, 'trace', tr)) ? 'error', 'sea: a dive cannot be used twice');
  -- pearls stop paying at the daily cap, and start again the next day
  update private.sea_player set token = tok, dive_at = clock_timestamp() - interval '10 seconds', pearl_coins = 999 where uid = u;
  r := pg_temp.sea('finish', a || jsonb_build_object('token', tok, 'trace', tr));
  perform pg_temp.ok((r->>'pearlCoins')::int = 1 and (r->'sea'->>'pearlLeft')::int = 0 and (select coins from public.player_state where user_id = u) = c0 + n + 1, 'sea: at most 1,000 pearl coins a day');
  update private.sea_player set token = tok, dive_at = clock_timestamp() - interval '10 seconds', pearl_day = private.my_day() - 1 where uid = u;
  r := pg_temp.sea('finish', a || jsonb_build_object('token', tok, 'trace', tr));
  perform pg_temp.ok((r->>'pearlCoins')::int = n and (r->'sea'->>'pearlLeft')::int = 1000 - n, 'sea: pearls pay again the next day');
  update private.sea_player set token = tok, dive_at = clock_timestamp() - interval '10 minutes' where uid = u;
  perform pg_temp.ok(pg_temp.sea('finish', a || jsonb_build_object('token', tok, 'trace', tr)) ? 'error', 'sea: a stale dive is refused');
  -- a real dive to the floor (made by sea_cases.mjs)
  tok := '32554b2e-201b-45ee-b1e9-36b2051c898e'; tr := '0000000000000000000000000000000000000000001100000000000022000000000000000000222000000000000000001110000000000000000020000000000000000010000000000000000011000000000000000022000000000000000010000000000000000011000000000000002200000000000000000000000000000000200000000000000010000000000000001000000000000000000000000000000000000000000000002200000000000011100100100100220001000000000111111000000000000000000000000000000000000011000000000000222220020020000000000000002020000000000022000000000000000000000000000000000000000200200200202220200200200000000000000000000000000000000000001111000000000000000000000000000000002220000000002222000000100000000010200000000000000000000000000000000000000000002000000000222000000000000000001110000000222000000000000000001111111000100000002200000000';
  for i in 1..2 loop
    c0 := (select coins from public.player_state where user_id = u);
    update private.sea_player set token = tok, dive_at = clock_timestamp() - interval '60 seconds' where uid = u;
    r := pg_temp.sea('finish', a || jsonb_build_object('token', tok, 'trace', tr));
    perform pg_temp.ok(r->>'outcome' = 'floor' and (r->>'depth')::int = 30000 and (r->>'chest')::int = case i when 1 then 500 else 0 end
      and (select coins from public.player_state where user_id = u) = c0 + (r->>'chest')::int + (r->>'pearlCoins')::int, 'sea: the floor at 300 m opens the chest, day try ' || i);
  end loop;
  perform pg_temp.ok((select count(*) from generate_series(1, 300) g, lateral (select private.sea_dive(gen_random_uuid(), repeat('0', 800)) d) z where (d->>'hits')::int >= 3 and d->>'outcome' <> 'snap') = 0, 'sea: three hits always end the dive');

  -- traps
  perform pg_temp.ok(not pg_temp.sea('set', a || '{"spot":0,"hours":1}') ? 'error', 'sea: a trap is set');
  perform pg_temp.ok(pg_temp.sea('set', a || '{"spot":0,"hours":1}') ? 'error', 'sea: one trap a spot');
  r := pg_temp.sea('set', a || '{"spot":1,"hours":8}');
  perform pg_temp.ok(jsonb_array_length(r->'sea'->'traps') = 2 and pg_temp.sea('set', a || '{"spot":2,"hours":1}')->>'error' = 'Semua bubu sudah dipasang.', 'sea: the first boat carries two traps');
  begin perform pg_temp.sea('set', a || '{"spot":3,"hours":2}'); exception when others then bad := sqlerrm = 'invalid_request'; end;
  perform pg_temp.ok(bad, 'sea: only the offered hours');
  perform pg_temp.ok(pg_temp.sea('lift', a || '{"spot":1}')->>'error' = 'Bubu belum penuh.', 'sea: a trap cannot be lifted early');
  bad := false; begin perform pg_temp.sea('ready', a); exception when others then bad := true; end;
  perform pg_temp.ok(bad, 'sea: only the owner may fill the traps at once');
  update private.sea_trap set ready_at = now() - interval '1 minute', hot = true where uid = u and spot = 1;
  q := gen_random_uuid(); r := pg_temp.sea('lift', a || '{"spot":1}', q); r2 := pg_temp.sea('lift', a || '{"spot":1}', q);
  perform pg_temp.ok(jsonb_array_length(r->'catches') = 4 and r = r2 and (select bool_and((x->>'id')::int between 38 and 45) from jsonb_array_elements(r->'catches') x), 'sea: 8 hours on a bubbling spot give four swamp catches, once');
  perform pg_temp.ok(pg_temp.sea('lift', a || '{"spot":1}') ? 'error', 'sea: a lifted trap is gone');
  update private.sea_trap set hours = 8, hot = false, ready_at = now() where uid = u;
  perform pg_temp.ok(jsonb_array_length(pg_temp.sea('lift', a || '{"spot":0,"kept":2}')->'catches') = 2, 'sea: only the catches kept from running count');
  perform pg_temp.sea('set', a || '{"spot":0,"hours":1}'); update private.sea_trap set hot = false, ready_at = now() where uid = u;
  perform pg_temp.ok(jsonb_array_length(pg_temp.sea('lift', a || '{"spot":0,"kept":99}')->'catches') = 1, 'sea: never more than the trap held');
  perform pg_temp.sea('set', a || '{"spot":0,"hours":8}'); update private.sea_trap set ready_at = now() where uid = u;
  perform pg_temp.ok(jsonb_array_length(pg_temp.sea('lift', a || '{"spot":0,"kept":0}')->'catches') = 1, 'sea: a full trap always gives at least one');
  perform pg_temp.sea('set', a || '{"spot":0,"hours":1}');
  r := pg_temp.sea('cancel', a || '{"spot":0}');
  perform pg_temp.ok(r->'catches' = '[]' and jsonb_array_length(r->'sea'->'traps') = 0, 'sea: a cancelled trap gives nothing');
  select count(*) into n from generate_series(0, 60) d where array_length(private.sea_hot(private.my_day() + d), 1) <> 2;
  perform pg_temp.ok(n = 0 and exists (select 1 from generate_series(1, 9) d where private.sea_hot(private.my_day() + d) <> private.sea_hot(private.my_day())), 'sea: two bubbling spots, changing by day');

  -- boat
  update public.player_state set coins = 9999 where user_id = u;
  perform pg_temp.ok(pg_temp.sea('boat', a || '{"level":2,"price":10000}')->>'error' = 'Coin tidak cukup.', 'sea: the boat needs enough coins');
  update public.player_state set coins = 100000 where user_id = u;
  perform pg_temp.ok(pg_temp.sea('boat', a || '{"level":3,"price":10000}') ? 'error' and pg_temp.sea('boat', a || '{"level":2,"price":1}') ? 'error', 'sea: next level only, at the shown price');
  q := gen_random_uuid(); r := pg_temp.sea('boat', a || '{"level":2,"price":10000}', q); perform pg_temp.sea('boat', a || '{"level":2,"price":10000}', q);
  perform pg_temp.ok((select coins from public.player_state where user_id = u) = 90000 and (r->'sea'->>'boat')::int = 2, 'sea: a boat is paid once');
  perform pg_temp.sea('boat', a || '{"level":3,"price":75000}');
  perform pg_temp.ok(pg_temp.sea('boat', a || '{"level":4,"price":0}') ? 'error' and (select coins from public.player_state where user_id = u) = 15000, 'sea: the third boat is the last');

  -- one bag with the jetty: aquarium, selling, exclusives stay
  insert into private.jetty_bag values (u, 37, 1, 900, 3000), (u, 24, 1, 0, 0) on conflict (uid, item) do update set qty = 1, worth = excluded.worth;
  r := public.jetty('aquarium', a || jsonb_build_object('request', gen_random_uuid(), 'items', '[37]'::jsonb));
  perform pg_temp.ok((r->'aquarium'->0->>'id')::int = 37, 'sea: a sea fish swims in the aquarium');
  update private.jetty_player set aquarium = '{}' where uid = u;
  perform pg_temp.ok((private.jetty_tank(u)->0->>'id')::int = 37 and private.jetty_tier(37) = 6 and private.jetty_tier(38) = 0 and private.jetty_tier(28) = 6 and private.jetty_tier(20) = 5, 'sea: rarest first in an unchosen aquarium');
  c0 := (select coins from public.player_state where user_id = u);
  r := public.jetty('sell', a || jsonb_build_object('request', gen_random_uuid(), 'version', (select version from private.jetty_player where uid = u), 'items', '[37]'::jsonb));
  perform pg_temp.ok((r->>'gain')::int = 3000 and (select coins from public.player_state where user_id = u) = c0 + 3000, 'sea: a chosen sea fish is sold');
  perform pg_temp.ok(public.jetty('sell', a || jsonb_build_object('request', gen_random_uuid(), 'version', (select version from private.jetty_player where uid = u), 'items', '[24]'::jsonb)) ? 'error', 'sea: exclusive Jeti prizes still cannot be sold');
  n := (select sum(worth) from private.jetty_bag where uid = u);
  r := public.jetty('sell', a || jsonb_build_object('request', gen_random_uuid(), 'version', (select version from private.jetty_player where uid = u)));
  perform pg_temp.ok((r->>'gain')::int = n and (r->>'value')::int = 0, 'sea: selling all includes the sea');
  perform pg_temp.ok((private.ach_stats(u)->>'fish_prize')::int = 1 and (private.ach_stats(u)->>'fish_kinds')::int = 6, 'sea: jetty achievements count jetty items only');

  -- odds: the same tiers as the jetty, right species
  delete from private.jetty_bag where uid = u and item >= 30;
  for i in 1..6000 loop perform private.sea_catch(u, i % 2, 100); end loop;
  perform pg_temp.ok((select sum(qty) from private.jetty_bag where uid = u and item >= 30) = 6000
    and (select sum(qty) from private.jetty_bag where uid = u and item >= 30 and private.jetty_tier(item) = 0) between 2850 and 3170
    and (select sum(qty) from private.jetty_bag where uid = u and item >= 30 and private.jetty_tier(item) = 2) between 790 and 1010
    and (select sum(qty) from private.jetty_bag where uid = u and item >= 30 and private.jetty_tier(item) >= 4) between 65 and 160, 'sea: 50 / 27 / 15 / 6 / 1.5 / 0.3 / 0.05 % as on the jetty');
  perform pg_temp.ok(not exists (select 1 from public.rare_finds where user_id = u and kind = 'jetty' and private.jetty_tier(jetty_item) < 4), 'sea: only Legendary and rarer are announced');

  -- backup keeps the boat
  bk := private.take_backup('manual'); update private.sea_player set boat = 1 where uid = u;
  perform private.restore_player(u, bk, u);
  perform pg_temp.ok((select boat from private.sea_player where uid = u) = 3, 'sea: a restore brings the boat back');
  -- push
  insert into private.push_subs (uid, endpoint, p256dh, auth) values (u, 'https://push.example/sea', repeat('a', 87), repeat('b', 22));
  update public.player_profiles set last_online_at = now() - interval '1 hour' where user_id = u;
  insert into private.sea_trap (uid, spot, hours, ready_at) values (u, 4, 1, now() - interval '1 minute');
  perform pg_temp.ok(public.push_due()::text like '%Bubu anda sudah penuh%' and public.push_due()::text not like '%Bubu%', 'sea: one phone message for a full trap');
  perform pg_temp.ok(not has_function_privilege('anon', 'public.sea(text,jsonb)', 'execute') and not has_function_privilege('authenticated', 'private.sea_catch(uuid,int,int,boolean)', 'execute')
    and not has_table_privilege('authenticated', 'private.sea_player', 'select'), 'sea: players reach only public.sea');
  perform private.sea_open(false); delete from auth.users where id = u;
end $$;
