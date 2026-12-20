// FRUIT MY — official mutation table (CONFIGURATION ONLY).
// The probabilities here are NOT wired into the live game RNG or database.
// `rollMutation()` is provided so the gallery can demo the odds, and so the live RNG can
// adopt this table later if you choose to.
export const MUTATIONS = [
  { key: 'normal',  label: 'Normal',  probability: 0.70,  tier: 0, color: '#cfd6e6', gradient: ['#cfd6e6', '#9aa6c0'] },
  { key: 'gold',    label: 'Gold',    probability: 0.15,  tier: 1, color: '#ffc83a', gradient: ['#fff0a0', '#e09a10'] },
  { key: 'rainbow', label: 'Rainbow', probability: 0.07,  tier: 2, color: '#ff6ad5', gradient: ['#ff5a5a', '#ffd23a', '#4aff8a', '#3ab0ff', '#b45aff'] },
  { key: 'diamond', label: 'Diamond', probability: 0.04,  tier: 3, color: '#9ff0ff', gradient: ['#ffffff', '#7fdcff'] },
  { key: 'toxic',   label: 'Toxic',   probability: 0.02,  tier: 4, color: '#7dff3a', gradient: ['#d4ff4a', '#1fbf2a'] },
  { key: 'galaxy',  label: 'Galaxy',  probability: 0.015, tier: 5, color: '#a97bff', gradient: ['#ff7ad9', '#7a5cff', '#2ab4ff'] },
  { key: 'void',    label: 'Void',    probability: 0.005, tier: 6, color: '#b13bff', gradient: ['#1a0026', '#b13bff'] },
];

export const MUTATION_KEYS = MUTATIONS.map((m) => m.key);
const byKey = new Map(MUTATIONS.map((m) => [m.key, m]));
export const getMutationInfo = (key) => byKey.get(key) || byKey.get('normal');

/** Human readable odds, e.g. "1.5%" */
export const formatOdds = (p) => `${+(p * 100).toFixed(2)}%`;

/** Pick a mutation from the table. `random` must return [0,1). */
export function rollMutation(random = Math.random) {
  const total = MUTATIONS.reduce((s, m) => s + m.probability, 0);
  let r = random() * total;
  for (const m of MUTATIONS) { if ((r -= m.probability) < 0) return m.key; }
  return 'normal';
}
