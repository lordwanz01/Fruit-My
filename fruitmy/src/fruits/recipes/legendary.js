// FRUIT MY — LEGENDARY recipes: premium & prestigious. Polished gold trims, jewels,
// split-open reveals.
import * as THREE from 'three';

const V3 = (x, y, z) => new THREE.Vector3(x, y, z);

// Gold crown: band + pointed prongs + a centre jewel
export function _goldCrown(K, add, { p = [0, 1, 0], r = 0.16, prongs = 6, h = 0.14, jewel = '#ff2a55', tilt = 0.35 } = {}) {
  const parts = [K.xf(K.ring({ radius: r, tube: r * 0.16, color: '#ffd15a', radial: 8, tubular: 36 }), { p })];
  const prong = K.spike({ r: r * 0.28, h, radial: 4, base: '#ffcf4a', tip: '#fff0a8' });
  for (let i = 0; i < prongs; i++) {
    const a = (i / prongs) * K.TAU;
    parts.push(K.xf(prong, { p: [p[0] + Math.cos(a) * r, p[1], p[2] + Math.sin(a) * r], r: [tilt, Math.PI / 2 - a, 0] }));
    parts.push(K.xf(K.ball({ r: r * 0.12, color: '#fff2b0', detail: 1 }), { p: [p[0] + Math.cos(a) * (r + Math.sin(tilt) * h), p[1] + Math.cos(tilt) * h, p[2] + Math.sin(a) * (r + Math.sin(tilt) * h)] }));
  }
  add('gold', K.merge(parts));
  if (jewel) add('gem', K.xf(K.gem({ size: r * 0.42, color: jewel, glow: 0.35 }), { p: [p[0], p[1] + h * 0.55, p[2]] }));
}

export const durian = (add, K) => {
  const shape = K.fruitShape({ rx: 0.9, ry: 1.02, rz: 0.88, lobes: 5, lobeAmt: 0.06, lump: 0.03, seed: 4 });
  add('satin', K.blob({ detail: 12, shape, color: (d) => K.grad([[0, '#6f8a2a'], [0.5, '#8aa83a'], [1, '#a0a838']], (d.y + 1) / 2).lerp(K.col('#c8b84a'), Math.max(0, K.noise3(d.x * 4, d.y * 4, d.z * 4)) * 0.4) }));
  const thorn = K.spike({ r: 0.085, h: 0.2, radial: 4, base: '#7f9a30', tip: '#ffd84a' });
  add('satin', K.scatter(shape, K.fibSphere(210, 0.35, 12), thorn, { scale: (i, d) => (d.y > 0.9 ? 0 : 0.85 + (i % 4) * 0.08), sink: 0.03, roll: false }));
  add('gold', K.stem([[0, 0.95, 0], [0.02, 1.25, 0], [0.08, 1.4, 0]], { r0: 0.08, r1: 0.06, color: '#e8b440', tipColor: '#ffd870' }));
  _goldCrown(K, add, { p: [0, 1.0, 0], r: 0.23, prongs: 7, h: 0.22 });
};

export const buahTin = (add, K) => {
  const figShape = K.fruitShape({ rx: 0.62, ry: 0.72, rz: 0.62, extra: (p, d) => {
    if (d.y > 0) { const t = d.y; p.x *= 1 - 0.55 * t * t; p.z *= 1 - 0.55 * t * t; p.y += 0.35 * t * t * t; }
    return p;
  } });
  const figCol = (y) => K.grad([[0, '#4a1a4a'], [0.55, '#6a2a5a'], [0.85, '#7a6a3a'], [1, '#6a8a3a']], y);
  const whole = K.blob({ detail: 12, shape: figShape, color: (d) => figCol((d.y + 1) / 2).lerp(K.col('#9a5a8a'), K.smoothstep(0.92, 1, Math.abs(Math.cos(K.sphereLL(d).lon * 6))) * 0.25) });
  add('satin', K.xf(whole, { p: [-0.45, 0.05, -0.35], r: [0, 0, 0.12] }));
  // half fig with a rose-gold starburst
  const prof = K.profileFrom((t) => {
    const a = Math.PI * t; let r = 0.62 * Math.sin(a), y = -0.62 * Math.cos(a);
    if (y > 0) { r *= 1 - 0.55 * (y / 0.62) ** 2; y += 0.35 * (y / 0.62) ** 3 * 0.72; }
    return [r, y];
  }, 24);
  prof[0][0] = 0; prof[prof.length - 1][0] = 0;
  const { skin, face, yc } = K.halfLathe({
    profile: prof, seg: 24, rings: 14,
    skin: (p) => figCol(K.clamp((p.y + 0.62) / 1.3)),
    face: (p, k, yc0) => {
      if (k > 0.95) return K.col('#5a1a4a');
      if (k > 0.78) return K.mixc('#f8ecd8', '#f0c8b8', (k - 0.78) / 0.17);
      const a = Math.atan2(p.y - yc0, p.x);
      const burst = 0.5 + 0.5 * Math.cos(a * 14);
      return K.mixc('#e0204a', '#ff7a8a', burst * (k / 0.78)).lerp(K.col('#ffd0c0'), K.smoothstep(0.12, 0, k) * 0.6);
    },
  });
  const T = { p: [0.42, -0.08, 0.2], r: [0, 0.3, 0] };
  add('satin', K.xf(skin, T));
  add('flesh', K.xf(face, T));
  const r = K.rng(3), seeds = [];
  for (let i = 0; i < 40; i++) { const a = r() * K.TAU, d = 0.1 + r() * 0.32; seeds.push(K.xf(K.ball({ r: 0.018, color: '#ffe9a0', detail: 0 }), { p: [Math.cos(a) * d, yc + Math.sin(a) * d * 0.9, 0.01] })); }
  add('gold', K.xf(K.merge(seeds), T));
  add('gold', K.xf(K.leaf({ len: 0.85, width: 0.42, lobes: 2.5, lobeDepth: 0.45, fold: 0.25, curl: 0.3, base: '#ffd45a', edge: '#e8a830', rib: '#fff2b0' }), { p: [-0.4, 0.85, -0.38], r: [1.0, -0.8, 0] }));
  add('gold', K.stem([[-0.4, 0.75, -0.36], [-0.38, 0.95, -0.36]], { r0: 0.04, r1: 0.035, color: '#e8b440' }));
};

export const buahZaitun = (add, K) => {
  const branch = new THREE.CatmullRomCurve3([V3(-0.95, -0.5, 0), V3(-0.45, 0.05, 0.05), V3(0.1, 0.35, 0), V3(0.65, 0.55, -0.05), V3(1.0, 0.85, 0)]);
  add('gold', K.sweep({ path: (u) => branch.getPointAt(u), radius: (u) => 0.055 - 0.035 * u, radial: 8, seg: 32, color: (u) => K.mixc('#e8a830', '#ffd870', u) }));
  const olive = K.blob({ detail: 8, shape: K.fruitShape({ rx: 0.17, ry: 0.24, rz: 0.17 }) });
  const r = K.rng(6), fruits = [], stems = [], leaves = [];
  const oliveSpots = [[0.15, -1, '#5a8a2a'], [0.3, 1, '#2a1a2a'], [0.45, -1, '#6a9a2a'], [0.6, 1, '#3a1a3a'], [0.72, -1, '#7aa83a'], [0.86, 1, '#2a1426']];
  oliveSpots.forEach(([u, side, c]) => {
    const b = branch.getPointAt(u);
    const p = [b.x + side * 0.05, b.y - 0.32, b.z + side * 0.12];
    fruits.push(K.xf(K.paint(olive.clone(), (q) => K.mixc(c, '#ffffff', K.clamp(q.y / 0.24 + q.x / 0.3) * 0.18)), { p, r: [0, 0, side * 0.2] }));
    stems.push(K.stem([[b.x, b.y, b.z], [p[0], p[1] + 0.22, p[2]]], { r0: 0.018, r1: 0.014, radial: 5, seg: 4, color: '#e8b440', knobEnd: false }));
  });
  for (let i = 0; i < 9; i++) {
    const u = 0.08 + i * 0.1, b = branch.getPointAt(u), side = i % 2 ? 1 : -1;
    leaves.push(K.xf(K.leaf({ len: 0.55, width: 0.11, fold: 0.3, curl: 0.2, base: '#7aa88a', edge: '#4a6a5a', rib: '#d8f0e0' }), { p: [b.x, b.y, b.z], r: [1.0 + r() * 0.3, side * 1.3 + r() * 0.4, 0] }));
  }
  add('gloss', K.merge(fruits));
  add('gold', K.merge(stems));
  add('leaf', K.merge(leaves));
  add('gem', K.xf(K.gem({ size: 0.09, color: '#7affb0', glow: 0.3 }), { p: [1.02, 0.95, 0] }));
};

export const delima = (add, K) => {
  const shape = K.fruitShape({ ry: 0.92, lobes: 6, lobeAmt: 0.025 });
  const skinCol = (d) => K.mixc('#d4142e', '#a00a22', 0.5 + 0.5 * K.noise3(d.x * 3, d.y * 3, d.z * 3)).lerp(K.col('#ff6a4a'), K.smoothstep(0.2, 0.9, d.y * 0.5 + d.x * 0.4) * 0.35);
  add('gloss', K.xf(K.blob({ detail: 14, shape, color: skinCol }), { p: [-0.42, 0.12, -0.42], s: 0.75 }));
  _goldCrown(K, add, { p: [-0.42, 0.8, -0.42], r: 0.11, prongs: 6, h: 0.12, jewel: null, tilt: 0.45 });
  // the split half full of ruby arils
  const prof = K.profileFrom((t) => [0.66 * Math.sin(Math.PI * t), -0.62 * Math.cos(Math.PI * t)], 22);
  prof[0][0] = 0; prof[prof.length - 1][0] = 0;
  const { skin, face, yc } = K.halfLathe({
    profile: prof, seg: 26, rings: 10,
    skin: (p) => skinCol(p.clone().normalize()),
    face: (p, k) => (k > 0.93 ? K.col('#b0102a') : K.mixc('#fff0d8', '#f6d8b8', k)),
  });
  const T = { p: [0.38, -0.12, 0.25], r: [0, 0.25, 0] };
  add('gloss', K.xf(skin, T));
  add('flesh', K.xf(face, T));
  const r = K.rng(21), arils = [];
  for (let i = 0; i < 70; i++) {
    const a = r() * K.TAU, d = Math.sqrt(r()) * 0.5;
    const px = Math.cos(a) * d * 1.05, py = yc + Math.sin(a) * d;
    if (Math.abs(px) < 0.04 || Math.abs(py - yc) < 0.03) continue; // membranes
    arils.push(K.xf(K.gem({ size: 0.065, stretch: 1.1, color: r() > 0.3 ? '#ff1a40' : '#ff4a6a', glow: 0.25, detail: 1 }), { p: [px, py, 0.03], r: [r(), r() * 6, r()] }));
  }
  add('gem', K.xf(K.merge(arils), T));
  _goldCrown(K, add, { p: [0.36, 0.5, 0.17], r: 0.1, prongs: 6, h: 0.11, jewel: '#ff2a55', tilt: 0.45 });
};
