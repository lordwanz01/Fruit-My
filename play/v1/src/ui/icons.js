import {auraLayer} from './aura.js';
// FRUIT MY V1 — sculpted SVG icon set (no emoji, no external images).
// Icons use layered gradients + a gloss highlight for a soft "sculpted" look.
// Usage: icon('coin') -> '<svg class="ico"><use href="#i-coin"/></svg>'

const G = (id, stops, x2 = 0, y2 = 1) =>
  `<linearGradient id="${id}" x1="0" y1="0" x2="${x2}" y2="${y2}">${stops.map(([o, c]) => `<stop offset="${o}" stop-color="${c}"/>`).join('')}</linearGradient>`;
const RG = (id, stops) =>
  `<radialGradient id="${id}" cx=".35" cy=".3" r=".8">${stops.map(([o, c]) => `<stop offset="${o}" stop-color="${c}"/>`).join('')}</radialGradient>`;

const gloss = (cx, cy, rx, ry, rot = -25) => `<ellipse cx="${cx}" cy="${cy}" rx="${rx}" ry="${ry}" fill="#fff" opacity=".5" transform="rotate(${rot} ${cx} ${cy})"/>`;

const DEFS = [
  RG('gCoin', [[0, '#fff3a6'], [0.45, '#ffd23f'], [1, '#e08a00']]),
  G('gCoinRim', [[0, '#ffe680'], [1, '#b86a00']]),
  RG('gGreen', [[0, '#b8ff9a'], [0.5, '#3fd16a'], [1, '#13814a']]),
  RG('gPink', [[0, '#ffd1ea'], [0.5, '#ff6fb5'], [1, '#c3237b']]),
  RG('gAmber', [[0, '#ffe7a8'], [0.5, '#ffa83a'], [1, '#c45d0c']]),
  RG('gTeal', [[0, '#c4fff7'], [0.5, '#2fd9e0'], [1, '#0b7f9c']]),
  RG('gGold', [[0, '#fff6c2'], [0.5, '#ffcc33'], [1, '#c27a00']]),
  RG('gViolet', [[0, '#e6d4ff'], [0.5, '#9a66ff'], [1, '#5121c9']]),
  RG('gSilver', [[0, '#ffffff'], [0.5, '#c9d6e8'], [1, '#6f7f99']]),
  RG('gRed', [[0, '#ffd0d0'], [0.5, '#ff5b5b'], [1, '#b3172b']]),
  G('gLeaf', [[0, '#9dff8a'], [1, '#1fa555']]),
].join('');

const SYMBOLS = {
  coin: `<circle cx="24" cy="24" r="21" fill="url(#gCoinRim)"/><circle cx="24" cy="24" r="16.5" fill="url(#gCoin)"/>
    <path d="M24 34c-5.5-2.6-8-8.6-4.4-15.4 4.3 3 6.3 8.6 4.4 15.4z M24 34c4.8-2.1 8.5-6.8 6.6-13.3-4.3 2-6.7 7-6.6 13.3z" fill="#b8730e" opacity=".55"/>${gloss(17, 14, 7, 3.4)}`,
  seeds: `<path d="M12 22c0-3 5-5.5 12-5.5S36 19 36 22l2.6 13.5C39.6 42 33 45 24 45S8.4 42 9.4 35.5z" fill="url(#gGreen)"/>
    <path d="M14 21.5c3 2 17 2 20 0" stroke="#0f6a39" stroke-width="3" fill="none" stroke-linecap="round"/>
    <path d="M24 17c0-5 1-8 3-11" stroke="#1d8a45" stroke-width="2.6" fill="none" stroke-linecap="round"/>
    <path d="M26.5 8.5c4-4 9-4 12-2-2 4-7 6-12 2z" fill="url(#gLeaf)"/><path d="M24.5 11c-3.5-4-8.5-4-11-1.5 2.5 3.5 7 5 11 1.5z" fill="url(#gLeaf)"/>
    <ellipse cx="24" cy="33" rx="4.2" ry="5.5" fill="#ffe28a" opacity=".9"/>${gloss(16, 28, 4, 7, 15)}`,
  pets: `<ellipse cx="24" cy="31.5" rx="11" ry="9.5" fill="url(#gPink)"/>
    <ellipse cx="11.5" cy="20" rx="4.6" ry="5.8" fill="url(#gPink)" transform="rotate(-20 11.5 20)"/>
    <ellipse cx="19.5" cy="12.5" rx="4.6" ry="6" fill="url(#gPink)" transform="rotate(-6 19.5 12.5)"/>
    <ellipse cx="28.5" cy="12.5" rx="4.6" ry="6" fill="url(#gPink)" transform="rotate(6 28.5 12.5)"/>
    <ellipse cx="36.5" cy="20" rx="4.6" ry="5.8" fill="url(#gPink)" transform="rotate(20 36.5 20)"/>${gloss(19, 27, 5, 2.6)}`,
  index: `<path d="M8 10c6-2 11-1.5 16 2v29c-5-3.5-10-4-16-2z" fill="url(#gAmber)"/>
    <path d="M40 10c-6-2-11-1.5-16 2v29c5-3.5 10-4 16-2z" fill="url(#gAmber)" opacity=".85"/>
    <path d="M24 12v29" stroke="#8f3f06" stroke-width="2"/>
    <path d="M31.5 31c-1.5-5 .5-10 5-12 1 5-1 10-5 12z" fill="#fff" opacity=".8"/>
    <path d="M14 18h6M14 23h6M14 28h5" stroke="#fff" stroke-width="2" stroke-linecap="round" opacity=".7"/>${gloss(14, 13, 5, 1.6, -10)}`,
  visit: `<ellipse cx="24" cy="34" rx="18" ry="7" fill="url(#gTeal)"/>
    <path d="M11 32c2-6 8-9 13-9s11 3 13 9c-4 3-22 3-26 0z" fill="url(#gGreen)"/>
    <path d="M24 30c0-7 1-12 4-16" stroke="#8a5a32" stroke-width="2.6" fill="none" stroke-linecap="round"/>
    <path d="M28 14c-4-3-10-2-12 1 4 1 8 1 12-1zm0 0c2-4 8-6 11-4-2 3-7 5-11 4zm0 0c4 0 8 3 8 7-4 0-7-3-8-7z" fill="url(#gLeaf)"/>
    <path d="M6 23a20 7 0 0 0 36 0" stroke="#7ff6ff" stroke-width="2" fill="none" stroke-dasharray="3 3"/>${gloss(16, 31, 4, 1.4, 0)}`,
  trophy: `<path d="M14 8h20v10c0 7-4.5 12-10 12s-10-5-10-12z" fill="url(#gGold)"/>
    <path d="M14 11H8c0 7 3 10 7 10.5M34 11h6c0 7-3 10-7 10.5" stroke="#d99a0c" stroke-width="3" fill="none" stroke-linecap="round"/>
    <path d="M21 30h6l1 6h-8z" fill="#d18e0a"/><rect x="14" y="36" width="20" height="6" rx="2.5" fill="url(#gViolet)"/>
    <path d="M24 12l1.6 3.4 3.7.5-2.7 2.6.7 3.7-3.3-1.8-3.3 1.8.7-3.7-2.7-2.6 3.7-.5z" fill="#fff" opacity=".9"/>${gloss(18, 13, 3, 6, 10)}`,
  shop: `<path d="M9 17h30l-2.5 24c-.3 2.4-2.2 4-4.6 4H16.1c-2.4 0-4.3-1.6-4.6-4z" fill="url(#gViolet)"/>
    <path d="M17 20v-6a7 7 0 0 1 14 0v6" stroke="#4417a8" stroke-width="3" fill="none" stroke-linecap="round"/>
    <path d="M24 25l6 5-6 8-6-8z" fill="url(#gTeal)"/><path d="M18 30h12" stroke="#fff" stroke-width="1" opacity=".6"/>${gloss(15, 23, 3, 6, 10)}`,
  settings: `<path d="M24 5l4 4.5 5.8-1.6 1.3 5.9 5.9 1.3-1.6 5.8L44 24l-4.6 4.1 1.6 5.8-5.9 1.3-1.3 5.9-5.8-1.6L24 44l-4-4.5-5.8 1.6-1.3-5.9-5.9-1.3 1.6-5.8L4 24l4.6-4.1L7 14.1l5.9-1.3 1.3-5.9 5.8 1.6z" fill="url(#gSilver)"/>
    <circle cx="24" cy="24" r="7" fill="#3c4a63"/><circle cx="24" cy="24" r="3.4" fill="#7ff6ff"/>${gloss(17, 14, 5, 2.4)}`,
  roll: `<path d="M24 4c8 6 13 14 13 22a13 13 0 0 1-26 0c0-8 5-16 13-22z" fill="url(#gGreen)"/>
    <path d="M24 12v26" stroke="#0e6a3a" stroke-width="2.2" opacity=".6"/>
    <path d="M38 6l1.3 3.2 3.2 1.3-3.2 1.3L38 15l-1.3-3.2-3.2-1.3 3.2-1.3zM9 30l1 2.4 2.4 1-2.4 1L9 37l-1-2.6-2.4-1 2.4-1z" fill="#fff6a8"/>${gloss(19, 18, 3, 7, 20)}`,
  auto: `<path d="M38 20A14.5 14.5 0 0 0 11 15" stroke="url(#gTeal)" stroke-width="5" fill="none" stroke-linecap="round"/>
    <path d="M10 28a14.5 14.5 0 0 0 27 5" stroke="url(#gTeal)" stroke-width="5" fill="none" stroke-linecap="round"/>
    <path d="M7 9l1 9 9-2z M41 39l-1-9-9 2z" fill="#2fd9e0"/>
    <path d="M24 18l1.8 4.2 4.2 1.8-4.2 1.8L24 30l-1.8-4.2-4.2-1.8 4.2-1.8z" fill="#fff6a8"/>`,
  collect: `<ellipse cx="24" cy="38" rx="14" ry="5" fill="#b86a00"/><ellipse cx="24" cy="36" rx="14" ry="5" fill="url(#gCoin)"/>
    <ellipse cx="24" cy="31" rx="14" ry="5" fill="#c97a00"/><ellipse cx="24" cy="29" rx="14" ry="5" fill="url(#gCoin)"/>
    <ellipse cx="24" cy="24" rx="14" ry="5" fill="#c97a00"/><ellipse cx="24" cy="22" rx="14" ry="5" fill="url(#gCoin)"/>
    <path d="M24 4v11M19 9l5-5 5 5" stroke="#3fd16a" stroke-width="3.2" fill="none" stroke-linecap="round" stroke-linejoin="round"/>${gloss(18, 21, 5, 1.6, 0)}`,
  chat: `<path d="M8 12c0-3 2.5-5 5.5-5h21C37.5 7 40 9 40 12v14c0 3-2.5 5-5.5 5H22l-8 7v-7h-.5C10.5 31 8 29 8 26z" fill="url(#gTeal)"/>
    <circle cx="17" cy="19" r="2.4" fill="#fff"/><circle cx="24" cy="19" r="2.4" fill="#fff"/><circle cx="31" cy="19" r="2.4" fill="#fff"/>${gloss(15, 11, 5, 1.8, -5)}`,
  lock: `<path d="M15 21v-5a9 9 0 0 1 18 0v5" stroke="url(#gSilver)" stroke-width="4.5" fill="none"/>
    <rect x="10" y="20" width="28" height="22" rx="6" fill="url(#gGold)"/><circle cx="24" cy="29.5" r="3.2" fill="#7a4a00"/><path d="M24 31v5" stroke="#7a4a00" stroke-width="3" stroke-linecap="round"/>`,
  plus: `<circle cx="24" cy="24" r="19" fill="url(#gGreen)"/><path d="M24 15v18M15 24h18" stroke="#fff" stroke-width="4.5" stroke-linecap="round"/>`,
  close: `<path d="M14 14l20 20M34 14L14 34" stroke="currentColor" stroke-width="4.5" stroke-linecap="round"/>`,
  user: `<circle cx="24" cy="17" r="9" fill="url(#gTeal)"/><path d="M8 42c1-9 8-14 16-14s15 5 16 14z" fill="url(#gTeal)"/>`,
  send: `<path d="M6 23L42 8 33 42l-9-12z" fill="url(#gTeal)"/><path d="M24 30l18-22" stroke="#0b7f9c" stroke-width="2"/>`,
  sparkle: `<path d="M24 4l4 14 14 4-14 4-4 14-4-14-14-4 14-4z" fill="url(#gGold)"/>`,
  egg: `<path d="M24 5c9 0 15 14 15 23a15 15 0 0 1-30 0C9 19 15 5 24 5z" fill="url(#gPink)"/><path d="M11 27l6-4 5 5 5-5 5 4 5-3" stroke="#fff" stroke-width="2.4" fill="none" opacity=".8"/>${gloss(18, 15, 4, 7, 20)}`,
  google: `<path d="M43 24.5c0-1.4-.1-2.7-.4-4H24v7.6h10.6a9 9 0 0 1-3.9 5.9v4.9h6.3c3.7-3.4 6-8.4 6-14.4z" fill="#4285F4"/><path d="M24 44c5.3 0 9.8-1.8 13-4.8l-6.3-4.9c-1.8 1.2-4 1.9-6.7 1.9-5.1 0-9.5-3.5-11-8.2H6.5v5A20 20 0 0 0 24 44z" fill="#34A853"/><path d="M13 28a12 12 0 0 1 0-7.7v-5H6.5a20 20 0 0 0 0 17.8z" fill="#FBBC05"/><path d="M24 11.9c2.9 0 5.5 1 7.6 3l5.6-5.6A20 20 0 0 0 6.5 15.3l6.5 5C14.5 15.4 18.9 11.9 24 11.9z" fill="#EA4335"/>`,
};

export function injectIconSprite() {
  if (document.getElementById('fm-icons')) return;
  const div = document.createElement('div');
  div.innerHTML = `<svg id="fm-icons" xmlns="http://www.w3.org/2000/svg" style="position:absolute;width:0;height:0;overflow:hidden" aria-hidden="true"><defs>${DEFS}</defs>${
    Object.entries(SYMBOLS).map(([k, v]) => `<symbol id="i-${k}" viewBox="0 0 48 48">${v}</symbol>`).join('')}</svg>`;
  document.body.prepend(div.firstChild);
}

// Sculpted 3D icons (rendered by src/render/IconFactory.js) replace the SVG fallback
// as soon as they are available. Small UI glyphs (close, send, google…) stay SVG.
let factory = null;
export function useIconFactory(f) { factory = f; }
export const icon = (name, cls = '') => {
  const u = factory?.url(name);
  return u ? `<img class="ico ico3d ${cls}" src="${u}" alt="" draggable="false">` : `<svg class="ico ${cls}" aria-hidden="true"><use href="#i-${name}"/></svg>`;
};
/** Fruit thumbnail (3D render of the real model). */
export const fruitImg = (id, mutation = 'normal', cls = '') => {
  const u = factory?.fruit(id, mutation);
  return u ? `<span class="fthumb ${cls}">${auraLayer(mutation)}<img src="${u}" alt="" draggable="false"></span>` : '';
};
