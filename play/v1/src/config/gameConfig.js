// FRUIT MY V1 — approved gameplay values (single source of truth for the client).
//
// Keep this file free of UI and 3D code. In Phase 2 the SAME values will live in
// Supabase tables / server functions, which become authoritative; the client will
// only use this file for display (odds tables, prices, timers).
//
// Values below are copied 1:1 from the approved design brief. Do not change them
// without updating the design document and the server configuration.

export const RARITY_ORDER = ['common', 'uncommon', 'rare', 'epic', 'legendary', 'mythic', 'secret'];

// ---------------------------------------------------------------- fruit RNG
/** Fruit rarity odds in PERCENT (sum = 100). Rarity first, then a random fruit in it. */
export const FRUIT_RARITY_ODDS = {
  common: 55.435, uncommon: 30, rare: 12, epic: 2.5, legendary: 0.05, mythic: 0.01, secret: 0.005,
};

/** Mutation odds in PERCENT (sum = 100) and income multiplier. Rolled independently. */
export const MUTATIONS = {
  normal:  { odds: 70,  income: 1 },
  gold:    { odds: 15,  income: 1.5 },
  rainbow: { odds: 7,   income: 2 },
  diamond: { odds: 4,   income: 3 },
  toxic:   { odds: 2,   income: 4 },
  galaxy:  { odds: 1.5, income: 5 },
  void:    { odds: 0.5, income: 10 },
};
export const MUTATION_ORDER = ['normal', 'gold', 'rainbow', 'diamond', 'toxic', 'galaxy', 'void'];

// ---------------------------------------------------------------- rolling
export const ROLL = {
  cost: 0,                 // rolling is always free
  cooldownMs: 3000,        // free cooldown
  fastRollCooldownMs: 2000,// with the Fast Roll purchase
  autoRollOffline: false,  // auto roll only during active gameplay
  serverAuthoritative: true,
};

// ---------------------------------------------------------------- growth & income
/** growthSec: time to maturity. coinsPer10s: base income once mature. */
export const GROWTH = {
  common:    { growthSec: 5,         coinsPer10s: 1 },
  uncommon:  { growthSec: 30,        coinsPer10s: 3 },
  rare:      { growthSec: 5 * 60,    coinsPer10s: 8 },
  epic:      { growthSec: 30 * 60,   coinsPer10s: 20 },
  legendary: { growthSec: 2 * 3600,  coinsPer10s: 60 },
  mythic:    { growthSec: 4 * 3600,  coinsPer10s: 150 },
  secret:    { growthSec: 8 * 3600,  coinsPer10s: 300 },
};
/** Coins are paid every INCOME_TICK_SEC; rates (coinsPer10s) are per INCOME_BASIS_SEC, so income per hour is the same. */
export const INCOME_TICK_SEC = 5;
export const INCOME_BASIS_SEC = 10;
export const OFFLINE_INCOME_CAP_SEC = 8 * 3600;

// ---------------------------------------------------------------- garden
export const GARDEN = {
  startingPlots: 4,
  maxPlots: 9,
  /** coin price to unlock plot N */
  unlockPrice: { 5: 50_000, 6: 500_000, 7: 5_000_000, 8: 50_000_000, 9: 500_000_000 },
};

// ---------------------------------------------------------------- seed inventory
export const SEED_INVENTORY = {
  maxStack: 999, // per fruit + mutation
  autoSellOverflowOnly: true,
};
/** seeds per batch and coins per batch. Mutation never changes the price. */
export const SEED_SELL = {
  common:    { batch: 10, coins: 1 },
  uncommon:  { batch: 5,  coins: 1 },
  rare:      { batch: 2,  coins: 1 },
  epic:      { batch: 1,  coins: 1 },
  legendary: { batch: 1,  coins: 5 },
  mythic:    { batch: 1,  coins: 15 },
  secret:    { batch: 1,  coins: 50 },
};

// ---------------------------------------------------------------- pets
export const EGGS = {
  nature:    { name: 'Nature Egg',    price: 5000 },
  celestial: { name: 'Celestial Egg', price: 5000 },
};
/** Pet rarity odds in PERCENT (same for both eggs, sum = 100). */
export const PET_RARITY_ODDS = {
  common: 50, uncommon: 28, rare: 14, epic: 6, legendary: 1.5, mythic: 0.45, secret: 0.05,
};
/** ability.type: coin | growth | mutationLuck | fruitLuck ; value in percent */
export const PETS = [
  { id: 'banana-monkey',        name: 'Banana Monkey',         egg: 'nature',    rarity: 'common',    ability: { type: 'coin',         value: 2 } },
  { id: 'rambutan-hedgehog',    name: 'Rambutan Hedgehog',     egg: 'nature',    rarity: 'uncommon',  ability: { type: 'growth',       value: 10 } },
  { id: 'pineapple-dino',       name: 'Pineapple Dino',        egg: 'nature',    rarity: 'rare',      ability: { type: 'coin',         value: 6 } },
  { id: 'mangosteen-fox',       name: 'Mangosteen Fox',        egg: 'nature',    rarity: 'epic',      ability: { type: 'mutationLuck', value: 20 } },
  { id: 'durian-dragon',        name: 'Durian Dragon',         egg: 'nature',    rarity: 'legendary', ability: { type: 'coin',         value: 15 } },
  { id: 'pomegranate-phoenix',  name: 'Pomegranate Phoenix',   egg: 'nature',    rarity: 'mythic',    ability: { type: 'growth',       value: 35 } },
  { id: 'starfruit-spirit',     name: 'Starfruit Spirit',      egg: 'nature',    rarity: 'secret',    ability: { type: 'fruitLuck',    value: 30 } },
  { id: 'coconut-bunny',        name: 'Coconut Bunny',         egg: 'celestial', rarity: 'common',    ability: { type: 'growth',       value: 5 } },
  { id: 'lychee-cat',           name: 'Lychee Cat',            egg: 'celestial', rarity: 'uncommon',  ability: { type: 'coin',         value: 4 } },
  { id: 'watermelon-turtle',    name: 'Watermelon Turtle',     egg: 'celestial', rarity: 'rare',      ability: { type: 'growth',       value: 15 } },
  { id: 'passionfruit-axolotl', name: 'Passionfruit Axolotl',  egg: 'celestial', rarity: 'epic',      ability: { type: 'coin',         value: 10 } },
  { id: 'mango-pegasus',        name: 'Mango Pegasus',         egg: 'celestial', rarity: 'legendary', ability: { type: 'growth',       value: 25 } },
  { id: 'matoa-lunar-dragon',   name: 'Matoa Lunar Dragon',    egg: 'celestial', rarity: 'mythic',    ability: { type: 'mutationLuck', value: 40 } },
  { id: 'eclipse-sukang-spirit',name: 'Eclipse Sukang Spirit', egg: 'celestial', rarity: 'secret',    ability: { type: 'fruitLuck',    value: 30 } },
  // Jeti Rimba exclusives: only from fishing (never from an egg). Owner-approved abilities 2026-12-22.
  { id: 'golden-turtle',        name: 'Golden Turtle',         egg: 'jetty',     rarity: 'legendary', ability: { type: 'coin',         value: 18 }, art: './v1/jeti/art/25.webp' },
  { id: 'thunder-shark',        name: 'Thunder Shark',         egg: 'jetty',     rarity: 'mythic',    ability: { type: 'growth',       value: 40 }, art: './v1/jeti/art/27.webp' },
  { id: 'eclipse-leviathan',    name: 'Eclipse Leviathan',     egg: 'jetty',     rarity: 'secret',    ability: { type: 'fruitLuck',    value: 35 }, art: './v1/jeti/art/29.webp' },
  // Gua Kristal exclusives: only from the cave. Same abilities as the Jeti exclusives (owner-approved 2026-12-25).
  { id: 'crystal-pangolin',     name: 'Crystal Pangolin',      egg: 'cave',      rarity: 'legendary', ability: { type: 'coin',         value: 18 }, art: './v1/assets/pet-legendary.webp' },
  { id: 'ruby-bat',             name: 'Ruby Bat',              egg: 'cave',      rarity: 'mythic',    ability: { type: 'growth',       value: 40 }, art: './v1/assets/pet-mythic.webp' },
  { id: 'eclipse-tapir',        name: 'Eclipse Tapir',         egg: 'cave',      rarity: 'secret',    ability: { type: 'fruitLuck',    value: 35 }, art: './v1/assets/pet-secret.webp' },
];
export const PET_RULES = { maxEquipped: 1, maxStack: 999, autoSell: false, upgrades: false, fusion: false };
/** Fruit Luck boosts these rarities relatively, taking the difference from Common. */
export const FRUIT_LUCK_TARGETS = ['epic', 'legendary', 'mythic', 'secret'];
/** Mutation Luck boosts these mutations relatively, taking the difference from Normal. */
export const MUTATION_LUCK_TARGETS = ['diamond', 'toxic', 'galaxy', 'void'];

/** Shiny hatch odds in PERCENT. Cosmetic only. */
export const SHINY = { normal: 100 - PET_RARITY_ODDS.secret, shiny: PET_RARITY_ODDS.secret };
/** Coins for selling one pet (same as the server's cfg 'pet_sell_coins'). Kept below the
 *  egg price on average, so hatching and selling never makes coins. Shiny: same price. */
export const PET_SELL = {
  common: 1000, uncommon: 1500, rare: 2500, epic: 5000, legendary: 15000, mythic: 50000, secret: 250000,
};
/** Pets hatched before economy v2 (eggs at 10 coins) and the free first pet keep these. */
export const PET_SELL_V1 = {
  common: 2, uncommon: 3, rare: 5, epic: 10, legendary: 30, mythic: 100, secret: 500,
};
/** Resale price of one owned pet ({id or rarity, era}). Era 1 = old prices. */
export const petSellPrice = (p) => (p.era === 2 ? PET_SELL : PET_SELL_V1)[p.rarity];
/** The first egg of an account is free (the server says so in state.freeEgg). */
export const firstEggFree = (st) => st.freeEgg ?? (!st.pals?.length && !st.petsFound?.length);
/** Storage cap (ms) for a new window: 8 h, longer with a growth pet. */
export const capMsFor = (ability) => Math.round(OFFLINE_INCOME_CAP_SEC * 1000 * (100 + (ability?.type === 'growth' ? ability.value : 0)) / 100);

// ---------------------------------------------------------------- starter account
export const STARTER = {
  plots: 4,
  seeds: [{ fruit: 'pisang', mutation: 'normal', qty: 1 }],
  coins: 0,
  pets: [],
  rolls: 0,
};

// ---------------------------------------------------------------- player level
/** Level L -> L+1 needs LEVEL_STEP_ROLLS x L rolls (total for level L = 25 x L x (L-1)). */
export const LEVEL_STEP_ROLLS = 50;
export const rollsForLevel = (l) => LEVEL_STEP_ROLLS / 2 * l * (l - 1);
export function levelForRolls(rolls) {
  let l = Math.max(1, Math.floor((1 + Math.sqrt(1 + 8 * Math.max(0, rolls) / LEVEL_STEP_ROLLS)) / 2));
  while (rollsForLevel(l + 1) <= rolls) l++;
  while (l > 1 && rollsForLevel(l) > rolls) l--;
  return l;
}

// ---------------------------------------------------------------- monetisation
export const PRODUCTS = {
  fastRoll: { name: 'Fast Roll',      price: 'RM4.90', type: 'one-time' },
  vip:      { name: 'VIP Membership', price: 'RM8.90', type: 'subscription', periodDays: 30, maxLevel: 12 },
};

// ---------------------------------------------------------------- helpers (pure)
export const incomePer10s = (rarity, mutation = 'normal') =>
  GROWTH[rarity].coinsPer10s * (MUTATIONS[mutation]?.income ?? 1);

// Active bonuses come exclusively from the equipped definition.
export function petOdds(ability){
 const fruit={...FRUIT_RARITY_ODDS};
 const mutation=Object.fromEntries(MUTATION_ORDER.map(m=>[m,MUTATIONS[m].odds]));
 const boost=(table,targets,source)=>{
   for(const k of targets){
     const extra=table[k]*ability.value/100;
     table[k]+=extra;table[source]-=extra;
   }
 };
 if(ability?.type==='fruitLuck')boost(fruit,FRUIT_LUCK_TARGETS,'common');
 if(ability?.type==='mutationLuck')boost(mutation,MUTATION_LUCK_TARGETS,'normal');
 return {fruit,mutation};
}
export const growSeconds=(rarity,a)=>GROWTH[rarity].growthSec*(100-(a?.type==='growth'?a.value:0))/100;
export const petRate=(rarity,m,a)=>incomePer10s(rarity,m)*(100+(a?.type==='coin'?a.value:0))/100;

/** Jeti Rimba exclusive fruits: only from fishing (never from a roll). They grow and pay
 * exactly like any fruit of their rarity. Art comes from the Jeti collection. */
export const JETI_FRUITS = [
  { id: 'jeti-ocean-pearl', name: 'Ocean Pearl Fruit', rarity: 'legendary', jetty: 24, art: './v1/jeti/art/24.webp', lore: 'A pearl-bright fruit fished from the Jeti Rimba lake.' },
  { id: 'jeti-poseidon',    name: 'Poseidon Fruit',    rarity: 'mythic',    jetty: 26, art: './v1/jeti/art/26.webp', lore: 'Crowned by a golden trident, it hums with the sound of waves.' },
  { id: 'jeti-abyss',       name: 'Abyss Fruit',       rarity: 'secret',    jetty: 28, art: './v1/jeti/art/28.webp', lore: 'A silver fruit around a black whirlpool from the deepest water.' },
];
/** Gua Kristal exclusive fruits: only from the cave, same rules as the Jeti ones. */
export const CAVE_FRUITS = [
  { id: 'gua-amber-cempedak', name: 'Amber Cempedak', rarity: 'legendary', cave: true, art: './v1/assets/buah-legendary.webp', lore: 'Its golden flesh set into amber deep inside Gua Kristal.' },
  { id: 'gua-ruby-rambutan',  name: 'Ruby Rambutan',  rarity: 'mythic',    cave: true, art: './v1/assets/buah-mythic.webp', lore: 'Every hair is a sliver of ruby that glows in the dark.' },
  { id: 'gua-onyx-manggis',   name: 'Onyx Manggis',   rarity: 'secret',    cave: true, art: './v1/assets/buah-secret.webp', lore: 'A black crystal mangosteen with a heart of white light.' },
];
/** A pet's eggs: Jeti and cave pets have none. */
export const eggName = egg => EGGS[egg]?.name || (egg === 'cave' ? 'Gua Kristal' : 'Jeti Rimba');

/** Garden extras (same values as cfg_game / cfg_decor on the server). */
export const GARDEN_PLUS = {
  waterDaily: 30, waterCutPct: 10,
  visitorDaily: 40, visitorMinSec: 240, visitorMaxSec: 480, visitorIncomeSec: 30, visitorMinCoins: 3, visitorSeedPct: 30,
};
/** Name colours and profile frames (owner request 2026-12-24): cosmetic only, bought with
 * coins. Prices mirror public.cfg_cosmetics; the server decides. */
export const COSMETICS = [
  { id: 'n_pucuk', kind: 'name', name: 'Hijau Pucuk', price: 250000 },
  { id: 'n_laut', kind: 'name', name: 'Biru Laut', price: 250000 },
  { id: 'n_bunga', kind: 'name', name: 'Merah Jambu Bunga', price: 500000 },
  { id: 'n_emas', kind: 'name', name: 'Emas', price: 2000000 },
  { id: 'n_galaksi', kind: 'name', name: 'Galaksi', price: 10000000 },
  { id: 'n_pelangi', kind: 'name', name: 'Pelangi', price: 50000000 },
  { id: 'n_gerhana', kind: 'name', name: 'Gerhana', price: 200000000 },
  { id: 'f_kayu', kind: 'frame', name: 'Bingkai Kayu', price: 100000 },
  { id: 'f_daun', kind: 'frame', name: 'Bingkai Daun Tropika', price: 500000 },
  { id: 'f_perak', kind: 'frame', name: 'Bingkai Perak', price: 2000000 },
  { id: 'f_emas', kind: 'frame', name: 'Bingkai Emas', price: 10000000 },
  { id: 'f_kristal', kind: 'frame', name: 'Bingkai Kristal', price: 50000000 },
  { id: 'f_api', kind: 'frame', name: 'Bingkai Api Mythic', price: 150000000 },
  { id: 'f_gerhana', kind: 'frame', name: 'Bingkai Gerhana', price: 500000000 },
];
/** Decoration shop closed until new decoration art is ready (owner request 2026-12-23).
 * Owned decorations stay saved on the server and come back when this is true. */
export const DECOR_SHOP_OPEN = false;
export const DECOR = [
  { id: 'pelita',   name: 'Pelita Buluh',     price: 1500 },
  { id: 'pasu',     name: 'Pasu Bunga Raya',  price: 4000 },
  { id: 'wau',      name: 'Wau Bulan',        price: 15000 },
  { id: 'tanglung', name: 'Tanglung Merah',   price: 40000 },
  { id: 'buaian',   name: 'Buaian Rotan',     price: 120000 },
  { id: 'arca',     name: 'Arca Durian Emas', price: 400000 },
  { id: 'pancut',   name: 'Air Pancut Batu',  price: 1500000 },
  { id: 'gerbang',  name: 'Gerbang Bunga',    price: 5000000 },
  // Limited-time event decorations: sold only while their event runs (server checks), kept forever.
  { id: 'bungaapi', name: 'Bunga Api Tahun Baru',  price: 25000, event: 'tahunbaru' },
  { id: 'limau',    name: 'Pokok Limau Mandarin',  price: 30000, event: 'cny' },
  { id: 'ketupat',  name: 'Gantungan Ketupat',     price: 30000, event: 'raya' },
  { id: 'jalur',    name: 'Jalur Gemilang',        price: 30000, event: 'merdeka' },
];
/** Six decoration spots in the 420 x 630 garden picture (feet position) and their names. */
export const DECOR_SLOTS = [
  { x: 150, y: 158, name: 'Belakang kiri' }, { x: 210, y: 128, name: 'Belakang tengah' }, { x: 270, y: 158, name: 'Belakang kanan' },
  { x: 40, y: 508, name: 'Depan kiri' }, { x: 210, y: 512, name: 'Depan tengah' }, { x: 380, y: 470, name: 'Depan kanan' },
];
