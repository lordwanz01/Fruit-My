// =========================================================
// ⚠️ DATA CONTOH SAHAJA — BUKAN DATA SEBENAR GAME ANDA
// ---------------------------------------------------------
// Fail ini cuma supaya prototype boleh diuji. GANTIKAN dengan
// 48 buah, rarity & mutation probabilities SEBENAR dari game asal
// (salin sahaja dari fail data game asal anda — jangan ubah nilai).
//
// Format:
//   RARITIES  : { id, color, rank }      rank lebih tinggi = lebih jarang
//   MUTATIONS : { id, weight, color }    weight = berat relatif (atau guna chance)
//   FRUITS    : { id, name, rarity, weight, color, color2?, shape?, model? }
//      weight : berat relatif kebarangkalian. Jika game asal guna "1 in N",
//               letak weight: 1/N  (contoh 1 in 1000 → weight: 0.001)
//      shape  : 'round' | 'spiky' (bentuk ganti jika tiada model 3D)
//      model  : laluan fail .glb/.gltf model 3D asal, contoh '../models/durian.glb'
//               Model dipapar dengan skala SERAGAM — bentuk asal dikekalkan.
// =========================================================

export const IS_PLACEHOLDER = true; // tukar ke false selepas guna data sebenar

export const RARITIES = [
  { id: 'Common',    color: '#c3cbe0', rank: 1 },
  { id: 'Uncommon',  color: '#5ee37a', rank: 2 },
  { id: 'Rare',      color: '#3fb6ff', rank: 3 },
  { id: 'Epic',      color: '#b46bff', rank: 4 },
  { id: 'Legendary', color: '#ffb02e', rank: 5 },
  { id: 'Mythical',  color: '#ff4fd8', rank: 6 },
  { id: 'SECRET',    color: '#ff2d55', rank: 7 },
];

export const MUTATIONS = [
  { id: 'Normal', weight: 90,  color: null },       // null = ikut warna rarity
  { id: 'GOLD',   weight: 9,   color: '#ffd34d' },
  { id: 'VOID',   weight: 1,   color: '#a86bff' },
];

export const FRUITS = [
  { id: 'demo-01', name: 'Contoh Buah 01', rarity: 'Common',    weight: 50,    color: '#ff5a5a', shape: 'round' },
  { id: 'demo-02', name: 'Contoh Buah 02', rarity: 'Uncommon',  weight: 25,    color: '#ffb347', shape: 'round' },
  { id: 'demo-03', name: 'Contoh Buah 03', rarity: 'Rare',      weight: 12,    color: '#4fd1ff', shape: 'round' },
  { id: 'demo-04', name: 'Contoh Buah 04', rarity: 'Epic',      weight: 6,     color: '#9b5cff', shape: 'round' },
  { id: 'demo-05', name: 'Contoh Buah 05', rarity: 'Legendary', weight: 2,     color: '#ffd34d', shape: 'spiky' },
  { id: 'demo-06', name: 'Contoh Buah 06', rarity: 'Mythical',  weight: 0.5,   color: '#ff4fd8', color2: '#5b2bff', shape: 'round' },
  { id: 'demo-07', name: 'Contoh Buah 07', rarity: 'SECRET',    weight: 0.05,  color: '#3a0a5a', color2: '#ff2d55', shape: 'spiky' },
];
