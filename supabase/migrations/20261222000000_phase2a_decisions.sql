-- =============================================================================
-- FRUIT MY · Phase 2A · owner decisions (2026-12-22)
--  1. Level curve: going from level L to L+1 needs 50 x L rolls.
--  2. Usernames: ASCII only (unchanged), first rename free, then once per 7 days,
--     plus a server-side blocked-word filter (Malay + English).
--  3. Tutorial reward: 10 coins on the last step ('eggs') = one playtest egg.
--  4. Old browser saves are never imported: legacy snapshot table/function removed.
-- Safe to run after 20261221000000_phase2a_accounts.sql.
-- =============================================================================

-- ---------------------------------------------------------------- 1. level curve
delete from public.cfg_game where key = 'rolls_per_level';
insert into public.cfg_game values
  ('level_step_rolls', '50', 'Level L -> L+1 needs 50 x L rolls. Total rolls for level L = 25 x L x (L - 1)')
on conflict (key) do update set value = excluded.value, note = excluded.note;

-- Highest level L with 25 * L * (L - 1) <= rolls.
create or replace function private.level_for_rolls(p_rolls bigint) returns integer
language plpgsql immutable set search_path = '' as $$
declare
  step constant numeric := 50;
  l integer := floor((1 + sqrt(1 + 8 * greatest(p_rolls, 0) / step)) / 2);
begin
  -- guard against floating-point edge cases
  while (step / 2) * l * (l + 1) <= p_rolls loop l := l + 1; end loop;
  while l > 1 and (step / 2) * l * (l - 1) > p_rolls loop l := l - 1; end loop;
  return greatest(l, 1);
end $$;
revoke all on function private.level_for_rolls(bigint) from public;

update public.player_state set level = private.level_for_rolls(rolls) where level <> private.level_for_rolls(rolls);

-- ---------------------------------------------------------------- 2. names
-- whole_word = false: blocked anywhere inside the name (no innocent word contains it).
-- whole_word = true : blocked only as a separate word, so 'Grape', 'Sosial', 'Dickson' stay allowed.
create table private.blocked_words (word text primary key, whole_word boolean not null);
insert into private.blocked_words (word, whole_word) values
  ('fuck', false), ('shit', false), ('bitch', false), ('cunt', false), ('pussy', false), ('asshole', false),
  ('nigger', false), ('nigga', false), ('faggot', false), ('porn', false),
  ('pukimak', false), ('kimak', false), ('lancau', false), ('pantat', false), ('butoh', false),
  ('bangsat', false), ('pelacur', false), ('sundal', false), ('haramjadah', false), ('cibai', false),
  ('kanina', false), ('lahanat', false),
  ('dick', true), ('sex', true), ('rape', true), ('nazi', true), ('hitler', true), ('whore', true),
  ('slut', true), ('bastard', true), ('babi', true), ('bodoh', true), ('bodo', true), ('sial', true),
  ('puki', true), ('konek', true), ('celaka', true), ('jubur', true), ('keling', true), ('anjing', true),
  ('setan', true), ('kote', true), ('burit', true), ('tetek', true);
revoke all on table private.blocked_words from public;

-- Lower-case and undo look-alike digits/symbols (0->o, 1->i, 3->e, 4->a, 5->s, 7->t, 8->b, @->a, $->s).
create or replace function private.name_is_blocked(p_name text) returns boolean
language sql stable set search_path = '' as $$
  with n as (select translate(lower(p_name), '0134578@$', 'oieastbas') as t)
  select exists (
    select 1 from private.blocked_words b, n
    where (not b.whole_word and regexp_replace(n.t, '[ _-]', '', 'g') like '%' || b.word || '%')
       or (b.whole_word and b.word = any (regexp_split_to_array(n.t, '[ _-]+')))
  )
$$;
revoke all on function private.name_is_blocked(text) from public;

insert into public.cfg_game values
  ('rename_cooldown_days', '7', 'First rename is free; after that once every 7 days')
on conflict (key) do update set value = excluded.value, note = excluded.note;

-- game_action: same as before, with the new rename rules and level helper.
create or replace function public.game_action(p_type text, p_revision bigint, p_args jsonb default '{}'::jsonb,
  p_request uuid default null)
returns jsonb language plpgsql volatile security definer set search_path = '' as $$
declare
  uid uuid := private.require_user();
  st public.player_state;
  prof public.player_profiles;
  prev jsonb;
  extra jsonb := '{}'::jsonb;
  res jsonb;
  v text;
  wait_until timestamptz;
  parts constant text[] := array['hair','eyes','skin','main','secondary','shoes','backpack'];
begin
  if p_request is null then
    return jsonb_build_object('error', 'Missing request id. Refresh the game.', 'code', 'bad_request');
  end if;
  if not private.rate_ok(uid, 'action', 40, interval '10 seconds') then
    return jsonb_build_object('error', 'Too many requests. Please slow down.', 'code', 'rate_limited');
  end if;
  perform private.ensure_player(uid);

  select * into st from public.player_state where user_id = uid for update;

  select response into prev from private.action_requests where user_id = uid and request_id = p_request;
  if prev is not null then
    return prev || jsonb_build_object('duplicate', true);
  end if;

  if p_revision is distinct from st.revision then
    return private.envelope(uid, jsonb_build_object('error', 'Garden updated on another device. Try again.', 'code', 'conflict'));
  end if;

  p_args := coalesce(p_args, '{}'::jsonb);
  begin
    case p_type
    when 'name' then
      v := btrim(coalesce(p_args->>'name', ''));
      if v !~ '^[A-Za-z0-9_-]([A-Za-z0-9 _-]{1,14})[A-Za-z0-9_-]$' or v ~ '  ' then
        raise exception using errcode = 'P0001', message = 'Use 3–16 letters (A–Z), numbers, spaces, _ or -.';
      end if;
      if lower(regexp_replace(v, '[ _-]', '', 'g')) ~ '(admin|moderator|fruitmy|system|official|owner)'
         or lower(v) ~ '^farmer[0-9]+$' then
        raise exception using errcode = 'P0001', message = 'That name is reserved. Choose another.';
      end if;
      if private.name_is_blocked(v) then
        raise exception using errcode = 'P0001', message = 'That name is not allowed. Choose another.';
      end if;
      select * into prof from public.player_profiles where user_id = uid;
      if prof.username = v then
        raise exception using errcode = 'P0001', message = 'That is already your name.';
      end if;
      wait_until := prof.username_changed_at
        + make_interval(days => (private.cfg('rename_cooldown_days'))::int);
      if wait_until > now() then
        raise exception using errcode = 'P0001', message = format('You can change your name again in %s day(s).',
          ceil(extract(epoch from wait_until - now()) / 86400)::int);
      end if;
      begin
        update public.player_profiles set username = v, username_changed_at = now() where user_id = uid;
      exception when unique_violation then
        raise exception using errcode = 'P0001', message = 'That name is already taken.';
      end;
    when 'color' then
      v := p_args->>'value';
      if not (p_args->>'part' = any (parts)) or v is null or v !~ '^#[0-9a-fA-F]{6}$' then
        raise exception using errcode = 'P0001', message = 'Action unavailable. Refresh your garden.';
      end if;
      update public.player_profiles
         set character = character || jsonb_build_object('colors',
               coalesce(character -> 'colors', '{}'::jsonb) || jsonb_build_object(p_args->>'part', lower(v)))
       where user_id = uid;
    when 'gender' then
      v := p_args->>'value';
      if v is null or v not in ('male', 'female') then
        raise exception using errcode = 'P0001', message = 'Action unavailable. Refresh your garden.';
      end if;
      update public.player_profiles set character = jsonb_set(character, '{gender}', to_jsonb(v)) where user_id = uid;
    when 'roll', 'plant', 'removePlant', 'lock', 'sell', 'unlock', 'collect', 'hatch', 'equip' then
      raise exception using errcode = 'P0001', message = 'Online gameplay is not enabled yet (Phase 2B).';
    else
      raise exception using errcode = 'P0001', message = 'Action unavailable. Refresh your garden.';
    end case;
  exception when sqlstate 'P0001' then
    res := jsonb_build_object('error', sqlerrm, 'code', 'rejected');
    insert into private.action_requests (user_id, request_id, action, response) values (uid, p_request, p_type, res);
    return res;
  end;

  update public.player_state set revision = revision + 1, updated_at = now() where user_id = uid;
  update public.player_profiles set last_online_at = now() where user_id = uid;
  res := private.envelope(uid, extra);
  insert into private.action_requests (user_id, request_id, action, response) values (uid, p_request, p_type, res);
  delete from private.action_requests where user_id = uid and created_at < now() - interval '1 day';
  return res;
end $$;
revoke execute on function public.game_action(text, bigint, jsonb, uuid) from public;
do $$ begin
  execute 'revoke execute on function public.game_action(text, bigint, jsonb, uuid) from anon';
  execute 'grant execute on function public.game_action(text, bigint, jsonb, uuid) to authenticated';
exception when undefined_object then null; end $$;

-- ---------------------------------------------------------------- 3. tutorial reward
update public.cfg_tutorial_steps set reward_coins = 10 where step = 'eggs';

-- ---------------------------------------------------------------- 4. no legacy import
drop function if exists public.submit_legacy_snapshot(jsonb);
drop table if exists public.legacy_snapshots;
