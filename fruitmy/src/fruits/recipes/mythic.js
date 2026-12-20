// FRUIT MY — MYTHIC recipes: highly exclusive. Static halo rings, obsidian + gold,
// glowing runes and ember cores. (The halo is part of the model — it is not animated.)
import * as THREE from 'three';
import { _goldCrown } from './legendary.js';

const V3 = (x, y, z) => new THREE.Vector3(x, y, z);

export function _halo(K, add, { p = [0, 0, 0], r = 1.0, tilt = 0.35, yaw = 0.3, color = '#ff3a55' } = {}) {
  const R = [tilt, yaw, 0.15];
  add('glow', K.xf(K.ring({ radius: r, tube: 0.014, color, radial: 6, tubular: 96 }), { p, r: R }));
  add('gold', K.xf(K.ring({ radius: r + 0.05, tube: 0.012, color: '#ffd15a', radial: 6, tubular: 96 }), { p, r: R }));
  const beads = [];
  for (let i = 0; i < 4; i++) { const a = i * Math.PI / 2 + 0.4; beads.push(K.xf(K.gem({ size: 0.045, color: '#ff2a48', glow: 0.5 }), { p: [Math.cos(a) * (r + 0.025), 0, Math.sin(a) * (r + 0.025)] })); }
  add('gem', K.xf(K.merge(beads), { p, r: R }));
}

export const matoa = (add, K) => {
  const branch = new THREE.CatmullRomCurve3([V3(0, 1.0, 0), V3(0.05, 0.6, 0), V3(0, 0.25, 0.02)]);
  add('gold', K.sweep({ path: (u) => branch.getPointAt(u), radius: (u) => 0.05 - 0.02 * u, radial: 8, seg: 14, color: () => '#ffcf5a' }));
  const fruit = K.blob({ detail: 10, shape: K.fruitShape({ rx: 0.34, ry: 0.37, rz: 0.34, topDimple: 0.03, dimpleW: 0.02 }) });
  const set = [[-0.38, -0.05, 0.1, 0.0], [0.38, -0.12, 0.08, 0.45], [0.0, -0.1, -0.36, 0.75], [0.02, -0.55, 0.12, 1.0]];
  const list = [], stems = [];
  set.forEach(([x, y, z, ripe]) => {
    list.push(K.xf(K.paint(fruit.clone(), (q) => K.grad([[0, '#6aa83a'], [0.4, '#d8402a'], [0.75, '#8a0a2a'], [1, '#2a0a1a']], ripe + q.y * 0.15).lerp(K.col('#ffffff'), K.clamp(q.y / 0.37 + q.x / 0.6) * 0.12)), { p: [x, y, z] }));
    stems.push(K.stem([[0, 0.3, 0], [x * 0.6, y + 0.45, z * 0.6], [x, y + 0.32, z]], { r0: 0.028, r1: 0.022, color: '#ffcf5a', radial: 6, seg: 8, knobEnd: false }));
  });
  add('gloss', K.merge(list));
  add('gold', K.merge(stems));
  add('gem', K.xf(K.gem({ size: 0.1, color: '#ff2440', glow: 0.5 }), { p: [0, 1.08, 0] }));
  _halo(K, add, { p: [0, -0.15, 0], r: 0.95 });
};

export const namNam = (add, K) => {
  const pod = K.sweep({
    seg: 36, radial: 16,
    path: (u) => { const a = -1.1 + u * 2.2; return V3(Math.sin(a) * 0.62, -Math.cos(a) * 0.62 - 0.12, 0); },
    radius: (u) => 0.24 * Math.pow(Math.sin(Math.PI * u), 0.65) + 0.003,
    section: (a, u) => 1 + 0.03 * Math.sin(a * 5 + u * 14),
    color: (u, a) => {
      const rune = K.smoothstep(0.82, 1, Math.abs(Math.sin(u * 22 + Math.sin(a * 3) * 1.2)));
      return K.mixc('#9a2a22', '#4a0c14', 0.5 + 0.5 * Math.cos(a)).lerp(K.col('#ffd06a'), rune);
    },
    glow: (u, a) => K.smoothstep(0.82, 1, Math.abs(Math.sin(u * 22 + Math.sin(a * 3) * 1.2))) * 1.2,
  });
  const list = [];
  for (let i = 0; i < 3; i++) list.push(K.xf(pod, { p: [0, 0, 0], r: [0, 0, (i / 3) * K.TAU + 0.5] }));
  add('gloss', K.xf(K.merge(list), { r: [0.15, 0, 0] }));
  add('gem', K.xf(K.gem({ size: 0.16, color: '#ff2440', glow: 0.6, stretch: 1.4 }), { r: [0.15, 0, 0] }));
  add('gold', K.xf(K.ring({ radius: 0.26, tube: 0.03, color: '#ffd15a' }), { r: [Math.PI / 2 + 0.15, 0, 0] }));
  _halo(K, add, { p: [0, -0.1, 0], r: 1.25, tilt: 0.45, yaw: 0.2 });
};

export const keranji = (add, K) => {
  const twig = new THREE.CatmullRomCurve3([V3(-0.1, 1.05, 0), V3(0.05, 0.6, 0.02), V3(-0.05, 0.1, 0), V3(0.05, -0.45, 0.02)]);
  add('obsidian', K.sweep({ path: (u) => twig.getPointAt(u), radius: (u) => 0.045 - 0.02 * u, radial: 8, seg: 18, color: () => '#1a1418' }));
  const pod = K.blob({ detail: 6, shape: K.fruitShape({ rx: 0.17, ry: 0.22, rz: 0.15 }), color: (d) => K.mixc('#1c1418', '#0a0708', 0.5 - 0.5 * d.y) });
  const r = K.rng(31), pods = [], stems = [];
  for (let i = 0; i < 11; i++) {
    const u = 0.2 + (i / 10) * 0.78, c = twig.getPointAt(u), a = i * 2.4;
    const p = [c.x + Math.cos(a) * 0.26, c.y - 0.1, c.z + Math.sin(a) * 0.26];
    if (i === 4) continue;
    pods.push(K.xf(pod, { p, r: [r(), r() * 6, r()], s: 0.9 + r() * 0.2 }));
    stems.push(K.stem([[c.x, c.y, c.z], [p[0], p[1] + 0.18, p[2]]], { r0: 0.016, r1: 0.012, radial: 5, seg: 4, color: '#2a2024', knobEnd: false }));
  }
  add('velvet', K.merge(pods));
  add('obsidian', K.merge(stems));
  // the cracked pod with an ember core (front)
  const c = twig.getPointAt(0.55);
  const P = [c.x + 0.05, c.y - 0.1, c.z + 0.36];
  const shellA = K.blob({ detail: 6, shape: (d) => { const v = V3(d.x * 0.26, d.y * 0.32, d.z * 0.23); if (v.z > 0.05) v.z = 0.05 + (v.z - 0.05) * 0.1; return v; }, color: () => '#120c0e' });
  add('velvet', K.xf(shellA, { p: [P[0], P[1], P[2] - 0.08], r: [0, 0.2, 0] }));
  add('glow', K.xf(K.ball({ r: 0.17, detail: 3, color: '#ff7a1a', sy: 1.2 }), { p: [P[0], P[1], P[2] + 0.02] }));
  add('glow', K.xf(K.ball({ r: 0.1, detail: 2, color: '#ffe08a', sy: 1.2 }), { p: [P[0], P[1] + 0.02, P[2] + 0.1] }));
  add('gem', K.xf(K.gem({ size: 0.1, color: '#ff2440', glow: 0.5 }), { p: [-0.1, 1.14, 0] }));
  _halo(K, add, { p: [0, 0.25, 0], r: 0.9, tilt: 0.4 });
};

export const buahMentega = (add, K) => {
  const fil = (d) => {
    const { lon } = K.sphereLL(d);
    const a = Math.abs(Math.sin(lon * 4 + Math.sin(d.y * 6) * 0.8));
    const b = Math.abs(Math.sin(d.y * 9 + Math.cos(lon * 4) * 0.6));
    return Math.max(K.smoothstep(0.94, 1, a), K.smoothstep(0.95, 1, b) * K.smoothstep(0.85, 0.5, Math.abs(d.y)));
  };
  add('velvet', K.blob({
    detail: 18,
    shape: K.fruitShape({ ry: 0.84, topDimple: 0.1, botDimple: 0.06, dimpleW: 0.06 }),
    color: (d) => K.mixc('#b0142a', '#6a0a1a', 0.5 - 0.4 * d.y + 0.2 * K.noise3(d.x * 3, d.y * 3, d.z * 3)).lerp(K.col('#ffcf5a'), fil(d)),
    glow: (d) => fil(d) * 0.8,
  }));
  add('gold', K.rosette({ count: 4, tilt: 1.25, y: 0.72, proto: K.leaf({ len: 0.38, width: 0.2, fold: 0.2, curl: -0.4, base: '#ffd45a', edge: '#e8a830', rib: '#fff2b0' }) }));
  _goldCrown(K, add, { p: [0, 0.76, 0], r: 0.13, prongs: 5, h: 0.14, jewel: '#ff2440' });
  _halo(K, add, { p: [0, 0, 0], r: 1.18, tilt: 0.3 });
};
