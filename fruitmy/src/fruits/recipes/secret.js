// FRUIT MY — SECRET recipes: iconic, mysterious, instantly recognisable.
// Obsidian + pure-white light motifs to pair with the black / white-LED platform.
import * as THREE from 'three';

const V3 = (x, y, z) => new THREE.Vector3(x, y, z);

function starR(lon) { return 0.52 + 0.48 * Math.pow(Math.abs(Math.cos(2.5 * lon)), 3); }

export const belimbingMerah = (add, K) => {
  const ridge = (d) => Math.pow(Math.abs(Math.cos(2.5 * K.sphereLL(d).lon)), 12);
  add('gloss', K.blob({
    detail: 22,
    shape: (d) => {
      const { lon } = K.sphereLL(d);
      const s = starR(lon);
      const taper = 1 - 0.25 * d.y * d.y;
      return V3(d.x * 0.62 * s * taper, d.y * 1.15, d.z * 0.62 * s * taper);
    },
    color: (d) => K.mixc('#5a0614', '#c4102e', 0.35 + 0.65 * Math.pow(Math.abs(Math.cos(2.5 * K.sphereLL(d).lon)), 2)).lerp(K.col('#ffe8ee'), ridge(d) * 0.85),
    glow: (d) => ridge(d) * 0.9 * (1 - Math.abs(d.y)),
  }));
  // floating star slice
  const shape = new THREE.Shape();
  for (let i = 0; i <= 120; i++) {
    const a = (i / 120) * K.TAU, r = starR(a) * 0.42;
    const x = Math.cos(a) * r, y = Math.sin(a) * r;
    i ? shape.lineTo(x, y) : shape.moveTo(x, y);
  }
  let slice = new THREE.ExtrudeGeometry(shape, { depth: 0.06, bevelEnabled: true, bevelThickness: 0.025, bevelSize: 0.02, bevelSegments: 2, curveSegments: 4 });
  slice.deleteAttribute('uv');
  slice = K.ensureAttrs(slice);
  K.paint(slice, (p) => { const r = Math.hypot(p.x, p.y); const a = Math.atan2(p.y, p.x); const e = r / (starR(a) * 0.42); return e > 0.86 ? K.col('#c4102e') : K.mixc('#ffd0d8', '#ff5a78', e); });
  K.glowPaint(slice, (p) => { const r = Math.hypot(p.x, p.y); const a = Math.atan2(p.y, p.x); return K.smoothstep(0.86, 1.0, r / (starR(a) * 0.42)) * 0.0 + K.smoothstep(0.15, 0, r) * 0.6; });
  add('flesh', K.xf(slice, { p: [0.72, -0.55, 0.45], r: [-0.25, 0.5, 0.3] }));
  add('gem', K.xf(K.gem({ size: 0.06, color: '#ffffff', glow: 0.8 }), { p: [0.72, -0.55, 0.52], r: [-0.25, 0.5, 0.3] }));
  add('obsidian', K.stem([[0, 1.1, 0], [0.03, 1.3, 0], [0.1, 1.4, 0]], { r0: 0.05, r1: 0.04, color: '#0e0e12' }));
  add('glow', K.xf(K.ring({ radius: 0.07, tube: 0.014, color: '#ffffff' }), { p: [0.01, 1.16, 0] }));
  add('gem', K.xf(K.gem({ size: 0.075, color: '#ffffff', glow: 0.6 }), { p: [0.12, 1.5, 0] }));
};

export const durianSukang = (add, K) => {
  const RX = 0.88, RY = 1.0;
  const prof = K.profileFrom((t) => [RX * Math.sin(Math.PI * t) * (1 + 0.04 * Math.sin(Math.PI * t * 3)), -RY * Math.cos(Math.PI * t)], 24);
  prof[0][0] = 0; prof[prof.length - 1][0] = 0;
  const { skin, face, yc } = K.halfLathe({
    profile: prof, seg: 30, rings: 14,
    skin: (p) => K.mixc('#16181a', '#22261e', 0.5 + 0.5 * K.noise3(p.x * 4, p.y * 4, p.z * 4)),
    face: (p, k) => (k > 0.95 ? K.col('#1a1a1c') : k > 0.84 ? K.mixc('#f2ead8', '#d8ccb4', (k - 0.84) / 0.11) : K.mixc('#4a0410', '#7a0a1c', k)),
  });
  add('obsidian', skin);
  add('flesh', face);
  const shape = K.fruitShape({ rx: RX, ry: RY, rz: RX });
  const dirs = K.fibSphere(320, 0.35, 41).filter((d) => d.z < -0.12 && d.y < 0.93);
  const thorn = K.spike({ r: 0.08, h: 0.19, radial: 4, base: '#1a1c1e', tip: '#f4f6ff', tipGlow: 0.25 });
  add('obsidian', K.scatter(shape, dirs, thorn, { scale: (i) => 0.85 + (i % 4) * 0.07, sink: 0.03, roll: false }));
  // glowing crimson flesh pods
  const pod = K.blob({ detail: 6, shape: (d) => V3(d.x * 0.22, d.y * 0.34, d.z * 0.14 + Math.max(0, d.z) * 0.04),
    color: (d) => K.mixc('#ff1f3e', '#b00a26', 0.5 - 0.5 * d.z + 0.15 * K.noise3(d.x * 8, d.y * 8, d.z * 8)).lerp(K.col('#ff8a9a'), K.smoothstep(0.6, 1, d.z * 0.6 + d.y * 0.4) * 0.5),
    glow: (d) => 0.35 + 0.25 * Math.max(0, d.z) });
  const pods = [[-0.3, yc + 0.28, 0], [0.3, yc + 0.22, 0], [-0.26, yc - 0.32, 0], [0.28, yc - 0.36, 0], [0.0, yc - 0.02, 0.02]];
  add('flesh', K.merge(pods.map(([x, y, z], i) => K.xf(pod, { p: [x, y, z + 0.05], r: [0, 0, (i - 2) * 0.25], s: i === 4 ? 0.85 : 1 }))));
  add('obsidian', K.stem([[0, 0.95, -0.12], [0.03, 1.2, -0.14], [0.1, 1.32, -0.14]], { r0: 0.07, r1: 0.055, color: '#0e0e12' }));
  add('glow', K.xf(K.ring({ radius: 0.09, tube: 0.016, color: '#ffffff' }), { p: [0.01, 1.02, -0.12] }));
  add('gem', K.xf(K.gem({ size: 0.09, color: '#ffffff', glow: 0.7 }), { p: [0.12, 1.44, -0.14] }));
};
