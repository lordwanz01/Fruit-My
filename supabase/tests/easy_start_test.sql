-- Easier start: six tutorial steps, one coin waiting on the very first fruit (once), my_firsts.
\set ON_ERROR_STOP 1
create or replace function pg_temp.ok(c boolean, m text) returns void language plpgsql as $$ begin if c is not true then raise exception 'FAIL %', m; end if; raise notice 'ok - %', m; end $$;
do $$
declare u uuid := gen_random_uuid(); s uuid := gen_random_uuid(); r jsonb; t text;
begin
  insert into auth.users(id) values (u); perform private.ensure_player(u);
  perform set_config('request.jwt.claims', jsonb_build_object('sub', u, 'role', 'authenticated')::text, true);
  perform public.game_load();
  perform pg_temp.ok((select string_agg(step, ',' order by sort) from public.cfg_tutorial_steps where sort <= 6) = 'plant,grow,collect,roll,eggs,hatch', 'start: six steps in order');
  perform pg_temp.ok(public.my_firsts() - array['kinds','trap','dive'] = '{"fish":false,"cave":false,"stall":false}', 'start: nothing tried yet');
  perform private.play_core(u, 'plant', '{"plot":1,"key":"pisang|normal"}');
  perform pg_temp.ok((private.plot_status(p, private.ms(now()))).state = 'growing' and private.plot_collect(u, 1::smallint, private.ms(now())) = 0, 'start: nothing to collect while it grows') from public.player_plots p where user_id = u and plot = 1;
  perform pg_temp.ok((private.plot_status(p, private.ms(p.mature_at))).pending = 1, 'start: the first coin is there the moment the first fruit is ripe') from public.player_plots p where user_id = u and plot = 1;
  perform pg_temp.ok(private.plot_collect(u, 1::smallint, private.ms(p.mature_at)) = 1, 'start: it is collected') from public.player_plots p where user_id = u and plot = 1;
  perform pg_temp.ok(private.plot_collect(u, 1::smallint, private.ms(p.mature_at)) = 0 and (private.plot_status(p, private.ms(p.mature_at) + 10000)).pending = 1, 'start: only once, then the normal pace') from public.player_plots p where user_id = u and plot = 1;
  insert into public.player_seeds (user_id, fruit_id, mutation, count) values (u, 'pisang', 'normal', 1) on conflict (user_id, fruit_id, mutation) do update set count = 1;
  perform private.play_core(u, 'plant', '{"plot":2,"key":"pisang|normal"}');
  perform pg_temp.ok((select earned from public.player_plots where user_id = u and plot = 2) = 0, 'start: later plants start from zero');
  foreach t in array array['plant','grow','collect'] loop
    update public.player_plots set mature_at = now() - interval '1 second' where user_id = u and plot = 1; update public.player_state set collects_total = 1 where user_id = u;
    r := public.complete_tutorial_step(t); perform pg_temp.ok(r->>'error' is null, 'start: step ' || t);
  end loop;
  perform pg_temp.ok(public.complete_tutorial_step('eggs')->>'code' = 'order', 'start: the six steps still go in order');
  insert into public.player_pet_found (user_id, pet_id, shiny) select u, id, false from public.cfg_pets limit 1;
  update public.player_state set rolls = 1 where user_id = u;
  perform public.complete_tutorial_step('roll');
  perform pg_temp.ok((public.complete_tutorial_step('eggs')->>'reward')::int = (select reward_coins from public.cfg_tutorial_steps where step = 'eggs') and public.complete_tutorial_step('hatch')->>'error' is null, 'start: eggs right after the roll, the reward is paid');
  insert into private.jetty_player (uid) values (u) on conflict do nothing; insert into private.jetty_bag (uid, item, qty, best, worth) values (u, 0, 1, 1, 1);
  perform pg_temp.ok(public.complete_tutorial_step('fish')->>'error' is null, 'start: an older game may still send the fish step');
  perform pg_temp.ok((public.my_firsts()->>'fish')::boolean and not has_function_privilege('anon', 'public.my_firsts()', 'execute'), 'start: a first fish is noticed; signed-in players only');
  perform private.sea_open(false);
  perform pg_temp.ok(not public.my_firsts() ? 'kinds', 'goal: nothing about the sea while it is closed');
  perform private.sea_open();
  perform pg_temp.ok(public.my_firsts() @> '{"kinds":1,"trap":false,"dive":false}', 'goal: kinds of catch counted, no trap or dive yet');
  insert into private.sea_player (uid, best_depth) values (u, 900) on conflict (uid) do update set best_depth = 900;
  insert into private.sea_trap (uid, spot, hours, ready_at) values (u, 0, 1, now());
  perform pg_temp.ok(public.my_firsts() @> '{"trap":true,"dive":true}', 'goal: a trap and a dive are noticed');
  delete from auth.users where id = u;
end $$;
