// FRUIT MY · Fruit My SG (Singapore, ap-southeast-1).
// /play/ (and /play/?online=1) is the online game; /play/?local=1 is the old local playtest.
// Only the PUBLISHABLE key (sb_publishable_… or the
// legacy "anon" key) may appear in browser code. The secret / service_role key
// must never be committed or shipped to the browser.
export const ONLINE = {
  supabaseUrl: 'https://mlpqzcunxegueugcydkx.supabase.co',
  supabaseKey: 'sb_publishable_QQgxDf7-qxps9HdmOK9ZSg_BJmzKQYR',
};

// Launch: /play/ is the online game (server saves). The old browser-only
// playtest stays available at /play/?local=1.
export const onlineWanted = () =>
  new URLSearchParams(location.search).get('local') !== '1' && !!(ONLINE.supabaseUrl && ONLINE.supabaseKey);
