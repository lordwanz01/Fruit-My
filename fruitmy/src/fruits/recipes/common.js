// FRUIT MY — COMMON recipes: clean, simple, attractive silhouettes.
// Recipe signature: (add, K) => void|{size}. add(materialKey, geometry).
import * as THREE from 'three';

const V3 = (x, y, z) => new THREE.Vector3(x, y, z);

export function standardLeaf(K, o = {}) {
  return K.leaf({ len: 0.75, width: 0.26, fold: 0.4, curl: 0.35, base: '#3fae3f', edge: '#1f6e2c', rib: '#b6f07a', ...o });
}

export const pisang = (add, K) => {
  const R = 1.15, A = 0.95;
  const bananaGeo = (seed) => K.sweep({
    seg: 40, radial: 18,
    path: (u) => { const a = -A + u * 2 * A; return V3(Math.sin(a) * R, -Math.cos(a) * R + Math.cos(A) * R, 0); },
    radius: (u) => {
      let r = 0.05 + 0.13 * K.smoothstep(0.04, 0.28, u);
      r *= 1 - 0.75 * K.smoothstep(0.72, 1, u);
      if (u > 0.965) r *= Math.sqrt(Math.max(0.001, (1 - u) / 0.035));
      return Math.max(r, 0.004);
    },
    section: (a, u) => 1 + 0.06 * Math.cos(5 * a) * K.smoothstep(0.1, 0.3, u),
    color: (u, a, p) => {
      if (u < 0.1) return K.mixc('#6c8a2e', '#9db83a', u / 0.1);
      if (u > 0.955) return K.col('#3b2a18');
      let c = K.grad([[0, '#a9c83c'], [0.18, '#f3e04a'], [0.5, '#ffd83a'], [0.85, '#ffcf2e'], [1, '#b9902a']], (u - 0.1) / 0.86);
      const spot = K.noise3(p.x * 9 + seed, p.y * 9, p.z * 9 + seed);
      if (spot > 0.62) c.lerp(K.col('#7a5524'), 0.65);
      return c;
    },
  });
  const pivot = V3(-Math.sin(A) * R, 0, 0);
  const list = [];
  [[-0.32, 0.18, -0.25], [0, 0, 0], [0.3, -0.14, 0.22]].forEach(([z, rz, ry], i) => {
    const g = bananaGeo(i * 3.1);
    g.translate(-pivot.x, 0, 0);
    list.push(K.xf(g, { p: [pivot.x, i * 0.02, z], r: [0, ry, rz - 0.15] }));
  });
  add('satin', K.merge(list));
  add('stem', K.stem([[pivot.x + 0.02, 0.02, 0], [pivot.x - 0.08, 0.22, 0], [pivot.x - 0.05, 0.42, 0]], { r0: 0.09, r1: 0.06, color: '#6f8a2d', tipColor: '#4b3a22' }));
};

export const betik = (add, K) => {
  const prof = K.profileFrom((t) => {
    const y = -1 + 2.1 * t;
    const r = (0.72 - 0.3 * t) * Math.pow(Math.sin(Math.PI * Math.min(t, 0.995)), 0.6) + (t > 0.96 ? 0 : 0);
    return [Math.max(r, 0.001), y];
  }, 30);
  prof[0][0] = 0; prof[prof.length - 1][0] = 0;
  const { skin, face, yc } = K.halfLathe({
    profile: prof, seg: 30, rings: 14,
    bump: (phi) => 0.025 * Math.cos(phi * 5),
    skin: (p, [phi, y]) => K.grad([[0, '#ff9e2c'], [0.45, '#ffcf3a'], [0.8, '#a6cf3a'], [1, '#4f9a2c']], (y + 1) / 2.1)
      .lerp(K.col('#ffb13a'), Math.max(0, K.noise3(p.x * 5, p.y * 5, p.z * 5)) * 0.35),
    face: (p, k) => {
      if (k > 0.94) return K.col('#8fbf3a');
      if (k > 0.88) return K.col('#ffd36a');
      if (k < 0.44) return K.mixc('#c8401f', '#e2552a', k / 0.44);
      return K.mixc('#ff7a35', '#ff9a4a', (k - 0.44) / 0.44);
    },
  });
  add('satin', skin);
  add('flesh', face);
  // seeds inside the cavity
  const r = K.rng(11), seeds = [];
  const seed = K.ball({ r: 0.06, color: '#16110f', detail: 1 });
  for (let i = 0; i < 46; i++) {
    const t = Math.sqrt(r()) * 0.36;
    const j = Math.floor(r() * prof.length);
    const side = r() < 0.5 ? 1 : -1;
    const [ox, oy] = prof[j];
    seeds.push(K.xf(seed, { p: [side * ox * t, yc + (oy - yc) * t, 0.015 + r() * 0.03], s: 0.8 + r() * 0.5 }));
  }
  add('gloss', K.merge(seeds));
  add('stem', K.stem([[0, 1.06, -0.05], [0, 1.18, -0.08]], { r0: 0.07, r1: 0.06, color: '#5d8a2c' }));
};

export const tembikai = (add, K) => {
  const body = K.blob({
    detail: 16,
    shape: K.fruitShape({ rx: 1.12, ry: 0.95, rz: 1.0, lump: 0.025, topDimple: 0.05, botDimple: 0.04 }),
    color: (d) => {
      const { lon } = K.sphereLL(d);
      const s = Math.sin(lon * 8 + 1.6 * K.fbm(d.x * 2.5, d.y * 2.5, d.z * 2.5) + d.y * 0.6);
      const stripe = K.smoothstep(0.05, 0.3, s);
      const base = K.mixc('#9ad957', '#6fbf45', 0.5 + 0.5 * K.noise3(d.x * 6, d.y * 6, d.z * 6));
      return base.lerp(K.col('#1d6a2c'), stripe * 0.95);
    },
  });
  add('gloss', body);
  const pts = [[0, 0.86, 0]];
  for (let i = 1; i <= 8; i++) { const a = i * 1.3; pts.push([Math.cos(a) * 0.09 * (i / 8), 0.86 + i * 0.045, Math.sin(a) * 0.09 * (i / 8) + i * 0.01]); }
  add('stem', K.stem(pts, { r0: 0.045, r1: 0.02, color: '#4f7a26', seg: 30 }));
  add('leaf', K.xf(standardLeaf(K, { lobes: 2, lobeDepth: 0.25, width: 0.32 }), { p: [0.05, 0.9, 0], r: [1.15, -0.6, 0], s: 0.9 }));
};

export const nanas = (add, K) => {
  const sites = K.fibSphere(120, 0.3, 21);
  const base = K.fruitShape({ rx: 0.72, ry: 1.0, rz: 0.72, taperTop: 0.12, taperBot: 0.05 });
  const body = K.blob({
    detail: 22,
    shape: (d) => {
      const c = K.cells(d, sites);
      const dome = Math.pow(K.clamp(1 - c.f1 / 0.21), 1.3) * 0.075;
      const p = base(d);
      return p.addScaledVector(d, dome - 0.03);
    },
    color: (d) => {
      const c = K.cells(d, sites);
      const edge = K.smoothstep(0.035, 0.0, c.f2 - c.f1);
      let col = K.grad([[0, '#8c9a2a'], [0.35, '#e6a529'], [0.75, '#f6bf3a'], [1, '#d99a2a']], (d.y + 1) / 2);
      col.lerp(K.col('#ffd76a'), K.smoothstep(0.12, 0.0, c.f1) * 0.5);
      if (c.f1 < 0.025) col.lerp(K.col('#4a3410'), 0.8);
      return col.lerp(K.col('#6b4f16'), edge * 0.85);
    },
  });
  add('satin', body);
  const crown = [];
  const leafA = (len, w) => K.leaf({ len, width: w, fold: 0.7, curl: 0.25, segL: 10, segW: 3, base: '#3fa56a', edge: '#1f6b4a', rib: '#9fe0a0' });
  crown.push(K.rosette({ count: 6, tilt: 0.18, y: 0.9, proto: leafA(0.95, 0.09), jitter: 0.5, seed: 1 }));
  crown.push(K.rosette({ count: 8, tilt: 0.5, y: 0.88, proto: leafA(0.85, 0.1), jitter: 0.5, seed: 2, yaw0: 0.4 }));
  crown.push(K.rosette({ count: 9, tilt: 0.95, y: 0.86, proto: leafA(0.6, 0.1), jitter: 0.5, seed: 3, yaw0: 0.2 }));
  add('leaf', K.merge(crown));
};

export const oren = (add, K) => {
  const body = K.blob({
    detail: 20,
    shape: K.fruitShape({ ry: 0.93, topDimple: 0.06, botDimple: 0.05, dimpleW: 0.05,
      extra: (p, d) => p.addScaledVector(d, -0.012 * Math.max(0, K.noise3(d.x * 26, d.y * 26, d.z * 26))) }),
    color: (d) => K.mixc('#ffa21c', '#ff7c0a', 0.5 - 0.4 * d.y + 0.25 * K.noise3(d.x * 4, d.y * 4, d.z * 4))
      .lerp(K.col('#ffc04a'), Math.max(0, K.noise3(d.x * 30, d.y * 30, d.z * 30)) * 0.25),
  });
  add('gloss', body);
  add('leaf', K.rosette({ count: 5, tilt: 1.35, y: 0.86, proto: K.leaf({ len: 0.12, width: 0.06, fold: 0.1, curl: -0.4, base: '#4d8f2a', edge: '#2f6a1e', rib: '#7fbf4a' }) }));
  add('stem', K.stem([[0, 0.84, 0], [0.02, 0.98, 0], [0.06, 1.06, 0]], { r0: 0.035, r1: 0.025, color: '#5b7a2a' }));
  add('leaf', K.xf(standardLeaf(K), { p: [0.05, 1.0, 0], r: [1.0, 0.5, 0] }));
};

export const epal = (add, K) => {
  const body = K.blob({
    detail: 18,
    shape: K.fruitShape({ rx: 1, ry: 0.88, rz: 1, topDimple: 0.32, botDimple: 0.16, dimpleW: 0.07,
      extra: (p, d) => { const w = 1 + 0.12 * d.y + (d.y < -0.2 ? 0.03 * Math.cos(5 * Math.atan2(d.z, d.x)) * -d.y : 0); p.x *= w; p.z *= w; return p; } }),
    color: (d) => {
      const { lon } = K.sphereLL(d);
      let c = K.mixc('#ef2b36', '#b5121f', 0.5 + 0.5 * K.noise3(d.x * 3, d.y * 3, d.z * 3) - d.y * 0.2);
      const streak = 0.5 + 0.5 * Math.sin(lon * 22 + 3 * K.noise3(d.x * 3, d.y * 3, d.z * 3));
      c.lerp(K.col('#ff5a4a'), streak * 0.25);
      c.lerp(K.col('#e8d64a'), K.smoothstep(0.72, 0.98, d.y) * (0.5 + 0.5 * streak));
      return c;
    },
  });
  add('gloss', body);
  add('stem', K.stem([[0, 0.55, 0], [0.03, 0.85, 0], [0.12, 1.08, 0]], { r0: 0.04, r1: 0.03, color: '#6b4626' }));
  add('leaf', K.xf(standardLeaf(K, { len: 0.7 }), { p: [0.05, 0.9, 0], r: [1.05, -0.9, 0] }));
};

export const anggur = (add, K) => {
  const r = K.rng(4);
  const rows = [[0.58, 6, 0.5], [0.34, 8, 0.52], [0.1, 7, 0.46], [-0.14, 6, 0.38], [-0.38, 5, 0.28], [-0.6, 3, 0.16], [-0.78, 1, 0]];
  const grape = K.ball({ r: 0.2, detail: 3, sy: 1.12 });
  const list = [];
  rows.forEach(([y, n, R], ri) => {
    for (let i = 0; i < n; i++) {
      const a = (i / n) * K.TAU + ri * 0.6;
      const g = grape.clone();
      const hue = r();
      K.paint(g, (p) => K.mixc(K.mixc('#5b2386', '#8a3fb8', hue), '#c58ae6', K.clamp(p.y / 0.22 + p.x / 0.5) * 0.25));
      list.push(K.xf(g, { p: [Math.cos(a) * R, y, Math.sin(a) * R], r: [r() * 0.4, r() * 6, r() * 0.4], s: 0.92 + r() * 0.16 }));
    }
  });
  // inner fill so the cluster reads as solid
  list.push(K.xf(K.paint(grape.clone(), () => '#4b1d70'), { p: [0, 0.3, 0], s: 1.9 }));
  add('satin', K.merge(list));
  add('stem', K.stem([[0, 0.55, 0], [0, 0.85, 0], [-0.08, 1.0, 0.02]], { r0: 0.05, r1: 0.04, color: '#6f5a2f' }));
  add('leaf', K.xf(standardLeaf(K, { len: 0.9, width: 0.42, lobes: 2.5, lobeDepth: 0.35, fold: 0.25 }), { p: [0.02, 0.82, 0], r: [1.25, -1.1, 0.2] }));
};

export const mangga = (add, K) => {
  const body = K.blob({
    detail: 16,
    shape: K.fruitShape({ rx: 0.78, ry: 1.12, rz: 0.64, extra: (p, d) => {
      p.x += 0.2 * (d.y * d.y) - 0.04;
      if (p.x < 0) p.x *= 1.1;
      if (d.y < -0.55) p.x += 0.12 * K.smoothstep(-0.55, -1, d.y);
      return p;
    } }),
    color: (d) => {
      const b = 0.5 + 0.5 * (-d.x * 0.75 - d.y * 0.45) + 0.1 * K.noise3(d.x * 3, d.y * 3, d.z * 3);
      const c = K.grad([[0, '#5fb43a'], [0.35, '#b8d23a'], [0.55, '#ffc93a'], [0.8, '#ff8a2a'], [1, '#ff4f2a']], b);
      if (K.noise3(d.x * 24, d.y * 24, d.z * 24) > 0.7) c.lerp(K.col('#fff1a0'), 0.4);
      return c;
    },
  });
  add('gloss', body);
  add('stem', K.stem([[0.14, 1.02, 0], [0.16, 1.18, 0], [0.12, 1.28, 0]], { r0: 0.045, r1: 0.035, color: '#5e7a2c' }));
  add('leaf', K.xf(standardLeaf(K, { len: 0.85, width: 0.2, tipSharp: 1.2 }), { p: [0.15, 1.2, 0], r: [1.2, -0.3, 0] }));
};

export const kelapa = (add, K) => {
  const CUT = 0.7;
  const shape = K.fruitShape({ rx: 1, ry: 1.05, rz: 1, lobes: 3, lobeAmt: 0.07, taperTop: 0.28, extra: (p) => { if (p.y > CUT) p.y = CUT; return p; } });
  const body = K.blob({
    detail: 16, shape,
    color: (d, p) => {
      if (p.y >= CUT - 0.002) {
        const rr = Math.hypot(p.x, p.z);
        if (rr < 0.13) return K.col('#e9e2c6');
        return K.mixc('#fff7df', '#e8dcaa', rr / 0.5);
      }
      const { lon } = K.sphereLL(d);
      return K.grad([[0, '#3f8a2a'], [0.6, '#5cae35'], [1, '#9ad64e']], (d.y + 1) / 2).lerp(K.col('#2f7a26'), 0.25 * (0.5 + 0.5 * Math.cos(lon * 3)));
    },
  });
  add('satin', body);
  add('flesh', K.xf(K.paint(new THREE.CircleGeometry(0.12, 20).rotateX(-Math.PI / 2), () => '#d8e7f0'), { p: [0, CUT + 0.004, 0] }));
  const strawCurve = new THREE.CatmullRomCurve3([V3(0.02, 0.5, 0), V3(0.06, 1.15, 0.02), V3(0.12, 1.42, 0.03), V3(0.38, 1.55, 0.05)]);
  add('gloss', K.sweep({
    path: (u) => strawCurve.getPointAt(u), radius: () => 0.05, radial: 12, seg: 40,
    color: (u) => (Math.floor(u * 14) % 2 ? '#ffffff' : '#ff5c8a'),
  }));
};

export const jambuBatu = (add, K) => {
  const body = K.blob({
    detail: 16,
    shape: K.fruitShape({ rx: 0.9, ry: 0.95, rz: 0.9, taperTop: 0.25, lump: 0.05, lumpFreq: 2.2, seed: 4, topDimple: 0.04,
      extra: (p, d) => p.addScaledVector(d, 0.008 * K.noise3(d.x * 18, d.y * 18, d.z * 18)) }),
    color: (d) => K.grad([[0, '#c9e86a'], [0.5, '#a8dc52'], [1, '#86c43e']], (d.y + 1) / 2)
      .lerp(K.col('#eef7a0'), Math.max(0, K.noise3(d.x * 14, d.y * 14, d.z * 14)) * 0.35)
      .lerp(K.col('#f2a57a'), K.smoothstep(0.3, 0.9, -d.x * 0.6 + d.z * 0.4) * 0.18),
  });
  add('satin', body);
  add('leaf', K.rosette({ count: 5, tilt: Math.PI - 0.55, y: -0.9, proto: K.leaf({ len: 0.12, width: 0.05, fold: 0.2, curl: 0.2, base: '#5a4a2a', edge: '#3a2c18', rib: '#7a6a3a' }) }));
  add('stem', K.stem([[0, 0.8, 0], [0.02, 0.98, 0], [-0.03, 1.08, 0]], { r0: 0.04, r1: 0.03, color: '#6b5a2e' }));
  add('leaf', K.xf(standardLeaf(K, { len: 0.8, width: 0.28 }), { p: [0, 1.0, 0], r: [1.05, 2.2, 0] }));
};
