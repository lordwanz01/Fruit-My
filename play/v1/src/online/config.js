// FRUIT MY · online backend settings (Phase 2A development preview).
//
// Put the DEVELOPMENT Supabase project here, never the production one while
// Phase 2 is being tested. Only the PUBLISHABLE key (sb_publishable_… or the
// legacy "anon" key) may appear in browser code. The secret / service_role key
// must never be committed or shipped to the browser.
export const ONLINE = {
  supabaseUrl: '',   // e.g. 'https://<dev-project-ref>.supabase.co'
  supabaseKey: '',   // e.g. 'sb_publishable_…' of the DEV project
};

// While Phase 2 is in testing, online mode is opt-in: open /play/?online=1
// Without it, /play/ stays the unchanged local guest playtest.
export const onlineWanted = () =>
  new URLSearchParams(location.search).get('online') === '1' && !!(ONLINE.supabaseUrl && ONLINE.supabaseKey);
