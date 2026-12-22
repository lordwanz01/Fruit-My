-- FRUIT MY · Supabase loads pg-safeupdate for API requests: a DELETE with no WHERE clause is
-- refused ("DELETE requires a WHERE clause", HTTP 400). The owner-only functions below clear
-- whole caches on purpose, so the clear gets an explicit "where true". Otherwise unchanged.
do $$ declare r record; def text; begin
  for r in select p.oid from pg_proc p join pg_namespace n on n.oid = p.pronamespace
            where n.nspname in ('public', 'private')
              and p.prosrc ~* 'delete\s+from\s+private\.(leaderboard_cache|client_errors)\s*;' loop
    def := pg_get_functiondef(r.oid);
    def := regexp_replace(def, '(delete\s+from\s+private\.(leaderboard_cache|client_errors))\s*;', '\1 where true;', 'gi');
    execute def;
  end loop;
end $$;
