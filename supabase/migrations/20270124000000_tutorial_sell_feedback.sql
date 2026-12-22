-- ============================================================================
-- FRUIT MY · owner request 2026-12-22
--  1. Tutorial: three more steps (Auto Roll, equip a pet, change your name).
--     Players who already finished the tutorial get them marked done (no reward).
--  2. Sell many at once: seeds and pets in one atomic action ('sellMany'),
--     fish by chosen kinds (jetty 'sell' with an optional items list).
--  3. Player feedback (bug, lag, delay, idea) for the owner, with an admin view.
-- ============================================================================

-- ---------------------------------------------------------------- 1. tutorial
update public.cfg_tutorial_steps set sort = sort + 100;
insert into public.cfg_tutorial_steps (step, sort, reward_coins, title) values
  ('auto',   150, 0, 'Use Auto Roll'),
  ('equip',  160, 0, 'Equip a pet'),
  ('rename', 170, 0, 'Choose your name')
on conflict (step) do nothing;
update public.cfg_tutorial_steps c set sort = v.n from (values
  ('plant', 1), ('grow', 2), ('collect', 3), ('roll', 4), ('auto', 5), ('inventory', 6),
  ('eggs', 7), ('hatch', 8), ('equip', 9), ('rename', 10), ('fish', 11)) v(step, n)
where c.step = v.step;

insert into public.player_tutorial (user_id, step, reward_coins)
select t.user_id, x.step, 0 from public.player_tutorial t cross join (values ('auto'), ('equip'), ('rename')) x(step)
where t.step = 'fish'
on conflict do nothing;

create or replace function public.complete_tutorial_step(p_step text) returns jsonb
language plpgsql volatile security definer set search_path = '' as $$
declare
  uid uuid := private.require_user();
  st public.player_state;
  cfg_step public.cfg_tutorial_steps;
  ok boolean;
begin
  if not private.rate_ok(uid, 'tutorial', 30, interval '1 minute') then
    return jsonb_build_object('error', 'Too many requests.', 'code', 'rate_limited');
  end if;
  perform private.ensure_player(uid);
  select * into st from public.player_state where user_id = uid for update;
  select * into cfg_step from public.cfg_tutorial_steps c where c.step = p_step;
  if cfg_step.step is null then
    return jsonb_build_object('error', 'Unknown tutorial step.', 'code', 'bad_request');
  end if;
  if exists (select 1 from public.player_tutorial t where t.user_id = uid and t.step = p_step) then
    return private.envelope(uid, jsonb_build_object('reward', 0, 'already', true));
  end if;
  if exists (select 1 from public.cfg_tutorial_steps c where c.sort < cfg_step.sort
             and not exists (select 1 from public.player_tutorial t where t.user_id = uid and t.step = c.step)) then
    return jsonb_build_object('error', 'Finish the previous tutorial step first.', 'code', 'order');
  end if;
  ok := case p_step
    when 'plant'   then st.plants_total > 0
    when 'grow'    then st.collects_total > 0 or exists (select 1 from public.player_plots pl
                          where pl.user_id = uid and pl.mature_at is not null and pl.mature_at <= now())
    when 'collect' then st.collects_total > 0
    when 'roll'    then st.rolls > 0
    when 'auto'    then st.rolls > 1          -- Auto Roll made at least one more roll
    when 'hatch'   then exists (select 1 from public.player_pet_found f where f.user_id = uid)
    when 'equip'   then st.equipped_pet is not null
    when 'rename'  then exists (select 1 from public.player_profiles p where p.user_id = uid
                                 and p.username !~* '^farmer[0-9]+$')
    when 'fish'    then exists (select 1 from private.jetty_bag b where b.uid = st.user_id)
    else true  -- 'inventory' and 'eggs' are information screens
  end;
  if not ok then
    return jsonb_build_object('error', 'Tutorial step not done yet.', 'code', 'not_done');
  end if;
  insert into public.player_tutorial (user_id, step, reward_coins) values (uid, p_step, cfg_step.reward_coins);
  if cfg_step.reward_coins > 0 then
    perform private.add_coins(uid, cfg_step.reward_coins, 'tutorial', jsonb_build_object('step', p_step));
    update public.player_state set revision = revision + 1, updated_at = now() where user_id = uid;
  end if;
  return private.envelope(uid, jsonb_build_object('reward', cfg_step.reward_coins));
end $$;

-- ---------------------------------------------------------------- 2a. sell many seeds / pets
-- 'sellMany' runs the same checks as each single sale, in one transaction: if any item
-- is not sellable (locked, too few, equipped pet, changed list), nothing is sold.
-- Pets are sold from the highest list position down, so earlier positions never shift.
create or replace function private.play_many(p_uid uuid, a jsonb) returns jsonb
language plpgsql volatile set search_path = '' as $$
declare
  fail constant text := 'Action unavailable. Refresh your garden.';
  e jsonb; r jsonb; gain bigint := 0; n int := 0;
begin
  if jsonb_typeof(a->'seeds') is distinct from 'array' and jsonb_typeof(a->'pets') is distinct from 'array' then
    raise exception using errcode = 'P0001', message = fail;
  end if;
  if coalesce(jsonb_array_length(a->'seeds'), 0) + coalesce(jsonb_array_length(a->'pets'), 0) not between 1 and 200 then
    raise exception using errcode = 'P0001', message = 'Choose 1 to 200 items.';
  end if;
  for e in select x from jsonb_array_elements(coalesce(a->'seeds', '[]')) x loop
    if jsonb_typeof(e) <> 'object' or jsonb_typeof(e->'key') <> 'string' then
      raise exception using errcode = 'P0001', message = fail;
    end if;
    r := private.play_core(p_uid, 'sell', jsonb_build_object('key', e->'key', 'qty', e->'qty'));
    gain := gain + coalesce((r->>'gain')::bigint, 0); n := n + 1;
  end loop;
  for e in select x from jsonb_array_elements(coalesce(a->'pets', '[]')) x
            order by (case when jsonb_typeof(x->'pet') = 'number' then (x->>'pet')::numeric end) desc nulls last loop
    if jsonb_typeof(e) <> 'object' then raise exception using errcode = 'P0001', message = fail; end if;
    r := private.play(p_uid, 'sell', jsonb_build_object('pet', e->'pet', 'petId', e->'petId'));
    gain := gain + coalesce((r->>'gain')::bigint, 0); n := n + 1;
  end loop;
  return jsonb_build_object('gain', gain, 'count', n);
end $$;
revoke all on function private.play_many(uuid, jsonb) from public;
do $$ begin execute 'revoke all on function private.play_many(uuid, jsonb) from anon, authenticated';
exception when undefined_object then null; end $$;

-- private.play: route 'sellMany' (everything else unchanged).
do $$
declare def text;
begin
  def := pg_get_functiondef('private.play(uuid, text, jsonb)'::regprocedure);
  if position('sellMany' in def) = 0 then
    -- first "begin" on its own line = the function body (comments may be stripped on the server)
    def := regexp_replace(def, '(\nbegin[ \t]*\n)',
      E'\\1  if p_type = ''sellMany'' then return private.play_many(p_uid, a); end if;\n');
    if position('sellMany' in def) = 0 then raise exception 'private.play patch did not apply'; end if;
    execute def;
  end if;
end $$;

-- public.game_action: accept 'sellMany' (it runs inside the same savepoint, so a
-- failed item rolls the whole batch back).
do $$
declare def text;
begin
  def := pg_get_functiondef('public.game_action(text, bigint, jsonb, uuid)'::regprocedure);
  if position('''sellMany''' in def) = 0 then
    def := replace(def, '''sell'', ''unlock'',', '''sell'', ''sellMany'', ''unlock'',');
    if position('''sellMany''' in def) = 0 then raise exception 'public.game_action patch did not apply'; end if;
    execute def;
  end if;
end $$;

-- ---------------------------------------------------------------- 2b. sell chosen fish
-- jetty 'sell' keeps selling every fish when no list is given; with p_args.items
-- (fish ids 0-23) only those kinds are sold. The bag now also reports each kind's value.
do $$
declare def text; before text;
begin
  def := pg_get_functiondef('public.jetty(text, jsonb)'::regprocedure);
  if position('jetty_pick' in def) = 0 then
    before := def;
    def := replace(def,
      'select coalesce(sum(worth), 0) into gain from private.jetty_bag where uid = u and item < 24;',
      'if p_args ? ''items'' and (jsonb_typeof(p_args->''items'') <> ''array'' or jsonb_array_length(p_args->''items'') not between 1 and 24
          or exists (select 1 from jsonb_array_elements(p_args->''items'') x where jsonb_typeof(x) <> ''number'' or x::text !~ ''^[0-9]{1,2}$'' or x::int > 23)) then
        return jsonb_build_object(''error'', ''Pilihan ikan tidak sah.'');
      end if;
      select coalesce(sum(worth), 0) into gain from private.jetty_bag where uid = u and item < 24
        and (not p_args ? ''items'' or item in (select x::int from jsonb_array_elements(p_args->''items'') x)) /* jetty_pick */;');
    def := replace(def,
      'update private.jetty_bag set qty = 0, worth = 0 where uid = u and item < 24;',
      'update private.jetty_bag set qty = 0, worth = 0 where uid = u and item < 24
        and (not p_args ? ''items'' or item in (select x::int from jsonb_array_elements(p_args->''items'') x));');
    def := replace(def,
      'jsonb_build_object(''qty'', qty, ''best'', best)',
      'jsonb_build_object(''qty'', qty, ''best'', best, ''worth'', worth)');
    if position('jetty_pick' in def) = 0 or position('''worth'', worth' in def) = 0 then
      raise exception 'public.jetty patch did not apply';
    end if;
    execute def;
  end if;
end $$;

-- ---------------------------------------------------------------- 3. feedback
create table if not exists private.feedback (
  id bigint generated always as identity primary key,
  user_id uuid references auth.users(id) on delete set null,
  kind text not null check (kind in ('bug', 'lag', 'delay', 'idea', 'other')),
  body text not null check (char_length(body) between 5 and 1000),
  screen text check (char_length(screen) <= 40),
  device jsonb not null default '{}' check (octet_length(device::text) <= 2000),
  created_at timestamptz not null default now(),
  status text not null default 'new' check (status in ('new', 'read', 'done')),
  note text check (char_length(note) <= 300)
);
create index if not exists feedback_new on private.feedback (status, id desc);
alter table private.feedback enable row level security;  -- no policies: only the functions below read or write it

create or replace function public.feedback_send(p_kind text, p_body text, p_screen text, p_device jsonb)
returns jsonb language plpgsql volatile security definer set search_path = '' as $$
declare uid uuid := private.require_user(); v text := btrim(coalesce(p_body, ''));
begin
  if p_kind not in ('bug', 'lag', 'delay', 'idea', 'other') then
    return jsonb_build_object('error', 'Pilih jenis maklum balas.');
  end if;
  if char_length(v) < 5 then return jsonb_build_object('error', 'Tulis sekurang-kurangnya 5 huruf.'); end if;
  if char_length(v) > 1000 then return jsonb_build_object('error', 'Maksimum 1000 huruf.'); end if;
  if not private.rate_ok(uid, 'feedback', 3, interval '10 minutes')
     or (select count(*) from private.feedback f where f.user_id = uid and f.created_at > now() - interval '1 day') >= 15 then
    return jsonb_build_object('error', 'Terima kasih! Anda sudah hantar banyak maklum balas. Cuba lagi sebentar nanti.');
  end if;
  insert into private.feedback (user_id, kind, body, screen, device)
  values (uid, p_kind, v, left(p_screen, 40),
          case when jsonb_typeof(p_device) = 'object' and octet_length(p_device::text) <= 2000 then p_device else '{}' end);
  return jsonb_build_object('ok', true);
end $$;
revoke all on function public.feedback_send(text, text, text, jsonb) from public, anon;
grant execute on function public.feedback_send(text, text, text, jsonb) to authenticated;

-- Owner only: list, mark read/done, counts.
create or replace function public.admin_feedback(p_action text, p_args jsonb) returns jsonb
language plpgsql volatile security definer set search_path = '' as $$
declare uid uuid := private.require_user(); f text := coalesce(p_args->>'status', 'open'); rows jsonb;
begin
  if not private.is_admin(uid) then return jsonb_build_object('error', 'Admin only.'); end if;
  if p_action = 'set' then
    if (p_args->>'status') not in ('new', 'read', 'done') or (p_args->>'id') !~ '^[0-9]{1,12}$' then
      return jsonb_build_object('error', 'Bad request.');
    end if;
    update private.feedback set status = p_args->>'status', note = coalesce(left(p_args->>'note', 300), note)
     where id = (p_args->>'id')::bigint;
    return jsonb_build_object('ok', true);
  elsif p_action = 'list' then
    select coalesce(jsonb_agg(x order by x.id desc), '[]') into rows from (
      select fb.id, fb.kind, fb.body, fb.screen, fb.device, fb.status, fb.note,
             (extract(epoch from fb.created_at) * 1000)::bigint as at,
             p.public_id as "publicId", p.username,
             (select count(*) from private.feedback o where o.user_id = fb.user_id) as "fromUser"
        from private.feedback fb left join public.player_profiles p on p.user_id = fb.user_id
       where ((f = 'all') or (f = 'open' and fb.status <> 'done') or (fb.status = f))
         and (p_args->>'kind' is null or fb.kind = p_args->>'kind')
       order by fb.id desc limit 150) x;
    return jsonb_build_object('items', rows,
      'counts', (select jsonb_build_object('new', count(*) filter (where status = 'new'),
                   'open', count(*) filter (where status <> 'done'), 'all', count(*),
                   'bug', count(*) filter (where kind = 'bug' and status <> 'done'),
                   'lag', count(*) filter (where kind = 'lag' and status <> 'done'),
                   'delay', count(*) filter (where kind = 'delay' and status <> 'done'),
                   'idea', count(*) filter (where kind = 'idea' and status <> 'done'))
                 from private.feedback));
  end if;
  return jsonb_build_object('error', 'Unknown action.');
end $$;
revoke all on function public.admin_feedback(text, jsonb) from public, anon;
grant execute on function public.admin_feedback(text, jsonb) to authenticated;
