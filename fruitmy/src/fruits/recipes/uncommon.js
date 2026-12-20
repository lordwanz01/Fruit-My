// FRUIT MY — UNCOMMON recipes: slightly more distinctive (texture, pairs, clusters).
import * as THREE from 'three';
import { standardLeaf } from './common.js';

const V3 = (x, y, z) => new THREE.Vector3(x, y, z);

// curved hair prototype (rambutan / marang style)
export function _hair(K, { len = 0.32, r = 0.03, bend = 0.12, base = '#d0202a', tip = '#c8e05a', glowTip = 0, radial = 5, seg = 6 } = {}) {
  return K.sweep({
    path: (u) => V3(bend * u * u, u * len, 0), radial, seg,
    radius: (u) => r * (1 - 0.85 * u) + 0.002,
    color: (u) => K.mixc(base, tip, K.smoothstep(0.35, 1, u)),
    glow: glowTip ? (u) => glowTip * K.smoothstep(0.6, 1, u) : undefined,
  });
}

// cluster of small fruits hanging along a stalk
export function _bunch(K, add, { count = 12, proto, colorFn, stalk = '#7a6a3a', length = 1.4, spread = 0.32, seed = 3, mat = 'satin', top = 0.95, twig = true }) {
  const r = K.rng(seed), list = [], stems = [];
  for (let i = 0; i < count; i++) {
    const t = count === 1 ? 0 : i / (count - 1);
    const y = top - 0.25 - t * length;
    const a = i * 2.4;
    const rad = spread * (1 - 0.45 * t) * (0.8 + r() * 0.4);
    const p = [Math.cos(a) * rad, y, Math.sin(a) * rad];
    const g = proto.clone();
    if (colorFn) K.paint(g, (q) => colorFn(q, r(), i));
    list.push(K.xf(g, { p, r: [r() * 0.5, r() * 6, r() * 0.5], s: 0.9 + r() * 0.2 }));
    stems.push(K.stem([[0, y + 0.18, 0], [p[0] * 0.5, y + 0.14, p[2] * 0.5], [p[0], p[1] + 0.12, p[2]]], { r0: 0.018, r1: 0.014, color: stalk, radial: 5, seg: 5, knobEnd: false }));
  }
  if (twig) stems.push(K.stem([[0, top + 0.15, 0], [0, top - 0.25, 0], [0.02, top - 0.25 - length * 0.9, 0]], { r0: 0.04, r1: 0.022, color: stalk, seg: 14 }));
  add(mat, K.merge(list));
  add('stem', K.merge(stems));
}

export const rambutan = (add, K) => {
  const shape = K.fruitShape({ rx: 0.82, ry: 0.92, rz: 0.82 });
  add('satin', K.blob({ detail: 10, shape, color: (d) => K.mixc('#d9202c', '#a10f1f', 0.5 - 0.4 * d.y + 0.3 * K.noise3(d.x * 4, d.y * 4, d.z * 4)) }));
  const hair = _hair(K, { len: 0.34, r: 0.034, bend: 0.16 });
  add('satin', K.scatter(shape, K.fibSphere(190, 0.6, 9), hair, { scale: (i, d) => (d.y > 0.93 ? 0 : 0.85 + ((i * 37) % 10) / 30), sink: 0.02 }));
  add('stem', K.stem([[0, 0.85, 0], [0.04, 1.08, 0], [0.12, 1.22, 0]], { r0: 0.045, r1: 0.035, color: '#6b8a2a' }));
};

export const langsat = (add, K) => {
  const proto = K.ball({ r: 0.2, detail: 3, sy: 1.15 });
  _bunch(K, add, { count: 13, proto, length: 1.25, spread: 0.3, colorFn: (q, rr) => K.mixc(K.mixc('#e9d493', '#d8bb6c', rr), '#fff2c4', K.clamp(q.y / 0.25) * 0.4), stalk: '#7d6a3c', mat: 'velvet' });
};

export const manggis = (add, K) => {
  add('gloss', K.blob({
    detail: 16,
    shape: K.fruitShape({ ry: 0.86, topDimple: 0.06, botDimple: 0.04, dimpleW: 0.05 }),
    color: (d) => {
      const { lon } = K.sphereLL(d);
      let c = K.mixc('#5a1236', '#3b0a26', 0.5 + 0.5 * K.noise3(d.x * 3, d.y * 3, d.z * 3));
      c.lerp(K.col('#8a2a5a'), K.smoothstep(0.3, 0.9, d.y * 0.4 + d.x * 0.3) * 0.3);
      // stigma rosette on the bottom
      if (d.y < -0.88) { const pet = 0.5 + 0.5 * Math.cos(6 * lon); if (pet > 0.4 && d.y > -0.985) c = K.mixc('#3b2a20', '#6b5038', pet); }
      return c;
    },
  }));
  // chunky calyx: 4 fat rounded sepals
  const sep = K.blob({ detail: 3, shape: (d) => V3(d.x * 0.36, d.y * 0.1, d.z * 0.28).add(V3(0.28, 0, 0)), color: (d) => K.mixc('#5f9a3a', '#2f6a2a', 0.5 - d.y) });
  const sepals = [];
  for (let i = 0; i < 4; i++) { const a = i * Math.PI / 2 + 0.3; sepals.push(K.xf(sep, { p: [0, 0.97, 0], r: [0, -a, -0.25] })); }
  add('satin', K.merge(sepals));
  add('stem', K.stem([[0, 0.76, 0], [0.02, 1.0, 0], [0.07, 1.14, 0]], { r0: 0.07, r1: 0.05, color: '#4d7a2c', tipColor: '#6b5a30' }));
};

export const nangka = (add, K) => {
  const shape = K.fruitShape({ rx: 0.72, ry: 1.2, rz: 0.72, lump: 0.06, lumpFreq: 1.6, seed: 8 });
  add('satin', K.blob({ detail: 12, shape, color: (d) => K.grad([[0, '#9ab83a'], [0.5, '#b9c94a'], [1, '#8aa83a']], (d.y + 1) / 2).lerp(K.col('#e0c85a'), Math.max(0, K.noise3(d.x * 3, d.y * 3, d.z * 3)) * 0.5) }));
  const nub = K.spike({ r: 0.055, h: 0.07, radial: 4, base: '#9ab83a', tip: '#cbd85a' });
  add('satin', K.scatter(shape, K.fibSphere(520, 0.4, 3), nub, { scale: (i, d) => (d.y > 0.97 ? 0 : 1), sink: 0.01 }));
  add('stem', K.stem([[0, 1.1, 0], [0.02, 1.35, 0], [0.12, 1.5, 0]], { r0: 0.09, r1: 0.07, color: '#5e6a2a', tipColor: '#6b5030' }));
};

export const ciku = (add, K) => {
  const skin = (d) => K.mixc('#8c5a32', '#6e4426', 0.5 + 0.5 * K.noise3(d.x * 5, d.y * 5, d.z * 5)).lerp(K.col('#b07a4a'), Math.max(0, K.noise3(d.x * 22, d.y * 22, d.z * 22)) * 0.4);
  const whole = K.blob({ detail: 12, shape: K.fruitShape({ rx: 0.62, ry: 0.78, rz: 0.62, taperBot: 0.15 }), color: skin });
  add('velvet', K.xf(whole, { p: [-0.42, 0, -0.25] }));
  const prof = K.profileFrom((t) => [0.62 * Math.pow(Math.sin(Math.PI * t), 0.75) * (1 - 0.15 * (1 - t)), -0.78 + 1.56 * t], 22);
  prof[0][0] = 0; prof[prof.length - 1][0] = 0;
  const { skin: hs, face, yc } = K.halfLathe({
    profile: prof, seg: 24, rings: 10,
    skin: (p) => skin(p.clone().normalize()),
    face: (p, k) => (k > 0.95 ? K.col('#7a4a28') : K.mixc('#d9934a', '#c8763a', k).lerp(K.col('#f0b070'), K.smoothstep(0.5, 0, k) * 0.4)),
  });
  const half = K.merge([hs]);
  add('velvet', K.xf(half, { p: [0.45, -0.12, 0.2], r: [0, 0.35, 0.0], s: 0.92 }));
  add('flesh', K.xf(face, { p: [0.45, -0.12, 0.2], r: [0, 0.35, 0.0], s: 0.92 }));
  const seed = K.ball({ r: 0.06, color: '#1a120c', sx: 0.6, sy: 1.6, sz: 0.5 });
  const seeds = [];
  for (let i = 0; i < 5; i++) { const a = i / 5 * K.TAU; seeds.push(K.xf(seed, { p: [Math.cos(a) * 0.16, yc + Math.sin(a) * 0.2, 0.01], r: [0, 0, -a + Math.PI / 2] })); }
  add('gloss', K.xf(K.merge(seeds), { p: [0.45, -0.12, 0.2], r: [0, 0.35, 0], s: 0.92 }));
  add('stem', K.stem([[-0.42, 0.74, -0.25], [-0.4, 0.9, -0.25]], { r0: 0.04, r1: 0.035, color: '#5a3a20' }));
  add('leaf', K.xf(standardLeaf(K, { len: 0.7, width: 0.22, base: '#3c8a3a' }), { p: [-0.4, 0.86, -0.25], r: [1.1, -1.2, 0] }));
};

export const salak = (add, K) => {
  const sites = K.fibSphere(150, 0.2, 5);
  const base = K.fruitShape({ rx: 0.72, ry: 1.0, rz: 0.72, extra: (p, d) => { const t = K.smoothstep(0.2, 1, d.y); p.x *= 1 - 0.6 * t; p.z *= 1 - 0.6 * t; p.y += 0.25 * t * t; return p; } });
  add('gloss', K.blob({
    detail: 22,
    shape: (d) => {
      const c = K.cells(d, sites);
      const s = sites[c.idx];
      const up = d.y - s.y; // scales overlap: raised at the lower edge
      const h = K.clamp(1 - c.f1 / 0.2) * 0.05 + K.clamp(-up * 6) * 0.02;
      return base(d).addScaledVector(d, h);
    },
    color: (d) => {
      const c = K.cells(d, sites);
      const edge = K.smoothstep(0.03, 0, c.f2 - c.f1);
      let col = K.mixc('#8a3a1c', '#5e2412', 0.5 + 0.5 * K.noise3(d.x * 3, d.y * 3, d.z * 3));
      col.lerp(K.col('#c0683a'), K.smoothstep(0.14, 0, c.f1) * 0.45);
      return col.lerp(K.col('#1e0c06'), edge * 0.9);
    },
  }));
  add('stem', K.stem([[0, 1.15, 0], [0.02, 1.3, 0]], { r0: 0.05, r1: 0.04, color: '#3a2414' }));
};

export const laici = (add, K) => {
  const sites = K.fibSphere(90, 0.3, 2);
  const base = K.fruitShape({ rx: 0.78, ry: 0.85, rz: 0.78, extra: (p, d) => { if (d.y < 0) p.y *= 1 + 0.12 * -d.y; return p; } });
  const shell = K.blob({
    detail: 18,
    shape: (d) => { const c = K.cells(d, sites); return base(d).addScaledVector(d, Math.pow(K.clamp(1 - c.f1 / 0.24), 2.2) * 0.07); },
    color: (d) => {
      const c = K.cells(d, sites);
      let col = K.mixc('#f0405a', '#c41b3a', 0.5 - 0.3 * d.y + 0.3 * K.noise3(d.x * 3, d.y * 3, d.z * 3));
      col.lerp(K.col('#ff8a90'), K.smoothstep(0.05, 0, c.f1) * 0.6);
      return col.lerp(K.col('#7a0d22'), K.smoothstep(0.035, 0, c.f2 - c.f1) * 0.7);
    },
  });
  add('satin', K.xf(shell, { p: [-0.35, 0.1, -0.15] }));
  const pearl = K.blob({ detail: 10, shape: K.fruitShape({ rx: 0.6, ry: 0.68, rz: 0.6 }), color: (d) => K.mixc('#fbf6ee', '#e9e2d6', 0.5 - 0.5 * d.y) });
  add('pearl', K.xf(pearl, { p: [0.55, -0.2, 0.3] }));
  add('stem', K.stem([[-0.35, 0.92, -0.15], [-0.3, 1.15, -0.15], [-0.15, 1.28, -0.12]], { r0: 0.04, r1: 0.03, color: '#6a5a2a' }));
  add('leaf', K.xf(standardLeaf(K, { len: 0.65, width: 0.18 }), { p: [-0.28, 1.12, -0.15], r: [1.1, -0.4, 0] }));
};

export const kedondong = (add, K) => {
  const body = K.blob({
    detail: 12, shape: K.fruitShape({ rx: 0.55, ry: 0.72, rz: 0.55, lump: 0.04, seed: 2 }),
    color: (d) => K.mixc('#7cc23a', '#4f9a2a', 0.5 - 0.4 * d.y + 0.3 * K.noise3(d.x * 3, d.y * 3, d.z * 3)).lerp(K.col('#d8ec8a'), K.noise3(d.x * 25, d.y * 25, d.z * 25) > 0.65 ? 0.6 : 0).lerp(K.col('#d6d84a'), K.smoothstep(0.2, 1, -d.y) * 0.35),
  });
  add('gloss', K.xf(body, { p: [-0.38, -0.1, 0], r: [0, 0, 0.18] }));
  add('gloss', K.xf(body, { p: [0.38, -0.2, 0.1], r: [0, 1.5, -0.15], s: 0.92 }));
  add('stem', K.stem([[-0.42, 0.6, 0], [-0.2, 0.9, 0], [0, 1.05, 0], [0.25, 0.85, 0.05], [0.33, 0.5, 0.1]], { r0: 0.035, r1: 0.03, color: '#6a5a30', seg: 20, knobEnd: false }));
  add('leaf', K.xf(standardLeaf(K, { len: 0.6, width: 0.18 }), { p: [0, 1.04, 0], r: [1.0, 0.3, 0] }));
  add('leaf', K.xf(standardLeaf(K, { len: 0.5, width: 0.16 }), { p: [0, 1.04, 0], r: [1.2, 2.6, 0] }));
};

export const mataKucing = (add, K) => {
  const r = K.rng(12);
  const berry = K.ball({ r: 0.24, detail: 3 });
  const pos = [[-0.4, 0.15, 0.1], [0.05, 0.25, -0.2], [-0.15, -0.25, -0.25], [0.35, -0.25, -0.05], [-0.5, -0.38, -0.05], [0.1, -0.6, -0.15]];
  const list = [], stems = [];
  pos.forEach((p) => {
    const g = berry.clone();
    const t = r();
    K.paint(g, (q) => K.mixc(K.mixc('#c49a5a', '#a87a40', t), '#e2c08a', K.clamp(q.y / 0.24) * 0.3).lerp(K.col('#8a6234'), Math.max(0, K.noise3(q.x * 30, q.y * 30, q.z * 30)) * 0.4));
    list.push(K.xf(g, { p, s: 0.9 + r() * 0.2 }));
    stems.push(K.stem([[0, 0.85, -0.05], [p[0] * 0.5, (p[1] + 0.85) / 2 + 0.1, p[2] * 0.5], [p[0], p[1] + 0.2, p[2]]], { r0: 0.022, r1: 0.016, color: '#6a5030', radial: 5, seg: 8, knobEnd: false }));
  });
  add('matte', K.merge(list));
  stems.push(K.stem([[0, 1.15, -0.05], [0, 0.85, -0.05]], { r0: 0.04, r1: 0.03, color: '#6a5030' }));
  add('stem', K.merge(stems));
  // the peeled "cat's eye"
  add('pearl', K.xf(K.ball({ r: 0.27, detail: 4, color: '#f3efe6' }), { p: [0.42, 0.12, 0.3] }));
  add('gloss', K.xf(K.ball({ r: 0.13, detail: 3, color: '#1c120c' }), { p: [0.47, 0.13, 0.5] }));
  add('gloss', K.xf(K.ball({ r: 0.045, detail: 2, color: '#fff7e8' }), { p: [0.52, 0.18, 0.6] }));
};

export const limauBali = (add, K) => {
  add('satin', K.blob({
    detail: 18,
    shape: K.fruitShape({ rx: 1, ry: 0.95, rz: 1, taperTop: 0.32, topDimple: 0.05, extra: (p, d) => p.addScaledVector(d, -0.01 * Math.max(0, K.noise3(d.x * 24, d.y * 24, d.z * 24))) }),
    color: (d) => K.grad([[0, '#d9e66a'], [0.6, '#c8e05a'], [1, '#9cc843']], (d.y + 1) / 2).lerp(K.col('#f0f0a0'), Math.max(0, K.noise3(d.x * 4, d.y * 4, d.z * 4)) * 0.4),
  }));
  add('stem', K.stem([[0, 0.8, 0], [0.02, 0.98, 0], [0.08, 1.06, 0]], { r0: 0.04, r1: 0.03, color: '#5a7a2a' }));
  add('leaf', K.xf(standardLeaf(K, { len: 0.75, width: 0.3, base: '#2f8a3a' }), { p: [0.06, 1.0, 0], r: [1.1, -0.4, 0] }));
  add('leaf', K.xf(standardLeaf(K, { len: 0.6, width: 0.26, base: '#2f8a3a' }), { p: [0.06, 1.0, 0], r: [1.25, 2.4, 0] }));
};

export const dokong = (add, K) => {
  const r = K.rng(5), list = [], stems = [];
  const berry = K.ball({ r: 0.22, detail: 3 });
  const pts = K.fibSphere(16, 0.4, 4);
  pts.forEach((d, i) => {
    const p = [d.x * 0.42, d.y * 0.5 - 0.05, d.z * 0.42];
    const g = berry.clone(); const t = r();
    K.paint(g, (q) => K.mixc(K.mixc('#ffd23a', '#f2b82a', t), '#fff09a', K.clamp(q.y / 0.22) * 0.35));
    list.push(K.xf(g, { p, s: 0.9 + r() * 0.15 }));
  });
  add('satin', K.merge(list));
  add('stem', K.stem([[0, 0.45, 0], [0, 0.85, 0], [0.06, 1.0, 0]], { r0: 0.05, r1: 0.035, color: '#7a6a3a' }));
  add('leaf', K.xf(standardLeaf(K, { len: 0.6, width: 0.2 }), { p: [0, 0.8, 0], r: [1.1, 0.8, 0] }));
};

export const duku = (add, K) => {
  const r = K.rng(8), list = [], stems = [];
  const fruit = K.blob({ detail: 10, shape: K.fruitShape({ rx: 0.42, ry: 0.4, rz: 0.42 }) });
  const pos = [[-0.42, -0.1, 0.05], [0.4, -0.15, 0.1], [0, -0.05, -0.35], [0.02, -0.5, 0.15]];
  pos.forEach((p, i) => {
    const g = fruit.clone(); const t = r();
    K.paint(g, (q) => K.mixc(K.mixc('#d6b26a', '#c09550', t), '#f0d898', K.clamp(q.y / 0.4) * 0.35).lerp(K.col('#9a6a38'), Math.max(0, K.noise3(q.x * 12 + i, q.y * 12, q.z * 12)) * 0.35));
    list.push(K.xf(g, { p, r: [0, r() * 6, 0] }));
    stems.push(K.stem([[0, 0.6, 0], [p[0] * 0.6, p[1] + 0.55, p[2] * 0.6], [p[0], p[1] + 0.38, p[2]]], { r0: 0.03, r1: 0.025, color: '#6a5a34', radial: 6, seg: 8, knobEnd: false }));
  });
  stems.push(K.stem([[0, 1.0, 0], [0, 0.55, 0]], { r0: 0.06, r1: 0.05, color: '#6a5a34' }));
  add('velvet', K.merge(list));
  add('stem', K.merge(stems));
};
