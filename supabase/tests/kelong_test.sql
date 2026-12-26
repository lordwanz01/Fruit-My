-- Kelong Malam: closed until opened, song clock, replay, rank S chest once a day, bait, selling, backup.
\set ON_ERROR_STOP 1
create or replace function pg_temp.ok(c boolean, m text) returns void language plpgsql as $$ begin if c is not true then raise exception 'FAIL %', m; end if; raise notice 'ok - %', m; end $$;
create or replace function pg_temp.sea(t text, a jsonb, q uuid default gen_random_uuid()) returns jsonb language plpgsql as $$
begin delete from private.rate_limits where true; return public.sea(t, a || jsonb_build_object('request', q)); end $$;
do $$
declare u uuid := gen_random_uuid(); s uuid := gen_random_uuid(); r jsonb; r2 jsonb; q uuid; a jsonb; c0 bigint; n int; i int; bk bigint; bad boolean := false; common text; rare text; epic text;
  tok constant uuid := '5b2d7c10-0000-4000-8000-000000000001'; best constant jsonb := '[12802,15202,16401,17600,22400,24802,29601,32001,34400,36802,39200,41600,46402,48800,51201,56002,58402,60800,63202,65600,68001,69040,70082,71121,72162,74240,76321,78400,82560,83602,84640,86722,88802,89841,90882,92960,95041,96082,97121,99201,100240,101281,103361,105442,107522,109600,111680,113761,115840,117920,118962,120000,120001,122080,122082,123120,124162,126241,128042,128940,129842,131642,133441,134342,135240,136141,137041,137042,137940,140642,142441,143340,144241,145142,147842,148740,149642,150540,151442,153240,154142,155041,156841,157740,158641,160440,160441,162241,164041,165840,166742,167640,168541,169442,171241,173042,173940,174841,175740,176642,177540,178441,179340,180242,182041]'; half jsonb;
begin
  insert into auth.users(id) values (u); perform private.ensure_player(u);
  perform set_config('request.jwt.claims', jsonb_build_object('sub', u, 'role', 'authenticated')::text, true);
  perform public.game_load(); perform public.session_claim(s); a := jsonb_build_object('session', s);
  perform private.sea_open();
  insert into private.jetty_player (uid) values (u) on conflict do nothing;
  insert into private.jetty_bag select u, x, 1, 10, 0 from generate_series(0, 11) x;
  r := pg_temp.sea('load', a);
  perform pg_temp.ok(r->'sea'->>'kelong' is null and pg_temp.sea('night', a)->>'error' = 'Kelong Malam belum dibuka.', 'kelong: hidden and closed for players until it is opened');
  perform private.kelong_open();
  delete from private.jetty_bag where uid = u and item > 8;
  perform pg_temp.ok(pg_temp.sea('night', a) ? 'error', 'kelong: needs 10 kinds of catch');
  insert into private.jetty_bag select u, x, 1, 10, 0 from generate_series(9, 11) x;
  r := pg_temp.sea('night', a);
  perform pg_temp.ok((r->>'token') is not null and not r ? 'sea', 'kelong: a song starts and tells no prize');
  perform pg_temp.ok(pg_temp.sea('nightend', a || jsonb_build_object('token', r->'token', 'taps', best)) ? 'error', 'kelong: taps ahead of the clock are refused');
  perform pg_temp.ok(pg_temp.sea('nightend', a || jsonb_build_object('token', gen_random_uuid(), 'taps', best)) ? 'error', 'kelong: another token is refused');

  -- a perfect song
  c0 := (select coins from public.player_state where user_id = u);
  update private.sea_player set night_token = tok, night_at = clock_timestamp() - interval '20 seconds' where uid = u;
  perform pg_temp.ok(pg_temp.sea('nightend', a || jsonb_build_object('token', tok, 'taps', best)) ? 'error', 'kelong: a song cannot end before its time');
  update private.sea_player set night_at = clock_timestamp() - interval '47 seconds' where uid = u;
  perform pg_temp.ok(pg_temp.sea('nightend', a || jsonb_build_object('token', tok, 'taps', '[9000,1]'::jsonb)) ? 'error' and pg_temp.sea('nightend', a || jsonb_build_object('token', tok, 'taps', '["x"]'::jsonb)) ? 'error'
    and pg_temp.sea('nightend', a || jsonb_build_object('token', tok, 'taps', '[-5]'::jsonb)) ? 'error' and pg_temp.sea('nightend', a || jsonb_build_object('token', tok, 'taps', (select jsonb_agg(4) from generate_series(1, 401)))) ? 'error', 'kelong: broken taps are refused');
  q := gen_random_uuid(); r := pg_temp.sea('nightend', a || jsonb_build_object('token', tok, 'taps', best), q); r2 := pg_temp.sea('nightend', a || jsonb_build_object('token', tok, 'taps', best), q);
  perform pg_temp.ok((r->>'pct')::int = 100 and jsonb_array_length(r->'catches') = 4 and (r->>'chest')::int = 500 and (r->>'record')::boolean and r = r2
    and (select coins from public.player_state where user_id = u) = c0 + 500, 'kelong: a perfect song gives 4 catches and the S chest, once');
  perform pg_temp.ok((select bool_and((x->>'id')::int between 46 and 53) from jsonb_array_elements(r->'catches') x) and (r->'sea'->'kelong'->>'best')::int = 100 and (r->'sea'->'kelong'->>'chest')::int = 0, 'kelong: only its own catches; the record is kept');
  perform pg_temp.ok(pg_temp.sea('nightend', a || jsonb_build_object('token', tok, 'taps', best)) ? 'error', 'kelong: a song cannot be used twice');
  update private.sea_player set night_token = tok, night_at = clock_timestamp() - interval '47 seconds' where uid = u;
  r := pg_temp.sea('nightend', a || jsonb_build_object('token', tok, 'taps', best));
  perform pg_temp.ok((r->>'chest')::int = 0 and (select coins from public.player_state where user_id = u) = c0 + 500, 'kelong: the S chest pays once a day');
  -- nothing tapped: the lamp goes out early, no catch
  update private.sea_player set night_token = tok, night_at = clock_timestamp() - interval '12 seconds' where uid = u;
  r := pg_temp.sea('nightend', a || jsonb_build_object('token', tok, 'taps', '[]'::jsonb));
  perform pg_temp.ok((r->>'out')::boolean and r->'catches' = '[]', 'kelong: a lamp left alone goes out');
  update private.sea_player set night_token = tok, night_at = clock_timestamp() - interval '11 minutes' where uid = u;
  perform pg_temp.ok(pg_temp.sea('nightend', a || jsonb_build_object('token', tok, 'taps', best)) ? 'error', 'kelong: a stale song is refused');

  -- bait
  select id into common from public.cfg_fruits where rarity = 'common' order by idx limit 1;
  select id into rare from public.cfg_fruits where rarity = 'rare' order by idx limit 1;
  select id into epic from public.cfg_fruits where rarity = 'epic' order by idx limit 1;
  delete from public.player_seeds where user_id = u;
  insert into public.player_seeds (user_id, fruit_id, mutation, count, locked) values (u, common, 'normal', 9, false), (u, rare, 'gold', 50, false), (u, epic, 'normal', 50, false);
  perform pg_temp.ok(pg_temp.sea('night', a || jsonb_build_object('bait', common)) ? 'error' and pg_temp.sea('night', a || jsonb_build_object('bait', rare)) ? 'error', 'kelong: bait needs enough Normal seeds');
  begin perform pg_temp.sea('night', a || jsonb_build_object('bait', epic)); exception when others then bad := sqlerrm = 'invalid_request'; end;
  perform pg_temp.ok(bad, 'kelong: Epic seeds and rarer are never bait');
  update public.player_seeds set count = 25, locked = true where user_id = u and fruit_id = common;
  perform pg_temp.ok(pg_temp.sea('night', a || jsonb_build_object('bait', common)) ? 'error', 'kelong: locked seeds are safe');
  update public.player_seeds set locked = false where user_id = u and fruit_id = common;
  perform pg_temp.sea('night', a || jsonb_build_object('bait', common));
  perform pg_temp.ok((select count from public.player_seeds where user_id = u and fruit_id = common) = 25, 'kelong: starting a song uses no seeds');
  delete from private.jetty_bag where uid = u and item >= 30; insert into private.jetty_bag select u, x, 0, 10, 0 from generate_series(30, 53) x where x not in (38, 31, 40, 41, 42, 43, 44, 45, 32, 51, 52, 53);
  -- Common left to find: 31 and 38 only, so every Common catch with bait must be one of them
  update private.sea_player set night_token = tok, night_at = clock_timestamp() - interval '47 seconds' where uid = u;
  r := pg_temp.sea('nightend', a || jsonb_build_object('token', tok, 'taps', best));
  perform pg_temp.ok((r->>'baited')::int = 10 and (select count from public.player_seeds where user_id = u and fruit_id = common) = 15, 'kelong: 10 Common seeds are one bait');
  n := 0;
  for i in 1..200 loop delete from private.jetty_bag where uid = u and item in (31, 38); r := private.sea_catch(u, 2, 50, true); if private.jetty_tier((r->>'id')::int) = 0 and (r->>'id')::int not in (31, 38) then n := n + 1; end if; end loop;
  perform pg_temp.ok(n = 0, 'kelong: bait brings creatures the player does not have yet');
  delete from private.jetty_bag where uid = u and item >= 30;
  for i in 1..6000 loop perform private.sea_catch(u, 2, 50, true); end loop;
  perform pg_temp.ok((select sum(qty) from private.jetty_bag where uid = u and private.jetty_tier(item) = 0 and item >= 30) between 2850 and 3170
    and (select sum(qty) from private.jetty_bag where uid = u and private.jetty_tier(item) >= 4 and item >= 30) between 65 and 160, 'kelong: bait does not change the rarity odds');
  -- a song lost with bait uses no seeds
  update private.sea_player set night_token = tok, night_bait = common, night_at = clock_timestamp() - interval '12 seconds' where uid = u;
  perform pg_temp.sea('nightend', a || jsonb_build_object('token', tok, 'taps', '[]'::jsonb));
  perform pg_temp.ok((select count from public.player_seeds where user_id = u and fruit_id = common) = 15, 'kelong: no catch, no seeds used');

  -- one bag
  r := public.jetty('sell', a || jsonb_build_object('request', gen_random_uuid(), 'version', (select version from private.jetty_player where uid = u), 'items', '[46]'::jsonb));
  perform pg_temp.ok((r->>'gain')::int > 0 and private.jetty_tier(46) = 0 and private.jetty_tier(53) = 6, 'kelong: its catches sell like the others');
  bk := private.take_backup('manual'); update private.sea_player set night_best = 0 where uid = u;
  perform private.restore_player(u, bk, u);
  perform pg_temp.ok((select night_best from private.sea_player where uid = u) = 100, 'kelong: a restore brings the record back');
  perform pg_temp.ok(not has_function_privilege('authenticated', 'private.kelong_play(uuid,jsonb)', 'execute') and not has_function_privilege('authenticated', 'private.kelong_open(boolean)', 'execute'), 'kelong: players reach only public.sea');
  perform private.kelong_open(false); perform private.sea_open(false); delete from auth.users where id = u;
end $$;
