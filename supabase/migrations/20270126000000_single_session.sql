-- FRUIT MY · One active game session per account (owner request 2026-12-23).
-- A player reported playing in two browsers at once: fishing in one while Auto Roll
-- ran in the other. Each page now claims the account when it opens (session_claim);
-- game actions and Jeti actions from any other page are refused with code
-- 'session_moved', and that page offers "Main di sini" to take the account back.
-- Reading (load, visits, chat, rankings) is not affected.

create table if not exists private.active_session (
  uid uuid primary key,
  session uuid not null,
  claimed_at timestamptz not null default now()
);
alter table private.active_session enable row level security;

create or replace function private.session_ok(p_uid uuid, p_session text) returns boolean
language plpgsql set search_path = '' as $$
declare cur uuid;
begin
  select session into cur from private.active_session where uid = p_uid;
  -- A request without a session id passes only while no page has claimed the account
  -- (server tests, a page cached from before this change). Once claimed, it must match.
  if p_session is null or p_session !~ '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$' then
    return cur is null;
  end if;
  if cur is null then
    insert into private.active_session (uid, session) values (p_uid, p_session::uuid) on conflict (uid) do nothing;
    return true;
  end if;
  return cur = p_session::uuid;
end $$;
revoke all on function private.session_ok(uuid, text) from public;

create or replace function public.session_claim(p_session uuid) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare v_uid uuid := private.require_user();
begin
  if p_session is null then return jsonb_build_object('error', 'Missing session.'); end if;
  if not private.rate_ok(v_uid, 'session', 20, interval '1 minute') then
    return jsonb_build_object('error', 'Terlalu banyak permintaan. Perlahan sedikit.');
  end if;
  insert into private.active_session (uid, session, claimed_at) values (v_uid, p_session, now())
  on conflict on constraint active_session_pkey do update set session = excluded.session, claimed_at = now();
  return jsonb_build_object('ok', true);
end $$;
revoke all on function public.session_claim(uuid) from public, anon;
grant execute on function public.session_claim(uuid) to authenticated;

do $$
declare d text; n text;
  game_check constant text := E'  if not private.session_ok(uid, p_args->>''session'') then\n'
    || E'    return jsonb_build_object(''error'', ''Akaun anda sedang dibuka di peranti atau tab lain.'', ''code'', ''session_moved'');\n'
    || E'  end if;\n';
  jetty_check constant text := E'  if p_action <> ''load'' and not private.session_ok(u, p_args->>''session'') then\n'
    || E'    return jsonb_build_object(''error'', ''Akaun anda sedang dibuka di peranti atau tab lain.'', ''code'', ''session_moved'');\n'
    || E'  end if;\n';
begin
  d := pg_get_functiondef('public.game_action(text,bigint,jsonb,uuid)'::regprocedure);
  if position('session_ok' in d) = 0 then
    n := replace(d, E'  perform private.ensure_player(uid);\n', E'  perform private.ensure_player(uid);\n' || game_check);
    if n = d then raise exception 'game_action patch did not apply'; end if;
    execute n;
  end if;

  d := pg_get_functiondef('public.jetty(text,jsonb)'::regprocedure);
  if position('session_ok' in d) = 0 then
    n := replace(d, E'  req := (p_args->>''request'')::uuid;\n', E'  req := (p_args->>''request'')::uuid;\n' || jetty_check);
    if n = d then raise exception 'jetty patch did not apply'; end if;
    execute n;
  end if;
end $$;
