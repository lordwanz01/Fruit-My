// ============================================================================
//  FRUIT MY V1 — TEMPORARY TEST RNG  (Phase 1 visual prototype ONLY)
// ============================================================================
//  Rolls happen in the browser here ONLY so the Seed Roll Panel can be previewed.
//  In Phase 2 every roll is made by the server (server-authoritative RNG and
//  cooldown); the browser will just display the server's result.
//  Uses the APPROVED odds from gameConfig.js unchanged:
//    1. pick a rarity with FRUIT_RARITY_ODDS
//    2. pick a random fruit inside that rarity (equal chance)
//    3. roll the mutation independently with MUTATIONS[*].odds
//  Pet luck bonuses are NOT applied in this preview.
// ============================================================================
import { FRUIT_RARITY_ODDS, MUTATIONS, MUTATION_ORDER, RARITY_ORDER } from '../config/gameConfig.js';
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
export function comboChance(fruitRarity, mutation) {
  const perFruit = FRUIT_RARITY_ODDS[fruitRarity] / 100 / BY_RARITY[fruitRarity].length;
  return perFruit * (MUTATIONS[mutation].odds / 100);
}
export const fruitsInRarity = (r) => BY_RARITY[r];

/** TEST roll. `force` lets the settings preview a specific rarity reveal (labelled as a preview). */
export function testRoll({ forceRarity = null, forceMutation = null } = {}) {
  const rarity = forceRarity || pick((r) => FRUIT_RARITY_ODDS[r], RARITY_ORDER);
  const list = BY_RARITY[rarity];
  const fruit = list[Math.floor(rand() * list.length)];
  const mutation = forceMutation || pick((m) => MUTATIONS[m].odds, MUTATION_ORDER);
  return { __TEST__: true, preview: !!(forceRarity || forceMutation), fruit, rarity, mutation, chance: comboChance(rarity, mutation), at: Date.now() };
}
