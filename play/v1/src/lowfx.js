// FRUIT MY · Low graphics mode (owner request 2026-12-23).
// One switch in Settings. On, the garden's decorative loops stop, pet sparkles and
// event particles are hidden and costly image filters are dropped. Rolls, rare
// cinematics and fishing keep their animations. Phones that report 2 GB of memory
// or less start with it on; the player's own choice is remembered on this device.
import { readPrefs, writePrefs } from './preferences.js';

const saved = readPrefs('lowfx');
let on = typeof saved.on === 'boolean' ? saved.on : (navigator.deviceMemory || 8) <= 2;
const apply = () => document.body.classList.toggle('lowfx', on);
if (document.body) apply(); else addEventListener('DOMContentLoaded', apply, { once: true });

export const lowfx = {
  get on() { return on; },
  set(v) { on = !!v; writePrefs('lowfx', { on }); apply(); },
};
