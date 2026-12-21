-- ============================================================================
-- FRUIT MY · harden pre-existing (pre-Phase 2) objects in project "Fruit My".
-- Approved by the owner on 2026-12-21. Changes privileges only; no data changes.
-- Guarded with IF EXISTS so it is a no-op on projects without the old objects.
-- ============================================================================
do $$
declare t text; f text;
begin
  -- Browser roles never need TRUNCATE / REFERENCES / TRIGGER on the old tables.
  foreach t in array array['profiles','fruits','rarities','mutations','inventory','roll_history','game_settings'] loop
    if to_regclass('public.'||t) is not null then
      execute format('revoke truncate, references, trigger on table public.%I from anon, authenticated', t);
    end if;
  end loop;
  -- Trigger functions run from their triggers; nobody needs to call them via the API.
  foreach f in array array['public.handle_new_user()','public.rls_auto_enable()'] loop
    if to_regprocedure(f) is not null then
      execute format('revoke execute on function %s from public, anon, authenticated', f);
    end if;
  end loop;
end $$;
