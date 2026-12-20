// FRUIT MY — EPIC recipes: fantasy-inspired. Crystal leaves, prism crowns and static
// luminous veins (painted into the per-vertex glow channel — not animated effects).
import * as THREE from 'three';
import { _hair } from './uncommon.js';

const V3 = (x, y, z) => new THREE.Vector3(x, y, z);

export function _crystalLeaf(K, o = {}) {
  return K.leaf({ len: 0.7, width: 0.22, fold: 0.6, curl: 0.3, segL: 8, segW: 2, base: '#36d2ff', edge: '#6a3cff', rib: '#d8fbff', glowRib: 0.8, ...o });
}

// prism crown: crystal shards + crystal leaves around a stem point
export function _epicCrown(K, add, { p = [0, 1, 0], s = 1, shard = '#c58bff', leaf = {} } = {}) {
  const shards = [];
  [[0, 0, 1.0], [0.4, 2.0, 0.75], [0.45, 4.1, 0.7]].forEach(([tilt, yaw, sc]) => {
    shards.push(K.xf(K.gem({ size: 0.085 * sc, stretch: 2.4, color: shard, glow: 0.6 }), { p: [p[0], p[1] + 0.12 * s * sc, p[2]], r: [tilt, yaw, 0], s }));
  });
  add('gem', K.merge(shards));
  add('crystal', K.merge([
    K.xf(_crystalLeaf(K, leaf), { p, r: [0.85, 0.4, 0], s }),
    K.xf(_crystalLeaf(K, { len: 0.55, ...leaf }), { p, r: [0.95, 2.6, 0], s }),
    K.xf(_crystalLeaf(K, { len: 0.45, ...leaf }), { p, r: [0.9, 4.6, 0], s }),
  ]));
}

export const tarap = (add, K) => {
  const shape = K.fruitShape({ rx: 0.74, ry: 1.12, rz: 0.74, lump: 0.04, seed: 5 });
  add('satin', K.blob({ detail: 12, shape, color: (d) => K.grad([[0, '#9ab83a'], [0.5, '#c4d84a'], [1, '#a8c43a']], (d.y + 1) / 2) }));
  const kb = K.knob({ r: 0.07, h: 0.12, base: '#a8c43a', tip: '#efff8a', tipGlow: 0.7 });
  add('satin', K.scatter(shape, K.fibSphere(240, 0.4, 8), kb, { scale: (i, d) => (d.y > 0.95 ? 0 : 0.9 + (i % 4) * 0.06), sink: 0.03 }));
  add('stem', K.stem([[0, 1.05, 0], [0.02, 1.22, 0]], { r0: 0.07, r1: 0.06, color: '#5a5030' }));
  _epicCrown(K, add, { p: [0, 1.18, 0], s: 1.1 });
};

export const bambangan = (add, K) => {
  const sites = K.fibSphere(70, 0.5, 13);
  const shape = K.fruitShape({ rx: 1.0, ry: 1.05, rz: 0.8, taperBot: 0.3, lump: 0.05, seed: 2, extra: (p, d) => {
    const c = K.cells(d, sites);
    return p.addScaledVector(d, -0.03 * K.smoothstep(0.03, 0, c.f2 - c.f1));
  } });
  add('obsidian', K.blob({
    detail: 22, shape,
    color: (d) => {
      const c = K.cells(d, sites);
      const crack = K.smoothstep(0.03, 0.0, c.f2 - c.f1);
      const base = K.mixc('#8a5a34', '#5e3a22', 0.5 + 0.5 * K.noise3(d.x * 5, d.y * 5, d.z * 5)).lerp(K.col('#c08a54'), K.smoothstep(0.15, 0, c.f1) * 0.4);
      return base.lerp(K.col('#ffb030'), crack);
    },
    glow: (d) => { const c = K.cells(d, sites); return K.smoothstep(0.03, 0.0, c.f2 - c.f1) * 1.2; },
  }));
  add('stem', K.stem([[0, 0.95, 0], [0.03, 1.15, 0]], { r0: 0.07, r1: 0.06, color: '#4a3020' }));
  _epicCrown(K, add, { p: [0, 1.12, 0], s: 1.1, shard: '#ffb84a', leaf: { base: '#ffc24a', edge: '#ff5a1a', rib: '#fff0c0' } });
};

export const dabai = (add, K) => {
  const r = K.rng(17);
  const olive = K.blob({ detail: 8, shape: K.fruitShape({ rx: 0.2, ry: 0.3, rz: 0.2 }),
    color: (d) => K.mixc('#2a1438', '#120a1a', 0.5 - 0.5 * d.y).lerp(K.col('#c070ff'), K.smoothstep(0.12, 0, Math.abs(d.x))),
    glow: (d) => K.smoothstep(0.12, 0, Math.abs(d.x)) * 1.4,
  });
  const twig = new THREE.CatmullRomCurve3([V3(0, 1.0, 0), V3(0.02, 0.55, 0), V3(-0.02, 0.05, 0), V3(0, -0.4, 0)]);
  const list = [], stems = [];
  for (let i = 0; i < 9; i++) {
    const u = 0.25 + (i / 8) * 0.72;
    const c = twig.getPointAt(u);
    const a = i * 2.3;
    const off = [Math.cos(a) * 0.28, -0.12, Math.sin(a) * 0.28];
    list.push(K.xf(olive, { p: [c.x + off[0], c.y + off[1], c.z + off[2]], r: [Math.sin(a) * 0.4, r() * 6, -Math.cos(a) * 0.4], s: 0.9 + r() * 0.2 }));
    stems.push(K.stem([[c.x, c.y + 0.05, c.z], [c.x + off[0] * 0.8, c.y + 0.12, c.z + off[2] * 0.8]], { r0: 0.018, r1: 0.014, radial: 5, seg: 4, color: '#5a3a5a', knobEnd: false }));
  }
  add('obsidian', K.merge(list));
  stems.push(K.sweep({ path: (u) => twig.getPointAt(u), radius: (u) => 0.04 - 0.02 * u, radial: 7, seg: 16, color: () => '#4a2a4a' }));
  add('stem', K.merge(stems));
  _epicCrown(K, add, { p: [0, 0.98, 0], s: 1.2 });
};

export const tampoi = (add, K) => {
  const globe = K.blob({
    detail: 12, shape: K.fruitShape({ rx: 0.42, ry: 0.4, rz: 0.42, topDimple: 0.04, dimpleW: 0.03, extra: (p, d) => {
      const { lon } = K.sphereLL(d);
      return p.multiplyScalar(1 - 0.03 * K.smoothstep(0.93, 1, Math.abs(Math.cos(3 * lon))));
    } }),
    color: (d) => {
      const { lon } = K.sphereLL(d);
      const seam = K.smoothstep(0.93, 1, Math.abs(Math.cos(3 * lon))) * (1 - Math.abs(d.y) * 0.6);
      return K.mixc('#e0a83a', '#c8862a', 0.5 - 0.5 * d.y + 0.2 * K.noise3(d.x * 5, d.y * 5, d.z * 5)).lerp(K.col('#fff2b0'), seam);
    },
    glow: (d) => { const { lon } = K.sphereLL(d); return K.smoothstep(0.93, 1, Math.abs(Math.cos(3 * lon))) * (1 - Math.abs(d.y) * 0.6) * 1.3; },
  });
  const pos = [[-0.42, -0.2, 0.1, 0.4], [0.42, -0.25, 0.05, 1.2], [0, -0.12, -0.38, 2.1]];
  const list = [], stems = [];
  pos.forEach(([x, y, z, ry]) => {
    list.push(K.xf(globe, { p: [x, y, z], r: [0, ry, 0] }));
    stems.push(K.stem([[0, 0.65, 0], [x * 0.5, y + 0.6, z * 0.5], [x, y + 0.38, z]], { r0: 0.03, r1: 0.025, color: '#6a4a2a', radial: 6, seg: 10, knobEnd: false }));
  });
  stems.push(K.stem([[0, 0.95, 0], [0, 0.6, 0]], { r0: 0.05, r1: 0.04, color: '#6a4a2a' }));
  add('satin', K.merge(list));
  add('stem', K.merge(stems));
  _epicCrown(K, add, { p: [0, 0.82, 0], s: 1.1, shard: '#ffd86a', leaf: { base: '#ffd040', edge: '#ff8a1a', rib: '#fff6c8' } });
};

export const marang = (add, K) => {
  const shape = K.fruitShape({ rx: 0.8, ry: 1.05, rz: 0.8, lump: 0.04, seed: 9 });
  add('satin', K.blob({ detail: 12, shape, color: (d) => K.grad([[0, '#3f9a3a'], [0.5, '#5cbc42'], [1, '#3f9a3a']], (d.y + 1) / 2) }));
  const hair = _hair(K, { len: 0.26, r: 0.022, bend: 0.1, base: '#3f9a3a', tip: '#6affe0', glowTip: 0.9, radial: 4, seg: 5 });
  add('satin', K.scatter(shape, K.fibSphere(320, 0.6, 21), hair, { scale: (i, d) => (d.y > 0.95 ? 0 : 0.8 + (i % 5) * 0.08), sink: 0.01 }));
  add('stem', K.stem([[0, 1.0, 0], [0.03, 1.2, 0]], { r0: 0.07, r1: 0.06, color: '#4a4a2a' }));
  _epicCrown(K, add, { p: [0, 1.16, 0], s: 1.1, shard: '#6affe0', leaf: { base: '#2affd0', edge: '#1a78c0', rib: '#d0fff4' } });
};

export const cempedak = (add, K) => {
  const sites = K.fibSphere(170, 0.3, 31);
  const base = K.fruitShape({ rx: 0.5, ry: 1.25, rz: 0.5, extra: (p, d) => { const w = 1 + 0.12 * Math.cos(d.y * 3); p.x *= w; p.z *= w; return p; } });
  add('satin', K.blob({
    detail: 22,
    shape: (d) => { const c = K.cells(d, sites); return base(d).addScaledVector(d, Math.pow(K.clamp(1 - c.f1 / 0.2), 1.5) * 0.05); },
    color: (d) => {
      const c = K.cells(d, sites);
      const seam = K.smoothstep(0.028, 0, c.f2 - c.f1);
      return K.mixc('#f0a23a', '#d07a22', 0.5 + 0.5 * K.noise3(d.x * 3, d.y * 3, d.z * 3)).lerp(K.col('#ffd27a'), K.smoothstep(0.12, 0, c.f1) * 0.5).lerp(K.col('#3affe8'), seam);
    },
    glow: (d) => { const c = K.cells(d, sites); return K.smoothstep(0.028, 0, c.f2 - c.f1) * 1.1; },
  }));
  add('stem', K.stem([[0, 1.2, 0], [0.02, 1.4, 0]], { r0: 0.07, r1: 0.06, color: '#5a4a2a' }));
  _epicCrown(K, add, { p: [0, 1.36, 0], s: 1.1, shard: '#3affe8', leaf: { base: '#2ae8ff', edge: '#2a5cff', rib: '#d0fbff' } });
};
