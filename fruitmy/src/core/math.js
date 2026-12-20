// FRUIT MY — small deterministic math helpers used by the procedural fruit kit.
// Everything here is seeded / deterministic so every device builds identical models.
import * as THREE from 'three';

export const clamp = (x, a = 0, b = 1) => Math.min(b, Math.max(a, x));
export const lerp = (a, b, t) => a + (b - a) * t;
export const smoothstep = (a, b, x) => {
  const t = clamp((x - a) / (b - a));
  return t * t * (3 - 2 * t);
};
export const TAU = Math.PI * 2;

// Seeded PRNG (mulberry32)
export function rng(seed = 1) {
  let s = seed >>> 0;
  return () => {
    s = (s + 0x6d2b79f5) >>> 0;
    let t = s;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function hash3(x, y, z) {
  let h = Math.imul(x, 374761393) + Math.imul(y, 668265263) + Math.imul(z, 2147483647);
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  h ^= h >>> 16;
  return (h >>> 0) / 4294967296;
}

// Smooth 3D value noise in [-1, 1]
export function noise3(x, y, z) {
  const xi = Math.floor(x), yi = Math.floor(y), zi = Math.floor(z);
  const xf = x - xi, yf = y - yi, zf = z - zi;
  const u = xf * xf * (3 - 2 * xf), v = yf * yf * (3 - 2 * yf), w = zf * zf * (3 - 2 * zf);
  const c = (a, b, d) => hash3(xi + a, yi + b, zi + d);
  const x00 = lerp(c(0, 0, 0), c(1, 0, 0), u), x10 = lerp(c(0, 1, 0), c(1, 1, 0), u);
  const x01 = lerp(c(0, 0, 1), c(1, 0, 1), u), x11 = lerp(c(0, 1, 1), c(1, 1, 1), u);
  return lerp(lerp(x00, x10, v), lerp(x01, x11, v), w) * 2 - 1;
}

export function fbm(x, y, z, oct = 3) {
  let a = 0.5, f = 1, s = 0;
  for (let i = 0; i < oct; i++) { s += a * noise3(x * f, y * f, z * f); f *= 2.03; a *= 0.5; }
  return s;
}

// Evenly distributed directions on a unit sphere (golden spiral)
export function fibSphere(n, jitter = 0, seed = 7) {
  const r = rng(seed), out = [];
  const ga = Math.PI * (3 - Math.sqrt(5));
  for (let i = 0; i < n; i++) {
    const y = 1 - (2 * (i + 0.5)) / n;
    const rad = Math.sqrt(1 - y * y);
    const th = ga * i + (r() - 0.5) * jitter;
    const v = new THREE.Vector3(Math.cos(th) * rad, y, Math.sin(th) * rad);
    if (jitter) v.add(new THREE.Vector3(r() - 0.5, r() - 0.5, r() - 0.5).multiplyScalar(jitter * 0.15)).normalize();
    out.push(v);
  }
  return out;
}

// Cellular (Worley) lookup against a set of unit directions.
// Returns angular-ish distances f1, f2 and the index of the closest site.
export function cells(dir, sites) {
  let f1 = 9, f2 = 9, idx = 0;
  for (let i = 0; i < sites.length; i++) {
    const s = sites[i];
    const d = 1 - (dir.x * s.x + dir.y * s.y + dir.z * s.z);
    if (d < f1) { f2 = f1; f1 = d; idx = i; } else if (d < f2) f2 = d;
  }
  return { f1: Math.sqrt(Math.max(0, f1 * 2)), f2: Math.sqrt(Math.max(0, f2 * 2)), idx };
}

export const col = (hex) => new THREE.Color(hex);
export function mixc(a, b, t) {
  return new THREE.Color().copy(typeof a === 'object' ? a : col(a)).lerp(typeof b === 'object' ? b : col(b), clamp(t));
}
// Multi-stop gradient: stops = [[t, '#hex'], ...]
export function grad(stops, t) {
  t = clamp(t);
  for (let i = 1; i < stops.length; i++) {
    if (t <= stops[i][0]) {
      const [t0, c0] = stops[i - 1], [t1, c1] = stops[i];
      return mixc(c0, c1, (t - t0) / Math.max(1e-6, t1 - t0));
    }
  }
  return col(stops[stops.length - 1][1]);
}
