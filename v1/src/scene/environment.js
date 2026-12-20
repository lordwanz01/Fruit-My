// FRUIT MY V1 — premium futuristic tropical garden environment (fixed lighting).
//
// Everything here is static or animated on the GPU. Props are merged per material
// and grass/flowers are instanced, so the whole island costs ~25 draw calls.
// Fruits, platforms, character and pet live in their own modules.
import * as THREE from 'three';
import { getMaterial } from '../../../fruitmy/src/core/materials.js';
import {
  blob, leaf, sweep, ball, merge, xf, paint, glowPaint, ensureAttrs, rosette,
  fbm, noise3, rng, mixc, col, clamp, lerp, smoothstep, TAU,
} from '../../../fruitmy/src/core/kit.js';
import { PLAZA_RADIUS, PLAZA_TOP, PLOT_RING, PLOTS, SOCKET_RADIUS, ISLAND_RADIUS, WATER_Y } from './layout.js';

const ramp = (cs, t) => { t = clamp(t) * (cs.length - 1); const i = Math.min(cs.length - 2, Math.floor(t)); return mixc(cs[i], cs[i + 1], t - i); };

export const SKY = {
  zenith: '#3f8fd6', mid: '#8fd3ee', horizon: '#ffe9cf', fog: '#cdebea',
  sunDir: new THREE.Vector3(-0.45, 0.62, -0.64).normalize(),
};

export const PALETTE = {
  grass: ['#6a9562', '#86a96f', '#a9bd88'],
  foliage: ['#1f6b4a', '#2f8a57', '#6fbf6a'],
  stone: '#ece6d8', stoneDark: '#cfc6b2', metal: '#3a4350', led: '#62f2e6',
};

const GLSL_NOISE = /* glsl */`
  float v1h(vec2 p){ return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
  float v1n(vec2 p){ vec2 i = floor(p), f = fract(p); vec2 u = f*f*(3.0-2.0*f);
    return mix(mix(v1h(i), v1h(i+vec2(1,0)), u.x), mix(v1h(i+vec2(0,1)), v1h(i+vec2(1,1)), u.x), u.y); }`;

// ------------------------------------------------------------------ sky, clouds, water
function createSky() {
  const mat = new THREE.ShaderMaterial({
    side: THREE.BackSide, depthWrite: false, fog: false,
    uniforms: { uZenith: { value: col(SKY.zenith) }, uMid: { value: col(SKY.mid) }, uHorizon: { value: col(SKY.horizon) }, uSun: { value: SKY.sunDir } },
    vertexShader: /* glsl */`varying vec3 vDir; void main(){ vDir = normalize(position); vec4 p = projectionMatrix * modelViewMatrix * vec4(position,1.0); gl_Position = p.xyww; }`,
    fragmentShader: /* glsl */`
      uniform vec3 uZenith, uMid, uHorizon, uSun; varying vec3 vDir;
      void main(){
        float y = vDir.y;
        vec3 c = mix(uHorizon, uMid, smoothstep(-0.02, 0.3, y));
        c = mix(c, uZenith, smoothstep(0.28, 0.95, y));
        float s = max(dot(normalize(vDir), uSun), 0.0);
        c += vec3(1.0, 0.88, 0.66) * (pow(s, 900.0) * 1.6 + pow(s, 18.0) * 0.22 + pow(s, 4.0) * 0.06);
        gl_FragColor = vec4(c, 1.0);
        #include <colorspace_fragment>
      }`,
  });
  const m = new THREE.Mesh(new THREE.SphereGeometry(400, 32, 16), mat);
  m.renderOrder = -10; m.frustumCulled = false; m.name = 'sky';
  return m;
}

function cloudTexture(seed) {
  const c = document.createElement('canvas'); c.width = 256; c.height = 128;
  const x = c.getContext('2d'); const r = rng(seed);
  for (let i = 0; i < 16; i++) {
    const cx = 40 + r() * 176, cy = 70 + (r() - 0.5) * 30, rad = 22 + r() * 30;
    const g = x.createRadialGradient(cx, cy - rad * 0.2, 0, cx, cy, rad);
    g.addColorStop(0, 'rgba(255,255,255,0.95)'); g.addColorStop(0.6, 'rgba(255,250,244,0.55)'); g.addColorStop(1, 'rgba(255,245,235,0)');
    x.fillStyle = g; x.beginPath(); x.arc(cx, cy, rad, 0, TAU); x.fill();
  }
  // soft lavender underside
  const u = x.createLinearGradient(0, 60, 0, 128); u.addColorStop(0, 'rgba(0,0,0,0)'); u.addColorStop(1, 'rgba(180,190,230,0.35)');
  x.globalCompositeOperation = 'source-atop'; x.fillStyle = u; x.fillRect(0, 0, 256, 128);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace;
  return t;
}
function createClouds() {
  const g = new THREE.Group(); g.name = 'clouds';
  const texs = [cloudTexture(3), cloudTexture(9), cloudTexture(21)];
  const r = rng(77);
  for (let i = 0; i < 9; i++) {
    const a = (i / 9) * TAU + r() * 0.5, d = 150 + r() * 60;
    const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: texs[i % 3], transparent: true, depthWrite: false, fog: false, opacity: 0.85 }));
    s.position.set(Math.cos(a) * d, 14 + r() * 26, Math.sin(a) * d);
    const w = 50 + r() * 40; s.scale.set(w, w * 0.45, 1);
    s.renderOrder = -9;
    g.add(s);
  }
  return g;
}

function createWater(time) {
  const mat = new THREE.ShaderMaterial({
    fog: false,
    uniforms: { uTime: time, uIsland: { value: ISLAND_RADIUS + 0.25 }, uShallow: { value: col('#5fd3c6') }, uDeep: { value: col('#1f86a8') }, uFar: { value: col(SKY.fog) } },
    vertexShader: /* glsl */`varying vec3 vW; void main(){ vec4 w = modelMatrix * vec4(position,1.0); vW = w.xyz; gl_Position = projectionMatrix * viewMatrix * w; }`,
    fragmentShader: /* glsl */`
      uniform float uTime, uIsland; uniform vec3 uShallow, uDeep, uFar; varying vec3 vW;
      ${GLSL_NOISE}
      void main(){
        float r = length(vW.xz), a = atan(vW.z, vW.x), d = r - uIsland;
        vec3 c = mix(uShallow, uDeep, smoothstep(0.0, 30.0, d));
        float caust = v1n(vW.xz * 0.9 + uTime * 0.25) * v1n(vW.xz * 1.3 - uTime * 0.2);
        c += vec3(0.6, 1.0, 0.95) * smoothstep(0.32, 0.6, caust) * 0.18 * (1.0 - smoothstep(0.0, 10.0, d));
        float glint = smoothstep(0.86, 1.0, v1n(vW.xz * 2.5 + vec2(uTime * 0.6, -uTime * 0.4))) * (1.0 - smoothstep(5.0, 70.0, d));
        c += vec3(1.0) * glint * 0.28;
        float edge = 0.5 + 0.22 * sin(a * 9.0 + uTime * 0.8) + 0.12 * sin(a * 23.0 - uTime * 1.2);
        float foam = smoothstep(edge + 0.55, edge, d) * smoothstep(-0.5, 0.05, d);
        float foam2 = smoothstep(0.14, 0.0, abs(d - 1.7 - 0.4 * sin(uTime * 0.6 + a * 5.0))) * 0.35;
        c = mix(c, vec3(1.0, 0.99, 0.96), clamp(foam + foam2, 0.0, 1.0) * 0.75);
        c = mix(c, uFar, smoothstep(30.0, 170.0, r));
        gl_FragColor = vec4(c, 1.0);
        #include <colorspace_fragment>
      }`,
  });
  const m = new THREE.Mesh(new THREE.CircleGeometry(420, 72).rotateX(-Math.PI / 2), mat);
  m.position.y = WATER_Y; m.name = 'water'; m.renderOrder = -5;
  return m;
}

function createMountains() {
  const ringGeo = (R, n, hMin, hMax, seed, cBase, cTop) => {
    const pos = [], cols = [], idx = [];
    const c0 = col(cBase), c1 = col(cTop);
    for (let i = 0; i <= n; i++) {
      const a = (i / n) * TAU;
      const h = hMin + (hMax - hMin) * Math.pow(clamp(fbm(Math.cos(a) * 2.2 + seed, seed, Math.sin(a) * 2.2, 4)), 1.5) * 1.8;
      const x = Math.cos(a), z = Math.sin(a);
      pos.push(x * R * 1.05, WATER_Y - 0.5, z * R * 1.05, x * R, h, z * R);
      cols.push(c0.r, c0.g, c0.b, c1.r, c1.g, c1.b);
      if (i < n) { const k = i * 2; idx.push(k, k + 2, k + 1, k + 1, k + 2, k + 3); }
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    g.setAttribute('color', new THREE.Float32BufferAttribute(cols, 3));
    g.setIndex(idx);
    return g;
  };
  const mat = new THREE.MeshBasicMaterial({ vertexColors: true, side: THREE.DoubleSide, fog: true });
  const g = new THREE.Group(); g.name = 'mountains';
  g.add(new THREE.Mesh(ringGeo(160, 180, 6, 28, 3.1, '#c8e6e6', '#a6cfd9'), mat), new THREE.Mesh(ringGeo(100, 160, 2, 13, 7.7, '#b7dcd0', '#86b9ab'), mat));
  return g;
}

// ------------------------------------------------------------------ ground (island)
function createIsland(occluders, time) {
  const prof = [];
  for (let r = 0; r <= 12.9; r += 0.35) prof.push([r, 0]);
  prof.push([13.4, -0.03], [13.9, -0.14], [14.4, -0.44], [14.8, -0.85], [14.8, -1.3], [14.0, -2.1], [11.5, -3], [6, -3.6], [0, -3.8]);
  prof.reverse(); // lathe normals face outward when the profile runs bottom → top
  let g = new THREE.LatheGeometry(prof.map(([x, y]) => new THREE.Vector2(x, y)), 160);
  g = ensureAttrs(g);
  const p = g.attributes.position;
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i), y = p.getY(i), z = p.getZ(i), r = Math.hypot(x, z);
    if (r > 13.0) {
      const k = 1 + (fbm(x * 0.18, y * 0.3, z * 0.18, 3) - 0.5) * 0.12 * smoothstep(13.0, 14.2, r);
      p.setX(i, x * k); p.setZ(i, z * k);
    }
  }
  g.computeVertexNormals();
  const sand = col('#f1dcae'), wetSand = col('#cfb07a'), rock = col('#6f6253');
  const grassMask = new Float32Array(p.count);
  const ao = (x, z) => {
    let k = 1;
    for (const o of occluders) {
      const d = Math.hypot(x - o.x, z - o.z) / o.r;
      if (d < 2.2) k *= 1 - o.k * Math.exp(-d * d * 1.6);
    }
    return k;
  };
  paint(g, (q, n, i) => {
    const r = Math.hypot(q.x, q.z);
    if (q.y < -0.6) return mixc(rock, '#3e3a44', clamp((-q.y - 0.6) / 2));
    if (r > 13.05 || q.y < -0.05) return sand.clone().lerp(wetSand, clamp(-q.y / 0.6));
    grassMask[i] = 1 - smoothstep(12.4, 13.05, r);
    const n1 = fbm(q.x * 0.16, 0, q.z * 0.16, 3);
    const c = ramp(PALETTE.grass, smoothstep(0.3, 0.72, n1));
    // greener, richer rings near the plots (watered soil), warmer near the beach
    c.lerp(col('#6b9a63'), 0.2 * smoothstep(PLOT_RING + 2.5, PLOT_RING, r) * smoothstep(PLOT_RING - 3.5, PLOT_RING - 1, r));
    c.lerp(sand, smoothstep(12.3, 13.05, r));
    return c.multiplyScalar(ao(q.x, q.z));
  });
  g.setAttribute('aGrass', new THREE.Float32BufferAttribute(grassMask, 1));
  const mat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.95, metalness: 0 });
  mat.onBeforeCompile = (sh) => {
    sh.uniforms.uTime = time;
    sh.vertexShader = sh.vertexShader
      .replace('#include <common>', '#include <common>\nattribute float aGrass; varying float vGrass; varying vec3 vWP;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvGrass = aGrass; vWP = (modelMatrix * vec4(transformed, 1.0)).xyz;');
    sh.fragmentShader = sh.fragmentShader
      .replace('#include <common>', `#include <common>\nvarying float vGrass; varying vec3 vWP;\n${GLSL_NOISE}`)
      .replace('#include <color_fragment>', `#include <color_fragment>
        vec2 gp = vWP.xz;
        float big = v1n(gp * 0.45), mid = v1n(gp * 2.1), fine = v1h(floor(gp * 22.0));
        float blades = smoothstep(0.55, 1.0, v1n(vec2(gp.x * 9.0, gp.y * 9.0) + v1n(gp * 3.0) * 2.0));
        vec3 gcol = diffuseColor.rgb * (0.9 + big * 0.16 + (mid - 0.5) * 0.12 + (fine - 0.5) * 0.06);
        gcol = mix(gcol, gcol * vec3(1.12, 1.16, 0.95), blades * 0.35);
        vec3 scol = diffuseColor.rgb * (0.94 + (fine - 0.5) * 0.08 + (mid - 0.5) * 0.06);
        diffuseColor.rgb = mix(scol, gcol, vGrass);`);
  };
  mat.customProgramCacheKey = () => 'v1-ground';
  const m = new THREE.Mesh(g, mat);
  m.name = 'island'; m.receiveShadow = true;
  return m;
}

// ------------------------------------------------------------------ textures
function pavingTexture() {
  const W = 512, H = 256, c = document.createElement('canvas'); c.width = W; c.height = H;
  const x = c.getContext('2d'); const r = rng(5);
  x.fillStyle = '#8f9c80'; x.fillRect(0, 0, W, H); // mossy grout
  const rows = 3, rh = H / rows;
  for (let j = 0; j < rows; j++) {
    let cx = (j % 2) * -40;
    while (cx < W) {
      const w = 70 + r() * 70;
      const shade = 0.9 + r() * 0.12;
      const base = col(PALETTE.stone).multiplyScalar(shade).lerp(col('#f6e7c6'), r() * 0.35);
      x.fillStyle = `#${base.getHexString()}`;
      roundRect(x, cx + 3, j * rh + 3, w - 6, rh - 6, 12); x.fill();
      // top highlight + speckles
      x.fillStyle = 'rgba(255,255,255,0.18)'; roundRect(x, cx + 6, j * rh + 5, w - 12, 8, 4); x.fill();
      for (let k = 0; k < 14; k++) { x.fillStyle = `rgba(120,110,90,${0.08 + r() * 0.1})`; x.fillRect(cx + 6 + r() * (w - 12), j * rh + 6 + r() * (rh - 12), 2, 2); }
      cx += w;
    }
  }
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace;
  t.wrapS = t.wrapT = THREE.RepeatWrapping; t.anisotropy = 4;
  return t;
}
function roundRect(x, a, b, w, h, r) { x.beginPath(); x.moveTo(a + r, b); x.arcTo(a + w, b, a + w, b + h, r); x.arcTo(a + w, b + h, a, b + h, r); x.arcTo(a, b + h, a, b, r); x.arcTo(a, b, a + w, b, r); x.closePath(); }

function plazaTexture() {
  const S = 1024, C = S / 2, c = document.createElement('canvas'); c.width = c.height = S;
  const x = c.getContext('2d'); const r = rng(11);
  x.fillStyle = '#9aa58c'; x.fillRect(0, 0, S, S);
  // radial paving rings
  const rings = [[0.0, 0.16, 1], [0.17, 0.3, 10], [0.31, 0.44, 16], [0.45, 0.6, 22], [0.61, 0.74, 28], [0.75, 0.88, 34], [0.89, 0.985, 40]];
  for (const [r0, r1, n] of rings) {
    for (let i = 0; i < n; i++) {
      const a0 = (i / n) * TAU + 0.004 * n, a1 = ((i + 1) / n) * TAU - 0.004 * n * (n > 1);
      const base = col(PALETTE.stone).multiplyScalar(0.9 + r() * 0.12).lerp(col('#f8ecd2'), r() * 0.3);
      x.fillStyle = `#${base.getHexString()}`;
      x.beginPath();
      if (n === 1) x.arc(C, C, r1 * C, 0, TAU);
      else { x.arc(C, C, r1 * C - 3, a0, a1); x.arc(C, C, r0 * C + 3, a1, a0, true); }
      x.closePath(); x.fill();
    }
  }
  // metal inlays
  const inlay = (rad, w, s) => { x.beginPath(); x.arc(C, C, rad * C, 0, TAU); x.lineWidth = w; x.strokeStyle = s; x.stroke(); };
  inlay(0.165, 7, '#c9a65a'); inlay(0.445, 5, '#c9a65a'); inlay(0.745, 4, '#5fd9cf'); inlay(0.99, 10, '#495462');
  // spokes toward plots (texture u→x, v→z)
  for (const p of PLOTS) {
    const dx = Math.cos(p.angle), dz = Math.sin(p.angle);
    x.beginPath(); x.moveTo(C + dx * C * 0.46, C + dz * C * 0.46); x.lineTo(C + dx * C * 0.98, C + dz * C * 0.98);
    x.lineWidth = 5; x.strokeStyle = '#c9a65a'; x.stroke();
    x.beginPath(); x.arc(C + dx * C * 0.745, C + dz * C * 0.745, 11, 0, TAU); x.fillStyle = '#5fd9cf'; x.fill();
  }
  // emblem: stylised leaf in a circle
  x.save(); x.translate(C, C); x.rotate(-Math.PI / 4);
  x.fillStyle = 'rgba(60,140,110,0.85)';
  x.beginPath(); x.moveTo(-C * 0.12, 0); x.quadraticCurveTo(0, -C * 0.1, C * 0.12, 0); x.quadraticCurveTo(0, C * 0.1, -C * 0.12, 0); x.fill();
  x.strokeStyle = '#e9d8a6'; x.lineWidth = 4; x.beginPath(); x.moveTo(-C * 0.11, 0); x.lineTo(C * 0.11, 0); x.stroke();
  x.restore();
  // lettering
  x.save(); x.translate(C, C);
  x.font = '600 40px Fredoka, system-ui, sans-serif'; x.fillStyle = 'rgba(80,90,80,0.55)'; x.textAlign = 'center'; x.textBaseline = 'middle';
  const text = 'FRUIT MY · TROPICAL GARDEN · FRUIT MY · TROPICAL GARDEN · ';
  for (let i = 0; i < text.length; i++) { const a = (i / text.length) * TAU; x.save(); x.rotate(a); x.translate(0, -C * 0.37); x.fillText(text[i], 0, 0); x.restore(); }
  x.restore();
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8;
  return t;
}

// ------------------------------------------------------------------ plaza
function ledFlowMaterial(time, color, { speed = 0.25, dashes = 24, base = 0.35 } = {}) {
  return new THREE.ShaderMaterial({
    uniforms: { uTime: time, uColor: { value: col(color) }, uSpeed: { value: speed }, uDash: { value: dashes }, uBase: { value: base } },
    vertexShader: /* glsl */`attribute float aT; varying float vT; void main(){ vT = aT; gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); }`,
    fragmentShader: /* glsl */`uniform float uTime, uSpeed, uDash, uBase; uniform vec3 uColor; varying float vT;
      void main(){ float f = fract(vT * uDash - uTime * uSpeed * uDash * 0.1); float pulse = smoothstep(0.0, 0.25, f) * smoothstep(1.0, 0.55, f);
        gl_FragColor = vec4(uColor * (uBase + pulse * 1.1), 1.0); }`,
  });
}
/** Torus around Y with an aT attribute = angle 0..1 (for flowing light). */
function ledRing(radius, tube, y, seg = 160) {
  const g = new THREE.TorusGeometry(radius, tube, 6, seg).rotateX(Math.PI / 2).translate(0, y, 0);
  const p = g.attributes.position, t = new Float32Array(p.count);
  for (let i = 0; i < p.count; i++) t[i] = (Math.atan2(p.getZ(i), p.getX(i)) / TAU + 1) % 1;
  g.setAttribute('aT', new THREE.BufferAttribute(t, 1));
  g.deleteAttribute('uv');
  return g;
}

function createPlaza(time) {
  const group = new THREE.Group(); group.name = 'plaza';
  const R = PLAZA_RADIUS, T = PLAZA_TOP;
  const lath = (pts, seg = 128) => new THREE.LatheGeometry(pts.map(([a, b]) => new THREE.Vector2(a, b)), seg);
  // stone step + metal rim
  const stoneMat = new THREE.MeshStandardMaterial({ color: '#e4dccb', roughness: 0.7 });
  const base = new THREE.Mesh(lath([[R + 0.55, -0.02], [R + 0.5, 0.06], [R + 0.25, 0.08], [R + 0.2, 0.1]]), stoneMat);
  const rimMat = new THREE.MeshStandardMaterial({ color: PALETTE.metal, roughness: 0.32, metalness: 0.9 });
  const rim = new THREE.Mesh(lath([[R + 0.2, 0.08], [R + 0.18, T - 0.02], [R + 0.08, T + 0.02], [R - 0.02, T + 0.02], [R - 0.05, T]]), rimMat);
  const top = new THREE.CircleGeometry(R - 0.04, 128).rotateX(-Math.PI / 2);
  const uv = top.attributes.uv;
  const topMesh = new THREE.Mesh(top, new THREE.MeshStandardMaterial({ map: plazaTexture(), roughness: 0.62 }));
  topMesh.position.y = T;
  for (const m of [base, rim, topMesh]) m.receiveShadow = true;
  // flowing LED ring in the rim groove
  const led = new THREE.Mesh(ledRing(R + 0.13, 0.022, T + 0.015), ledFlowMaterial(time, PALETTE.led, { speed: 0.12, dashes: 36, base: 0.5 }));
  group.add(base, rim, topMesh, led);
  // soft holo ring under the character
  const holo = new THREE.Mesh(new THREE.RingGeometry(0.9, 1.5, 96, 1).rotateX(-Math.PI / 2), new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, fog: false,
    uniforms: { uTime: time },
    vertexShader: /* glsl */`varying vec2 vP; void main(){ vP = position.xz; gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); }`,
    fragmentShader: /* glsl */`uniform float uTime; varying vec2 vP;
      void main(){ float r = length(vP), a = atan(vP.y, vP.x);
        float l1 = smoothstep(0.03, 0.0, abs(r - 1.02)) * 0.7;
        float l2 = smoothstep(0.025, 0.0, abs(r - 1.4)) * step(0.45, fract(a * 3.0 / 3.1416 + uTime * 0.08));
        float sw = pow(fract(a / 6.2831 - uTime * 0.12), 8.0) * smoothstep(1.5, 1.0, r) * smoothstep(0.9, 1.05, r);
        gl_FragColor = vec4(vec3(0.38, 0.95, 0.9) * (l1 + l2 * 0.6 + sw * 0.35), 1.0); }`,
  }));
  holo.position.y = T + 0.01; holo.renderOrder = 2;
  group.add(holo);
  return group;
}

// ------------------------------------------------------------------ paths + plot pedestals
function createPathsAndPedestals(time) {
  const paver = [], ledG = [], stone = [], metalParts = [], glowParts = [], soil = [];
  const pathW = 1.1;
  for (const p of PLOTS) {
    const r0 = PLAZA_RADIUS + 0.4, r1 = PLOT_RING - SOCKET_RADIUS - 0.15, len = r1 - r0, mid = (r0 + r1) / 2;
    const ca = Math.cos(p.angle), sa = Math.sin(p.angle);
    // paver strip (UV scaled along length so stones keep their size)
    const slab = new THREE.BoxGeometry(len, 0.06, pathW);
    const uv = slab.attributes.uv;
    for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) * len / 2.2, uv.getY(i));
    slab.rotateY(-p.angle).translate(ca * mid, 0.03, sa * mid);
    paver.push(slab);
    // LED strips along both edges, aT runs plaza → plot so light flows outward
    for (const side of [-1, 1]) {
      const line = new THREE.BoxGeometry(len, 0.025, 0.045, 24, 1, 1);
      const lp = line.attributes.position, t = new Float32Array(lp.count);
      for (let i = 0; i < lp.count; i++) t[i] = (lp.getX(i) / len + 0.5) * len / 3;
      line.setAttribute('aT', new THREE.BufferAttribute(t, 1));
      line.deleteAttribute('uv'); line.deleteAttribute('normal');
      const ox = -sa * (pathW / 2 + 0.02) * side, oz = ca * (pathW / 2 + 0.02) * side;
      line.rotateY(-p.angle).translate(ca * mid + ox, 0.05, sa * mid + oz);
      ledG.push(line);
    }
    // pedestal: stone ring + gunmetal bevel + 4 tech nodes
    const ped = ensureAttrs(new THREE.LatheGeometry([[SOCKET_RADIUS + 0.38, -0.02], [SOCKET_RADIUS + 0.32, 0.07], [SOCKET_RADIUS + 0.12, 0.1], [SOCKET_RADIUS + 0.08, 0.06]].map(([a, b]) => new THREE.Vector2(a, b)), 64));
    paint(ped, () => col(PALETTE.stone));
    stone.push(xf(ped, { p: [p.x, 0, p.z] }));
    const bevel = ensureAttrs(new THREE.LatheGeometry([[SOCKET_RADIUS + 0.09, 0.06], [SOCKET_RADIUS + 0.04, 0.14], [SOCKET_RADIUS - 0.08, 0.14], [SOCKET_RADIUS - 0.14, 0.02]].map(([a, b]) => new THREE.Vector2(a, b)), 64));
    paint(bevel, (q) => (q.y > 0.12 ? col('#56616f') : col(PALETTE.metal)));
    metalParts.push(xf(bevel, { p: [p.x, 0, p.z] }));
    for (let k = 0; k < 4; k++) {
      const a = p.angle + Math.PI / 4 + (k * Math.PI) / 2;
      const nx = p.x + Math.cos(a) * (SOCKET_RADIUS + 0.2), nz = p.z + Math.sin(a) * (SOCKET_RADIUS + 0.2);
      const box = ensureAttrs(new THREE.BoxGeometry(0.2, 0.12, 0.32)); paint(box, () => col('#47505d'));
      metalParts.push(xf(box, { p: [nx, 0.1, nz], r: [0, -a, 0] }));
      const tip = ensureAttrs(new THREE.BoxGeometry(0.1, 0.03, 0.22)); paint(tip, () => col(PALETTE.led)); glowPaint(tip, () => 1);
      glowParts.push(xf(tip, { p: [nx, 0.17, nz], r: [0, -a, 0] }));
    }
    const disc = ensureAttrs(new THREE.CircleGeometry(SOCKET_RADIUS - 0.1, 48).rotateX(-Math.PI / 2));
    paint(disc, (q) => mixc('#3f2e24', '#5a4130', fbm(q.x * 2 + p.x, 0, q.z * 2 + p.z, 2)));
    soil.push(xf(disc, { p: [p.x, 0.02, p.z] }));
  }
  const pavMat = new THREE.MeshStandardMaterial({ map: pavingTexture(), roughness: 0.75 });
  const paths = new THREE.Mesh(merge0(paver), pavMat); paths.receiveShadow = true;
  const leds = new THREE.Mesh(merge0(ledG), ledFlowMaterial(time, PALETTE.led, { speed: 0.6, dashes: 1, base: 0.25 }));
  return { paths, leds, stone, metalParts, glowParts, soil };
}
function merge0(list) { return list.length === 1 ? list[0] : mergeNoAttrs(list); }
function mergeNoAttrs(list) {
  // merge geometries that share the same attribute set
  const g = new THREE.BufferGeometry();
  const names = Object.keys(list[0].attributes);
  let vCount = 0, iCount = 0;
  for (const l of list) { vCount += l.attributes.position.count; iCount += l.index ? l.index.count : l.attributes.position.count; }
  for (const n of names) {
    const sz = list[0].attributes[n].itemSize, arr = new Float32Array(vCount * sz);
    let o = 0; for (const l of list) { arr.set(l.attributes[n].array, o); o += l.attributes[n].array.length; }
    g.setAttribute(n, new THREE.BufferAttribute(arr, sz));
  }
  const idx = new Uint32Array(iCount); let o = 0, base = 0;
  for (const l of list) { const ii = l.index.array; for (let i = 0; i < ii.length; i++) idx[o++] = ii[i] + base; base += l.attributes.position.count; }
  g.setIndex(new THREE.BufferAttribute(idx, 1));
  return g;
}

// ------------------------------------------------------------------ vegetation + props
function palm(seed, h) {
  const r = rng(seed);
  const lean = 0.3 + r() * 0.45, yaw = r() * TAU;
  const dir = new THREE.Vector3(Math.cos(yaw), 0, Math.sin(yaw));
  const path = (u) => new THREE.Vector3(dir.x * lean * u * u * h * 0.45, u * h, dir.z * lean * u * u * h * 0.45);
  const trunk = sweep({
    path, seg: 28, radial: 10,
    radius: (u) => lerp(0.22, 0.12, u) * (1 + 0.09 * Math.pow(Math.abs(Math.sin(u * 46)), 3)),
    color: (u) => mixc('#7d5a3e', '#b89068', (Math.pow(Math.abs(Math.sin(u * 46)), 3)) * 0.7 + u * 0.25),
  });
  const top = path(1);
  const frond = leaf({ len: h * 0.5, width: 0.32, segL: 18, segW: 4, fold: 0.5, curl: 0.5, droop: -0.4, lobes: 9, lobeDepth: 0.12, base: '#2f8a57', edge: '#1b6142', rib: '#b6dc84' });
  const young = leaf({ len: h * 0.33, width: 0.26, segL: 12, segW: 3, fold: 0.5, curl: 0.3, droop: -0.2, base: '#4f9f5b', edge: '#24754a', rib: '#d2eea0' });
  const fronds = xf(merge([
    rosette({ count: 11, tilt: 0.82, proto: frond, jitter: 0.45, seed }),
    rosette({ count: 4, tilt: 0.42, proto: young, jitter: 0.5, seed: seed + 1, yaw0: 0.4 }),
  ]), { p: top.toArray(), r: [0, r() * TAU, 0] });
  const nuts = [];
  for (let i = 0; i < 3; i++) {
    const a = (i / 3) * TAU + r();
    nuts.push(xf(ball({ r: 0.15, color: i === 1 ? '#b9c86a' : '#7fa448', detail: 2 }), { p: [top.x + Math.cos(a) * 0.17, top.y - 0.16, top.z + Math.sin(a) * 0.17] }));
  }
  // tech ring on the trunk
  const band = ensureAttrs(new THREE.TorusGeometry(lerp(0.22, 0.12, 0.3) + 0.02, 0.022, 4, 20).rotateX(Math.PI / 2));
  paint(band, () => col(PALETTE.led)); glowPaint(band, () => 1);
  return { stem: trunk, leaf: fronds, satin: merge(nuts), glow: xf(band, { p: path(0.3).toArray() }) };
}

function shrub(seed, s) {
  const r = rng(seed), parts = [];
  const n = 3 + Math.floor(r() * 3);
  for (let i = 0; i < n; i++) {
    const rr = s * (0.5 + r() * 0.5), a = r() * TAU, d = i ? s * 0.5 : 0;
    parts.push(xf(blob({
      detail: lowDetail ? 4 : 6,
      shape: (v) => v.multiplyScalar(1 + (noise3(v.x * 2.5 + seed, v.y * 2.5, v.z * 2.5) - 0.5) * 0.22).multiply(new THREE.Vector3(1, 0.85, 1)),
      color: (dir) => ramp(PALETTE.foliage, clamp(dir.y * 0.55 + 0.45)),
    }), { p: [Math.cos(a) * d, rr * 0.62, Math.sin(a) * d], s: rr }));
  }
  return merge(parts);
}
function fern(seed, s = 1) {
  const proto = leaf({ len: 0.9 * s, width: 0.17 * s, segL: 14, segW: 3, fold: 0.3, curl: 0.55, lobes: 14, lobeDepth: 0.35, base: '#3f9659', edge: '#1f6b45', rib: '#a9d98a' });
  return rosette({ count: 8, tilt: 0.75, proto, jitter: 0.5, seed });
}
function bigLeaf(seed) {
  const proto = leaf({ len: 1.05, width: 0.48, segL: 14, segW: 4, fold: 0.3, curl: 0.45, base: '#2f8a5a', edge: '#176044', rib: '#a3dc8a', lobes: 3, lobeDepth: 0.12 });
  return rosette({ count: 5, tilt: 0.9, proto, jitter: 0.5, seed });
}
function rock(seed, s) {
  return xf(blob({
    detail: lowDetail ? 3 : 5,
    shape: (v) => v.multiplyScalar(1 + (noise3(v.x * 1.7 + seed, v.y * 1.7, v.z * 1.7) - 0.5) * 0.45).multiply(new THREE.Vector3(1, 0.62, 1)),
    color: (d) => (d.y > 0.62 ? mixc('#6f9460', '#7f9f68', d.y) : ramp(['#5f676c', '#8b9294', '#b9bfbd'], clamp(d.y * 0.5 + 0.5))),
  }), { s, p: [0, s * 0.18, 0] });
}
function lampPost() {
  const path = (u) => new THREE.Vector3(Math.sin(u * 1.6) * 0.28 * u, u * 1.25, 0);
  const post = sweep({ path, seg: 16, radial: 8, radius: (u) => lerp(0.06, 0.035, u), color: () => col('#4a5462') });
  const foot = ensureAttrs(new THREE.CylinderGeometry(0.13, 0.17, 0.12, 16)); paint(foot, () => col('#3a4350'));
  const tip = path(1);
  const shade = xf(ball({ r: 0.14, color: '#e8ecef', detail: 2, sy: 0.4 }), { p: [tip.x + 0.04, tip.y + 0.05, 0] });
  const orb = ball({ r: 0.11, color: '#fff3d6', detail: 2 }); glowPaint(orb, () => 1);
  return { chrome: merge([post, xf(foot, { p: [0, 0.06, 0] })]), pearl: shade, glow: xf(orb, { p: [tip.x + 0.04, tip.y - 0.06, 0] }) };
}

function grassTuft() {
  const pos = [], cols = [], idx = [];
  const blades = 7, segs = 2;
  for (let b = 0; b < blades; b++) {
    const a = (b / blades) * TAU + b * 0.7, lean = 0.15 + (b % 3) * 0.08, h = 0.16 + ((b * 37) % 10) / 80, w = 0.035;
    const ca = Math.cos(a), sa = Math.sin(a);
    const base = pos.length / 3;
    for (let s = 0; s <= segs; s++) {
      const u = s / segs, ww = w * (1 - u * 0.9);
      const cx = ca * (0.04 + lean * u * u * h), cz = sa * (0.04 + lean * u * u * h), y = u * h;
      pos.push(cx - sa * ww, y, cz + ca * ww, cx + sa * ww, y, cz - ca * ww);
      const c = mixc('#557a52', '#b5c98f', u);
      cols.push(c.r, c.g, c.b, c.r, c.g, c.b);
      if (s < segs) { const k = base + s * 2; idx.push(k, k + 1, k + 2, k + 1, k + 3, k + 2); }
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('color', new THREE.Float32BufferAttribute(cols, 3));
  g.setIndex(idx); g.computeVertexNormals();
  // normals point up so tufts light like the ground beneath
  const n = g.attributes.normal; for (let i = 0; i < n.count; i++) n.setXYZ(i, 0, 1, 0);
  return g;
}
function swayMaterial(time, opts) {
  const m = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.85, side: THREE.DoubleSide, ...opts });
  m.onBeforeCompile = (sh) => {
    sh.uniforms.uTime = time;
    sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nuniform float uTime;')
      .replace('#include <begin_vertex>', `#include <begin_vertex>
        vec3 ip = vec3(instanceMatrix[3][0], 0.0, instanceMatrix[3][2]);
        float sw = sin(uTime * 1.6 + ip.x * 0.7 + ip.z * 0.5) * 0.5 + sin(uTime * 2.7 + ip.x * 1.3) * 0.25;
        transformed.x += sw * 0.09 * position.y * position.y * 6.0;
        transformed.z += sw * 0.05 * position.y * position.y * 6.0;`);
  };
  m.customProgramCacheKey = () => 'v1-sway';
  return m;
}
function flowerHead() {
  const petal = leaf({ len: 0.11, width: 0.07, segL: 3, segW: 1, fold: 0.15, curl: 0.5, base: '#ffffff', edge: '#f4f4f4', rib: '#ffffff' });
  const head = merge([rosette({ count: 5, tilt: 1.2, proto: petal }), ball({ r: 0.03, color: '#ffe38a', detail: 0 })]);
  return head;
}

// ------------------------------------------------------------------ placement helpers
function freeSpot(x, z, margin = 0) {
  const r = Math.hypot(x, z);
  if (r < PLAZA_RADIUS + 0.95 + margin) return false;
  for (const p of PLOTS) {
    if (Math.hypot(x - p.x, z - p.z) < SOCKET_RADIUS + 0.75 + margin) return false;
    const t = x * Math.cos(p.angle) + z * Math.sin(p.angle);
    const perp = Math.abs(-x * Math.sin(p.angle) + z * Math.cos(p.angle));
    if (t > 0 && t < PLOT_RING && perp < 0.85 + margin) return false;
  }
  return true;
}

function floatingIslets() {
  const parts = { matte: [], leaf: [], stem: [], glow: [], satin: [] };
  const spots = [[-40, 12, -42, 3.2], [46, 16, -32, 2.4], [-56, 9, 8, 2.0], [32, 10, -64, 2.8]];
  spots.forEach(([x, y, z, s], i) => {
    parts.matte.push(xf(blob({
      detail: 5,
      shape: (v) => { const k = v.y > 0 ? 0.32 : 1.25 + (noise3(v.x * 2, v.y * 2 + i, v.z * 2) - 0.5) * 0.6; return new THREE.Vector3(v.x, v.y * k, v.z).multiplyScalar(1 + (noise3(v.x * 3 + i, v.y * 3, v.z * 3) - 0.5) * 0.16); },
      color: (d) => (d.y > 0.2 ? ramp(['#5d9455', '#8fb874'], d.y) : ramp(['#433d4a', '#8a7865'], clamp(d.y + 1))),
    }), { p: [x, y, z], s }));
    const pl = palm(i * 13 + 5, s * 1.1);
    for (const k of ['stem', 'leaf', 'glow']) parts[k].push(xf(pl[k], { p: [x, y + s * 0.3, z] }));
    const core = ball({ r: 0.22 * s, color: '#8ff3ea', detail: 1, sy: 1.6 }); glowPaint(core, () => 1);
    parts.glow.push(xf(core, { p: [x, y - s * 1.35, z] }));
  });
  return parts;
}

// ------------------------------------------------------------------ build
let lowDetail = false;
export function createEnvironment({ quality = 'high' } = {}) {
  lowDetail = quality === 'lite' || quality === 'low';
  const lite = quality === 'lite' || quality === 'low';
  const time = { value: 0 };
  const root = new THREE.Group(); root.name = 'environment';
  const r = rng(2026);

  const buckets = { leaf: [], stem: [], satin: [], matte: [], glow: [], chrome: [], pearl: [] };
  const put = (o, p, rotY = 0, s = 1) => { for (const [k, g] of Object.entries(o)) if (g && buckets[k]) buckets[k].push(xf(g, { p, r: [0, rotY, 0], s })); };
  const occluders = [{ x: 0, z: 0, r: PLAZA_RADIUS + 0.9, k: 0.12 }];
  for (const p of PLOTS) occluders.push({ x: p.x, z: p.z, r: SOCKET_RADIUS + 0.7, k: 0.22 });

  // palms around the rim (lower toward the default camera so plots stay visible)
  const palmVariants = [palm(11, 4.4), palm(23, 3.8), palm(37, 4.8), palm(41, 3.3)];
  let placed = 0;
  for (let i = 0; i < 300 && placed < 12; i++) {
    const a = r() * TAU, rad = 11.2 + r() * 1.5;
    const x = Math.cos(a) * rad, z = Math.sin(a) * rad;
    if (!freeSpot(x, z, 1)) continue;
    if (Math.sin(a) > 0.3) continue; // keep the default camera's view of the plots clear
    put(palmVariants[Math.floor(r() * 3)], [x, 0, z], r() * TAU, 0.9 + r() * 0.15);
    occluders.push({ x, z, r: 1.1, k: 0.3 });
    placed++;
  }
  // shrubs, ferns, leafy clumps, rocks — grouped into small natural clusters
  for (let c = 0; c < 26; c++) {
    const a = r() * TAU, rad = 5.0 + r() * 7.3;
    const cx = Math.cos(a) * rad, cz = Math.sin(a) * rad;
    const n = 2 + Math.floor(r() * 3);
    for (let i = 0; i < n; i++) {
      const x = cx + (r() - 0.5) * 1.4, z = cz + (r() - 0.5) * 1.4;
      if (!freeSpot(x, z, 0.2) || Math.hypot(x, z) > 12.6) continue;
      const t = r();
      if (t < 0.4) { const s = 0.4 + r() * 0.35; put({ matte: shrub(c * 10 + i, s) }, [x, 0, z], r() * TAU); occluders.push({ x, z, r: s * 1.6, k: 0.28 }); }
      else if (t < 0.65) { put({ leaf: fern(c * 7 + i) }, [x, 0, z], r() * TAU, 0.8 + r() * 0.4); occluders.push({ x, z, r: 0.8, k: 0.15 }); }
      else if (t < 0.88) { put({ leaf: bigLeaf(c * 5 + i) }, [x, 0, z], r() * TAU, 0.7 + r() * 0.45); occluders.push({ x, z, r: 0.8, k: 0.15 }); }
      else if (Math.hypot(x, z) > 8.5) { const s = 0.3 + r() * 0.35; put({ matte: rock(c * 3 + i, s) }, [x, 0, z], r() * TAU); occluders.push({ x, z, r: s * 1.5, k: 0.25 }); }
    }
  }
  for (let i = 0; i < 18; i++) {
    const a = r() * TAU, rad = 13.4 + r() * 0.9;
    put({ matte: rock(100 + i, 0.3 + r() * 0.5) }, [Math.cos(a) * rad, -0.18, Math.sin(a) * rad], r() * TAU);
  }
  // lamp posts between the paths
  const lamp = lampPost();
  for (const p of PLOTS) {
    const a = p.angle + (20 * Math.PI) / 180;
    put(lamp, [Math.cos(a) * (PLAZA_RADIUS + 0.75), 0, Math.sin(a) * (PLAZA_RADIUS + 0.75)], -a + Math.PI);
  }

  root.add(createSky(), createClouds(), createWater(time), createMountains(), createIsland(occluders, time), createPlaza(time));

  const pp = createPathsAndPedestals(time);
  root.add(pp.paths, pp.leds);
  const pedStone = new THREE.Mesh(merge(pp.stone), new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.7 }));
  const pedMetal = new THREE.Mesh(merge(pp.metalParts), new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.32, metalness: 0.9 }));
  const soil = new THREE.Mesh(merge(pp.soil), new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 1 }));
  for (const m of [pedStone, pedMetal, soil]) m.receiveShadow = true;
  pedMetal.castShadow = true;
  root.add(pedStone, pedMetal, soil);
  buckets.glow.push(...pp.glowParts);

  for (const [k, list] of Object.entries(buckets)) {
    if (!list.length) continue;
    const mesh = new THREE.Mesh(merge(list), getMaterial(k));
    mesh.name = `env:${k}`;
    mesh.castShadow = k !== 'glow';
    mesh.receiveShadow = k !== 'glow';
    root.add(mesh);
  }

  // instanced grass tufts + flowers (one draw call each)
  const nGrass = lite ? 500 : 1400;
  const grass = new THREE.InstancedMesh(grassTuft(), swayMaterial(time), nGrass);
  const flowerN = lite ? 90 : 220;
  const heads = new THREE.InstancedMesh(flowerHead(), swayMaterial(time, { roughness: 0.6 }), flowerN);
  const m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), e = new THREE.Euler(), s3 = new THREE.Vector3(), v3 = new THREE.Vector3();
  const tint = new THREE.Color();
  let gi = 0, fi = 0, guard = 0;
  const flowerCols = ['#ff7aa8', '#ffb347', '#ffffff', '#c9a7ff', '#ff6f61', '#ffd84d'];
  while ((gi < nGrass || fi < flowerN) && guard++ < 20000) {
    const a = r() * TAU, rad = Math.sqrt(r()) * 12.7;
    const x = Math.cos(a) * rad, z = Math.sin(a) * rad;
    if (!freeSpot(x, z, -0.2)) continue;
    // cluster grass near vegetation patches using noise
    const patch = fbm(x * 0.35, 0, z * 0.35, 2);
    if (gi < nGrass && r() < 0.35 + patch * 0.8) {
      e.set(0, r() * TAU, 0); q.setFromEuler(e); const sc = 0.7 + r() * 0.8;
      m4.compose(v3.set(x, 0, z), q, s3.set(sc, sc * (0.8 + r() * 0.5), sc));
      grass.setMatrixAt(gi, m4); tint.setHSL(0.27 + r() * 0.06, 0.25 + r() * 0.15, 0.48 + r() * 0.12); grass.setColorAt(gi, tint.multiplyScalar(1.6)); gi++;
    } else if (fi < flowerN && patch > 0.48 && rad > PLAZA_RADIUS + 1.5) {
      e.set((r() - 0.5) * 0.4, r() * TAU, (r() - 0.5) * 0.4); q.setFromEuler(e); const sc = 0.8 + r() * 0.7;
      m4.compose(v3.set(x, 0.12 + r() * 0.12, z), q, s3.set(sc, sc, sc));
      heads.setMatrixAt(fi, m4); heads.setColorAt(fi, tint.set(flowerCols[Math.floor(r() * flowerCols.length)])); fi++;
    }
  }
  grass.count = gi; heads.count = fi;
  grass.name = 'grass'; heads.name = 'flowers';
  grass.receiveShadow = true;
  root.add(grass, heads);

  const islets = new THREE.Group(); islets.name = 'islets';
  for (const [k, list] of Object.entries(floatingIslets())) if (list.length) islets.add(new THREE.Mesh(merge(list), getMaterial(k)));
  root.add(islets);

  root.traverse((o) => { if (o.isMesh || o.isSprite) { o.updateMatrix(); o.matrixAutoUpdate = false; } });

  return {
    root,
    update(t) {
      time.value = t;
      islets.position.y = Math.sin(t * 0.35) * 0.6;
      islets.updateMatrix();
    },
  };
}
