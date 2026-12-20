// FRUIT MY V1 — sculpted 3D UI icons.
//
// Every HUD icon is a small real 3D model (rounded, glossy, rim-lit, same materials as the
// garden) rendered ONCE into a PNG by a tiny offscreen renderer, then used as an <img>.
// This gives "sculpted" game icons with zero per-frame cost and no image assets to ship.
// Fruit thumbnails (any fruit + mutation) and the player portrait use the same pipeline.
//
//   const icons = new IconFactory();  icons.build();        // all HUD icons
//   icons.url('coin')                                      // -> data:image/png...
//   icons.fruit('durian', 'gold')                          // -> cached thumbnail URL
//   icons.portrait(characterRoot)                          // -> head-and-shoulders URL
import * as THREE from 'three';
import { RoomEnvironment } from 'three/addons/RoomEnvironment.js';
import { FruitDisplay } from '../../../fruitmy/src/FruitDisplay.js';
import { tickMutationClock } from '../../../fruitmy/src/mutations/shared.js';
import { soft, gloss, metal, glow } from '../scene/mats.js';

const SIZE = 160;

// ------------------------------------------------------------------ geometry helpers
/** Box with rounded edges (spherified corners). */
function roundedBox(w, h, d, r, s = 6) {
  const g = new THREE.BoxGeometry(w, h, d, s, s, s);
  const p = g.attributes.position, v = new THREE.Vector3(), inner = new THREE.Vector3(), n = new THREE.Vector3();
  const hx = w / 2 - r, hy = h / 2 - r, hz = d / 2 - r;
  for (let i = 0; i < p.count; i++) {
    v.fromBufferAttribute(p, i);
    inner.set(THREE.MathUtils.clamp(v.x, -hx, hx), THREE.MathUtils.clamp(v.y, -hy, hy), THREE.MathUtils.clamp(v.z, -hz, hz));
    n.subVectors(v, inner);
    if (n.lengthSq() < 1e-8) continue;
    n.normalize().multiplyScalar(r);
    p.setXYZ(i, inner.x + n.x, inner.y + n.y, inner.z + n.z);
  }
  g.computeVertexNormals();
  return g;
}
const extrude = (shape, depth, bevel = 0.08) => {
  const g = new THREE.ExtrudeGeometry(shape, { depth, bevelEnabled: true, bevelThickness: bevel, bevelSize: bevel, bevelSegments: 4, curveSegments: 24 });
  g.center(); return g;
};
const lathe = (pts, seg = 48) => new THREE.LatheGeometry(pts.map(([a, b]) => new THREE.Vector2(a, b)), seg);
const sph = (r, sx = 1, sy = 1, sz = 1) => new THREE.SphereGeometry(r, 40, 28).scale(sx, sy, sz);
function leafShape(w = 0.5, l = 1) {
  const s = new THREE.Shape();
  s.moveTo(0, -l / 2); s.quadraticCurveTo(w, -l * 0.1, 0, l / 2); s.quadraticCurveTo(-w, -l * 0.1, 0, -l / 2);
  return s;
}
function starShape(points = 4, r1 = 1, r0 = 0.38) {
  const s = new THREE.Shape();
  for (let i = 0; i <= points * 2; i++) {
    const a = (i / (points * 2)) * Math.PI * 2 + Math.PI / 2, r = i % 2 ? r0 : r1;
    const x = Math.cos(a) * r, y = Math.sin(a) * r;
    if (i === 0) s.moveTo(x, y); else s.lineTo(x, y);
  }
  return s;
}
function gearShape(teeth = 10, ro = 1, ri = 0.78, hole = 0.34) {
  const s = new THREE.Shape(), N = teeth * 4;
  for (let i = 0; i <= N; i++) {
    const a = (i / N) * Math.PI * 2, k = i % 4, r = k === 1 || k === 2 ? ro : ri;
    const x = Math.cos(a) * r, y = Math.sin(a) * r;
    if (i === 0) s.moveTo(x, y); else s.lineTo(x, y);
  }
  const h = new THREE.Path(); h.absarc(0, 0, hole, 0, Math.PI * 2, true); s.holes.push(h);
  return s;
}
function arrowShape() {
  const s = new THREE.Shape();
  s.moveTo(-0.22, -0.6); s.lineTo(0.22, -0.6); s.lineTo(0.22, 0.05); s.lineTo(0.5, 0.05); s.lineTo(0, 0.62); s.lineTo(-0.5, 0.05); s.lineTo(-0.22, 0.05); s.closePath();
  return s;
}

// ------------------------------------------------------------------ materials (icon palette)
const MAT = {};
function mats() {
  if (MAT.gold) return MAT;
  Object.assign(MAT, {
    gold: gloss('#ffc93a', { rough: 0.22, metal: 0.5, clearcoat: 0.8, rim: 0.5 }),
    goldDeep: gloss('#f29e1c', { rough: 0.26, metal: 0.5, clearcoat: 0.6, rim: 0.4 }),
    silver: metal('#dfe7ef', { rough: 0.22, rim: 0.3 }),
    steel: metal('#8fa3b5', { rough: 0.3, rim: 0.25 }),
    emerald: gloss('#2fd07f', { rough: 0.22, rim: 0.4 }),
    leaf: gloss('#46d36a', { rough: 0.3, rim: 0.4 }),
    teal: gloss('#22c7c0', { rough: 0.25, rim: 0.4 }),
    cream: soft('#fff4de', { rough: 0.5, rim: 0.35 }),
    pink: gloss('#ff7fa6', { rough: 0.3, rim: 0.35 }),
    amber: gloss('#ff9d2e', { rough: 0.3, rim: 0.35 }),
    violet: gloss('#8b5cff', { rough: 0.28, rim: 0.45 }),
    navy: gloss('#20324a', { rough: 0.3, rim: 0.35 }),
    sky: gloss('#57b8ff', { rough: 0.25, rim: 0.4 }),
    white: gloss('#ffffff', { rough: 0.3, rim: 0.3 }),
    sand: soft('#f2d9a6', { rough: 0.7, rim: 0.3 }),
    grass: soft('#63c46a', { rough: 0.6, rim: 0.35 }),
    rock: soft('#8a7b6c', { rough: 0.7, rim: 0.25 }),
    trunk: soft('#9a6a44', { rough: 0.7, rim: 0.25 }),
    burlap: soft('#d9a86a', { rough: 0.8, rim: 0.3, sheen: 0.5 }),
    lime: gloss('#6be36b', { rough: 0.3, rim: 0.4 }),
    glowGold: glow('#ffe58a', 1.4),
    glowTeal: glow('#7ffff0', 1.3),
  });
  return MAT;
}
const mesh = (g, m, p = [0, 0, 0], r = [0, 0, 0], s = 1) => {
  const o = new THREE.Mesh(g, m); o.position.set(...p); o.rotation.set(...r);
  if (typeof s === 'number') o.scale.setScalar(s); else o.scale.set(...s);
  return o;
};
const group = (...c) => { const g = new THREE.Group(); g.add(...c); return g; };

// ------------------------------------------------------------------ icon models
function coin(M, faceOn = true) {
  const g = group(
    mesh(new THREE.CylinderGeometry(1, 1, 0.26, 56), M.gold, [0, 0, 0], [Math.PI / 2, 0, 0]),
    mesh(new THREE.TorusGeometry(0.9, 0.08, 12, 56), M.goldDeep, [0, 0, 0.13]),
    mesh(extrude(leafShape(0.42, 1.05), 0.06, 0.05), M.goldDeep, [0, 0, 0.16], [0, 0, -0.5]),
  );
  if (faceOn) g.rotation.y = -0.35;
  return g;
}
function sprout(M, s = 1) {
  const g = group(
    mesh(new THREE.CylinderGeometry(0.04, 0.05, 0.35, 10), M.leaf, [0, 0.15, 0]),
    mesh(extrude(leafShape(0.32, 0.62), 0.04, 0.04), M.leaf, [0.2, 0.36, 0], [0.3, 0, -1.0]),
    mesh(extrude(leafShape(0.28, 0.5), 0.04, 0.04), M.lime, [-0.17, 0.32, 0], [-0.3, 0, 1.0]),
  );
  g.scale.setScalar(s);
  return g;
}
function sparkle(M, p, s) { return mesh(extrude(starShape(4, 1, 0.3), 0.12, 0.05), M.glowGold, p, [0, 0, 0], s); }
const seedGeo = () => lathe([[0, -0.75], [0.35, -0.6], [0.55, -0.25], [0.56, 0.1], [0.42, 0.42], [0.2, 0.62], [0, 0.7]]);

const BUILDERS = {
  coin: (M) => coin(M),
  income: (M) => group(coin(M), mesh(extrude(arrowShape(), 0.25, 0.06), M.emerald, [0.55, 0.45, 0.4], [0, -0.2, 0], 0.75)),
  collect: (M) => {
    const g = new THREE.Group();
    for (let i = 0; i < 3; i++) g.add(mesh(new THREE.CylinderGeometry(0.75, 0.75, 0.24, 48), i % 2 ? M.goldDeep : M.gold, [0.05 * (i % 2), -0.55 + i * 0.27, 0]));
    const c = coin(M, false); c.scale.setScalar(0.72); c.position.set(0.25, 0.48, 0.3); c.rotation.set(0, -0.5, -0.25);
    g.add(c); return g;
  },
  seeds: (M) => {
    const sack = lathe([[0, -0.8], [0.55, -0.74], [0.8, -0.4], [0.78, 0.05], [0.5, 0.38], [0.3, 0.5], [0.34, 0.68], [0.3, 0.78], [0, 0.76]]);
    const g = group(
      mesh(sack, M.burlap),
      mesh(new THREE.TorusGeometry(0.32, 0.07, 10, 32), M.gold, [0, 0.5, 0], [Math.PI / 2, 0, 0]),
      mesh(extrude(leafShape(0.3, 0.6), 0.04, 0.03), M.leaf, [0, -0.15, 0.78], [0, 0, 0.3]),
    );
    const sp = sprout(M, 1.0); sp.position.y = 0.66; g.add(sp);
    g.rotation.y = -0.3; return g;
  },
  roll: (M) => {
    const g = group(
      mesh(seedGeo(), M.emerald, [0, -0.1, 0], [0, 0, -0.25]),
      mesh(sph(0.16, 1, 1.4, 0.6), M.white, [-0.18, 0.18, 0.4], [0, 0, -0.4]),
      sparkle(M, [0.75, 0.6, 0.2], 0.3), sparkle(M, [-0.72, -0.35, 0.2], 0.2), sparkle(M, [0.6, -0.65, 0.3], 0.14),
    );
    const sp = sprout(M, 0.85); sp.position.set(0.12, 0.45, 0); sp.rotation.z = -0.25; g.add(sp);
    return g;
  },
  auto: (M) => {
    const g = new THREE.Group();
    for (const k of [0, 1]) {
      const arc = mesh(new THREE.TorusGeometry(0.72, 0.15, 14, 48, Math.PI * 0.78), M.teal, [0, 0, 0], [0, 0, k * Math.PI + 0.35]);
      const a = k * Math.PI + 0.35 + Math.PI * 0.78;
      const head = mesh(new THREE.ConeGeometry(0.3, 0.45, 24), M.teal, [Math.cos(a) * 0.72, Math.sin(a) * 0.72, 0], [0, 0, a]);
      g.add(arc, head);
    }
    g.add(mesh(seedGeo(), M.emerald, [0, 0, 0], [0, 0, -0.3], 0.45));
    g.rotation.x = -0.25; return g;
  },
  pets: (M) => {
    const g = group(mesh(sph(0.55, 1.1, 0.9, 0.5), M.pink, [0, -0.3, 0]));
    [[-0.62, 0.22, 0.3], [-0.22, 0.58, 0.25], [0.22, 0.58, 0.25], [0.62, 0.22, 0.3]].forEach(([x, y, r]) => g.add(mesh(sph(r, 0.9, 1.1, 0.55), M.pink, [x, y, 0])));
    g.rotation.set(-0.35, -0.25, 0); return g;
  },
  egg: (M) => {
    const g = group(mesh(lathe([[0, -0.85], [0.45, -0.75], [0.66, -0.35], [0.62, 0.15], [0.45, 0.6], [0.22, 0.85], [0, 0.9]]), M.cream));
    g.add(mesh(new THREE.TorusGeometry(0.64, 0.06, 10, 48), M.gold, [0, -0.15, 0], [Math.PI / 2, 0, 0]));
    [[0.3, 0.35, 0.48], [-0.25, 0.5, 0.48], [0.1, -0.45, 0.6], [-0.38, -0.5, 0.42]].forEach(([x, y, z]) => g.add(mesh(sph(0.13, 1, 1, 0.4), M.teal, [x, y, z], [0, Math.atan2(x, z), 0])));
    g.rotation.y = -0.2; return g;
  },
  index: (M) => {
    const g = group(
      mesh(roundedBox(1.35, 1.65, 0.32, 0.1), M.amber, [0, 0, 0]),
      mesh(roundedBox(1.2, 1.5, 0.3, 0.06), M.cream, [0.1, 0, 0.04]),
      mesh(roundedBox(1.35, 1.65, 0.1, 0.05), M.amber, [0.02, 0, 0.2]),
      mesh(roundedBox(0.18, 1.68, 0.4, 0.07), M.goldDeep, [-0.66, 0, 0.04]),
      mesh(extrude(leafShape(0.32, 0.7), 0.05, 0.04), M.gold, [0.05, 0.05, 0.28], [0, 0, -0.5]),
      mesh(new THREE.TorusGeometry(0.42, 0.04, 8, 40), M.gold, [0.05, 0.05, 0.27]),
    );
    g.rotation.set(0.1, -0.45, 0.05); return g;
  },
  visit: (M) => {
    const g = group(
      mesh(lathe([[0, -0.95], [0.35, -0.7], [0.75, -0.25], [0.95, -0.02], [0.95, 0.04], [0, 0.06]]), M.rock, [0, -0.1, 0]),
      mesh(new THREE.CylinderGeometry(0.97, 0.97, 0.14, 48), M.grass, [0, -0.02, 0]),
      mesh(new THREE.CylinderGeometry(1.0, 1.02, 0.06, 48), M.sand, [0, -0.08, 0]),
    );
    const trunk = new THREE.Mesh(new THREE.TubeGeometry(new THREE.QuadraticBezierCurve3(new THREE.Vector3(0.1, 0, 0), new THREE.Vector3(0.05, 0.55, 0), new THREE.Vector3(0.32, 1.0, 0)), 16, 0.07, 8), M.trunk);
    g.add(trunk);
    for (let i = 0; i < 5; i++) {
      const a = (i / 5) * Math.PI * 2;
      g.add(mesh(extrude(leafShape(0.18, 0.9), 0.04, 0.03), M.leaf, [0.32 + Math.cos(a) * 0.3, 0.95, Math.sin(a) * 0.3], [Math.PI / 2 - 0.5, 0, -a - Math.PI / 2], 1));
    }
    g.add(mesh(sph(0.1), M.glowTeal, [-0.5, 0.15, 0.4]), mesh(sph(0.08), M.glowTeal, [0.55, 0.12, 0.5]));
    g.rotation.set(0.35, -0.4, 0); return g;
  },
  trophy: (M) => {
    const cup = lathe([[0, -0.15], [0.3, -0.12], [0.62, 0.15], [0.72, 0.55], [0.74, 0.75], [0.68, 0.76], [0.6, 0.58], [0, 0.55]]);
    const g = group(
      mesh(cup, M.gold, [0, 0, 0]),
      mesh(new THREE.CylinderGeometry(0.1, 0.16, 0.45, 20), M.gold, [0, -0.35, 0]),
      mesh(roundedBox(0.9, 0.3, 0.55, 0.08), M.navy, [0, -0.7, 0]),
      mesh(new THREE.TorusGeometry(0.26, 0.07, 10, 28, Math.PI * 1.2), M.goldDeep, [-0.7, 0.42, 0], [0, 0, Math.PI * 0.4]),
      mesh(new THREE.TorusGeometry(0.26, 0.07, 10, 28, Math.PI * 1.2), M.goldDeep, [0.7, 0.42, 0], [0, 0, -Math.PI * 0.6]),
      mesh(extrude(starShape(5, 0.24, 0.11), 0.06, 0.03), M.white, [0, 0.38, 0.62], [-0.2, 0, 0]),
    );
    g.rotation.y = -0.25; return g;
  },
  shop: (M) => {
    const g = group(
      mesh(roundedBox(1.4, 1.35, 0.7, 0.16), M.violet, [0, -0.25, 0]),
      mesh(roundedBox(1.42, 0.24, 0.72, 0.08), M.gold, [0, 0.33, 0]),
      mesh(new THREE.TorusGeometry(0.36, 0.07, 10, 32, Math.PI), M.goldDeep, [0, 0.45, 0]),
      mesh(extrude(starShape(4, 0.32, 0.11), 0.07, 0.03), M.glowGold, [0, -0.25, 0.4]),
    );
    g.rotation.set(0.15, -0.45, 0); return g;
  },
  settings: (M) => {
    const g = group(
      mesh(extrude(gearShape(10), 0.32, 0.07), M.silver),
      mesh(new THREE.CylinderGeometry(0.32, 0.32, 0.36, 32), M.teal, [0, 0, 0], [Math.PI / 2, 0, 0]),
      mesh(new THREE.CylinderGeometry(0.15, 0.15, 0.4, 24), M.navy, [0, 0, 0], [Math.PI / 2, 0, 0]),
    );
    g.rotation.set(-0.3, -0.35, 0); return g;
  },
  chat: (M) => {
    const g = group(
      mesh(sph(0.95, 1.1, 0.78, 0.45), M.white, [0, 0.1, 0]),
      mesh(new THREE.ConeGeometry(0.22, 0.5, 20), M.white, [-0.45, -0.55, 0], [0, 0, -0.6]),
    );
    for (let i = -1; i <= 1; i++) g.add(mesh(sph(0.13), M.teal, [i * 0.38, 0.1, 0.4]));
    g.rotation.y = -0.25; return g;
  },
  lock: (M) => {
    const g = group(
      mesh(new THREE.TorusGeometry(0.42, 0.12, 14, 40, Math.PI), M.silver, [0, 0.35, 0]),
      mesh(new THREE.CylinderGeometry(0.12, 0.12, 0.3, 16), M.silver, [-0.42, 0.2, 0]),
      mesh(new THREE.CylinderGeometry(0.12, 0.12, 0.3, 16), M.silver, [0.42, 0.2, 0]),
      mesh(roundedBox(1.35, 1.05, 0.6, 0.18), M.gold, [0, -0.35, 0]),
      mesh(new THREE.CylinderGeometry(0.12, 0.12, 0.1, 20), M.navy, [0, -0.25, 0.3], [Math.PI / 2, 0, 0]),
      mesh(roundedBox(0.1, 0.3, 0.1, 0.04), M.navy, [0, -0.45, 0.3]),
    );
    g.rotation.y = -0.3; return g;
  },
  plus: (M) => {
    const g = group(mesh(roundedBox(0.42, 1.5, 0.42, 0.18), M.emerald), mesh(roundedBox(1.5, 0.42, 0.42, 0.18), M.emerald));
    g.rotation.set(-0.25, -0.4, 0); return g;
  },
  sparkle: (M) => {
    const g = group(mesh(extrude(starShape(4, 1, 0.32), 0.25, 0.08), M.gold), sparkle(M, [0.75, 0.7, 0.2], 0.28));
    g.rotation.y = -0.3; return g;
  },
  trophyStar: (M) => mesh(extrude(starShape(5, 1, 0.45), 0.3, 0.1), M.gold, [0, 0, 0], [0, -0.3, 0]),
};
export const ICON_NAMES = Object.keys(BUILDERS);

const BLANK = 'data:image/gif;base64,R0lGODlhAQABAIAAAAAAAP///yH5BAEAAAAALAAAAAABAAEAAAIBRAA7';

// ------------------------------------------------------------------ factory
export class IconFactory {
  constructor() {
    this.cache = new Map();
    this.canvas = document.createElement('canvas');
    this.canvas.width = this.canvas.height = SIZE;
    const r = this.renderer = new THREE.WebGLRenderer({ canvas: this.canvas, alpha: true, antialias: true, preserveDrawingBuffer: true });
    r.setPixelRatio(1); r.setSize(SIZE, SIZE, false);
    r.outputColorSpace = THREE.SRGBColorSpace;
    r.toneMapping = THREE.NeutralToneMapping; r.toneMappingExposure = 1.1;
    r.setClearColor(0, 0);
    const scene = this.scene = new THREE.Scene();
    const pm = new THREE.PMREMGenerator(r);
    scene.environment = pm.fromScene(new RoomEnvironment(), 0.04).texture; pm.dispose();
    // this offscreen context can also be dropped in the background on Android: never cache
    // a blank thumbnail while it is lost, and rebuild its reflection map when it returns
    this.lost = false;
    this.canvas.addEventListener('webglcontextlost', (e) => { e.preventDefault(); this.lost = true; });
    this.canvas.addEventListener('webglcontextrestored', () => {
      const p2 = new THREE.PMREMGenerator(r);
      scene.environment = p2.fromScene(new RoomEnvironment(), 0.04).texture; p2.dispose();
      this.lost = false;
    });
    scene.environmentIntensity = 1.15;
    const key = new THREE.DirectionalLight('#fff4e2', 2.4); key.position.set(-2, 3.5, 4);
    const rim = new THREE.DirectionalLight('#9ff3ff', 1.6); rim.position.set(3, 1.5, -3);
    scene.add(new THREE.HemisphereLight('#ffffff', '#4b5a7a', 0.8), key, rim);
    this.camera = new THREE.PerspectiveCamera(26, 1, 0.1, 100);
    this.slot = new THREE.Group(); scene.add(this.slot);
  }

  /** Frame `obj` (by bounding sphere) and snapshot it. */
  _shot(obj, { pad = 1.06, pitch = 0.12, center = null, radius = null } = {}) {
    this.slot.clear(); this.slot.add(obj);
    obj.updateMatrixWorld(true);
    const sph = new THREE.Box3().setFromObject(obj).getBoundingSphere(new THREE.Sphere());
    const c = center || sph.center, rad = radius || sph.radius;
    const d = (rad * pad) / Math.sin(THREE.MathUtils.degToRad(this.camera.fov / 2));
    this.camera.position.set(c.x, c.y + Math.sin(pitch) * d, c.z + Math.cos(pitch) * d);
    this.camera.lookAt(c);
    this.renderer.clear();
    this.renderer.render(this.scene, this.camera);
    const url = this.canvas.toDataURL('image/png');
    this.slot.remove(obj);
    return url;
  }

  /** Build all HUD icons. */
  build() {
    const M = mats();
    for (const name of ICON_NAMES) this.cache.set(name, this._shot(BUILDERS[name](M), { pad: 1.0 }));
    return this;
  }
  url(name) { return this.cache.get(name) || null; }

  /** Thumbnail of a fruit (optionally with its mutation material). Cached per fruit|mutation. */
  fruit(id, mutation = 'normal') {
    const k = `fruit|${id}|${mutation}`;
    if (!this.cache.has(k)) {
      if (this.lost || this.renderer.getContext().isContextLost()) return BLANK;
      tickMutationClock();
      const d = new FruitDisplay(id, { platform: false, lite: true, mutation });
      d.pivot.rotation.y = -0.5; d.pivot.position.y = 0;
      // mutation particles/auras would blur a tiny thumbnail: keep only the fruit + its mutation material
      if (d.mutationFX) d.mutationFX.visible = false;
      d.pivot.children.forEach((c) => { if (c !== d.fruit) c.visible = false; });
      d.root.updateMatrixWorld(true);
      const box = new THREE.Box3().setFromObject(d.fruit), size = box.getSize(new THREE.Vector3());
      const rad = Math.max(size.x, size.y, size.z) * 0.5 * 1.12;
      this.cache.set(k, this._shot(d.root, { center: box.getCenter(new THREE.Vector3()), radius: rad, pad: 1.0, pitch: 0.18 }));
      d.dispose();
    }
    return this.cache.get(k);
  }

  /** Head-and-shoulders portrait of the character. */
  portrait(root, key = 'portrait') {
    if (this.lost || this.renderer.getContext().isContextLost()) return this.cache.get(key) || null;
    const parent = root.parent, pos = root.position.clone(), rot = root.rotation.y, sc = root.scale.x;
    root.position.set(0, 0, 0); root.rotation.y = 0; root.scale.setScalar(1);
    root.updateMatrixWorld(true);
    const url = this._shot(root, { center: new THREE.Vector3(0, 1.66, 0), radius: 0.98, pad: 1.0, pitch: 0.08 });
    root.position.copy(pos); root.rotation.y = rot; root.scale.setScalar(sc);
    if (parent) parent.add(root);
    this.cache.set(key, url);
    return url;
  }
}

/** Swap every <i data-ic="name"> placeholder inside `root` for its sculpted icon image. */
export function hydrateIcons(factory, root = document) {
  root.querySelectorAll('[data-ic]').forEach((el) => {
    const u = factory?.url(el.dataset.ic);
    if (!u || el.dataset.done === u.length + '') return;
    el.innerHTML = `<img src="${u}" alt="" draggable="false">`;
    el.dataset.done = u.length + '';
  });
}
