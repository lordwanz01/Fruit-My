// FRUIT MY · garden decorations and visiting animals (vector art, owner request 2026-12-23).
// Each picture stands on the bottom centre of a 100 x 120 box. When HD art is ready,
// put a file at assets/art/decor/<id>.webp (or visitor<n>.webp) and list its id in HD:
// the game then shows the picture instead of the drawing.
export const HD = new Set([]);

const O = 'stroke="#3b2414" stroke-width="2.6" stroke-linejoin="round" stroke-linecap="round"';
const shadow = (w = 30) => `<ellipse cx="50" cy="114" rx="${w}" ry="5.5" fill="#2a1508" opacity=".32"/>`;
const defs = (id, stops) => `<linearGradient id="${id}" x1="0" y1="0" x2="0" y2="1">${stops.map(([o, c]) => `<stop offset="${o}" stop-color="${c}"/>`).join('')}</linearGradient>`;
const radial = (id, stops) => `<radialGradient id="${id}" cx=".4" cy=".35" r=".75">${stops.map(([o, c]) => `<stop offset="${o}" stop-color="${c}"/>`).join('')}</radialGradient>`;
const svg = (body, defsHtml = '') => `<svg viewBox="0 0 100 120" xmlns="http://www.w3.org/2000/svg"><defs>${defsHtml}</defs>${body}</svg>`;

const ART = {
  // Bamboo oil lamp with a living flame
  pelita: svg(`${shadow(16)}
    <path d="M46 112 L47 46 h6 l1 66z" fill="url(#bb)" ${O}/>
    <path d="M46.6 64h6.8M46.4 84h7.2M46.2 102h7.6" ${O} fill="none"/>
    <path d="M40 46 q10 -8 20 0 l-2 6 h-16z" fill="url(#bw)" ${O}/>
    <path d="M44 38 q6 -4 12 0 v8 h-12z" fill="#7a4a24" ${O}/>
    <g class="flame"><path d="M50 8 C58 20 60 28 50 38 C40 28 42 20 50 8z" fill="url(#fl)" stroke="#c2410c" stroke-width="1.6"/>
    <path d="M50 20 C54 26 54 31 50 35 C46 31 46 26 50 20z" fill="#fff6b0"/></g>
    <circle cx="50" cy="26" r="20" fill="#ffd36a" opacity=".22" class="glow"/>`,
    defs('bb', [[0, '#c9e07a'], [1, '#6f8f2c']]) + defs('bw', [[0, '#d39a55'], [1, '#8a5626']]) + defs('fl', [[0, '#fff3a0'], [.5, '#ffb020'], [1, '#ff5a1f']])),

  // Clay pot with hibiscus
  pasu: svg(`${shadow(24)}
    <path d="M30 78 h40 l-6 34 h-28z" fill="url(#cl)" ${O}/>
    <path d="M27 72 h46 v8 h-46z" fill="#c8693a" ${O}/>
    <path d="M36 92 q14 6 28 0" fill="none" stroke="#8c3d1c" stroke-width="2"/>
    <path d="M50 72 C46 56 40 46 32 40 M50 72 C54 52 62 44 70 40 M50 72 V36" fill="none" stroke="#2f7a2a" stroke-width="3"/>
    <path d="M28 52 q-8 -10 2 -14 q6 8 -2 14z M72 52 q8 -10 -2 -14 q-6 8 2 14z M44 58 q-12 -2 -10 -12 q10 2 10 12z M58 56 q12 -2 10 -12 q-10 2 -10 12z" fill="url(#lf)" stroke="#1f5a1c" stroke-width="1.6"/>
    ${[[32, 36, 11], [70, 36, 11], [50, 26, 13]].map(([x, y, r]) => `<g transform="translate(${x} ${y})">${[0, 72, 144, 216, 288].map(a => `<ellipse rx="${r * .5}" ry="${r * .78}" transform="rotate(${a}) translate(0 ${-r * .55})" fill="url(#hb)" stroke="#9b1030" stroke-width="1.4"/>`).join('')}<circle r="${r * .22}" fill="#ffe07a" stroke="#9b1030" stroke-width="1"/><path d="M0 0 L${r * .2} ${-r * .9}" stroke="#ffd24a" stroke-width="1.6"/></g>`).join('')}`,
    defs('cl', [[0, '#e0874f'], [1, '#9c4a22']]) + defs('lf', [[0, '#6fd35a'], [1, '#2f8a2a']]) + radial('hb', [[0, '#ff7a8a'], [1, '#e0123a']])),

  // Moon kite on a pole
  wau: svg(`${shadow(14)}
    <path d="M49 112 V60" stroke="#6b4423" stroke-width="4"/>
    <g class="sway"><path d="M50 62 C70 60 74 46 70 36 C82 34 92 26 92 18 C80 22 66 22 56 14 C54 8 52 6 50 4 C48 6 46 8 44 14 C34 22 20 22 8 18 C8 26 18 34 30 36 C26 46 30 60 50 62z" fill="url(#wk)" ${O}/>
    <path d="M50 8 V60 M22 24 q28 10 56 0" fill="none" stroke="#7a1d1d" stroke-width="1.8"/>
    <path d="M38 44 q12 10 24 0 q-12 -6 -24 0z" fill="#ffd34d" stroke="#7a1d1d" stroke-width="1.5"/>
    <circle cx="50" cy="30" r="5" fill="#16a6a0" stroke="#7a1d1d" stroke-width="1.4"/>
    <path d="M30 62 q20 10 40 0" fill="none" stroke="#ffd34d" stroke-width="2.4" stroke-dasharray="3 3"/></g>`,
    defs('wk', [[0, '#ff5a4e'], [.55, '#e8283a'], [1, '#a5122a']])),

  // Red lantern on a wooden post
  tanglung: svg(`${shadow(18)}
    <path d="M28 112 V24 h6 V112z" fill="url(#pw)" ${O}/>
    <path d="M30 26 h36" stroke="#6b4423" stroke-width="5" stroke-linecap="round"/>
    <path d="M62 26 v8" stroke="#3b2414" stroke-width="2"/>
    <g class="swing"><path d="M54 36 h16 v4 h-16z M54 78 h16 v4 h-16z" fill="#f3b23a" ${O}/>
    <ellipse cx="62" cy="59" rx="17" ry="20" fill="url(#ln)" ${O}/>
    <path d="M62 40 v38 M52 42 q-6 17 0 34 M72 42 q6 17 0 34" fill="none" stroke="#9c1022" stroke-width="1.6"/>
    <path d="M62 82 v14" stroke="#f3b23a" stroke-width="3"/><circle cx="62" cy="59" r="22" fill="#ff6a3a" opacity=".18" class="glow"/></g>`,
    defs('pw', [[0, '#a0683a'], [1, '#5c3517']]) + radial('ln', [[0, '#ffb07a'], [.6, '#ef2b3a'], [1, '#a1101f']])),

  // Rattan swing between two posts
  buaian: svg(`${shadow(40)}
    <path d="M14 112 L22 14 M86 112 L78 14" stroke="#6b4423" stroke-width="7" stroke-linecap="round"/>
    <path d="M14 112 L22 14 M86 112 L78 14" stroke="#a46d3c" stroke-width="3" stroke-linecap="round"/>
    <path d="M16 14 h68" stroke="#5c3517" stroke-width="7" stroke-linecap="round"/>
    <g class="swing2"><path d="M32 16 V78 M68 16 V78" stroke="#c9a46a" stroke-width="2.2"/>
    <path d="M26 76 h48 q2 10 -6 12 h-36 q-8 -2 -6 -12z" fill="url(#rt)" ${O}/>
    <path d="M30 80 h40 M32 84 h36" stroke="#8a5a2b" stroke-width="1.4"/>
    <path d="M36 16 q2 -8 8 -6 M64 16 q-2 -8 -8 -6" fill="none" stroke="#3aa64a" stroke-width="2.4"/></g>
    <circle cx="22" cy="18" r="4" fill="#ff5470" stroke="#9b1030" stroke-width="1.2"/><circle cx="78" cy="18" r="4" fill="#ffcf3a" stroke="#a06a00" stroke-width="1.2"/>`,
    defs('rt', [[0, '#e6be7a'], [1, '#a8783c']])),

  // Golden durian statue on a stone base
  arca: svg(`${shadow(28)}
    <path d="M26 96 h48 l4 16 h-56z" fill="url(#st)" ${O}/>
    <path d="M30 88 h40 v8 h-40z" fill="#c8c2b4" ${O}/>
    <path d="M50 22 C72 22 78 44 74 62 C70 80 60 88 50 88 C40 88 30 80 26 62 C22 44 28 22 50 22z" fill="url(#gd)" ${O}/>
    ${Array.from({ length: 22 }, (_, i) => { const x = 32 + (i % 6) * 7.2 + ((i / 6 | 0) % 2) * 3.6, y = 32 + (i / 6 | 0) * 13; return `<path d="M${x} ${y + 4} l3 -7 l3 7z" fill="#ffe27a" stroke="#9a6a00" stroke-width="1"/>`; }).join('')}
    <path d="M50 22 q-2 -10 6 -14" fill="none" stroke="#7a5a1a" stroke-width="3.4"/>
    <path d="M38 34 q-6 14 -2 32" fill="none" stroke="#fff8c8" stroke-width="3" opacity=".7"/>
    <g class="twinkle"><path d="M76 20 l2 6 l6 2 l-6 2 l-2 6 l-2 -6 l-6 -2 l6 -2z" fill="#fff6c0"/></g>`,
    defs('st', [[0, '#d9d4c7'], [1, '#8f8778']]) + radial('gd', [[0, '#fff1a6'], [.5, '#f2c232'], [1, '#b07f0c']])),

  // Stone fountain with moving water
  pancut: svg(`${shadow(40)}
    <path d="M12 98 q38 18 76 0 v-10 q-38 14 -76 0z" fill="url(#st2)" ${O}/>
    <ellipse cx="50" cy="88" rx="38" ry="10" fill="#7fe1f0" ${O}/>
    <ellipse cx="50" cy="88" rx="30" ry="6.5" fill="#3cc2db" opacity=".7"/>
    <path d="M44 88 V52 h12 V88" fill="url(#st2)" ${O}/>
    <path d="M30 52 q20 10 40 0 v-6 q-20 8 -40 0z" fill="url(#st2)" ${O}/>
    <ellipse cx="50" cy="46" rx="20" ry="5" fill="#7fe1f0" ${O}/>
    <g class="water"><path d="M50 44 C50 26 46 16 50 10 C54 16 50 26 50 44z" fill="#bff4ff" stroke="#3cc2db" stroke-width="1.4"/>
    <path d="M32 48 q-6 14 -8 34 M68 48 q6 14 8 34" fill="none" stroke="#bff4ff" stroke-width="3" stroke-dasharray="5 4"/></g>
    <circle cx="42" cy="88" r="2" fill="#fff"/><circle cx="62" cy="86" r="1.6" fill="#fff"/>`,
    defs('st2', [[0, '#e3ddd0'], [1, '#9a917f']])),

  // Flower arch
  gerbang: svg(`${shadow(42)}
    <path d="M14 112 V52 C14 18 86 18 86 52 V112" fill="none" stroke="#3b2414" stroke-width="12" stroke-linecap="round"/>
    <path d="M14 112 V52 C14 18 86 18 86 52 V112" fill="none" stroke="url(#ar)" stroke-width="7.5" stroke-linecap="round"/>
    ${[[14, 100], [14, 82], [14, 64], [17, 46], [26, 32], [38, 24], [50, 22], [62, 24], [74, 32], [83, 46], [86, 64], [86, 82], [86, 100]].map(([x, y], i) => `<g transform="translate(${x} ${y})"><path d="M-7 3 q-4 -8 4 -9 M7 3 q4 -8 -4 -9" fill="#3fae44" stroke="#1f5a1c" stroke-width="1.2"/>${[0, 72, 144, 216, 288].map(a => `<ellipse rx="3.2" ry="4.6" transform="rotate(${a}) translate(0 -3.6)" fill="${['#ff5a7a', '#ffd24a', '#ff8ad0', '#ffffff'][i % 4]}" stroke="#8a2040" stroke-width=".9"/>`).join('')}<circle r="1.8" fill="#ffb020"/></g>`).join('')}
    <g class="twinkle"><path d="M50 6 l2 5 l5 2 l-5 2 l-2 5 l-2 -5 l-5 -2 l5 -2z" fill="#fff6c0"/></g>`,
    defs('ar', [[0, '#e9d3a2'], [1, '#b08a4a']])),

  // ---- Limited-time event decorations (sold only during their event, kept forever)
  // New Year: a firework launcher with bursts above it
  bungaapi: svg(`${shadow(20)}
    <rect x="34" y="84" width="32" height="28" rx="4" fill="url(#fw)" ${O}/>
    <path d="M38 92h24 M38 102h24" stroke="#ffd56a" stroke-width="2.4"/>
    <path d="M42 84 L36 60 M50 84 V56 M58 84 L64 60" stroke="#3b2414" stroke-width="3.4" stroke-linecap="round"/>
    ${[[30, 34, '#ffd23f'], [50, 22, '#ff5aa8'], [72, 36, '#5fe0ff']].map(([x, y, c]) => `<g transform="translate(${x} ${y})">${[0, 45, 90, 135, 180, 225, 270, 315].map(r => `<path d="M0 0 L0 -12" transform="rotate(${r})" stroke="${c}" stroke-width="3" stroke-linecap="round"/>`).join('')}<circle r="3.4" fill="#fff"/></g>`).join('')}`,
    defs('fw', [[0, '#e8434b'], [1, '#9e1f2a']])),

  // Chinese New Year: a mandarin orange tree in a red pot
  limau: svg(`${shadow(26)}
    <path d="M30 88 h40 l-5 24 h-30z" fill="url(#lp)" ${O}/><path d="M33 96 h34" stroke="#ffd56a" stroke-width="2.4"/>
    <path d="M50 88 V70" stroke="#5a3418" stroke-width="5" stroke-linecap="round"/>
    <ellipse cx="50" cy="52" rx="34" ry="28" fill="url(#ll)" ${O}/>
    ${[[30, 46], [44, 36], [60, 40], [70, 54], [52, 58], [36, 62], [62, 66]].map(([x, y]) => `<circle cx="${x}" cy="${y}" r="5.6" fill="#ff9a1f" stroke="#a8520a" stroke-width="1.6"/><circle cx="${x - 1.6}" cy="${y - 1.8}" r="1.6" fill="#fff3c0"/>`).join('')}
    <path d="M44 74 h12 v10 h-12z" fill="#e8434b" stroke="#8a1a1a" stroke-width="1.4"/><path d="M50 74 v10" stroke="#ffd56a" stroke-width="1.4"/>`,
    defs('lp', [[0, '#e8434b'], [1, '#a11c28']]) + radial('ll', [[0, '#5fd47a'], [1, '#1e7a3e']])),

  // Hari Raya: woven ketupat hanging from a bamboo stand
  ketupat: svg(`${shadow(26)}
    <path d="M22 112 V30 M78 112 V30 M18 30 H82" stroke="#3b2414" stroke-width="7" stroke-linecap="round"/>
    <path d="M22 112 V30 M78 112 V30 M18 30 H82" stroke="#d9b36a" stroke-width="4" stroke-linecap="round"/>
    ${[[36, 52], [64, 52], [50, 78]].map(([x, y]) => `<path d="M${x} ${y - 18} V${y - 12}" stroke="#3b2414" stroke-width="1.6"/><g transform="translate(${x} ${y})"><path d="M0 -12 L12 0 L0 12 L-12 0z" fill="url(#kt)" ${O}/><path d="M-6 -6 L6 6 M6 -6 L-6 6 M-3 -9 L9 3 M3 -9 L-9 3" stroke="#6f8a1e" stroke-width="1.4"/><path d="M-2 12 q-2 6 -6 8 M2 12 q2 6 6 8" fill="none" stroke="#7aa82a" stroke-width="2"/></g>`).join('')}`,
    defs('kt', [[0, '#e6f28a'], [1, '#a4c23a']])),

  // Merdeka: the Malaysian flag on a pole
  jalur: svg(`${shadow(16)}
    <path d="M30 112 V12" stroke="#3b2414" stroke-width="6" stroke-linecap="round"/><path d="M30 112 V12" stroke="#d8dde2" stroke-width="3.4" stroke-linecap="round"/>
    <circle cx="30" cy="11" r="4" fill="#ffd23f" stroke="#3b2414" stroke-width="2"/>
    <g><path d="M32 16 h52 v44 h-52z" fill="#fff" ${O}/>
    ${[0, 1, 2, 3, 4, 5, 6].map(i => `<rect x="32" y="${16 + i * 6.3}" width="52" height="3.15" fill="#d6202a"/>`).join('')}
    <rect x="32" y="16" width="26" height="25" fill="#10288a"/>
    <circle cx="40.5" cy="28.5" r="8" fill="#ffd23f"/><circle cx="43.3" cy="28.5" r="6.9" fill="#10288a"/>
    <path d="M51.50 21.90 L52.15 25.67 L54.36 22.55 L53.31 26.23 L56.66 24.38 L54.11 27.24 L57.93 27.03 L54.40 28.50 L57.93 29.97 L54.11 29.76 L56.66 32.62 L53.31 30.77 L54.36 34.45 L52.15 31.33 L51.50 35.10 L50.85 31.33 L48.64 34.45 L49.69 30.77 L46.34 32.62 L48.89 29.76 L45.07 29.97 L48.60 28.50 L45.07 27.03 L48.89 27.24 L46.34 24.38 L49.69 26.23 L48.64 22.55 L50.85 25.67z" fill="#ffd23f"/>
    <path d="M32 16 h52 v44 h-52z" fill="none" ${O}/></g>`),
};

// Visiting animals: 0 butterfly, 1 bird, 2 dragonfly
const VISITORS = [
  svg(`<g class="flap"><path d="M50 60 C30 30 6 36 12 58 C16 72 36 70 50 62z" fill="url(#bf)" ${O}/><path d="M50 60 C70 30 94 36 88 58 C84 72 64 70 50 62z" fill="url(#bf)" ${O}/>
    <path d="M50 64 C36 72 26 90 38 94 C46 96 50 80 50 66z M50 64 C64 72 74 90 62 94 C54 96 50 80 50 66z" fill="url(#bf2)" ${O}/>
    <circle cx="26" cy="54" r="5" fill="#fff" opacity=".8"/><circle cx="74" cy="54" r="5" fill="#fff" opacity=".8"/></g>
    <path d="M50 52 V84" stroke="#3b2414" stroke-width="5" stroke-linecap="round"/>
    <path d="M50 52 q-6 -12 -12 -14 M50 52 q6 -12 12 -14" fill="none" stroke="#3b2414" stroke-width="1.8"/>`,
    radial('bf', [[0, '#ffe36b'], [.6, '#ff9a2a'], [1, '#e0541a']]) + radial('bf2', [[0, '#ffd0e8'], [1, '#ff5aa8']])),
  svg(`<ellipse cx="50" cy="112" rx="18" ry="4" fill="#2a1508" opacity=".3"/>
    <path d="M42 98 l-4 12 M56 98 l2 12" stroke="#e08a2a" stroke-width="3" stroke-linecap="round"/>
    <path d="M24 70 C24 50 40 40 56 44 C74 48 80 70 70 86 C62 100 36 102 28 90 C25 84 24 78 24 70z" fill="url(#bd)" ${O}/>
    <path d="M70 76 L94 70 L88 82z" fill="#2b6fd1" ${O}/>
    <g class="flap"><path d="M40 70 C44 58 62 58 66 72 C60 84 46 86 40 70z" fill="url(#bw2)" ${O}/></g>
    <path d="M30 56 L10 52 L26 64z" fill="#ff8a1f" ${O}/>
    <circle cx="36" cy="56" r="5" fill="#fff" ${O}/><circle cx="35" cy="56" r="2.4" fill="#1d1d1d"/>
    <path d="M28 72 q12 10 30 8" fill="none" stroke="#ffd27a" stroke-width="3" opacity=".9"/>`,
    radial('bd', [[0, '#7fd8ff'], [.7, '#1e8fe0'], [1, '#0f5aa8']]) + defs('bw2', [[0, '#3ad1c6'], [1, '#0f7f8f']])),
  svg(`<g class="flap"><ellipse cx="34" cy="50" rx="22" ry="7" transform="rotate(-12 34 50)" fill="#c9f6ff" opacity=".85" stroke="#4aa8c0" stroke-width="1.4"/>
    <ellipse cx="66" cy="50" rx="22" ry="7" transform="rotate(12 66 50)" fill="#c9f6ff" opacity=".85" stroke="#4aa8c0" stroke-width="1.4"/>
    <ellipse cx="36" cy="62" rx="18" ry="6" transform="rotate(10 36 62)" fill="#c9f6ff" opacity=".8" stroke="#4aa8c0" stroke-width="1.4"/>
    <ellipse cx="64" cy="62" rx="18" ry="6" transform="rotate(-10 64 62)" fill="#c9f6ff" opacity=".8" stroke="#4aa8c0" stroke-width="1.4"/></g>
    <path d="M50 52 V100" stroke="#3b2414" stroke-width="7" stroke-linecap="round"/><path d="M50 52 V100" stroke="url(#df)" stroke-width="4" stroke-linecap="round"/>
    <circle cx="50" cy="46" r="7" fill="url(#df)" ${O}/><circle cx="46" cy="44" r="2.2" fill="#fff"/><circle cx="54" cy="44" r="2.2" fill="#fff"/>`,
    defs('df', [[0, '#5cf0a0'], [1, '#0fa36a']])),
];

const url = s => 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(s);
export const decorSrc = id => HD.has(id) ? `./v1/assets/art/decor/${id}.webp` : url(ART[id] || '');
export const decorSvg = id => ART[id] || '';
export const visitorSrc = k => HD.has('visitor' + k) ? `./v1/assets/art/decor/visitor${k}.webp` : url(VISITORS[k % VISITORS.length]);
export const visitorSvg = k => VISITORS[k % VISITORS.length];
