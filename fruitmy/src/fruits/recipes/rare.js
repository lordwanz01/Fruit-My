// FRUIT MY — RARE recipes: unique visual details + the chrome "growth collar"
// (FRUIT MY's signature trim that starts appearing from Rare upward).
import * as THREE from 'three';
import { standardLeaf } from './common.js';
import { _hair, _bunch } from './uncommon.js';

const V3 = (x, y, z) => new THREE.Vector3(x, y, z);

export function _collar(K, add, { p = [0, 1, 0], r = 0.08, accent = '#7fd6ff' } = {}) {
  add('chrome', K.merge([
    K.xf(K.ring({ radius: r, tube: r * 0.28, color: '#e6ecf5', radial: 8, tubular: 28 }), { p }),
    K.xf(K.ring({ radius: r * 0.9, tube: r * 0.22, color: '#c9d2e0', radial: 8, tubular: 28 }), { p: [p[0], p[1] + r * 0.45, p[2]] }),
  ]));
  add('gem', K.xf(K.ring({ radius: r * 1.02, tube: r * 0.09, color: accent, radial: 5, tubular: 28 }), { p: [p[0], p[1] + r * 0.22, p[2]] }));
}

export const pulasan = (add, K) => {
  const shape = K.fruitShape({ rx: 0.85, ry: 0.92, rz: 0.85 });
  add('satin', K.blob({ detail: 10, shape, color: (d) => K.mixc('#8a1430', '#5a0a20', 0.5 - 0.4 * d.y + 0.3 * K.noise3(d.x * 4, d.y * 4, d.z * 4)) }));
  const kb = K.knob({ r: 0.07, h: 0.13, base: '#7a1028', tip: '#d0405a' });
  add('satin', K.scatter(shape, K.fibSphere(150, 0.5, 6), kb, { scale: (i, d) => (d.y > 0.94 ? 0 : 0.9 + (i % 5) * 0.06), sink: 0.03 }));
  add('stem', K.stem([[0, 0.88, 0], [0.03, 1.12, 0], [0.1, 1.25, 0]], { r0: 0.045, r1: 0.035, color: '#5e6a2a' }));
  _collar(K, add, { p: [0, 0.95, 0], r: 0.065 });
};

export const kuini = (add, K) => {
  add('gloss', K.blob({
    detail: 16,
    shape: K.fruitShape({ rx: 0.82, ry: 0.98, rz: 0.72, extra: (p, d) => { p.x += 0.1 * d.y * d.y; return p; } }),
    color: (d) => {
      const b = 0.5 + 0.5 * (-d.x * 0.6 - d.y * 0.5);
      const c = K.grad([[0, '#4f7a2a'], [0.5, '#7a9a32'], [0.85, '#c9b23a'], [1, '#e8a23a']], b);
      if (K.noise3(d.x * 30, d.y * 30, d.z * 30) > 0.55) c.lerp(K.col('#f2f0c0'), 0.55);
      return c;
    },
  }));
  add('stem', K.stem([[0.08, 0.92, 0], [0.1, 1.12, 0], [0.06, 1.24, 0]], { r0: 0.045, r1: 0.035, color: '#5a5a2a' }));
  add('leaf', K.xf(standardLeaf(K, { len: 0.8, width: 0.2, base: '#2f7a3a' }), { p: [0.1, 1.15, 0], r: [1.15, -0.5, 0] }));
  add('leaf', K.xf(standardLeaf(K, { len: 0.7, width: 0.18, base: '#2f7a3a' }), { p: [0.1, 1.15, 0], r: [1.3, 2.3, 0] }));
  _collar(K, add, { p: [0.09, 1.0, 0], r: 0.06 });
};

export const bacang = (add, K) => {
  add('satin', K.blob({
    detail: 16,
    shape: K.fruitShape({ rx: 1.0, ry: 0.98, rz: 0.78, taperBot: 0.35, topDimple: 0.08, extra: (p, d) => { if (d.y < -0.6) p.x += 0.15 * K.smoothstep(-0.6, -1, d.y); return p; } }),
    color: (d) => {
      let c = K.mixc('#2f5a26', '#3f7a2e', 0.5 + 0.5 * K.noise3(d.x * 2.5, d.y * 2.5, d.z * 2.5));
      c.lerp(K.col('#8a4a22'), K.smoothstep(0.1, 0.7, K.fbm(d.x * 3 + 4, d.y * 3, d.z * 3)) * 0.7);
      if (K.noise3(d.x * 28, d.y * 28, d.z * 28) > 0.6) c.lerp(K.col('#c9b07a'), 0.5);
      return c;
    },
  }));
  add('stem', K.stem([[0, 0.85, 0], [0.04, 1.08, 0], [0.12, 1.2, 0]], { r0: 0.07, r1: 0.055, color: '#4a3a22' }));
  _collar(K, add, { p: [0.01, 0.95, 0], r: 0.085 });
};

export const binjai = (add, K) => {
  const prof = K.profileFrom((t) => [0.58 * Math.pow(Math.sin(Math.PI * t), 0.7) * (1 + 0.1 * Math.sin(Math.PI * t * 2)), -0.95 + 1.9 * t], 26);
  prof[0][0] = 0; prof[prof.length - 1][0] = 0;
  const skin = (p) => {
    const c = K.mixc('#6a6a2e', '#4a4a22', 0.5 + 0.5 * K.noise3(p.x * 4, p.y * 4, p.z * 4)).lerp(K.col('#8a6a32'), 0.3);
    if (K.noise3(p.x * 28, p.y * 28, p.z * 28) > 0.55) c.lerp(K.col('#e8e0b0'), 0.6);
    return c;
  };
  const { skin: hs, face, yc } = K.halfLathe({
    profile: prof, seg: 28, rings: 12,
    skin: (p) => skin(p),
    face: (p, k) => (k > 0.95 ? K.col('#5a5a28') : k > 0.9 ? K.col('#f0ead0') : K.mixc('#fbf9f2', '#efe9da', k)),
  });
  add('satin', hs);
  add('flesh', face);
  add('satin', K.blob({ detail: 6, shape: (d) => V3(d.x * 0.2, d.y * 0.5 + yc, d.z * 0.06 + 0.02), color: (d) => K.mixc('#f0c860', '#d8a040', 0.5 + 0.5 * d.z).lerp(K.col('#fff0b0'), Math.max(0, K.noise3(d.x * 12, d.y * 30, d.z * 12)) * 0.5) }));
  add('stem', K.stem([[0, 0.95, -0.15], [0.03, 1.15, -0.2]], { r0: 0.04, r1: 0.035, color: '#4a3a22' }));
  _collar(K, add, { p: [0, 0.98, -0.16], r: 0.055 });
};

export const durianBelanda = (add, K) => {
  const shape = K.fruitShape({ rx: 0.78, ry: 1.02, rz: 0.72, lump: 0.08, lumpFreq: 1.8, seed: 3, extra: (p, d) => {
    if (d.y < 0) { const t = -d.y; p.x *= 1 - 0.45 * t * t; p.z *= 1 - 0.45 * t * t; p.x += 0.25 * t * t * t; }
    return p;
  } });
  add('satin', K.blob({ detail: 12, shape, color: (d) => K.grad([[0, '#4f8a2e'], [0.6, '#3a7a2a'], [1, '#2f6a26']], (d.y + 1) / 2).lerp(K.col('#9ac85a'), Math.max(0, K.noise3(d.x * 5, d.y * 5, d.z * 5)) * 0.35) }));
  const sp = _hair(K, { len: 0.16, r: 0.03, bend: 0.08, base: '#2f6a26', tip: '#b8e07a', radial: 5, seg: 4 });
  add('satin', K.scatter(shape, K.fibSphere(170, 0.6, 4), sp, { scale: (i, d) => (d.y > 0.93 ? 0 : 1), sink: 0.01, tilt: -0.3 }));
  add('stem', K.stem([[0, 0.95, 0], [0.03, 1.15, 0], [0.1, 1.24, 0]], { r0: 0.06, r1: 0.045, color: '#4a3a22' }));
  _collar(K, add, { p: [0.01, 1.02, 0], r: 0.07 });
};

export const markisa = (add, K) => {
  const wr = (d) => 0.03 * K.fbm(d.x * 5, d.y * 5, d.z * 5);
  const whole = K.blob({
    detail: 14,
    shape: K.fruitShape({ ry: 0.95, extra: (p, d) => p.addScaledVector(d, wr(d)) }),
    color: (d) => K.mixc('#5a1a5a', '#3a0f3e', 0.5 + 0.5 * K.noise3(d.x * 4, d.y * 4, d.z * 4)).lerp(K.col('#a06ab0'), K.noise3(d.x * 26, d.y * 26, d.z * 26) > 0.6 ? 0.35 : 0),
  });
  add('satin', K.xf(whole, { p: [-0.5, 0.15, -0.35], s: 0.75 }));
  const prof = K.profileFrom((t) => [0.62 * Math.sin(Math.PI * t), -0.6 * Math.cos(Math.PI * t)], 20);
  prof[0][0] = 0; prof[prof.length - 1][0] = 0;
  const { skin, face, yc } = K.halfLathe({
    profile: prof, seg: 24, rings: 10,
    skin: (p) => K.mixc('#5a1a5a', '#3a0f3e', 0.5 + 0.5 * K.noise3(p.x * 6, p.y * 6, p.z * 6)),
    face: (p, k) => (k > 0.94 ? K.col('#4a1446') : k > 0.84 ? K.col('#f6efd8') : K.mixc('#ffc82a', '#ffa21a', k)),
  });
  const T = { p: [0.42, -0.15, 0.25], r: [-0.25, 0.25, 0] };
  add('satin', K.xf(skin, T));
  add('flesh', K.xf(face, T));
  const r = K.rng(5), seeds = [], sacs = [];
  for (let i = 0; i < 26; i++) {
    const a = r() * K.TAU, rad = Math.sqrt(r()) * 0.46;
    const p = [Math.cos(a) * rad, yc + Math.sin(a) * rad, 0.02];
    seeds.push(K.xf(K.ball({ r: 0.04, color: '#1a1208', sy: 1.3 }), { p: [p[0], p[1], 0.05] }));
    sacs.push(K.xf(K.ball({ r: 0.075, color: '#ffb81f' }), { p, s: [1, 1, 0.6] }));
  }
  add('gloss', K.xf(K.merge(seeds), T));
  add('pearl', K.xf(K.merge(sacs), T));
  add('stem', K.stem([[-0.5, 0.85, -0.35], [-0.45, 1.05, -0.35]], { r0: 0.035, r1: 0.03, color: '#5a6a2a' }));
  _collar(K, add, { p: [-0.5, 0.86, -0.35], r: 0.05 });
};

export const cermai = (add, K) => {
  const fruit = K.blob({ detail: 5, shape: K.fruitShape({ rx: 0.26, ry: 0.2, rz: 0.26, lobes: 7, lobeAmt: 0.12, topDimple: 0.04, botDimple: 0.03, dimpleW: 0.02 }) });
  const r = K.rng(9), list = [];
  const twig = new THREE.CatmullRomCurve3([V3(-0.2, 1.1, 0), V3(0, 0.5, 0.05), V3(0.05, -0.2, 0), V3(0.15, -0.8, 0.05)]);
  for (let i = 0; i < 14; i++) {
    const u = 0.12 + (i / 13) * 0.85;
    const c = twig.getPointAt(u);
    const a = i * 2.2;
    const g = fruit.clone(); const t = r();
    K.paint(g, (q) => K.mixc(K.mixc('#d8eea0', '#bfe07a', t), '#f4ffd0', K.clamp(q.y / 0.2) * 0.4));
    list.push(K.xf(g, { p: [c.x + Math.cos(a) * 0.3, c.y, c.z + Math.sin(a) * 0.3], r: [r() * 0.4, r() * 6, r() * 0.4] }));
  }
  add('gloss', K.merge(list));
  add('stem', K.sweep({ path: (u) => twig.getPointAt(u), radius: (u) => 0.05 - 0.02 * u, radial: 8, seg: 20, color: () => '#7a5a3a' }));
  add('leaf', K.xf(standardLeaf(K, { len: 0.6, width: 0.2 }), { p: [-0.18, 1.0, 0], r: [1.2, 0.2, 0] }));
  add('leaf', K.xf(standardLeaf(K, { len: 0.55, width: 0.18 }), { p: [-0.18, 1.0, 0], r: [1.3, 2.8, 0] }));
  _collar(K, add, { p: [-0.19, 1.05, 0], r: 0.07 });
};

export const kundang = (add, K) => {
  const body = K.blob({ detail: 10, shape: K.fruitShape({ rx: 0.34, ry: 0.42, rz: 0.32, extra: (p, d) => { p.x += 0.04 * d.y * d.y; return p; } }) });
  const pos = [[-0.38, -0.25, 0.05, -0.3], [0.35, -0.3, 0.08, 0.3], [0, -0.55, -0.2, 0.0]];
  const list = [], stems = [];
  pos.forEach(([x, y, z, rz], i) => {
    const g = body.clone();
    K.paint(g, (q) => K.grad([[0, '#ff7a1a'], [0.6, '#ffa21f'], [1, '#ffc83a']], q.y / 0.84 + 0.5).lerp(K.col('#ff5a1a'), K.smoothstep(0.1, 0.4, q.x) * 0.3));
    list.push(K.xf(g, { p: [x, y, z], r: [0, i, rz] }));
    stems.push(K.stem([[0, 0.55, 0], [x * 0.5, y + 0.6, z * 0.5], [x, y + 0.4, z]], { r0: 0.03, r1: 0.025, color: '#5a4a2a', radial: 6, seg: 10, knobEnd: false }));
  });
  stems.push(K.stem([[0, 0.95, 0], [0, 0.55, 0]], { r0: 0.05, r1: 0.04, color: '#5a4a2a' }));
  add('gloss', K.merge(list));
  add('stem', K.merge(stems));
  add('leaf', K.xf(standardLeaf(K, { len: 0.75, width: 0.15, base: '#2f7a3a' }), { p: [0, 0.75, 0], r: [1.2, 0.5, 0] }));
  add('leaf', K.xf(standardLeaf(K, { len: 0.7, width: 0.14, base: '#2f7a3a' }), { p: [0, 0.75, 0], r: [1.3, 3.0, 0] }));
  _collar(K, add, { p: [0, 0.8, 0], r: 0.06 });
};

export const rambai = (add, K) => {
  const proto = K.ball({ r: 0.17, detail: 3 });
  _bunch(K, add, { count: 16, proto, length: 1.5, spread: 0.34, seed: 11, top: 1.15, colorFn: (q, rr) => K.mixc(K.mixc('#e0c07a', '#c9a35a', rr), '#fbe6a8', K.clamp(q.y / 0.17) * 0.35), stalk: '#7a5a34', mat: 'velvet' });
  _collar(K, add, { p: [0, 1.05, 0], r: 0.06 });
};

export const sentul = (add, K) => {
  add('velvet', K.blob({
    detail: 16,
    shape: K.fruitShape({ ry: 0.82, topDimple: 0.12, botDimple: 0.05, dimpleW: 0.08, extra: (p, d) => {
      const { lon } = K.sphereLL(d);
      return p.addScaledVector(d, 0.025 * Math.cos(lon * 9) * K.smoothstep(0.4, 0.9, d.y));
    } }),
    color: (d) => K.grad([[0, '#d9a24a'], [0.6, '#e8b85a'], [1, '#c98a3a']], (d.y + 1) / 2).lerp(K.col('#a8723a'), Math.max(0, K.noise3(d.x * 6, d.y * 6, d.z * 6)) * 0.4),
  }));
  add('leaf', K.rosette({ count: 5, tilt: 1.35, y: 0.7, proto: K.leaf({ len: 0.2, width: 0.1, fold: 0.1, curl: -0.3, base: '#7a5a2a', edge: '#4a3418', rib: '#9a7a4a' }) }));
  add('stem', K.stem([[0, 0.7, 0], [0.03, 0.92, 0], [0.1, 1.0, 0]], { r0: 0.045, r1: 0.035, color: '#5a4022' }));
  _collar(K, add, { p: [0.01, 0.76, 0], r: 0.06 });
};
