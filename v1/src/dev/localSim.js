// ============================================================================
//  FRUIT MY V1 — LOCAL TEST SIMULATION (Phase 1 only, NOT authoritative)
// ============================================================================
//  Computes growth / pending coins in the browser so the Phase 1 visuals can be
//  previewed. Phase 2 moves ALL of this to the server (Supabase), which will be
//  the only source of truth. Nothing here is saved.
//  Rules follow gameConfig.js: income starts only after maturity, collecting does
//  not destroy the fruit, pending income is capped at 8 hours.
// ============================================================================
import { GROWTH, INCOME_TICK_SEC, OFFLINE_INCOME_CAP_SEC, incomePer10s } from '../config/gameConfig.js';
import { getFruitInfo } from '../../../fruitmy/src/fruits/catalog.js';

/** plot: { fruit, mutation, plantedAt(ms), collectedAt(ms|null) } */
export function plotStatus(plot, now) {
  if (!plot?.fruit) return { state: 'empty' };
  const rarity = getFruitInfo(plot.fruit).rarity;
  const growMs = GROWTH[rarity].growthSec * 1000;
  const matureAt = plot.plantedAt + growMs;
  const rate = incomePer10s(rarity, plot.mutation);
  if (now < matureAt) {
    return { state: 'growing', rarity, rate, progress: (now - plot.plantedAt) / growMs, remainingSec: (matureAt - now) / 1000 };
  }
  const from = Math.max(matureAt, plot.collectedAt ?? 0);
  const secs = Math.min((now - from) / 1000, OFFLINE_INCOME_CAP_SEC);
  const ticks = Math.floor(secs / INCOME_TICK_SEC);
  return { state: 'mature', rarity, rate, pending: Math.floor(ticks * rate), ticks, from };
}

/** Collect: keeps fractional progress toward the next 10 s tick. Returns coins gained. */
export function collectPlot(plot, now) {
  const s = plotStatus(plot, now);
  if (s.state !== 'mature' || s.pending <= 0) return 0;
  plot.collectedAt = s.from + s.ticks * INCOME_TICK_SEC * 1000;
  if (now - plot.collectedAt > OFFLINE_INCOME_CAP_SEC * 1000) plot.collectedAt = now;
  return s.pending;
}
