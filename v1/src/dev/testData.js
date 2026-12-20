// ============================================================================
//  FRUIT MY V1 — TEMPORARY TEST DATA  (Phase 1 visual prototype ONLY)
// ============================================================================
//  Nothing here is real player data and nothing is saved anywhere.
//  Phase 2 replaces this file with data loaded from Supabase.
//  Every object carries `__TEST__: true` so it can never be mistaken for real data.
//
//  `plantedAgoSec` = how long before page load the seed was planted. Growth and
//  income are SIMULATED IN THE BROWSER here just to preview the visuals; in
//  Phase 2 the server calculates them.
// ============================================================================

const CHAR_FEMALE = {
  gender: 'female',
  colors: { hair: '#ff7aa8', eyes: '#2a7bff', skin: '#ffd9c2', main: '#21c7a8', secondary: '#f5f2e8', shoes: '#ff9f2e', backpack: '#5b4bff' },
};
const CHAR_MALE = {
  gender: 'male',
  colors: { hair: '#3b2a63', eyes: '#18a46b', skin: '#e9b48f', main: '#ffb12b', secondary: '#24324f', shoes: '#ffffff', backpack: '#1fc3ff' },
};

export const TEST_SCENARIOS = {
  // Default: what a player sees a short while after the tutorial.
  demo: {
    __TEST__: true,
    label: 'Demo garden (4 plots)',
    player: { username: 'TestFarmer', guest: true, coins: 8_450 },
    character: CHAR_FEMALE,
    pet: { __TEST__: true, id: 'banana-monkey', name: 'Banana Monkey', rarity: 'common', shiny: false, placeholder: true },
    unlockedPlots: 4,
    plots: [
      { plot: 1, fruit: 'pisang',   mutation: 'normal',  plantedAgoSec: 900 },
      { plot: 2, fruit: 'manggis',  mutation: 'rainbow', plantedAgoSec: 400 },
      { plot: 3, fruit: 'markisa',  mutation: 'gold',    plantedAgoSec: 150 }, // matures ~30 s after load
      // plot 4 left empty on purpose
    ],
    // TEST seed inventory: [fruit, mutation, count]
    seeds: [['pisang', 'normal', 14], ['oren', 'normal', 6], ['epal', 'gold', 2], ['rambutan', 'normal', 4],
      ['laici', 'rainbow', 1], ['binjai', 'normal', 2], ['kuini', 'toxic', 1], ['dabai', 'normal', 1]],
  },
  // Fresh account during the tutorial: the free starter Pisang has just been planted, 0 coins.
  starter: {
    __TEST__: true,
    label: 'New player (starter Pisang planted)',
    player: { username: 'NewFarmer', guest: true, coins: 0 },
    character: CHAR_MALE,
    pet: null,
    unlockedPlots: 4,
    plots: [
      { plot: 1, fruit: 'pisang', mutation: 'normal', plantedAgoSec: 12 },
    ],
    seeds: [],
  },
  // Stress test: every plot unlocked, high rarities + heavy mutations.
  showcase: {
    __TEST__: true,
    label: 'Showcase (9 plots, stress test)',
    player: { username: 'ShowcaseTest', guest: false, coins: 9_876_543 },
    character: CHAR_MALE,
    pet: { __TEST__: true, id: 'banana-monkey', name: 'Banana Monkey', rarity: 'common', shiny: false, placeholder: true },
    unlockedPlots: 9,
    plots: [
      { plot: 1, fruit: 'durian',          mutation: 'gold',    plantedAgoSec: 99_999 },
      { plot: 2, fruit: 'delima',          mutation: 'diamond', plantedAgoSec: 99_999 },
      { plot: 3, fruit: 'cempedak',        mutation: 'rainbow', plantedAgoSec: 99_999 },
      { plot: 4, fruit: 'matoa',           mutation: 'toxic',   plantedAgoSec: 99_999 },
      { plot: 5, fruit: 'nam-nam',         mutation: 'normal',  plantedAgoSec: 99_999 },
      { plot: 6, fruit: 'buah-mentega',    mutation: 'galaxy',  plantedAgoSec: 99_999 },
      { plot: 7, fruit: 'tarap',           mutation: 'normal',  plantedAgoSec: 600 },
      { plot: 8, fruit: 'belimbing-merah', mutation: 'galaxy',  plantedAgoSec: 99_999 },
      { plot: 9, fruit: 'durian-sukang',   mutation: 'void',    plantedAgoSec: 99_999 },
    ],
    seeds: [['durian', 'normal', 3], ['marang', 'gold', 2], ['cempedak', 'void', 1], ['keranji', 'galaxy', 1], ['pulasan', 'diamond', 5], ['nanas', 'normal', 999]],
  },
};

export const DEFAULT_SCENARIO = 'demo';

export const TEST_CHAT = [
  { __TEST__: true, user: 'System',      text: 'Welcome to the FRUIT MY V1 preview. Chat is test data only.', system: true },
  { __TEST__: true, user: 'KakNanas',    text: 'baru dapat Rambutan Rainbow!' },
  { __TEST__: true, user: 'DurianKing',  text: 'garden saya dah 6 plot' },
  { __TEST__: true, user: 'System',      text: 'Example announcement: a player found a SECRET Durian Sukang!', announce: true },
  { __TEST__: true, user: 'Ali_Farmer',  text: 'siapa nak visit garden aku' },
];
