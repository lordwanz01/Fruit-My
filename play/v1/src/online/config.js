// FRUIT MY · online backend settings (Phase 2A development preview).
//
// Project "Fruit My" (approved by the owner on 2026-12-21 for Phase 2 testing;
// Phase 2 tables are separate from the old `profiles`/`fruits` tables).
// Only the PUBLISHABLE key (sb_publishable_… or the
// legacy "anon" key) may appear in browser code. The secret / service_role key
// must never be committed or shipped to the browser.
export const ONLINE = {
  supabaseUrl: 'https://akztvnuxlwgbcbqqdmyz.supabase.co',
  supabaseKey: 'sb_publishable_gvjz1VyUD5hz3l-4zX72jQ_mzVmKrep',
};

// While Phase 2 is in testing, online mode is opt-in: open /play/?online=1
// Without it, /play/ stays the unchanged local guest playtest.
export const onlineWanted = () =>
  new URLSearchParams(location.search).get('online') === '1' && !!(ONLINE.supabaseUrl && ONLINE.supabaseKey);
