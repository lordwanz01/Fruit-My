// FRUIT MY — mutation effect layers (aura, particles, energy ribbons, lightning, shards).
//
// Design for Android performance:
//  • Every effect is animated 100% on the GPU from one shared clock (MU.uTime) —
//    no per-frame CPU work, no buffer uploads.
//  • Geometry and materials are cached per (layer, mutation, quality) and shared by every
//    fruit using that mutation. A mutated fruit adds only 3–4 small draw calls.
//  • 'lite' quality (used by dense gardens) cuts particle/ribbon counts by ~60%.
//  • Effects never touch fruit geometry; they are separate objects that are added to /
//    removed from a display's pivot, so they float with the fruit but stay independent.
import * as THREE from 'three';
import { MU, GLSL_NOISE } from './shared.js';
import { rng } from '../core/math.js';

const MODE = { gold: 1, rainbow: 2, diamond: 3, toxic: 4, galaxy: 5, void: 6 };
const geoCache = new Map();
const matCache = new Map();
const cached = (map, key, make) => { if (!map.has(key)) map.set(key, make()); return map.get(key); };

// Additive light that leaves the framebuffer alpha untouched, so glows composite
// correctly over the transparent gallery canvas (no dark boxes around effects).
const ADD = {
  transparent: true, depthWrite: false, blending: THREE.CustomBlending,
  blendEquation: THREE.AddEquation, blendSrc: THREE.SrcAlphaFactor, blendDst: THREE.OneFactor,
  blendSrcAlpha: THREE.ZeroFactor, blendDstAlpha: THREE.OneFactor,
};

const HEAD = /* glsl */`
#define PI 3.14159265
uniform float uTime;
${GLSL_NOISE}
`;

// ======================================================================= AURA (billboard)
const haloVert = /* glsl */`
uniform float uSize; uniform float uPush;
varying vec2 vUv;
void main(){
  vUv = position.xy;
  float s = length(modelMatrix[0].xyz);
  vec4 mv = modelViewMatrix * vec4(0.0, 0.0, 0.0, 1.0);
  mv.xy += position.xy * uSize * s;
  mv.z -= uPush * s;
  gl_Position = projectionMatrix * mv;
}`;
const haloFrag = /* glsl */`
varying vec2 vUv;
void main(){
  float r = length(vUv), a = atan(vUv.y, vUv.x);
  float edge = smoothstep(1.0, 0.55, r);
  vec3 col = vec3(0.0); float alpha = 1.0;
#if MODE == 1
  float glow = exp(-r * r * 3.2) * 0.55;
  float rays = pow(0.5 + 0.5 * sin(a * 10.0 + uTime * 0.7), 10.0) + pow(0.5 + 0.5 * sin(a * 7.0 - uTime * 0.45 + 1.0), 12.0) * 0.7;
  rays *= smoothstep(1.0, 0.25, r) * smoothstep(0.1, 0.35, r) * 0.55;
  col = vec3(1.0, 0.72, 0.22) * (glow + rays) * edge;
#elif MODE == 2
  float ring = exp(-pow((r - 0.74) * 10.0, 2.0));
  float ring2 = exp(-pow((r - 0.88) * 16.0, 2.0)) * 0.5;
  vec3 hue = fm_hsv(vec3(fract(a / 6.2832 + uTime * 0.18), 0.8, 1.0));
  vec3 hue2 = fm_hsv(vec3(fract(-a / 6.2832 + uTime * 0.25 + 0.5), 0.8, 1.0));
  col = hue * ring * 0.9 + hue2 * ring2 + vec3(1.0) * exp(-r * r * 5.0) * 0.12;
  col *= edge;
#elif MODE == 3
  vec2 q = fm_rot(uTime * 0.12) * vUv;
  float fl = exp(-abs(q.x) * 40.0) * exp(-abs(q.y) * 1.6) + exp(-abs(q.y) * 40.0) * exp(-abs(q.x) * 1.6);
  vec2 q2 = fm_rot(0.785) * q;
  fl += (exp(-abs(q2.x) * 60.0) * exp(-abs(q2.y) * 3.5) + exp(-abs(q2.y) * 60.0) * exp(-abs(q2.x) * 3.5)) * 0.6;
  float glow = exp(-r * r * 3.5) * 0.45;
  float hexr = exp(-pow((r - 0.8 - 0.02 * cos(a * 6.0)) * 20.0, 2.0)) * 0.35;
  col = vec3(0.6, 0.88, 1.0) * (glow + hexr) + vec3(0.9, 0.97, 1.0) * fl * 0.6 * (0.75 + 0.25 * sin(uTime * 2.0));
  col *= edge;
#elif MODE == 4
  vec2 q = fm_rot(uTime * 0.35 + r * 2.5) * vUv;
  float n = fm_fbm(vec3(q * 2.2 + vec2(0.0, -uTime * 0.3), uTime * 0.15));
  float mist = smoothstep(0.38, 0.78, n) * smoothstep(1.0, 0.25, r);
  float base = smoothstep(0.2, -0.9, vUv.y) * smoothstep(1.0, 0.3, abs(vUv.x)) * 0.35;
  col = mix(vec3(0.2, 0.9, 0.05), vec3(0.75, 1.0, 0.25), n) * (mist * 0.85 + base) + vec3(0.3, 1.0, 0.1) * exp(-r * r * 4.0) * 0.18;
#elif MODE == 5
  float sp = pow(0.5 + 0.5 * cos(2.0 * (a - r * 5.5 + uTime * 0.35)), 3.0);
  float n = fm_fbm(vec3(fm_rot(uTime * 0.1) * vUv * 2.6, uTime * 0.05));
  float neb = (sp * 0.7 + 0.3) * smoothstep(0.25, 0.8, n) * smoothstep(1.0, 0.18, r);
  vec3 c1 = mix(vec3(0.45, 0.15, 0.9), vec3(1.0, 0.35, 0.7), sp);
  c1 = mix(c1, vec3(0.25, 0.75, 1.0), smoothstep(0.55, 0.85, n));
  vec2 g = floor(vUv * 26.0); float h = fm_h31(vec3(g, 3.0));
  float star = step(0.93, h) * pow(max(0.0, sin(uTime * 2.5 + h * 90.0)), 4.0) * exp(-pow(length(fract(vUv * 26.0) - 0.5) * 6.0, 2.0));
  col = c1 * neb * 1.1 + vec3(1.0) * star * edge + vec3(0.6, 0.4, 1.0) * exp(-r * r * 5.0) * 0.2;
#elif MODE == 6
  float sw = pow(0.5 + 0.5 * sin(a * 5.0 + r * 14.0 - uTime * 3.2), 6.0) * smoothstep(1.0, 0.45, r) * smoothstep(0.18, 0.55, r);
  float rim = exp(-pow((r - 0.6) * 7.0, 2.0)) * (0.6 + 0.4 * sin(a * 3.0 + uTime * 2.0));
  float dark = smoothstep(1.0, 0.35, r) * 0.82;
  col = vec3(0.65, 0.15, 1.0) * (sw * 1.4 + rim * 0.9);
  alpha = clamp(max(dark, sw + rim), 0.0, 1.0);
  gl_FragColor = vec4(col, alpha);
  return;
#endif
  gl_FragColor = vec4(col, 1.0);
}`;

function haloLayer(key) {
  const geo = cached(geoCache, 'halo', () => new THREE.PlaneGeometry(2, 2));
  const mat = cached(matCache, `halo:${key}`, () => {
    const isVoid = key === 'void';
    return new THREE.ShaderMaterial({
      uniforms: { uTime: MU.uTime, uSize: { value: { gold: 1.35, rainbow: 1.3, diamond: 1.45, toxic: 1.4, galaxy: 1.6, void: 1.5 }[key] }, uPush: { value: 1.1 } },
      vertexShader: haloVert, fragmentShader: HEAD + haloFrag,
      defines: { MODE: MODE[key] }, toneMapped: false,
      ...(isVoid ? { transparent: true, depthWrite: false, blending: THREE.NormalBlending } : ADD),
    });
  });
  const m = new THREE.Mesh(geo, mat);
  m.renderOrder = 3;
  m.frustumCulled = false;
  return m;
}

// ======================================================================= PARTICLES
const ptsVert = /* glsl */`
uniform float uViewH; uniform float uSize;
attribute vec4 aSeed;
varying float vA; varying vec3 vC; varying float vK;
void main(){
  vec4 s = aSeed; vec3 p = vec3(0.0); float a = 1.0; float sz = uSize; vec3 c = vec3(1.0); float k = 0.0;
#if MODE == 1
  if (s.w < 0.55) {
    float life = fract(uTime * (0.12 + 0.1 * s.x) + s.y);
    float ang = s.z * 6.2832 + uTime * 0.4;
    float r = 0.5 + 0.45 * s.x;
    p = vec3(cos(ang) * r, -0.85 + life * 1.9, sin(ang) * r);
    a = sin(life * PI); sz *= 0.6 + 0.7 * s.x; c = mix(vec3(1.0, 0.7, 0.2), vec3(1.0, 0.95, 0.7), s.y);
  } else {
    vec3 dir = normalize(vec3(s.x - 0.5, s.y - 0.5, s.z - 0.5) + 1e-3);
    p = dir * (0.8 + 0.35 * fract(s.w * 7.0));
    p.xz = fm_rot(uTime * 0.15) * p.xz;
    a = pow(max(0.0, sin(uTime * 2.2 + s.w * 90.0)), 6.0); sz *= 1.8 + s.x; c = vec3(1.0, 0.88, 0.55); k = 1.0;
  }
#elif MODE == 2
  float life = fract(uTime * (0.08 + 0.08 * s.x) + s.y);
  float ang = s.z * 6.2832 + life * 6.0 + uTime * 0.3;
  float r = 0.55 + 0.55 * s.w + 0.15 * sin(life * 9.0);
  p = vec3(cos(ang) * r, -0.9 + life * 2.0, sin(ang) * r);
  a = sin(life * PI); sz *= 0.7 + 0.8 * s.x;
  c = fm_hsv(vec3(fract(s.w + uTime * 0.3 + life * 0.5), 0.75, 1.0)); k = s.x > 0.8 ? 1.0 : 0.0;
#elif MODE == 3
  vec3 dir = normalize(vec3(s.x - 0.5, s.y - 0.5, s.z - 0.5) + 1e-3);
  p = dir * (0.75 + 0.5 * fract(s.w * 13.0));
  p.xz = fm_rot(uTime * (0.1 + 0.15 * s.w)) * p.xz;
  p.y += sin(uTime * 0.8 + s.w * 20.0) * 0.05;
  a = pow(max(0.0, sin(uTime * 2.8 + s.w * 70.0)), 8.0) * 0.9 + 0.1;
  sz *= 1.2 + 1.8 * s.x * a; c = mix(vec3(0.7, 0.92, 1.0), vec3(1.0), s.y); k = 1.0;
#elif MODE == 4
  float life = fract(uTime * (0.16 + 0.14 * s.x) + s.y);
  float ang = s.z * 6.2832;
  float r = 0.15 + 0.7 * s.w;
  p = vec3(cos(ang) * r + sin(life * 8.0 + s.z * 9.0) * 0.06, -0.85 + life * 2.0, sin(ang) * r);
  a = smoothstep(0.0, 0.1, life) * smoothstep(1.0, 0.75, life); sz *= (0.6 + 0.9 * s.x) * (0.6 + 0.6 * life);
  c = mix(vec3(0.45, 1.0, 0.15), vec3(0.85, 1.0, 0.35), s.y); k = 2.0;
#elif MODE == 5
  if (s.w < 0.42) {
    vec3 dir = normalize(vec3(s.x - 0.5, s.y - 0.5, s.z - 0.5) + 1e-3);
    p = dir * (1.0 + 0.6 * fract(s.w * 11.0));
    p.xz = fm_rot(uTime * 0.05) * p.xz;
    a = 0.35 + 0.65 * pow(max(0.0, sin(uTime * 1.7 + s.w * 120.0)), 3.0);
    sz *= 0.7 + 1.4 * s.x; c = mix(vec3(0.8, 0.85, 1.0), vec3(1.0, 0.8, 0.95), s.y); k = s.x > 0.75 ? 1.0 : 0.0;
  } else {
    float r = 0.95 + 0.55 * s.x;
    float ang = s.z * 6.2832 + uTime * (0.9 / (r * r));
    p = vec3(cos(ang) * r, (s.y - 0.5) * 0.08, sin(ang) * r);
    p.yz = fm_rot(0.42) * p.yz; p.xy = fm_rot(-0.18) * p.xy;
    a = 0.55 + 0.45 * sin(uTime * 2.0 + s.w * 40.0); sz *= 0.5 + 0.9 * s.y;
    c = mix(vec3(0.65, 0.45, 1.0), vec3(1.0, 0.45, 0.8), s.x); c = mix(c, vec3(0.4, 0.85, 1.0), step(0.85, s.y));
  }
#elif MODE == 6
  float life = fract(uTime * (0.1 + 0.12 * s.x) + s.y);
  float r = mix(1.45, 0.25, life);
  float ang = s.z * 6.2832 + life * 7.0 + uTime * 0.2;
  p = vec3(cos(ang) * r, (s.w - 0.5) * 1.6 * (1.0 - life * 0.6), sin(ang) * r);
  a = smoothstep(0.0, 0.2, life) * smoothstep(1.0, 0.7, life); sz *= 0.6 + 1.0 * s.x;
  c = mix(vec3(0.55, 0.1, 1.0), vec3(0.95, 0.75, 1.0), step(0.82, s.w)); k = step(0.82, s.w);
#endif
  float scl = length(modelMatrix[0].xyz);
  vec4 mv = modelViewMatrix * vec4(p, 1.0);
  gl_Position = projectionMatrix * mv;
  gl_PointSize = sz * scl * uViewH * projectionMatrix[1][1] * 0.5 / max(0.1, -mv.z);
  vA = a; vC = c; vK = k;
}`;
const ptsFrag = /* glsl */`
varying float vA; varying vec3 vC; varying float vK;
void main(){
  vec2 q = gl_PointCoord * 2.0 - 1.0; float r = length(q); float m;
  if (vK < 0.5) m = exp(-r * r * 4.5);
  else if (vK < 1.5) m = exp(-r * r * 14.0) * 1.2 + (exp(-abs(q.x) * 16.0) * exp(-abs(q.y) * 2.6) + exp(-abs(q.y) * 16.0) * exp(-abs(q.x) * 2.6)) * 0.9;
  else m = smoothstep(0.7, 0.86, r) * smoothstep(1.0, 0.88, r) + exp(-pow(length(q - vec2(-0.32, 0.32)) * 5.0, 2.0)) * 0.9 + 0.1 * step(r, 0.88);
  if (m * vA < 0.01) discard;
  gl_FragColor = vec4(vC * m * vA, 1.0);
}`;

const PCOUNT = { gold: [60, 22], rainbow: [80, 30], diamond: [64, 26], toxic: [50, 20], galaxy: [220, 90], void: [130, 50] };
const PSIZE = { gold: 0.06, rainbow: 0.07, diamond: 0.07, toxic: 0.11, galaxy: 0.045, void: 0.06 };

function particleLayer(key, lite) {
  const n = PCOUNT[key][lite ? 1 : 0];
  const geo = cached(geoCache, `pts:${key}:${lite}`, () => {
    const g = new THREE.BufferGeometry();
    const r = rng(1000 + MODE[key]);
    const seeds = new Float32Array(n * 4);
    for (let i = 0; i < n * 4; i++) seeds[i] = r();
    g.setAttribute('position', new THREE.Float32BufferAttribute(new Float32Array(n * 3), 3));
    g.setAttribute('aSeed', new THREE.Float32BufferAttribute(seeds, 4));
    return g;
  });
  const mat = cached(matCache, `pts:${key}`, () => new THREE.ShaderMaterial({
    uniforms: { uTime: MU.uTime, uViewH: MU.uViewH, uSize: { value: PSIZE[key] } },
    vertexShader: HEAD + ptsVert, fragmentShader: ptsFrag, defines: { MODE: MODE[key] },
    ...ADD, toneMapped: false,
  }));
  const p = new THREE.Points(geo, mat);
  p.frustumCulled = false;
  p.renderOrder = 5;
  p.onBeforeRender = (renderer) => { MU.uViewH.value = renderer.getDrawingBufferSize(_v2).y; };
  return p;
}
const _v2 = new THREE.Vector2();

// ======================================================================= RIBBONS
// Camera-facing strips following an analytic path(t, strand): energy streams (Gold),
// prism rings (Rainbow), toxic swirls, galaxy orbits and Void lightning.
const ribVert = /* glsl */`
uniform float uWidth;
attribute float aT; attribute float aSide; attribute float aStrand;
varying float vT; varying float vSide; varying float vStrand;
vec3 path(float t, float k){
#if MODE == 1
  float ang = t * 6.2832 * 1.6 + uTime * 1.1 + k * 3.1416;
  float r = 0.78 - 0.18 * t + 0.05 * sin(t * 12.0 + uTime * 2.0);
  return vec3(cos(ang) * r, mix(-0.85, 0.95, t), sin(ang) * r);
#elif MODE == 2
  float ang = t * 6.2832;
  vec3 p = vec3(cos(ang), 0.0, sin(ang)) * (1.12 + 0.08 * k);
  p.yz = fm_rot(0.5 + k * 0.9 + sin(uTime * 0.4 + k) * 0.15) * p.yz;
  p.xz = fm_rot(uTime * (0.35 + 0.25 * k)) * p.xz;
  return p;
#elif MODE == 4
  float ang = t * 6.2832 * 2.2 - uTime * 1.6 + k * 2.094;
  float r = 0.72 + 0.12 * sin(t * 9.0 + uTime * 3.0 + k);
  return vec3(cos(ang) * r, mix(-0.95, 0.85, t), sin(ang) * r);
#elif MODE == 5
  float ang = t * 6.2832;
  vec3 p = vec3(cos(ang) * (1.25 + 0.2 * k), 0.0, sin(ang) * (1.25 + 0.2 * k));
  p.yz = fm_rot(0.42 + k * 0.35) * p.yz; p.xy = fm_rot(-0.18 + k * 0.5) * p.xy;
  return p;
#elif MODE == 6
  float ep = floor(uTime * 2.2 + k * 0.37);
  vec3 a = normalize(vec3(fm_h31(vec3(ep, k, 1.0)) - 0.5, fm_h31(vec3(ep, k, 2.0)) - 0.35, fm_h31(vec3(ep, k, 3.0)) - 0.5) + 1e-3) * 0.55;
  vec3 b = normalize(vec3(fm_h31(vec3(ep, k, 4.0)) - 0.5, fm_h31(vec3(ep, k, 5.0)) - 0.5, fm_h31(vec3(ep, k, 6.0)) - 0.5) + 1e-3) * 1.45;
  vec3 p = mix(a, b, t);
  float seg = floor(t * 10.0); float fr = fract(t * 10.0);
  float jit = floor(uTime * 18.0);
  vec3 j0 = vec3(fm_h31(vec3(seg, jit, k)), fm_h31(vec3(seg, jit, k + 9.0)), fm_h31(vec3(seg, jit, k + 17.0))) - 0.5;
  vec3 j1 = vec3(fm_h31(vec3(seg + 1.0, jit, k)), fm_h31(vec3(seg + 1.0, jit, k + 9.0)), fm_h31(vec3(seg + 1.0, jit, k + 17.0))) - 0.5;
  p += mix(j0, j1, fr) * 0.32 * sin(t * PI);
  return p;
#else
  return vec3(0.0);
#endif
}
void main(){
  float scl = length(modelMatrix[0].xyz);
  vec3 p0 = path(aT, aStrand), p1 = path(min(aT + 0.01, 1.0), aStrand), pm = path(max(aT - 0.01, 0.0), aStrand);
  vec4 mv = modelViewMatrix * vec4(p0, 1.0);
  vec4 m1 = modelViewMatrix * vec4(p1, 1.0), m0 = modelViewMatrix * vec4(pm, 1.0);
  vec2 d = m1.xy - m0.xy; d = length(d) > 1e-5 ? normalize(d) : vec2(1.0, 0.0);
  float w = uWidth * scl;
#if MODE == 1 || MODE == 4 || MODE == 6
  w *= sin(aT * PI);
#endif
  mv.xy += vec2(-d.y, d.x) * aSide * w;
  gl_Position = projectionMatrix * mv;
  vT = aT; vSide = aSide; vStrand = aStrand;
}`;
const ribFrag = /* glsl */`
varying float vT; varying float vSide; varying float vStrand;
void main(){
  float e = 1.0 - abs(vSide);
  float core = pow(e, 1.5);
  vec3 col; float a;
#if MODE == 1
  float dash = pow(0.5 + 0.5 * sin(vT * 30.0 - uTime * 6.0 + vStrand * 2.0), 3.0);
  col = mix(vec3(1.0, 0.65, 0.15), vec3(1.0, 0.95, 0.7), core) * (0.35 + dash * 0.9) * core;
#elif MODE == 2
  vec3 h = fm_hsv(vec3(fract(vT * 2.0 + uTime * 0.25 + vStrand * 0.3), 0.75, 1.0));
  float pulse = 0.55 + 0.45 * sin(vT * 6.2832 * 3.0 - uTime * 3.0);
  col = h * core * (0.5 + 0.6 * pulse);
#elif MODE == 4
  float flow = pow(0.5 + 0.5 * sin(vT * 22.0 + uTime * 5.0 + vStrand * 2.0), 2.0);
  col = mix(vec3(0.25, 0.9, 0.05), vec3(0.85, 1.0, 0.4), core) * core * (0.3 + flow * 0.9);
#elif MODE == 5
  float head = fract(vT - uTime * (0.08 + 0.04 * vStrand));
  float comet = pow(head, 18.0) * 2.5;
  col = mix(vec3(0.55, 0.4, 1.0), vec3(1.0, 0.6, 0.9), vStrand) * core * (0.22 + comet);
#elif MODE == 6
  float ep = floor(uTime * 2.2 + vStrand * 0.37);
  float ph = fract(uTime * 2.2 + vStrand * 0.37);
  float on = step(0.45, fm_h31(vec3(ep, vStrand, 7.0))) * smoothstep(0.0, 0.05, ph) * smoothstep(0.45, 0.15, ph);
  float flick = 0.6 + 0.4 * step(0.5, fract(sin(floor(uTime * 24.0) + vStrand) * 43758.5));
  col = mix(vec3(0.55, 0.1, 1.0), vec3(1.0, 0.92, 1.0), pow(e, 4.0)) * core * on * flick * 2.2;
#endif
  gl_FragColor = vec4(col, 1.0);
}`;

const RIB = { // strands, segments (full, lite), width
  gold: { strands: [2, 2], seg: 60, width: 0.035 },
  rainbow: { strands: [2, 1], seg: 96, width: 0.03 },
  toxic: { strands: [3, 2], seg: 70, width: 0.045 },
  galaxy: { strands: [2, 1], seg: 120, width: 0.012 },
  void: { strands: [5, 3], seg: 24, width: 0.03 },
};

function ribbonLayer(key, lite) {
  const R = RIB[key], strands = R.strands[lite ? 1 : 0], seg = R.seg;
  const geo = cached(geoCache, `rib:${key}:${lite}`, () => {
    const t = [], side = [], st = [], idx = [];
    for (let k = 0; k < strands; k++) {
      const base = t.length;
      for (let i = 0; i <= seg; i++) for (const s of [-1, 1]) { t.push(i / seg); side.push(s); st.push(k); }
      for (let i = 0; i < seg; i++) { const a = base + i * 2; idx.push(a, a + 1, a + 2, a + 1, a + 3, a + 2); }
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(new Float32Array(t.length * 3), 3));
    g.setAttribute('aT', new THREE.Float32BufferAttribute(t, 1));
    g.setAttribute('aSide', new THREE.Float32BufferAttribute(side, 1));
    g.setAttribute('aStrand', new THREE.Float32BufferAttribute(st, 1));
    g.setIndex(idx);
    return g;
  });
  const mat = cached(matCache, `rib:${key}`, () => new THREE.ShaderMaterial({
    uniforms: { uTime: MU.uTime, uWidth: { value: R.width } },
    vertexShader: HEAD + ribVert, fragmentShader: HEAD + ribFrag, defines: { MODE: MODE[key] },
    ...ADD, side: THREE.DoubleSide, toneMapped: false,
  }));
  const m = new THREE.Mesh(geo, mat);
  m.frustumCulled = false;
  m.renderOrder = 4;
  return m;
}

// ======================================================================= ORBITING SHARDS
// Diamond: icy crystals.  Void: obsidian fragments with violet edges.
const shardVert = /* glsl */`
attribute vec4 aOrbit; // radius, height, phase, speed
attribute vec3 aSpin;
varying vec3 vN; varying vec3 vV;
void main(){
  vec3 p = position, n = normal;
  float sa = uTime * (0.8 + aSpin.z);
  mat2 r1 = fm_rot(sa), r2 = fm_rot(sa * 0.7 + aSpin.x * 6.0);
  p.xz = r1 * p.xz; n.xz = r1 * n.xz; p.xy = r2 * p.xy; n.xy = r2 * n.xy;
  float ang = aOrbit.z + uTime * aOrbit.w;
  vec3 c = vec3(cos(ang) * aOrbit.x, aOrbit.y + sin(uTime * 1.3 + aOrbit.z * 3.0) * 0.08, sin(ang) * aOrbit.x);
#if MODE == 6
  c *= 1.0 + 0.06 * sin(uTime * 7.0 + aOrbit.z * 11.0);
#endif
  vec4 mv = modelViewMatrix * vec4(c + p, 1.0);
  vN = normalize(normalMatrix * n); vV = normalize(-mv.xyz);
  gl_Position = projectionMatrix * mv;
}`;
const shardFrag = /* glsl */`
varying vec3 vN; varying vec3 vV;
void main(){
  vec3 n = normalize(vN);
  float f = pow(1.0 - abs(dot(n, vV)), 2.0);
  float spec = pow(max(0.0, dot(reflect(-vV, n), normalize(vec3(0.4, 0.8, 0.5)))), 30.0);
#if MODE == 3
  vec3 col = mix(vec3(0.55, 0.82, 1.0), vec3(1.0), f) * 0.75 + vec3(1.0) * spec * 1.5 + fm_hsv(vec3(fract(f + uTime * 0.1), 0.4, 1.0)) * f * 0.4;
  gl_FragColor = vec4(col, 0.82);
#else
  vec3 col = vec3(0.03, 0.0, 0.06) + vec3(0.7, 0.2, 1.0) * f * 1.6 + vec3(0.9, 0.7, 1.0) * spec;
  gl_FragColor = vec4(col, 0.95);
#endif
}`;

const SHARD = { diamond: { n: [10, 5], size: 0.075, r: [0.95, 1.3] }, void: { n: [8, 4], size: 0.07, r: [1.0, 1.4] } };

function shardLayer(key, lite) {
  const S = SHARD[key], n = S.n[lite ? 1 : 0];
  const geo = cached(geoCache, `shard:${key}:${lite}`, () => {
    const r = rng(77 + MODE[key]);
    const base = new THREE.OctahedronGeometry(S.size, 0);
    base.scale(0.8, key === 'void' ? 1.1 : 1.7, 0.8);
    const bp = base.attributes.position, bn = base.attributes.normal, vc = bp.count;
    const pos = [], nor = [], orb = [], spin = [];
    for (let i = 0; i < n; i++) {
      const s = 0.7 + r() * 0.7;
      const o = [S.r[0] + r() * (S.r[1] - S.r[0]), (r() - 0.5) * 1.3, (i / n) * Math.PI * 2 + r() * 0.5, (0.25 + r() * 0.3) * (key === 'void' ? -1 : 1)];
      const sp = [r(), r(), r()];
      for (let v = 0; v < vc; v++) {
        pos.push(bp.getX(v) * s, bp.getY(v) * s, bp.getZ(v) * s);
        nor.push(bn.getX(v), bn.getY(v), bn.getZ(v));
        orb.push(...o); spin.push(...sp);
      }
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
    g.setAttribute('aOrbit', new THREE.Float32BufferAttribute(orb, 4));
    g.setAttribute('aSpin', new THREE.Float32BufferAttribute(spin, 3));
    return g;
  });
  const mat = cached(matCache, `shard:${key}`, () => new THREE.ShaderMaterial({
    uniforms: { uTime: MU.uTime }, vertexShader: HEAD + shardVert, fragmentShader: HEAD + shardFrag,
    defines: { MODE: MODE[key] }, transparent: true, depthWrite: false, toneMapped: false,
  }));
  const m = new THREE.Mesh(geo, mat);
  m.frustumCulled = false;
  m.renderOrder = 4;
  return m;
}

// ======================================================================= COMPOSITION
// Rarer mutations stack more layers.
const LAYERS = {
  gold:    ['halo', 'particles', 'ribbons'],
  rainbow: ['halo', 'particles', 'ribbons'],
  diamond: ['halo', 'particles', 'shards'],
  toxic:   ['halo', 'particles', 'ribbons'],
  galaxy:  ['halo', 'particles', 'ribbons'],
  void:    ['halo', 'particles', 'ribbons', 'shards'],
};
const BUILD = { halo: haloLayer, particles: particleLayer, ribbons: ribbonLayer, shards: shardLayer };

/** Create the effect group for a mutation. Returns null for mutations without effects. */
export function createMutationEffect(key, { lite = false } = {}) {
  const layers = LAYERS[key];
  if (!layers) return null;
  const g = new THREE.Group();
  g.name = `mutationFX:${key}`;
  for (const l of layers) g.add(BUILD[l](key, lite));
  return g;
}

/** Pre-compile every mutation shader so the first switch doesn't stutter. */
export function warmupMutationShaders(renderer, scene, camera) {
  const tmp = new THREE.Group();
  for (const k of Object.keys(LAYERS)) { const fx = createMutationEffect(k); fx.position.set(0, -999, 0); tmp.add(fx); }
  scene.add(tmp);
  try { renderer.compile(scene, camera); } finally { scene.remove(tmp); }
}
