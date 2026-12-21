import { petOdds, MUTATION_ORDER, RARITY_ORDER } from '../config/gameConfig.js';
import { CATALOG } from '../../../fruitmy/src/fruits/catalog.js';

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
export function comboChance(fruitRarity, mutation, odds=petOdds()) {
  const perFruit = odds.fruit[fruitRarity] / 100 / BY_RARITY[fruitRarity].length;
  return perFruit * (odds.mutation[mutation] / 100);
}
export const fruitsInRarity = (r) => BY_RARITY[r];

/** TEST roll. `force` lets the settings preview a specific rarity reveal (labelled as a preview). */
export function testRoll({ ability, forceRarity = null, forceMutation = null } = {}) {
  const odds=petOdds(ability);
  const rarity = forceRarity || pick((r) => odds.fruit[r], RARITY_ORDER);
  const list = BY_RARITY[rarity];
  const fruit = list[Math.floor(rand() * list.length)];
  const mutation = forceMutation || pick((m) => odds.mutation[m], MUTATION_ORDER);
  return { __TEST__: true, preview: !!(forceRarity || forceMutation), fruit, rarity, mutation, rarityPct:odds.fruit[rarity],mutationPct:odds.mutation[mutation],chance: comboChance(rarity, mutation, odds), at: Date.now() };
}
