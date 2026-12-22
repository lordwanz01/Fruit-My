-- FRUIT MY · Auto Roll only during active play (owner request 2026-12-23).
-- The rule "Auto Roll only works during active gameplay" is now also checked by the
-- server: a run of rolls with no other game action counts up, and after
-- afk_roll_limit rolls in a row the server asks "Masih di sana?" (code 'afk') until
-- the player answers it (action 'present') or does anything else in the garden.
-- The game sends 'present' by itself while the player is touching the screen, so an
-- active player never sees the question. A tab left alone stops after ~30 minutes.

insert into public.cfg_game (key, value) values ('afk_roll_limit', '1000')
on conflict (key) do nothing;

alter table public.player_state add column if not exists afk_rolls int not null default 0;

do $$
declare d text; n text;
  afk_check constant text :=
       E'  if p_type = ''roll'' then\n'
    || E'    update public.player_state set afk_rolls = afk_rolls + 1 where user_id = uid returning afk_rolls into v_afk;\n'
    || E'    if v_afk > (private.cfg(''afk_roll_limit''))::int then\n'
    || E'      update public.player_state set afk_rolls = afk_rolls - 1 where user_id = uid;\n'
    || E'      return jsonb_build_object(''error'', ''Masih di sana? Tekan untuk teruskan Auto Roll.'', ''code'', ''afk'');\n'
    || E'    end if;\n'
    || E'  elsif p_type not in (''name'', ''color'', ''gender'') then\n'
    || E'    update public.player_state set afk_rolls = 0 where user_id = uid and afk_rolls <> 0;\n'
    || E'  end if;\n';
begin
  d := pg_get_functiondef('public.game_action(text,bigint,jsonb,uuid)'::regprocedure);
  if position('afk_rolls' in d) = 0 then
    n := replace(d, E'  seed jsonb;\n', E'  seed jsonb;\n  v_afk int;\n');
    n := replace(n, E'  select * into st from public.player_state where user_id = uid for update;\n', afk_check || E'  select * into st from public.player_state where user_id = uid for update;\n');
    n := replace(n, E'    when ''roll'', ''plant'',', E'    when ''present'' then\n      null;\n    when ''roll'', ''plant'',');
    if position('v_afk int' in n) = 0 or position('afk_roll_limit' in n) = 0 or position('''present''' in n) = 0 then
      raise exception 'game_action afk patch did not apply';
    end if;
    execute n;
  end if;
end $$;
