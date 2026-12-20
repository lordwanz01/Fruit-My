// FRUIT MY — procedural modelling kit.
// Small, composable helpers that every fruit recipe uses. All helpers return indexed
// BufferGeometry with `position`, `normal`, `color` and `glow` attributes so parts
// can be merged per material into very few draw calls.
import * as THREE from 'three';
import { mergeGeometries, mergeVertices } from 'three/addons/BufferGeometryUtils.js';
import { col, mixc, grad, clamp, lerp, smoothstep, noise3, fbm, fibSphere, cells, rng, TAU } from './math.js';

export { col, mixc, grad, clamp, lerp, smoothstep, noise3, fbm, fibSphere, cells, rng, TAU };

const V = () => new THREE.Vector3();
const toC = (c) => (c && c.isColor ? c : col(c));

// ---------------------------------------------------------------- attributes
export function ensureAttrs(g) {
  if (g.attributes.uv) g.deleteAttribute('uv');
  if (g.attributes.uv1) g.deleteAttribute('uv1');
  if (!g.index) {
    if (!g.attributes.normal) g.computeVertexNormals();
    g = mergeVertices(g, 1e-5);
  }
  if (!g.attributes.normal) g.computeVertexNormals();
  const n = g.attributes.position.count;
  if (!g.attributes.color) g.setAttribute('color', new THREE.Float32BufferAttribute(new Float32Array(n * 3).fill(1), 3));
  if (!g.attributes.glow) g.setAttribute('glow', new THREE.Float32BufferAttribute(new Float32Array(n), 1));
  return g;
}

// paint(geo, (pos, normal, i) => Color)
export function paint(g, fn) {
  const p = g.attributes.position, nrm = g.attributes.normal, n = p.count;
  const arr = new Float32Array(n * 3);
  const pv = V(), nv = V();
  for (let i = 0; i < n; i++) {
    pv.fromBufferAttribute(p, i);
    if (nrm) nv.fromBufferAttribute(nrm, i);
    const c = toC(fn(pv, nv, i));
    arr[i * 3] = c.r; arr[i * 3 + 1] = c.g; arr[i * 3 + 2] = c.b;
  }
  g.setAttribute('color', new THREE.Float32BufferAttribute(arr, 3));
  return g;
}
export const solid = (g, c) => { const cc = toC(c); return paint(g, () => cc); };

// glowPaint(geo, (pos, normal, i) => 0..1) — static emissive strength per vertex
export function glowPaint(g, fn) {
  const p = g.attributes.position, nrm = g.attributes.normal, n = p.count;
  const arr = new Float32Array(n);
  const pv = V(), nv = V();
  for (let i = 0; i < n; i++) { pv.fromBufferAttribute(p, i); nv.fromBufferAttribute(nrm, i); arr[i] = fn(pv, nv, i); }
  g.setAttribute('glow', new THREE.Float32BufferAttribute(arr, 1));
  return g;
}

// Vertical gradient by local Y
export function paintY(g, stops, y0, y1) {
  g.computeBoundingBox();
  const a = y0 ?? g.boundingBox.min.y, b = y1 ?? g.boundingBox.max.y;
  return paint(g, (p) => grad(stops, (p.y - a) / (b - a || 1)));
}

// Transform a geometry (clone). opts: p:[x,y,z], r:[x,y,z] (Euler YXZ), s: number|[x,y,z]
const _m = new THREE.Matrix4(), _q = new THREE.Quaternion(), _e = new THREE.Euler();
export function xf(g, { p = [0, 0, 0], r = [0, 0, 0], s = 1, clone = true } = {}) {
  const out = clone ? g.clone() : g;
  _e.set(r[0], r[1], r[2], 'YXZ');
  _q.setFromEuler(_e);
  const sc = Array.isArray(s) ? new THREE.Vector3(...s) : new THREE.Vector3(s, s, s);
  _m.compose(new THREE.Vector3(...p), _q, sc);
  out.applyMatrix4(_m);
  return out;
}
export function xfMatrix(g, m) { const o = g.clone(); o.applyMatrix4(m); return o; }

export function merge(list) {
  const gs = list.filter(Boolean).map(ensureAttrs);
  if (gs.length === 1) return gs[0];
  return mergeGeometries(gs, false);
}

// ---------------------------------------------------------------- bodies
// Deformed sphere. shape(dir:Vector3, i) -> Vector3 position. color(dir, pos, i) -> Color
export function blob({ detail = 8, shape, color, glow }) {
  let g = new THREE.IcosahedronGeometry(1, detail);
  g.deleteAttribute('normal'); g.deleteAttribute('uv');
  g = mergeVertices(g, 1e-6);
  const p = g.attributes.position, n = p.count;
  const dirs = new Array(n);
  const v = V();
  for (let i = 0; i < n; i++) {
    v.fromBufferAttribute(p, i).normalize();
    dirs[i] = v.clone();
    const o = shape ? shape(v.clone(), i) : v;
    p.setXYZ(i, o.x, o.y, o.z);
  }
  g.computeVertexNormals();
  g = ensureAttrs(g);
  if (color) paint(g, (pos, nrm, i) => color(dirs[i], pos, nrm, i));
  if (glow) glowPaint(g, (pos, nrm, i) => glow(dirs[i], pos, nrm, i));
  g.userData.dirs = dirs;
  return g;
}

export const sphereLL = (d) => ({ lat: Math.asin(clamp(d.y, -1, 1)), lon: Math.atan2(d.z, d.x), rho: Math.hypot(d.x, d.z) });

// Common stylised "fruit" body: ellipsoid + optional top/bottom dimples + lobes.
export function fruitShape({ rx = 1, ry = 1, rz = 1, topDimple = 0, botDimple = 0, dimpleW = 0.12,
  lobes = 0, lobeAmt = 0, taperTop = 0, taperBot = 0, bulge = 0, lump = 0, lumpFreq = 2.5, seed = 0, extra } = {}) {
  return (d) => {
    const { lon, rho } = sphereLL(d);
    let s = 1;
    if (lobes) s *= 1 + lobeAmt * Math.cos(lobes * lon);
    if (lump) s *= 1 + lump * noise3(d.x * lumpFreq + seed, d.y * lumpFreq, d.z * lumpFreq);
    const t = d.y > 0 ? 1 - taperTop * d.y * d.y : 1 - taperBot * d.y * d.y;
    let x = d.x * rx * s * t, z = d.z * rz * s * t, y = d.y * ry;
    if (bulge) { x *= 1 + bulge * (1 - d.y * d.y); z *= 1 + bulge * (1 - d.y * d.y); }
    if (topDimple && d.y > 0) y -= topDimple * Math.exp(-(rho * rho) / dimpleW);
    if (botDimple && d.y < 0) y += botDimple * Math.exp(-(rho * rho) / dimpleW);
    const o = new THREE.Vector3(x, y, z);
    return extra ? extra(o, d) : o;
  };
}

// Numerically find the surface point + normal of a shape function at a direction.
export function surfaceAt(shape, dir) {
  const d = dir.clone().normalize();
  const p = shape(d.clone());
  const t1 = new THREE.Vector3(0, 1, 0).cross(d);
  if (t1.lengthSq() < 1e-6) t1.set(1, 0, 0);
  t1.normalize();
  const t2 = d.clone().cross(t1).normalize();
  const e = 0.01;
  const p1 = shape(d.clone().addScaledVector(t1, e).normalize());
  const p2 = shape(d.clone().addScaledVector(t2, e).normalize());
  const n = p1.sub(p).cross(p2.sub(p)).normalize();
  if (n.dot(d) < 0) n.negate();
  return { p, n };
}

// Place copies of a prototype (+Y up, base at origin) on a surface along normals.
// scale(i, dir, n) -> number | [x,y,z]; twist adds random roll.
export function scatter(shape, dirs, proto, { scale = () => 1, sink = 0, tilt = 0, seed = 3, roll = true } = {}) {
  const r = rng(seed), list = [];
  const up = new THREE.Vector3(0, 1, 0);
  for (let i = 0; i < dirs.length; i++) {
    const { p, n } = surfaceAt(shape, dirs[i]);
    const s = scale(i, dirs[i], n);
    if (!s) continue;
    const nn = n.clone();
    if (tilt) nn.lerp(new THREE.Vector3(0, 1, 0), tilt).normalize();
    const q = new THREE.Quaternion().setFromUnitVectors(up, nn);
    if (roll) q.multiply(new THREE.Quaternion().setFromAxisAngle(up, r() * TAU));
    const sv = Array.isArray(s) ? new THREE.Vector3(...s) : new THREE.Vector3(s, s, s);
    const m = new THREE.Matrix4().compose(p.addScaledVector(n, -sink), q, sv);
    list.push(xfMatrix(proto, m));
  }
  return list.length ? merge(list) : null;
}

// Cone / pyramid spike prototype, base at origin, colour gradient base->tip.
export function spike({ r = 0.1, h = 0.3, radial = 6, base = '#335', tip = '#fff', bend = 0, tipGlow = 0 } = {}) {
  let g = new THREE.ConeGeometry(r, h, radial, 2, true);
  g.translate(0, h / 2, 0);
  if (bend) {
    const p = g.attributes.position;
    for (let i = 0; i < p.count; i++) { const y = p.getY(i) / h; p.setX(i, p.getX(i) + bend * y * y * h); }
  }
  g.computeVertexNormals();
  g = ensureAttrs(g);
  paint(g, (p) => mixc(base, tip, Math.pow(clamp(p.y / h), 1.4)));
  if (tipGlow) glowPaint(g, (p) => tipGlow * smoothstep(0.55, 1, p.y / h));
  return g;
}

// Rounded knob prototype (blunt spike)
export function knob({ r = 0.1, h = 0.2, base = '#333', tip = '#fff', detail = 1, tipGlow = 0 } = {}) {
  let g = new THREE.IcosahedronGeometry(1, detail);
  g.deleteAttribute('normal'); g.deleteAttribute('uv');
  g = mergeVertices(g, 1e-6);
  const p = g.attributes.position;
  for (let i = 0; i < p.count; i++) {
    const y = p.getY(i);
    const yy = y < 0 ? y * 0.15 : y; // flatten bottom into surface
    const taper = 1 - 0.55 * Math.max(0, yy);
    p.setXYZ(i, p.getX(i) * r * taper, (yy * 0.5 + 0.5) * h, p.getZ(i) * r * taper);
  }
  g.computeVertexNormals();
  g = ensureAttrs(g);
  paint(g, (q) => mixc(base, tip, smoothstep(0.1, 1, q.y / h)));
  if (tipGlow) glowPaint(g, (q) => tipGlow * smoothstep(0.5, 1, q.y / h));
  return g;
}

// ---------------------------------------------------------------- sweeps / tubes
// Generic tube sweep along path(u) with radius(u) and optional section(a,u) scale.
export function sweep({ path, radius, section, radial = 10, seg = 24, color, glow, closeEnds = true }) {
  const pos = [], idx = [];
  const P = [], T = [];
  for (let i = 0; i <= seg; i++) P.push(path(i / seg));
  for (let i = 0; i <= seg; i++) {
    const a = P[Math.max(0, i - 1)], b = P[Math.min(seg, i + 1)];
    T.push(b.clone().sub(a).normalize());
  }
  let N = new THREE.Vector3(0, 0, 1);
  if (Math.abs(N.dot(T[0])) > 0.9) N.set(1, 0, 0);
  N.sub(T[0].clone().multiplyScalar(N.dot(T[0]))).normalize();
  const us = [], as = [];
  for (let i = 0; i <= seg; i++) {
    const t = T[i];
    N.sub(t.clone().multiplyScalar(N.dot(t))).normalize();
    const B = t.clone().cross(N).normalize();
    const u = i / seg, r = radius(u);
    for (let j = 0; j < radial; j++) {
      const a = (j / radial) * TAU;
      const s = section ? section(a, u) : 1;
      const v = P[i].clone().addScaledVector(N, Math.cos(a) * r * s).addScaledVector(B, Math.sin(a) * r * s);
      pos.push(v.x, v.y, v.z); us.push(u); as.push(a);
    }
  }
  for (let i = 0; i < seg; i++) for (let j = 0; j < radial; j++) {
    const a = i * radial + j, b = i * radial + ((j + 1) % radial), c = (i + 1) * radial + j, d = (i + 1) * radial + ((j + 1) % radial);
    idx.push(a, b, c, b, d, c);
  }
  let start = -1, end = -1;
  if (closeEnds) {
    start = pos.length / 3; pos.push(P[0].x, P[0].y, P[0].z); us.push(0); as.push(0);
    end = pos.length / 3; pos.push(P[seg].x, P[seg].y, P[seg].z); us.push(1); as.push(0);
    for (let j = 0; j < radial; j++) {
      const j2 = (j + 1) % radial;
      idx.push(start, j2, j);
      idx.push(end, seg * radial + j, seg * radial + j2);
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setIndex(idx);
  g.computeVertexNormals();
  ensureAttrs(g);
  if (color) paint(g, (p, n, i) => color(us[i], as[i], p));
  if (glow) glowPaint(g, (p, n, i) => glow(us[i], as[i], p));
  return g;
}

// Tapered stem through points. pts: [[x,y,z], ...]
export function stem(pts, { r0 = 0.05, r1 = 0.03, color = '#6b4a2b', tipColor, radial = 8, seg = 12, knobEnd = true } = {}) {
  const curve = new THREE.CatmullRomCurve3(pts.map((p) => new THREE.Vector3(...p)));
  const c0 = toC(color), c1 = toC(tipColor || color);
  return sweep({
    path: (u) => curve.getPointAt(u), radial, seg,
    radius: (u) => {
      const r = lerp(r0, r1, u);
      return knobEnd && u > 0.92 ? r * (0.55 + 0.45 * Math.sqrt(Math.max(0, (1 - u) / 0.08))) : r;
    },
    color: (u) => c0.clone().lerp(c1, u),
  });
}

// Simple torus ring (trim / bands / halos)
export function ring({ radius = 0.3, tube = 0.03, color = '#fff', radial = 8, tubular = 40, arc = TAU } = {}) {
  let g = new THREE.TorusGeometry(radius, tube, radial, tubular, arc);
  g.rotateX(Math.PI / 2);
  g = ensureAttrs(g);
  return solid(g, color);
}

// Faceted gem
export function gem({ size = 0.12, color = '#ff2a4a', glow = 0.25, detail = 0, stretch = 1.25 } = {}) {
  let g = new THREE.OctahedronGeometry(size, detail);
  g.scale(1, stretch, 1);
  g = ensureAttrs(g);
  paint(g, (p) => mixc(color, '#ffffff', clamp(p.y / (size * stretch)) * 0.35));
  glowPaint(g, () => glow);
  return g;
}

// Small sphere (seeds, beads, berries)
export function ball({ r = 0.1, color = '#fff', detail = 2, sx = 1, sy = 1, sz = 1 } = {}) {
  let g = new THREE.IcosahedronGeometry(r, detail);
  g.deleteAttribute('normal'); g.deleteAttribute('uv');
  g = mergeVertices(g, 1e-6);
  g.scale(sx, sy, sz);
  g.computeVertexNormals();
  g = ensureAttrs(g);
  return solid(g, color);
}

// ---------------------------------------------------------------- foliage
// Stylised leaf. Base at origin, points +Y, faces +Z. Glossy two-tone with midrib.
export function leaf({ len = 0.8, width = 0.3, segL = 12, segW = 4, fold = 0.35, curl = 0.35, droop = 0,
  lobes = 0, lobeDepth = 0, tipSharp = 1, base = '#2f8f3a', edge = '#1d5e2a', rib = '#9fdc6a',
  glowRib = 0, serrate = 0 } = {}) {
  const pos = [], cols = [], glows = [], idx = [];
  const cB = toC(base), cE = toC(edge), cR = toC(rib);
  const cols2 = segW * 2 + 1;
  for (let i = 0; i <= segL; i++) {
    const u = i / segL;
    let w = width * Math.pow(Math.sin(Math.PI * Math.pow(u, 0.85)), tipSharp * 0.7);
    if (lobes) w *= 1 + lobeDepth * Math.abs(Math.sin(lobes * Math.PI * u));
    if (serrate) w *= 1 + serrate * (Math.sin(u * 60) * 0.5);
    for (let j = 0; j < cols2; j++) {
      const v = j / segW - 1;
      const x = v * w;
      let y = u * len;
      let z = fold * Math.abs(v) * w + curl * Math.pow(u * len, 2) * 0.6 - droop * Math.pow(u, 3) * len;
      // tip curl back
      pos.push(x, y, z);
      const t = Math.abs(v);
      const c = cB.clone().lerp(cE, Math.pow(t, 1.4) * 0.9 + u * 0.12);
      if (t < 0.12) c.lerp(cR, (1 - t / 0.12) * 0.85);
      cols.push(c.r, c.g, c.b);
      glows.push(glowRib * (t < 0.15 ? 1 - t / 0.15 : 0));
    }
  }
  for (let i = 0; i < segL; i++) for (let j = 0; j < cols2 - 1; j++) {
    const a = i * cols2 + j, b = a + 1, c = a + cols2, d = c + 1;
    idx.push(a, b, c, b, d, c);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('color', new THREE.Float32BufferAttribute(cols, 3));
  g.setAttribute('glow', new THREE.Float32BufferAttribute(glows, 1));
  g.setIndex(idx);
  g.computeVertexNormals();
  return g;
}

// Radial arrangement of leaves/sepals: returns merged geo.
// opts: count, tilt (radians from vertical), y, radius, leaf (leaf options) or proto
export function rosette({ count = 5, tilt = 1.2, y = 0, radius = 0, yaw0 = 0, proto, leafOpts, jitter = 0, seed = 5, scaleFn } = {}) {
  const r = rng(seed);
  const base = proto || leaf(leafOpts || {});
  const out = [];
  for (let i = 0; i < count; i++) {
    const a = yaw0 + (i / count) * TAU + (r() - 0.5) * jitter;
    const s = scaleFn ? scaleFn(i) : 1 + (r() - 0.5) * jitter * 0.4;
    // rotate so leaf points outward from axis toward direction a
    out.push(xf(base, { p: [Math.cos(a) * radius, y, Math.sin(a) * radius], r: [tilt + (r() - 0.5) * jitter * 0.4, Math.PI / 2 - a, 0], s }));
  }
  return merge(out);
}

// ---------------------------------------------------------------- cut fruit
// Half of a lathe body with a flat cut face toward +Z.
// profile: [[r, y], ...] from bottom (r≈0) to top (r≈0).
export function halfLathe({ profile, seg = 28, skin, face, rings = 10, bump }) {
  // skin
  const pos = [], idx = [];
  const meta = [];
  const nP = profile.length;
  for (let j = 0; j < nP; j++) {
    const [r, y] = profile[j];
    for (let i = 0; i <= seg; i++) {
      const phi = (i / seg) * Math.PI;
      let rr = r;
      if (bump) rr *= 1 + bump(phi, y);
      pos.push(rr * Math.cos(phi), y, -rr * Math.sin(phi));
      meta.push([phi, y, j / (nP - 1)]);
    }
  }
  for (let j = 0; j < nP - 1; j++) for (let i = 0; i < seg; i++) {
    const a = j * (seg + 1) + i, b = a + 1, c = a + seg + 1, d = c + 1;
    idx.push(a, b, c, b, d, c);
  }
  let skinG = new THREE.BufferGeometry();
  skinG.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  skinG.setIndex(idx);
  skinG.computeVertexNormals();
  skinG = ensureAttrs(skinG);
  if (skin) paint(skinG, (p, n, i) => skin(p, meta[i]));

  // face (ring fan from centre)
  const outline = [];
  for (let j = 0; j < nP; j++) outline.push([profile[j][0], profile[j][1]]);
  for (let j = nP - 2; j > 0; j--) outline.push([-profile[j][0], profile[j][1]]);
  let yc = 0; for (const p of profile) yc += p[1]; yc /= nP;
  const fpos = [0, yc, 0], fidx = [], fk = [0];
  const m = outline.length;
  for (let k = 1; k <= rings; k++) {
    const t = k / rings;
    for (let j = 0; j < m; j++) {
      const [ox, oy] = outline[j];
      fpos.push(ox * t, yc + (oy - yc) * t, 0);
      fk.push(t);
    }
  }
  for (let j = 0; j < m; j++) fidx.push(0, 1 + j, 1 + ((j + 1) % m));
  for (let k = 1; k < rings; k++) for (let j = 0; j < m; j++) {
    const a = 1 + (k - 1) * m + j, b = 1 + (k - 1) * m + ((j + 1) % m), c = a + m, d = b + m;
    fidx.push(a, c, b, b, c, d);
  }
  let faceG = new THREE.BufferGeometry();
  faceG.setAttribute('position', new THREE.Float32BufferAttribute(fpos, 3));
  faceG.setIndex(fidx);
  faceG.computeVertexNormals();
  faceG = ensureAttrs(faceG);
  if (face) paint(faceG, (p, n, i) => face(p, fk[i], yc));
  return { skin: skinG, face: faceG, yc };
}

// Sample a profile function into [[r,y]] points
export function profileFrom(fn, n = 24) {
  const out = [];
  for (let i = 0; i <= n; i++) { const t = i / n; out.push(fn(t)); }
  return out;
}
