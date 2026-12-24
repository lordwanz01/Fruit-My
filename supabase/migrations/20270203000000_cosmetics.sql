-- FRUIT MY · Name colours and profile frames (owner request 2026-12-24).
-- Pure cosmetics bought with coins: no income, luck, growth or any other power.
-- Shown to other players in chat, rankings and player cards (visit, search, friends).
create table if not exists public.cfg_cosmetics (
  id text primary key,
  kind text not null check (kind in ('name', 'frame')),
  name text not null,
  price bigint not null check (price > 0),
  sort int not null default 0
);
alter table public.cfg_cosmetics enable row level security;
drop policy if exists "anyone can read" on public.cfg_cosmetics;
create policy "anyone can read" on public.cfg_cosmetics for select to anon, authenticated using (true);
revoke insert, update, delete on public.cfg_cosmetics from anon, authenticated;
insert into public.cfg_cosmetics (id, kind, name, price, sort) values
  ('n_pucuk',   'name',  'Hijau Pucuk',       250000,    1),
  ('n_laut',    'name',  'Biru Laut',         250000,    2),
  ('n_bunga',   'name',  'Merah Jambu Bunga', 500000,    3),
  ('n_emas',    'name',  'Emas',              2000000,   4),
  ('n_galaksi', 'name',  'Galaksi',           10000000,  5),
  ('n_pelangi', 'name',  'Pelangi',           50000000,  6),
  ('n_gerhana', 'name',  'Gerhana',           200000000, 7),
  ('f_kayu',    'frame', 'Bingkai Kayu',      100000,    1),
  ('f_daun',    'frame', 'Bingkai Daun Tropika', 500000, 2),
  ('f_perak',   'frame', 'Bingkai Perak',     2000000,   3),
  ('f_emas',    'frame', 'Bingkai Emas',      10000000,  4),
  ('f_kristal', 'frame', 'Bingkai Kristal',   50000000,  5),
  ('f_api',     'frame', 'Bingkai Api Mythic', 150000000, 6),
  ('f_gerhana', 'frame', 'Bingkai Gerhana',   500000000, 7)
on conflict (id) do nothing;

create table if not exists private.player_cosmetics (
  user_id uuid not null references public.player_state(user_id) on delete cascade,
  cosmetic_id text not null references public.cfg_cosmetics(id),
  bought_at timestamptz not null default now(),
  primary key (user_id, cosmetic_id)
);
alter table private.player_cosmetics enable row level security;

alter table public.player_profiles add column if not exists name_color text references public.cfg_cosmetics(id);
alter table public.player_profiles add column if not exists frame text references public.cfg_cosmetics(id);

create or replace function private.cosmetics_json(p_uid uuid) returns jsonb language sql stable set search_path = '' as $$
  select jsonb_build_object(
    'owned', coalesce((select jsonb_agg(cosmetic_id order by cosmetic_id) from private.player_cosmetics where user_id = p_uid), '[]'),
    'name', (select name_color from public.player_profiles where user_id = p_uid),
    'frame', (select frame from public.player_profiles where user_id = p_uid))
$$;

create or replace function private.cosmetic_act(p_uid uuid, p_type text, a jsonb) returns jsonb
language plpgsql set search_path = '' as $$
declare c public.cfg_cosmetics; st public.player_state; v_id text := a->>'id'; v_kind text := a->>'kind';
begin
  if p_type = 'cosmeticBuy' then
    select * into c from public.cfg_cosmetics where id = v_id;
    if c.id is null then raise exception using errcode = 'P0001', message = 'Item tidak wujud.'; end if;
    if exists (select 1 from private.player_cosmetics where user_id = p_uid and cosmetic_id = c.id) then
      raise exception using errcode = 'P0001', message = 'Anda sudah memiliki item ini.';
    end if;
    select * into st from public.player_state where user_id = p_uid for update;
    if st.coins < c.price then raise exception using errcode = 'P0001', message = 'Coin tidak mencukupi.'; end if;
    perform private.add_coins(p_uid, -c.price, 'cosmetic', jsonb_build_object('id', c.id), null, false);
    insert into private.player_cosmetics (user_id, cosmetic_id) values (p_uid, c.id);
    -- a new purchase is worn at once
    if c.kind = 'name' then update public.player_profiles set name_color = c.id where user_id = p_uid;
    else update public.player_profiles set frame = c.id where user_id = p_uid; end if;
    return jsonb_build_object('cosmetic', c.id, 'paid', c.price);
  end if;
  -- cosmeticEquip: wear an owned item, or take one kind off (id null)
  if v_kind not in ('name', 'frame') then raise exception using errcode = 'P0001', message = 'Action unavailable. Refresh your garden.'; end if;
  if v_id is not null and not exists (
       select 1 from private.player_cosmetics pc join public.cfg_cosmetics k on k.id = pc.cosmetic_id
        where pc.user_id = p_uid and pc.cosmetic_id = v_id and k.kind = v_kind) then
    raise exception using errcode = 'P0001', message = 'Anda belum memiliki item ini.';
  end if;
  if v_kind = 'name' then update public.player_profiles set name_color = v_id where user_id = p_uid;
  else update public.player_profiles set frame = v_id where user_id = p_uid; end if;
  return jsonb_build_object('worn', v_id);
end $$;
revoke all on function private.cosmetic_act(uuid, text, jsonb) from public;

-- garden state carries the player's own cosmetics
do $$
declare d text; n text;
begin
  d := pg_get_functiondef('private.garden_json(uuid)'::regprocedure);
  if position('cosmetics_json' in d) = 0 then
    n := replace(d, '''missions'', private.gm_json(p_uid),', '''missions'', private.gm_json(p_uid), ''cosmetics'', private.cosmetics_json(p_uid),');
    if n = d then raise exception 'garden_json cosmetics patch did not apply'; end if;
    execute n;
  end if;
  d := pg_get_functiondef('private.play(uuid,text,jsonb)'::regprocedure);
  if position('cosmetic_act' in d) = 0 then
    n := regexp_replace(d, E'(\nbegin[ \t]*\n)',
      E'\\1  if p_type in (''cosmeticBuy'', ''cosmeticEquip'') then return private.cosmetic_act(p_uid, p_type, a); end if;\n');
    if n = d then raise exception 'private.play cosmetics patch did not apply'; end if;
    execute n;
  end if;
  d := pg_get_functiondef('public.game_action(text,bigint,jsonb,uuid)'::regprocedure);
  if position('cosmeticBuy' in d) = 0 then
    n := replace(d, '''missionClaim'', ''unlock'',', '''missionClaim'', ''cosmeticBuy'', ''cosmeticEquip'', ''unlock'',');
    if n = d then raise exception 'game_action cosmetics patch did not apply'; end if;
    execute n;
  end if;
end $$;

-- other players see the name colour and frame wherever they see the title
do $$
declare f regprocedure; d text; n text;
begin
  foreach f in array array['public.leaderboard(text)'::regprocedure, 'private.card(uuid,uuid)'::regprocedure, 'public.chat_recent(bigint,bigint)'::regprocedure] loop
    d := pg_get_functiondef(f);
    if position('name_color' in d) = 0 then
      n := replace(d, '''title'', p.title,', '''title'', p.title, ''nameColor'', p.name_color, ''frame'', p.frame,');
      if n = d then raise exception 'cosmetics display patch did not apply to %', f; end if;
      execute n;
    end if;
  end loop;
end $$;
