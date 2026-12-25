// FRUIT MY · what this player has already tried once: fishing, Gua Kristal, Gerai Buah.
// Online the server knows (my_firsts); this device remembers the answer once it is yes.
import {readPrefs, writePrefs} from '../preferences.js';

const key = g => 'firsts' + (g.online ? '.' + (g.state?.player?.publicId || '') : '');
/** {fish, cave, stall}. With no answer from the server, a garden with many rolls counts as experienced. */
export async function firsts(g) {
  const have = readPrefs(key(g));
  if (!g.online || (have.fish && have.cave && have.stall)) return have;
  const d = await Promise.resolve(g.social?.firsts?.()).catch(() => null);
  if (!d || d.error) { const old = (g.state.rolls || 0) > 30; return {fish: old, cave: old, stall: old, ...have}; }
  const all = {fish: d.fish || !!have.fish, cave: d.cave || !!have.cave, stall: d.stall || !!have.stall};
  writePrefs(key(g), all);
  return all;
}
firsts.done = (g, k) => writePrefs(key(g), {...readPrefs(key(g)), [k]: true});
