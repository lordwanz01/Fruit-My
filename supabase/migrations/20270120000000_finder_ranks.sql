-- ============================================================================
-- FRUIT MY · Finder numbers #1, #2, #3 ... (owner request 2026-12-22)
--
-- For every Mythic and Secret fruit, pet and Jeti catch, the server numbers the
-- players who find it, in order: the first is #1 ("PERTAMA DI SERVER"), then
-- #2, #3 ... A player gets one number per item, from their first find; finding
-- it again announces it without a new number. Test accounts get no number.
-- The number is set when the find is announced (public.rare_finds), so it only
-- comes from real server rolls, hatches and catches. It is cosmetic only.
-- public.finders(p_public_id) gives a player's numbers and, per item, how many
-- players found it and who was first (used by the Index, pets, Jeti, visits).
-- ============================================================================
create table if not exists public.finder_ranks (
  kind     text not null check (kind in ('fruit', 'pet', 'jetty')),
  item     text not null,
  user_id  uuid not null references public.player_state(user_id) on delete cascade,
  rank     int  not null check (rank >= 1),
  found_at timestamptz not null default now(),
  primary key (kind, item, user_id),
  unique (kind, item, rank)
);
create index if not exists finder_ranks_user on public.finder_ranks (user_id);
alter table public.finder_ranks enable row level security;
revoke all on public.finder_ranks from public;
do $$ begin
  execute 'revoke all on public.finder_ranks from anon, authenticated';
exception when undefined_object then null; end $$;

alter table public.rare_finds add column if not exists rank int;

create or replace function private.finder_rank(p_kind text, p_item text, p_uid uuid) returns int
language plpgsql volatile set search_path = '' as $$
declare r int;
begin
  if exists (select 1 from public.player_profiles p where p.user_id = p_uid and p.is_test) then return null; end if;
  -- one numbering at a time per item, so two players can never share a number
  perform pg_advisory_xact_lock(hashtext('finder:' || p_kind || ':' || p_item));
  if exists (select 1 from public.finder_ranks f where f.kind = p_kind and f.item = p_item and f.user_id = p_uid) then
    return null;  -- already numbered: no new number
  end if;
  select coalesce(max(f.rank), 0) + 1 into r from public.finder_ranks f where f.kind = p_kind and f.item = p_item;
  insert into public.finder_ranks (kind, item, user_id, rank) values (p_kind, p_item, p_uid, r);
  return r;
end $$;
revoke all on function private.finder_rank(text, text, uuid) from public;

create or replace function private.rare_find_rank() returns trigger
language plpgsql set search_path = '' as $$
begin
  if new.rarity in ('mythic', 'secret') then
    new.rank := private.finder_rank(new.kind,
      case new.kind when 'fruit' then new.fruit_id when 'pet' then new.pet_id else new.jetty_item::text end,
      new.user_id);
  end if;
  return new;
end $$;
drop trigger if exists rare_find_rank on public.rare_finds;
create trigger rare_find_rank before insert on public.rare_finds
  for each row execute function private.rare_find_rank();

-- Numbers for finds made before this update, in the order they happened.
insert into public.finder_ranks (kind, item, user_id, rank, found_at)
select kind, item, user_id, row_number() over (partition by kind, item order by at, user_id), at from (
  select 'fruit' kind, d.fruit_id item, d.user_id, min(d.first_at) at
    from public.player_discoveries d join public.cfg_fruits f on f.id = d.fruit_id
   where f.rarity in ('mythic', 'secret') group by d.fruit_id, d.user_id
  union all
  select 'pet', x.pet_id, x.user_id, min(x.first_at)
    from public.player_pet_found x join public.cfg_pets c on c.id = x.pet_id
   where c.rarity in ('mythic', 'secret') group by x.pet_id, x.user_id
  union all
  select 'jetty', b.item::text, b.uid,
         coalesce((select min(r.found_at) from public.rare_finds r where r.user_id = b.uid and r.kind = 'jetty' and r.jetty_item = b.item), now())
    from private.jetty_bag b
   where b.item in (20, 21, 22, 23, 26, 27, 28, 29) and exists (select 1 from public.player_state s where s.user_id = b.uid)
) x
where not exists (select 1 from public.player_profiles p where p.user_id = x.user_id and p.is_test)
on conflict do nothing;

-- A player's finder numbers, and per item: how many players found it and who was #1.
-- p_public_id null = yourself. Numbers are public, like the announcements.
create or replace function public.finders(p_public_id bigint default null) returns jsonb
language plpgsql volatile security definer set search_path = '' as $$
declare uid uuid := private.require_user(); who uuid;
begin
  if not private.rate_ok(uid, 'finders', 30, interval '1 minute') then
    return jsonb_build_object('error', 'Too many requests. Please slow down.');
  end if;
  if p_public_id is null then who := uid;
  else select p.user_id into who from public.player_profiles p where p.public_id = p_public_id;
  end if;
  return jsonb_build_object(
    'mine', coalesce((select jsonb_object_agg(f.kind || ':' || f.item, f.rank)
                        from public.finder_ranks f where f.user_id = who), '{}'::jsonb),
    'items', coalesce((select jsonb_object_agg(g.k, jsonb_build_object('n', g.n, 'first', g.first))
                         from (select f.kind || ':' || f.item k, count(*) n,
                                      (select p.username from public.finder_ranks f1 join public.player_profiles p on p.user_id = f1.user_id
                                        where f1.kind = f.kind and f1.item = f.item and f1.rank = 1) first
                                 from public.finder_ranks f group by f.kind, f.item) g), '{}'::jsonb));
end $$;
revoke all on function public.finders(bigint) from public;
do $$ begin
  execute 'grant execute on function public.finders(bigint) to authenticated';
exception when undefined_object then null; end $$;

-- Announcements carry the finder number (otherwise unchanged).
create or replace function public.chat_recent(p_after bigint default 0, p_after_rare bigint default 0) returns jsonb
language plpgsql volatile security definer set search_path = '' as $$
declare uid uuid := private.require_user(); s private.sanctions; cut timestamptz := private.chat_cutoff();
begin
  if not private.rate_ok(uid, 'chat_read', 60, interval '1 minute') then
    return jsonb_build_object('error', 'Too many requests. Please slow down.');
  end if;
  select * into s from private.sanctions where user_id = uid;
  return jsonb_build_object(
    'messages', coalesce((select jsonb_agg(x.j order by x.id) from (
      select m.id, jsonb_build_object('id', m.id, 'publicId', p.public_id, 'username', p.username, 'title', p.title,
               'text', m.body, 'at', private.ms(m.created_at), 'mine', m.user_id = uid) j
        from public.chat_messages m join public.player_profiles p on p.user_id = m.user_id
       where m.id > coalesce(p_after, 0) and m.created_at > cut and not m.hidden and not private.is_banned(m.user_id)
         and not exists (select 1 from public.player_blocks k where k.blocker_id = uid and k.blocked_id = m.user_id)
       order by m.id desc limit 50) x), '[]'::jsonb),
    'rare', coalesce((select jsonb_agg(x.j order by x.id) from (
      select r.id, jsonb_build_object('id', r.id, 'publicId', p.public_id, 'username', p.username, 'kind', r.kind,
               'fruit', r.fruit_id, 'mutation', r.mutation, 'pet', r.pet_id, 'item', r.jetty_item,
               'rarity', r.rarity, 'rank', r.rank, 'at', private.ms(r.found_at)) j
        from public.rare_finds r join public.player_profiles p on p.user_id = r.user_id
       where r.id > coalesce(p_after_rare, 0) and r.found_at > greatest(now() - interval '24 hours', cut)
         and not p.is_test and not private.is_banned(r.user_id)
       order by r.id desc limit 20) x), '[]'::jsonb),
    'clearedAt', private.ms(cut),
    'canSend', not private.is_guest(uid),
    'mutedUntil', private.ms(case when s.muted_until > now() then s.muted_until end),
    'admin', private.is_admin(uid));
end $$;
