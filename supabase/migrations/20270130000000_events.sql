-- FRUIT MY · Seasonal events (owner request 2026-12-23). Cosmetic only.
-- While an event runs, the garden shows its theme and a limited-time decoration is sold
-- in the shop (bought with coins, kept forever). No bonus to coins, luck or growth.
-- Dates are Malaysia time; the owner can change them in public.cfg_events.

create table if not exists public.cfg_events (
  id text primary key,
  name text not null,
  starts_at timestamptz not null,
  ends_at timestamptz not null check (ends_at > starts_at)
);
alter table public.cfg_events enable row level security;
drop policy if exists "anyone can read" on public.cfg_events;
create policy "anyone can read" on public.cfg_events for select to anon, authenticated using (true);
revoke insert, update, delete on public.cfg_events from anon, authenticated;
insert into public.cfg_events (id, name, starts_at, ends_at) values
  ('tahunbaru', 'Sambutan Tahun Baru',   '2026-12-20 00:00+08', '2027-01-05 00:00+08'),
  ('cny',       'Tahun Baru Cina',       '2027-02-01 00:00+08', '2027-02-22 00:00+08'),
  ('raya',      'Hari Raya Aidilfitri',  '2027-03-05 00:00+08', '2027-04-05 00:00+08'),
  ('merdeka',   'Merdeka dan Malaysia',  '2027-08-20 00:00+08', '2027-09-18 00:00+08')
on conflict (id) do nothing;

alter table public.cfg_decor add column if not exists event_id text references public.cfg_events(id);
insert into public.cfg_decor (id, name, price, sort, event_id) values
  ('bungaapi', 'Bunga Api Tahun Baru', 25000, 20, 'tahunbaru'),
  ('limau',    'Pokok Limau Mandarin', 30000, 21, 'cny'),
  ('ketupat',  'Gantungan Ketupat',    30000, 22, 'raya'),
  ('jalur',    'Jalur Gemilang',       30000, 23, 'merdeka')
on conflict (id) do nothing;

create or replace function private.event_json() returns jsonb language sql stable set search_path = '' as $$
  select jsonb_build_object('id', e.id, 'name', e.name, 'endsAt', private.ms(e.ends_at))
    from public.cfg_events e where now() >= e.starts_at and now() < e.ends_at order by e.starts_at limit 1
$$;

create or replace function private.garden_json(p_uid uuid) returns jsonb language sql stable set search_path = '' as $$
  select jsonb_build_object(
    'waterUsed', case when s.water_day = private.my_day() then s.water_used else 0 end,
    'waterMax', (private.cfg('water_daily'))::int,
    'waterCut', (private.cfg('water_cut_pct'))::int,
    'visitorAt', private.ms(s.visitor_at),
    'visitorKind', s.visitor_kind,
    'visitorLeft', greatest(0, (private.cfg('visitor_daily'))::int
                     - case when s.visitor_day = private.my_day() then s.visitor_used else 0 end),
    'decor', private.decor_json(p_uid),
    'missions', private.gm_json(p_uid),
    'event', private.event_json())
  from public.player_state s where s.user_id = p_uid
$$;

do $$
declare d text; n text;
begin
  d := pg_get_functiondef('private.garden_plus(uuid,text,jsonb)'::regprocedure);
  if position('cfg_events' in d) = 0 then
    n := replace(d, E'    if st.coins < c.price then\n',
      E'    if c.event_id is not null and not exists (select 1 from public.cfg_events e where e.id = c.event_id and now() >= e.starts_at and now() < e.ends_at) then\n'
      || E'      raise exception using errcode = ''P0001'', message = ''Hiasan acara ini hanya dijual semasa acaranya.'';\n'
      || E'    end if;\n'
      || E'    if st.coins < c.price then\n');
    if n = d then raise exception 'garden_plus event patch did not apply'; end if;
    execute n;
  end if;
end $$;
