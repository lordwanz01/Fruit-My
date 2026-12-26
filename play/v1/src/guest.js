// FRUIT MY — official fruit list (48). Names and rarities are fixed by design.
// `id` is a stable slug for code/DB integration; `name` is the display name.
const CATALOG = [
  // COMMON (10)
  { id: 'pisang',          name: 'Pisang',          rarity: 'common',    lore: 'A sunny triple-hand of bananas, freckle-tipped and ready to peel.' },
  { id: 'betik',           name: 'Betik',           rarity: 'common',    lore: 'Halved to show off its sunset flesh and glossy black seed pearls.' },
  { id: 'tembikai',        name: 'Tembikai',        rarity: 'common',    lore: 'A plump striped melon with a curly tendril — summer in a sphere.' },
  { id: 'nanas',           name: 'Nanas',           rarity: 'common',    lore: 'Golden diamond scales crowned with a spray of teal leaves.' },
  { id: 'oren',            name: 'Oren',            rarity: 'common',    lore: 'Juicy dimpled citrus with a single glossy leaf.' },
  { id: 'epal',            name: 'Epal',            rarity: 'common',    lore: 'Candy-red with a sunlit blush around its stem.' },
  { id: 'anggur',          name: 'Anggur',          rarity: 'common',    lore: 'A dusky violet cluster under a broad vine leaf.' },
  { id: 'mangga',          name: 'Mangga',          rarity: 'common',    lore: 'The classic curved mango, ripening green to flame.' },
  { id: 'kelapa',          name: 'Kelapa',          rarity: 'common',    lore: 'Young green coconut, freshly opened — straw included.' },
  { id: 'jambu-batu',      name: 'Jambu Batu',      rarity: 'common',    lore: 'Pebbly lime-green guava with a tiny crown at its base.' },
  // UNCOMMON (12)
  { id: 'rambutan',        name: 'Rambutan',        rarity: 'uncommon',  lore: 'Ruby shell wrapped in soft hair that fades to lime at the tips.' },
  { id: 'langsat',         name: 'Langsat',         rarity: 'uncommon',  lore: 'A pale golden string of little ovals hanging from one stalk.' },
  { id: 'manggis',         name: 'Manggis',         rarity: 'uncommon',  lore: 'The Queen: royal plum skin under a chunky jade calyx.' },
  { id: 'nangka',          name: 'Nangka',          rarity: 'uncommon',  lore: 'A heavy jackfruit studded with hundreds of tiny pyramids.' },
  { id: 'ciku',            name: 'Ciku',            rarity: 'uncommon',  lore: 'Suede-brown outside, honey-caramel inside.' },
  { id: 'salak',           name: 'Salak',           rarity: 'uncommon',  lore: 'Snake-scaled teardrop in burnished mahogany.' },
  { id: 'laici',           name: 'Laici',           rarity: 'uncommon',  lore: 'A crinkled pink shell beside its peeled, pearl-white twin.' },
  { id: 'kedondong',       name: 'Kedondong',       rarity: 'uncommon',  lore: 'Twin glossy green ovals, crisp and tangy.' },
  { id: 'mata-kucing',     name: 'Mata Kucing',     rarity: 'uncommon',  lore: 'One peeled berry stares back — the cat’s eye.' },
  { id: 'limau-bali',      name: 'Limau Bali',      rarity: 'uncommon',  lore: 'A giant pear-shaped pomelo in soft chartreuse.' },
  { id: 'dokong',          name: 'Dokong',          rarity: 'uncommon',  lore: 'A tight, bright-yellow bouquet of round berries.' },
  { id: 'duku',            name: 'Duku',            rarity: 'uncommon',  lore: 'Fewer, fatter, velvet-tan globes on a stout stalk.' },
  // RARE (10)
  { id: 'pulasan',         name: 'Pulasan',         rarity: 'rare',      lore: 'Wine-dark shell bristling with stubby knobs; chrome growth collar.' },
  { id: 'kuini',           name: 'Kuini',           rarity: 'rare',      lore: 'Perfumed olive mango freckled with pale lenticels.' },
  { id: 'bacang',          name: 'Bacang',          rarity: 'rare',      lore: 'The broad-shouldered horse mango, forest green with a rust blush.' },
  { id: 'binjai',          name: 'Binjai',          rarity: 'rare',      lore: 'Sliced open to reveal snow-white flesh around a golden stone.' },
  { id: 'durian-belanda',  name: 'Durian Belanda',  rarity: 'rare',      lore: 'Heart-shaped soursop with soft curling spines.' },
  { id: 'markisa',         name: 'Markisa',         rarity: 'rare',      lore: 'Wrinkled amethyst shell; its half spills golden seeded pulp.' },
  { id: 'cermai',          name: 'Cermai',          rarity: 'rare',      lore: 'Ribbed jade lanterns clustered tight along a twig.' },
  { id: 'kundang',         name: 'Kundang',         rarity: 'rare',      lore: 'Glossy apricot-orange plum-mangoes in a little trio.' },
  { id: 'rambai',          name: 'Rambai',          rarity: 'rare',      lore: 'A long pendant chain of sandy-gold berries.' },
  { id: 'sentul',          name: 'Sentul',          rarity: 'rare',      lore: 'Velvety amber globe with a star-shaped calyx.' },
  // EPIC (6)
  { id: 'tarap',           name: 'Tarap',           rarity: 'epic',      lore: 'Soft-spiked and luminous: every nub glows like a lime lantern.' },
  { id: 'bambangan',       name: 'Bambangan',       rarity: 'epic',      lore: 'Bronze skin cracked with molten amber veins.' },
  { id: 'dabai',           name: 'Dabai',           rarity: 'epic',      lore: 'Obsidian olives, each holding a violet spark within.' },
  { id: 'tampoi',          name: 'Tampoi',          rarity: 'epic',      lore: 'Golden globes stitched with seams of warm light.' },
  { id: 'marang',          name: 'Marang',          rarity: 'epic',      lore: 'A shaggy emerald giant with teal-glowing tendrils.' },
  { id: 'cempedak',        name: 'Cempedak',        rarity: 'epic',      lore: 'Long honeycomb fruit whose seams shine like circuitry.' },
  // LEGENDARY (4)
  { id: 'durian',          name: 'Durian',          rarity: 'legendary', lore: 'The King of Fruits — gilded thorns and a jewelled crown.' },
  { id: 'buah-tin',        name: 'Buah Tin',        rarity: 'legendary', lore: 'A royal fig and its rose-gold heart, under a golden leaf.' },
  { id: 'buah-zaitun',     name: 'Buah Zaitun',     rarity: 'legendary', lore: 'An olive branch forged in gold — the fruit of peace.' },
  { id: 'delima',          name: 'Delima',          rarity: 'legendary', lore: 'Split to reveal a treasury of ruby arils beneath a gold crown.' },
  // MYTHIC (4)
  { id: 'matoa',           name: 'Matoa',           rarity: 'mythic',    lore: 'A celestial cluster orbited by a crimson ring.' },
  { id: 'nam-nam',         name: 'Nam Nam',         rarity: 'mythic',    lore: 'Three crescent pods etched with glowing runes — a moon emblem.' },
  { id: 'keranji',         name: 'Keranji',         rarity: 'mythic',    lore: 'Black velvet pods; one cracks open around an ember core.' },
  { id: 'buah-mentega',    name: 'Buah Mentega',    rarity: 'mythic',    lore: 'Crimson velvet laced with gold filigree, crowned and haloed.' },
  // SECRET (2)
  { id: 'belimbing-merah', name: 'Belimbing Merah', rarity: 'secret',    lore: 'A blood-red star with a floating slice of starlight.' },
  { id: 'durian-sukang',   name: 'Durian Sukang',   rarity: 'secret',    lore: 'The obsidian king, split open to reveal glowing crimson flesh.' },
].map((f, i) => ({ ...f, index: i + 1, mutation: 'normal' }));

const byId = new Map(CATALOG.map((f) => [f.id, f]));
const getFruitInfo = (id) => byId.get(id);

// FRUIT MY V1 — approved gameplay values (single source of truth for the client).
//
// Keep this file free of UI and 3D code. In Phase 2 the SAME values will live in
// Supabase tables / server functions, which become authoritative; the client will
// only use this file for display (odds tables, prices, timers).
//
// Values below are copied 1:1 from the approved design brief. Do not change them
// without updating the design document and the server configuration.

const RARITY_ORDER = ['common', 'uncommon', 'rare', 'epic', 'legendary', 'mythic', 'secret'];

// ---------------------------------------------------------------- fruit RNG
/** Fruit rarity odds in PERCENT (sum = 100). Rarity first, then a random fruit in it. */
const FRUIT_RARITY_ODDS = {
  common: 55.435, uncommon: 30, rare: 12, epic: 2.5, legendary: 0.05, mythic: 0.01, secret: 0.005,
};

/** Mutation odds in PERCENT (sum = 100) and income multiplier. Rolled independently. */
const MUTATIONS = {
  normal:  { odds: 70,  income: 1 },
  gold:    { odds: 15,  income: 1.5 },
  rainbow: { odds: 7,   income: 2 },
  diamond: { odds: 4,   income: 3 },
  toxic:   { odds: 2,   income: 4 },
  galaxy:  { odds: 1.5, income: 5 },
  void:    { odds: 0.5, income: 10 },
};
const MUTATION_ORDER = ['normal', 'gold', 'rainbow', 'diamond', 'toxic', 'galaxy', 'void'];

// ---------------------------------------------------------------- rolling
const ROLL = {
  cost: 0,                 // rolling is always free
  cooldownMs: 3000,        // free cooldown
  fastRollCooldownMs: 2000,// with the Fast Roll purchase
  autoRollOffline: false,  // auto roll only during active gameplay
  serverAuthoritative: true,
};

// ---------------------------------------------------------------- growth & income
/** growthSec: time to maturity. coinsPer10s: base income once mature. */
const GROWTH = {
  common:    { growthSec: 5,         coinsPer10s: 1 },
  uncommon:  { growthSec: 30,        coinsPer10s: 3 },
  rare:      { growthSec: 5 * 60,    coinsPer10s: 8 },
  epic:      { growthSec: 30 * 60,   coinsPer10s: 20 },
  legendary: { growthSec: 2 * 3600,  coinsPer10s: 60 },
  mythic:    { growthSec: 4 * 3600,  coinsPer10s: 150 },
  secret:    { growthSec: 8 * 3600,  coinsPer10s: 300 },
};
const INCOME_TICK_SEC = 5, INCOME_BASIS_SEC = 10; // paid every 5 s, rates per 10 s
const OFFLINE_INCOME_CAP_SEC = 8 * 3600;

// ---------------------------------------------------------------- garden
const GARDEN = {
  startingPlots: 4,
  maxPlots: 9,
  /** coin price to unlock plot N */
  unlockPrice: { 5: 50_000, 6: 500_000, 7: 5_000_000, 8: 50_000_000, 9: 500_000_000 },
};

// ---------------------------------------------------------------- seed inventory
const SEED_INVENTORY = {
  maxStack: 999, // per fruit + mutation
  autoSellOverflowOnly: true,
};
/** seeds per batch and coins per batch. Mutation never changes the price. */
const SEED_SELL = {
  common:    { batch: 10, coins: 1 },
  uncommon:  { batch: 5,  coins: 1 },
  rare:      { batch: 2,  coins: 1 },
  epic:      { batch: 1,  coins: 1 },
  legendary: { batch: 1,  coins: 5 },
  mythic:    { batch: 1,  coins: 15 },
  secret:    { batch: 1,  coins: 50 },
};

// ---------------------------------------------------------------- pets
const EGGS = {
  nature:    { name: 'Nature Egg',    price: 5000 },
  celestial: { name: 'Celestial Egg', price: 5000 },
};
/** Pet rarity odds in PERCENT (same for both eggs, sum = 100). */
const PET_RARITY_ODDS = {
  common: 50, uncommon: 28, rare: 14, epic: 6, legendary: 1.5, mythic: 0.45, secret: 0.05,
};
/** ability.type: coin | growth | mutationLuck | fruitLuck ; value in percent */
const PETS = [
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
];
const PET_RULES = { maxEquipped: 1, maxStack: 999, autoSell: false, upgrades: false, fusion: false };
/** Fruit Luck boosts these rarities relatively, taking the difference from Common. */
const FRUIT_LUCK_TARGETS = ['epic', 'legendary', 'mythic', 'secret'];
/** Mutation Luck boosts these mutations relatively, taking the difference from Normal. */
const MUTATION_LUCK_TARGETS = ['diamond', 'toxic', 'galaxy', 'void'];

/** Minimum time between two egg hatches (same as the server's hatch_cooldown_ms). */
export const HATCH_COOLDOWN_MS = 3000;
/** Shiny hatch odds in PERCENT. Cosmetic only. */

// ---------------------------------------------------------------- player level
/** Level L -> L+1 needs LEVEL_STEP_ROLLS x L rolls (total for level L = 25 x L x (L-1)). */
const LEVEL_STEP_ROLLS = 50;
const rollsForLevel = (l) => LEVEL_STEP_ROLLS / 2 * l * (l - 1);
function levelForRolls(rolls) {
  let l = Math.max(1, Math.floor((1 + Math.sqrt(1 + 8 * Math.max(0, rolls) / LEVEL_STEP_ROLLS)) / 2));
  while (rollsForLevel(l + 1) <= rolls) l++;
  while (l > 1 && rollsForLevel(l) > rolls) l--;
  return l;
}

const TUTORIAL_REWARD = 500; // last tutorial step, once per save (same as the server)

const SHINY = { normal: 100 - PET_RARITY_ODDS.secret, shiny: PET_RARITY_ODDS.secret };
/** Coins for selling one pet (same as the server's cfg 'pet_sell_coins'). Kept below the
 *  egg price on average, so hatching and selling never makes coins. Shiny: same price. */
const PET_SELL = {
  common: 1000, uncommon: 1500, rare: 2500, epic: 5000, legendary: 15000, mythic: 50000, secret: 250000,
};
const PET_SELL_V1 = { common: 2, uncommon: 3, rare: 5, epic: 10, legendary: 30, mythic: 100, secret: 500 };
const capMsFor = (ability) => Math.round(OFFLINE_INCOME_CAP_SEC * 1000 * (100 + (ability?.type === 'growth' ? ability.value : 0)) / 100);

// ---------------------------------------------------------------- starter account
const STARTER = {
  plots: 4,
  seeds: [{ fruit: 'pisang', mutation: 'normal', qty: 1 }],
  coins: 0,
  pets: [],
  rolls: 0,
};

// ---------------------------------------------------------------- monetisation
const PRODUCTS = {
  fastRoll: { name: 'Fast Roll',      price: 'RM4.90', type: 'one-time' },
  vip:      { name: 'VIP Membership', price: 'RM8.90', type: 'subscription', periodDays: 30, maxLevel: 12 },
};

// ---------------------------------------------------------------- helpers (pure)
const incomePer10s = (rarity, mutation = 'normal') =>
  GROWTH[rarity].coinsPer10s * (MUTATIONS[mutation]?.income ?? 1);

// Active bonuses come exclusively from the equipped definition.
function petOdds(ability){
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
const growSeconds=(rarity,a)=>GROWTH[rarity].growthSec*(100-(a?.type==='growth'?a.value:0))/100;
const petRate=(rarity,m,a)=>incomePer10s(rarity,m)*(100+(a?.type==='coin'?a.value:0))/100;

// Shared prediction and server accounting. A checkpoint freezes only elapsed
// time at the previous rate. Equipping never pays or resets the offline cap.


const tickMs=INCOME_TICK_SEC*1000,capMs=OFFLINE_INCOME_CAP_SEC*1000;
const unit=INCOME_BASIS_SEC*1000*1000; // one whole coin, in milli-coins times milliseconds

function plotStatus(plot,now){
 if(!plot?.fruit)return {state:'empty'};
 const rarity=getFruitInfo(plot.fruit).rarity;
 const c=plot.cycle||{};
 const duration=c.duration??growSeconds(rarity)*1000;
 const rate=c.rate??petRate(rarity,plot.mutation);
 const matureAt=c.matureAt??plot.plantedAt+duration;
 if(now<matureAt)return {state:'growing',rarity,rate,matureAt,duration,
  progress:Math.max(0,1-(matureAt-now)/duration),remainingSec:(matureAt-now)/1000};
 const from=Math.max(matureAt,plot.collectedAt??0);
 const cap=plot.capMs??capMs,elapsed=Math.max(0,Math.min(now-from,cap));
 const ticks=Math.floor(elapsed/tickMs);
 const at=from+elapsed;
 const boundary=from+ticks*tickMs;
 const prev=c.at??from, perMs=Math.round(rate*1000);
 let earned=c.earned??0, partial=c.partial??0;
 if(boundary>prev){
  earned+=partial+(boundary-prev)*perMs;
  partial=(at-boundary)*perMs;
 }else partial+=Math.max(0,at-prev)*perMs;
 return {state:'mature',rarity,rate,matureAt,duration,from,at,earned,partial,ticks,pending:Math.floor(earned/unit)};
}
function setPlotAbility(plot,now,a){
 if(!plot.fruit)return;
 const s=plotStatus(plot,now);
 const duration=growSeconds(s.rarity,a)*1000;
 const rate=petRate(s.rarity,plot.mutation,a);
 const matureAt=s.state==='growing'&&duration!==s.duration
   ?now+(s.matureAt-now)*duration/s.duration:s.matureAt;
 plot.cycle={duration,rate,matureAt,at:s.at,earned:s.earned,partial:s.partial};
}
function collectPlot(plot,now){
 const s=plotStatus(plot,now);
 if(s.state!=='mature'||!s.pending)return 0;
 const capped=now-s.from>=(plot.capMs??capMs);
 plot.collectedAt=capped?now:s.from+s.ticks*tickMs;
 plot.cycle={duration:s.duration,rate:s.rate,matureAt:s.matureAt,at:capped?now:s.at,
  earned:s.earned%unit,partial:s.partial};
 return s.pending;
}




const BY_RARITY = Object.fromEntries(RARITY_ORDER.map((r) => [r, CATALOG.filter((f) => f.rarity === r).map((f) => f.id)]));

/** Uniform float in [0, 1) from the browser's crypto RNG. */
function rand() {
  const a = new Uint32Array(2); crypto.getRandomValues(a);
  return (a[0] * 2 ** 21 + (a[1] >>> 11)) / 2 ** 53;
}
function pick(table, order) {
  const total = order.reduce((s, k) => s + table(k), 0);
  let x = rand() * total;
  for (const k of order) { x -= table(k); if (x < 0) return k; }
  return order[0];
}

/** Probability (0..1) of rolling exactly this fruit with exactly this mutation. */
function comboChance(fruitRarity, mutation, odds=petOdds()) {
  const perFruit = odds.fruit[fruitRarity] / 100 / BY_RARITY[fruitRarity].length;
  return perFruit * (odds.mutation[mutation] / 100);
}
const fruitsInRarity = (r) => BY_RARITY[r];

/** TEST roll. `force` lets the settings preview a specific rarity reveal (labelled as a preview). */
function testRoll({ ability, forceRarity = null, forceMutation = null } = {}) {
  const odds=petOdds(ability);
  const rarity = forceRarity || pick((r) => odds.fruit[r], RARITY_ORDER);
  const list = BY_RARITY[rarity];
  const fruit = list[Math.floor(rand() * list.length)];
  const mutation = forceMutation || pick((m) => odds.mutation[m], MUTATION_ORDER);
  return { __TEST__: true, preview: !!(forceRarity || forceMutation), fruit, rarity, mutation, rarityPct:odds.fruit[rarity],mutationPct:odds.mutation[mutation],chance: comboChance(rarity, mutation, odds), at: Date.now() };
}

function stack(fruit,mutation,count,at){
 const {rarity,name}=getFruitInfo(fruit);
 return {key:fruit+'|'+mutation,fruit,mutation,count,at,rarity,name,locked:false};
}
function start(){
 return {player:{username:'Fruit Farmer',level:1},coins:STARTER.coins,rolls:0,nextRoll:0,
 seeds:STARTER.seeds.map(s=>stack(s.fruit,s.mutation,s.qty,0)),pals:[],petsFound:[],equipped:null,
 plots:Array.from({length:GARDEN.maxPlots},(_,i)=>({plot:i+1,unlocked:i<STARTER.plots,fruit:null,mutation:null,plantedAt:0,collectedAt:null}))};
}
// Pet album: every kind ever hatched, normal and Shiny apart (selling keeps it).
function foundPet(s,id,shiny){
 s.petsFound||=[];
 if(!s.petsFound.some(f=>f.id===id&&f.shiny===shiny))s.petsFound.push({id,shiny});
}
function check(ok,msg='Action unavailable. Refresh your garden.'){if(!ok)throw new RangeError(msg)}
function activeBonus(s){
 const id=s.pals[s.equipped]?.id;
 return PETS.find(p=>p.id===id)?.ability;
}
function equipPet(s,index,now){
 s.equipped=index;
 const ability=activeBonus(s);
 for(const plot of s.plots)setPlotAbility(plot,now,ability);
}
function act(s,a,now){
 const e=s.seeds.find(x=>x.key===a.key),p=s.plots.find(x=>x.plot===a.plot);
 switch(a.type){
 case 'color':check(['hair','eyes','skin','main','secondary','shoes','backpack'].includes(a.part)&&typeof a.value==='string'&&/^#[a-f0-9]{6}$/i.test(a.value));s.colors??={};s.colors[a.part]=a.value;break;
 case 'tutorialReward':check(!s.tutorialPaid,'Tutorial reward already collected.');s.tutorialPaid=true;s.coins+=TUTORIAL_REWARD;return {gain:TUTORIAL_REWARD};
 case 'gender':check(a.value==='male'||a.value==='female');s.gender=a.value;break;
 case 'name':{
  check(typeof a.name==='string'&&/^[\p{L}\p{N} _-]{3,16}$/u.test(a.name.trim()),'Use 3–16 letters, numbers, spaces, _ or -.');
  s.player.username=a.name.trim();break;
 }
 case 'roll':{
  check(now>=s.nextRoll,'Roll cooling down');
  // Tutorial: the very first roll is always Common (mutation rolled as usual).
  const r=testRoll({ability:activeBonus(s),forceRarity:s.rolls===0?'common':null});delete r.__TEST__;r.preview=false;
  let item=s.seeds.find(x=>x.fruit===r.fruit&&x.mutation===r.mutation);
  if(!item)s.seeds.push(item=stack(r.fruit,r.mutation,0,now));
  s.found||=[];if(!s.found.includes(r.fruit+'|'+r.mutation))s.found.push(r.fruit+'|'+r.mutation); // Fruit Index
  s.nextRoll=now+ROLL.cooldownMs;
  if(item.count>=SEED_INVENTORY.maxStack)return {full:true};
  item.at=now;r.count=++item.count;s.rolls++;s.player.level=levelForRolls(s.rolls);
  return {roll:r};
 }
 case 'plant':
  check(p?.unlocked&&!p.fruit&&e?.count>0&&!e.locked,'Select an empty plot and an unlocked seed.');
  e.count--;Object.assign(p,{fruit:e.fruit,mutation:e.mutation,plantedAt:now,collectedAt:null,watered:false,capMs:capMsFor(activeBonus(s))});setPlotAbility(p,now,activeBonus(s));
  // The very first fruit carries one whole coin, there as soon as it is ripe (same as the server).
  if(!s.rolls&&!s.coins&&s.plots.filter(x=>x.fruit).length===1){p.cycle??={};p.cycle.earned=unit}
  break;
 case 'removePlant':{
  check(p?.unlocked && p.fruit && p.plantedAt===a.plantedAt && a.key===p.fruit+'|'+p.mutation,'This plot has changed. Open it again.');
  check(e && e.count<SEED_INVENTORY.maxStack,'Seed stack full. Make room before removing this plant.');
  const gain=collectPlot(p,now);delete p.cycle;
  s.coins+=gain;
  e.count++;e.at=now;
  Object.assign(p,{fruit:null,mutation:null,plantedAt:0,collectedAt:null,watered:false});
  return {gain};
 }
 case 'lock':check(e&&typeof a.value==='boolean');e.locked=a.value;break;
 case 'sell':{
  if(a.pet!==undefined){
   // Sell one pet that is not equipped (same rules as the server).
   check(Number.isInteger(a.pet)&&s.pals[a.pet]&&s.pals[a.pet].id===a.petId);
   check(a.pet!==s.equipped,'Equip another pet before selling this one.');
   const def=PETS.find(d=>d.id===a.petId);check(def);
   const gain=(s.pals[a.pet].era===2?PET_SELL:PET_SELL_V1)[def.rarity];s.pals.splice(a.pet,1);
   if(s.equipped!==null&&s.equipped>a.pet)s.equipped--;
   s.coins+=gain;return {gain,sold:a.petId};
  }
  check(e&&!e.locked&&Number.isSafeInteger(a.qty)&&a.qty>0&&a.qty<=e.count);
  const {batch,coins}=SEED_SELL[e.rarity];check(a.qty%batch===0);
  e.count-=a.qty;const gain=a.qty/batch*coins;s.coins+=gain;return {gain};
 }
 case 'sellMany':{
  // Many seeds and pets in one go: all or nothing (same rules as each single sale).
  const seeds=Array.isArray(a.seeds)?a.seeds:[],pets=Array.isArray(a.pets)?a.pets:[];
  check(seeds.length+pets.length>=1&&seeds.length+pets.length<=200,'Choose 1 to 200 items.');
  const draft=structuredClone(s);let gain=0,count=0;
  for(const x of seeds){gain+=act(draft,{type:'sell',key:x?.key,qty:x?.qty},now).gain;count++}
  for(const x of [...pets].sort((p,q)=>q?.pet-p?.pet)){gain+=act(draft,{type:'sell',pet:x?.pet,petId:x?.petId},now).gain;count++}
  Object.assign(s,draft);return {gain,count};
 }
 case 'unlock':{
  check(p&&!p.unlocked&&s.plots.find(x=>!x.unlocked)===p);
  const cost=GARDEN.unlockPrice[p.plot];check(s.coins>=cost,'Not enough coins');
  p.unlocked=true;s.coins-=cost;break;
 }
 case 'collect':{
  check(a.plot===0||p?.unlocked);
  const gains=[];
  for(const d of p?[p]:s.plots){
   if(!d.fruit)continue;
   const amount=collectPlot(d,now);
   if(amount){s.coins+=amount;gains.push({plot:d.plot,amount});d.capMs=capMsFor(activeBonus(s))}
  }
  check(gains.length,'No coins ready yet');return {gains};
 }
 case 'hatch':{
  check(typeof a.egg==='string'&&Object.hasOwn(EGGS,a.egg));
  // The first egg of a save is free; its pet keeps the old resale price.
  const free=!s.pals.length&&!(s.petsFound||[]).length,price=free?0:EGGS[a.egg].price;
  check(s.coins>=price,'Not enough coins');
  check(now>=(s.nextHatch||0),'Hatch cooling down');
  check(s.pals.length<999,'Nursery full');
  let x=rand()*100;
  const rarity=RARITY_ORDER.find(k=>(x-=PET_RARITY_ODDS[k])<0)||'common';
  const pet=PETS.find(d=>d.egg===a.egg&&d.rarity===rarity);check(pet);
  s.coins-=price;s.nextHatch=now+HATCH_COOLDOWN_MS;const shiny=rand()*100<SHINY.shiny;s.pals.push({id:pet.id,shiny,era:free?1:2});foundPet(s,pet.id,shiny);
  if(s.equipped===null)equipPet(s,0,now);return {hatched:pet.name,free};
 }
 case 'hatchMany':{
  // 5 or 10 eggs, each like a single one; all or nothing (same as private.hatch_many).
  check((a.n===5||a.n===10)&&Object.hasOwn(EGGS,a.egg)&&(s.pals.length||(s.petsFound||[]).length));
  check(now>=(s.nextHatch||0),'Hatch cooling down');check(s.coins>=EGGS[a.egg].price*a.n,'Not enough coins');check(s.pals.length+a.n<=999,'Nursery full');
  for(let i=0;i<a.n;i++){s.nextHatch=0;act(s,{type:'hatch',egg:a.egg},now)}
  return {hatchedMany:a.n};
 }
 case 'equip':check(Number.isInteger(a.index)&&s.pals[a.index]);equipPet(s,a.index,now);break;
 case 'renamePet':{
  // Cosmetic pet name (same rules as the server's pet_rename).
  check(Number.isInteger(a.index)&&s.pals[a.index]&&s.pals[a.index].id===a.petId);
  const n=String(a.name??'').trim().replace(/\s+/g,' ');
  check(!n||(n.length<=16&&/^[\p{L}\p{N} _'.-]+$/u.test(n)),'Use 1-16 letters, numbers or spaces.');
  if(n)s.pals[a.index].nick=n;else delete s.pals[a.index].nick;
  return {nick:n||null};
 }
 case 'plantAll':{
  // Best income first, locked seeds never (same as the server).
  const ab=activeBonus(s);let n=0;
  for(const d of s.plots){
   if(!d.unlocked||d.fruit)continue;
   const best=s.seeds.filter(x=>x.count>0&&!x.locked).sort((x,y)=>petRate(y.rarity,y.mutation,ab)-petRate(x.rarity,x.mutation,ab)
     ||RARITY_ORDER.indexOf(y.rarity)-RARITY_ORDER.indexOf(x.rarity)||MUTATION_ORDER.indexOf(y.mutation)-MUTATION_ORDER.indexOf(x.mutation))[0];
   if(!best)break;
   act(s,{type:'plant',plot:d.plot,key:best.key},now);n++;
  }
  check(n>0,'Tiada petak kosong atau benih yang boleh ditanam.');
  return {planted:n};
 }
 case 'swap':{
  check(typeof a.newKey==='string'&&a.newKey!==a.key);
  const draft=structuredClone(s);
  const r=act(draft,{type:'removePlant',plot:a.plot,plantedAt:a.plantedAt,key:a.key},now);
  act(draft,{type:'plant',plot:a.plot,key:a.newKey},now);
  Object.assign(s,draft);return {gain:r.gain};
 }
 case 'water':{
  const gp=gardenOf(s,now),day=myDay(now);
  check(p?.unlocked&&p.fruit);
  check(!p.watered,'Pokok ini sudah disiram.');
  const st=plotStatus(p,now);check(st.state==='growing','Pokok ini sudah masak.');
  const used=gp.waterDay===day?gp.waterUsed:0;
  check(used<GP.waterDaily,'Had siram hari ini sudah habis. Cuba esok.');
  const cut=Math.round(st.duration*GP.waterCutPct/100);
  p.cycle={...p.cycle,duration:st.duration,rate:st.rate,matureAt:Math.max(now,st.matureAt-cut)};p.watered=true;
  gp.waterDay=day;gp.waterUsed=used+1;
  return {watered:p.plot,cutMs:cut};
 }
 case 'visitor':{
  const gp=gardenOf(s,now),day=myDay(now);
  check(now>=gp.visitorAt,'Belum ada pelawat di kebun.');
  const used=gp.visitorDay===day?gp.visitorUsed:0;
  check(used<GP.visitorDaily,'Pelawat sudah habis untuk hari ini.');
  let seed=null,coins=0;
  if(rand()*100<GP.visitorSeedPct){
   const commons=CATALOG.filter(f=>f.rarity==='common'&&!f.id.startsWith('jeti'));
   const f=commons[Math.floor(rand()*commons.length)];
   let e=s.seeds.find(x=>x.fruit===f.id&&x.mutation==='normal');
   if(!e||e.count<SEED_INVENTORY.maxStack){if(!e)s.seeds.push(e=stack(f.id,'normal',0,now));e.count++;e.at=now;seed=f.id}
  }
  if(!seed){
   const sum=s.plots.reduce((t,d)=>{if(!d.fruit)return t;const x=plotStatus(d,now);return t+(x.state==='mature'?x.rate:0)},0);
   coins=Math.max(GP.visitorMinCoins,Math.floor(sum*GP.visitorIncomeSec/10));s.coins+=coins;
  }
  const kind=gp.visitorKind;
  gp.visitorDay=day;gp.visitorUsed=used+1;gp.visitorKind=Math.floor(rand()*3);
  gp.visitorAt=now+(GP.visitorMinSec+Math.floor(rand()*(GP.visitorMaxSec-GP.visitorMinSec)))*1000;
  return {visitor:{kind,coins,seed}};
 }
 case 'decorBuy':{
  const gp=gardenOf(s,now),d=DECOR_PRICES[a.id];
  check(typeof a.id==='string'&&d);
  check(!gp.decor.some(x=>x.id===a.id),'Anda sudah memiliki hiasan ini.');
  check(s.coins>=d,'Not enough coins');
  s.coins-=d;
  const slot=[1,2,3,4,5,6].find(n=>!gp.decor.some(x=>x.slot===n))??null;
  gp.decor.push({id:a.id,slot});return {bought:a.id,slot};
 }
 case 'decorPlace':{
  const gp=gardenOf(s,now),own=gp.decor.find(x=>x.id===a.id);
  check(own&&Number.isInteger(a.slot)&&a.slot>=0&&a.slot<=6);
  if(a.slot)gp.decor.forEach(x=>{if(x.slot===a.slot&&x!==own)x.slot=null});
  own.slot=a.slot||null;break;
 }
 default:check(false);
 }
 return {};
}
// Garden extras: same rules and values as the server (cfg_game, cfg_decor).
const GP={waterDaily:30,waterCutPct:10,visitorDaily:40,visitorMinSec:240,visitorMaxSec:480,visitorIncomeSec:30,visitorMinCoins:3,visitorSeedPct:30};
const DECOR_PRICES={pelita:1500,pasu:4000,wau:15000,tanglung:40000,buaian:120000,arca:400000,pancut:1500000,gerbang:5000000};
const myDay=now=>new Date(now+8*3600e3).toISOString().slice(0,10); // Malaysia date
function gardenOf(s,now){
 return s.gp||={waterDay:null,waterUsed:0,visitorAt:now+120e3,visitorKind:0,visitorDay:null,visitorUsed:0,decor:[]};
}
// The same "garden" view the server sends.
function gardenView(s,now){
 const gp=gardenOf(s,now),day=myDay(now);
 s.garden={waterUsed:gp.waterDay===day?gp.waterUsed:0,waterMax:GP.waterDaily,waterCut:GP.waterCutPct,
  visitorAt:gp.visitorAt,visitorKind:gp.visitorKind,visitorLeft:Math.max(0,GP.visitorDaily-(gp.visitorDay===day?gp.visitorUsed:0)),
  decor:gp.decor.map(x=>({...x}))};
}


const guestKey='fruitmy.play.guest.v1';
export async function guestAction(a){
 function transaction(){
  const raw=localStorage.getItem(guestKey);
  const save=raw?JSON.parse(raw):{revision:0,state:start()};
  const now=Date.now();
  const result=()=>(gardenView(save.state,now),{now,revision:save.revision,state:save.state});
  if(a.type==='load'){
   save.state.player.level=levelForRolls(save.state.rolls); // level curve may have changed
   save.state.pals.forEach(p=>foundPet(save.state,p.id,!!p.shiny)); // pet album (older saves)
   if(!raw)localStorage.setItem(guestKey,JSON.stringify(save));
   return result();
  }
  if(save.revision!==a.revision)return {...result(),error:'Garden updated in another tab. Try again.'};
  let extra;
  try{extra=act(save.state,a,now)}
  catch(err){
   if(err instanceof RangeError)return {error:err.message};
   throw err;
  }
  save.revision++;
  localStorage.setItem(guestKey,JSON.stringify(save));
  return {...result(),...extra};
 }
 return globalThis.navigator?.locks? navigator.locks.request(guestKey,transaction):transaction();
}
