// FRUIT MY · garden mood (owner request 2026-12-24). Cosmetic only, no server calls.
//  - Morning, day, dusk and night follow Malaysian time. The light is painted into the
//    garden background (CSS background-blend-mode), so it costs nothing per frame.
//  - Now and then: drizzle, a rainbow after it, or falling leaves. The weather is worked
//    out from the clock, so every player sees the same sky.
//  - Growing plants have three stages; a ripe fruit pops out with sparks.
// One switch in Settings; low graphics mode keeps the light but hides what moves.
import { readPrefs, writePrefs } from '../preferences.js';
import { lowfx } from '../lowfx.js';

const SLOT = 10 * 60e3;
let on = readPrefs('mood').on !== false, redraw = () => {};
const still = () => lowfx.on || matchMedia('(prefers-reduced-motion: reduce)').matches;

export const mood = {
  get on() { return on; },
  set(v) { on = !!v; writePrefs('mood', { on }); redraw(); },
};

/** Hour of the day in Malaysia (UTC+8, no daylight saving), 0 to 24. */
const hourOf = ms => ((ms / 3600e3) + 8) % 24;
export const skyAt = h => h >= 6 && h < 8.5 ? 'dawn' : h >= 8.5 && h < 18 ? 'day' : h >= 18 && h < 19.75 ? 'dusk' : 'night';

const dice = n => { let x = Math.imul(n ^ 0x9e3779b9, 0x85ebca6b); x ^= x >>> 13; x = Math.imul(x, 0xc2b2ae35); return ((x ^ x >>> 16) >>> 0) % 100; };
export function weatherAt(ms) {
  const slot = Math.floor(ms / SLOT), rain = n => dice(n) < 12;
  if (rain(slot)) return 'rain';
  const sky = skyAt(hourOf(ms));
  if (rain(slot - 1) && sky !== 'night') return 'rainbow';
  return dice(slot) > 78 ? 'leaves' : '';
}

export function startAmbience(g, terrace) {
  const layer = document.createElement('div');
  layer.className = 'amLayer'; layer.setAttribute('aria-hidden', 'true');
  terrace.append(layer);
  let key = null;
  redraw = () => {
    if (document.hidden) return;
    const now = Date.now() + (g.clock || 0);
    // The two window values are for the browser tests.
    const sky = on ? skyAt(window.__fmHour ?? hourOf(now)) : 'day';
    const wx = on ? window.__fmWeather ?? weatherAt(now) : '';
    if (key === sky + wx) return; key = sky + wx;
    terrace.dataset.sky = sky; terrace.dataset.wx = wx;
    layer.innerHTML = (sky === 'night' ? Array.from({ length: 10 }, (_, i) => `<i class="amFly" style="left:${(i * 37 + 9) % 94}%;top:${22 + (i * 23) % 68}%;--i:${i}"></i>`).join('') : '')
      + (wx === 'rain' ? '<i class="amRain"></i><i class="amRain far"></i>' : '')
      + (wx === 'rainbow' ? '<i class="amBow"></i>' : '')
      + (wx === 'leaves' ? Array.from({ length: 7 }, (_, i) => `<i class="amLeaf" style="left:${i * 15 + 2}%;--i:${i}"></i>`).join('') : '');
  };
  redraw(); setInterval(redraw, 20e3);
  document.addEventListener('visibilitychange', redraw);
}

// ------------------------------------------------------------ growing plants
/** 0 sprout, 1 young plant, 2 small fruit. */
export const growStage = st => st.progress < .34 ? 0 : st.progress < .7 ? 1 : 2;
const leaf = (x, y, r, s) => `<path transform="translate(${x} ${y}) rotate(${r}) scale(${s})" d="M0 0C4-15 21-20 34-13 29 2 14 9 0 0Z" fill="url(#gsL)" stroke="#1d6b2a" stroke-width="1.6"/><path transform="translate(${x} ${y}) rotate(${r}) scale(${s})" d="M3-1Q15-8 27-10" fill="none" stroke="#d9ffa0" stroke-width="1.5" stroke-linecap="round"/>`;
const soil = '<ellipse cx="50" cy="91" rx="24" ry="7" fill="#5b3418"/><ellipse cx="50" cy="89" rx="20" ry="5" fill="#8a5528"/>';
const plant = body => `<svg class="gStage" viewBox="0 0 100 100" aria-hidden="true"><defs><linearGradient id="gsL" x1="0" y1="1" x2="1" y2="0"><stop stop-color="#2f9a3c"/><stop offset="1" stop-color="#a5ec4c"/></linearGradient></defs>${soil}${body}</svg>`;
const ART = [
  plant('<path d="M50 90Q49 76 50 66" fill="none" stroke="#3c9a3a" stroke-width="5" stroke-linecap="round"/>' + leaf(50, 67, 0, .8) + `<g transform="translate(100 0) scale(-1 1)">${leaf(50, 67, 0, .8)}</g>`),
  plant('<path d="M50 90Q47 60 50 34" fill="none" stroke="#3c8a38" stroke-width="6" stroke-linecap="round"/>' + leaf(50, 72, 14, .95) + leaf(49, 52, 0, 1.05) + leaf(50, 35, -28, .9)
    + `<g transform="translate(100 0) scale(-1 1)">${leaf(50, 66, 14, .95)}${leaf(51, 47, 0, 1.05)}${leaf(50, 35, -28, .9)}</g>`),
];
/** Picture of a growing plot. The small fruit beside the plant says what will come out. */
export const growArt = (stage, src, name) => stage === 2 ? `<img src="${src}" alt="${name}">` : ART[stage] + `<img class="gMini" src="${src}" alt="${name}">`;

/** A ripe fruit pops out: a few sparks fly off the platform, then remove themselves. */
export function ripeSparks(b) {
  if (still()) return;
  const box = document.createElement('span'); box.className = 'gSparks';
  for (let i = 0; i < 9; i++) {
    const a = Math.PI * (1.08 + i * .105), r = 34 + (i * 17) % 26, s = document.createElement('i');
    box.append(s);
    s.animate([{ transform: 'translate(0,0) scale(.3)', opacity: 1 }, { transform: `translate(${Math.cos(a) * r}px,${Math.sin(a) * r}px) scale(1)`, opacity: 1, offset: .55 },
      { transform: `translate(${Math.cos(a) * r * 1.25}px,${Math.sin(a) * r + 16}px) scale(.2)`, opacity: 0 }], { duration: 900 + i * 25, easing: 'cubic-bezier(.15,.8,.4,1)', fill: 'forwards' });
  }
  b.prepend(box); setTimeout(() => box.remove(), 1200);
}
