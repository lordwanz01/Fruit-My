// FRUIT MY · online backend settings (Phase 2A development preview).
//
// Project "Fruit My SG" in Singapore (ap-southeast-1), approved by the owner on
// 2026-12-21: much closer to players in Malaysia than the first project
// ("Fruit My", Ireland), which the root index.html still uses.
// Only the PUBLISHABLE key (sb_publishable_… or the
// legacy "anon" key) may appear in browser code. The secret / service_role key
// must never be committed or shipped to the browser.
export const ONLINE = {
  supabaseUrl: 'https://mlpqzcunxegueugcydkx.supabase.co',
  supabaseKey: 'sb_publishable_QQgxDf7-qxps9HdmOK9ZSg_BJmzKQYR',
};

// While Phase 2 is in testing, online mode is opt-in: open /play/?online=1
// Without it, /play/ stays the unchanged local guest playtest.
export const onlineWanted = () =>
  new URLSearchParams(location.search).get('online') === '1' && !!(ONLINE.supabaseUrl && ONLINE.supabaseKey);
