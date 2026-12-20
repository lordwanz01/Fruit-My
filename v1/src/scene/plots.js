// FRUIT MY V1 — the nine garden plots (visual layer only).
//
// Each plot shows one of four states:
//   locked  → sealed hatch + hologram column + price tag
//   empty   → holographic "plant here" pad
//   growing → rarity platform + seedling that grows with progress
//   mature  → existing FruitDisplay (fruit + rarity platform + mutation FX)
//
// Data comes in from outside (setPlots); status is computed by whatever `statusFn`
// is supplied (Phase 1: dev/localSim.js, Phase 2: server snapshots).
import * as THREE from 'three';
import { FruitDisplay } from '../../../fruitmy/src/FruitDisplay.js';
import { createPlatform, PLATFORM_TOP } from '../../../fruitmy/src/platform/Platform.js';
import { getFruitInfo } from '../../../fruitmy/src/fruits/catalog.js';
import { RARITIES } from '../../../fruitmy/src/core/rarity.js';
import { getMaterial } from '../../../fruitmy/src/core/materials.js';
import { leaf, sweep, ball, merge, xf, glowPaint, col } from '../../../fruitmy/src/core/kit.js';
import { PLOTS, SOCKET_RADIUS, PLATFORM_SCALE, FRUIT_SCALE } from './layout.js';
import { GARDEN } from '../config/gameConfig.js';
import { icon } from '../ui/icons.js';
import { fmtCoins, fmtTime } from '../ui/format.js';

// ------------------------------------------------------------------ shared assets
let SH = null;
function shared() {
  if (SH) return SH;
  // locked hatch
  // brushed-steel iris shutter (closed) with a softly lit hub
  const S = 512, C = S / 2, c = document.createElement('canvas'); c.width = c.height = S;
  const x = c.getContext('2d');
  const g = x.createRadialGradient(C, C * 0.8, 20, C, C, C);
  g.addColorStop(0, '#a9b6c8'); g.addColorStop(0.7, '#7a879b'); g.addColorStop(1, '#4e596b');
  x.fillStyle = g; x.fillRect(0, 0, S, S);
  const N = 9;
  for (let i = 0; i < N; i++) {
    const a = (i / N) * Math.PI * 2, b = a + (Math.PI * 2) / N;
    x.beginPath(); x.moveTo(C, C);
    x.lineTo(C + Math.cos(a) * C, C + Math.sin(a) * C);
    x.quadraticCurveTo(C + Math.cos(a + 0.55) * C * 0.75, C + Math.sin(a + 0.55) * C * 0.75, C + Math.cos(b + 0.25) * C * 0.2, C + Math.sin(b + 0.25) * C * 0.2);
    x.closePath();
    const bg = x.createLinearGradient(C + Math.cos(a) * C, C + Math.sin(a) * C, C, C);
    bg.addColorStop(0, i % 2 ? 'rgba(255,255,255,0.10)' : 'rgba(0,0,0,0.10)'); bg.addColorStop(1, 'rgba(255,255,255,0.02)');
    x.fillStyle = bg; x.fill();
    x.strokeStyle = 'rgba(30,38,52,0.55)'; x.lineWidth = 3; x.stroke();
    x.strokeStyle = 'rgba(255,255,255,0.18)'; x.lineWidth = 1; x.stroke();
  }
  // fine brushed rings
  for (let r = 40; r < C; r += 7) { x.beginPath(); x.arc(C, C, r, 0, Math.PI * 2); x.strokeStyle = `rgba(255,255,255,${0.025 + (r % 3) * 0.01})`; x.lineWidth = 1; x.stroke(); }
  x.beginPath(); x.arc(C, C, C - 8, 0, Math.PI * 2); x.lineWidth = 10; x.strokeStyle = '#3d4657'; x.stroke();
  // hub
  const hg = x.createRadialGradient(C, C - 10, 4, C, C, 70);
  hg.addColorStop(0, '#dfe8f2'); hg.addColorStop(0.6, '#8d9ab0'); hg.addColorStop(1, '#4b5567');
  x.beginPath(); x.arc(C, C, 66, 0, Math.PI * 2); x.fillStyle = hg; x.fill();
  x.beginPath(); x.arc(C, C, 70, 0, Math.PI * 2); x.lineWidth = 6; x.strokeStyle = '#7fb6ff'; x.stroke();
  x.beginPath(); x.arc(C, C, 40, 0, Math.PI * 2); x.lineWidth = 3; x.strokeStyle = 'rgba(60,70,90,.6)'; x.stroke();
  const hatchTex = new THREE.CanvasTexture(c); hatchTex.colorSpace = THREE.SRGBColorSpace;
  const hatchGeo = new THREE.CylinderGeometry(1.58, 1.66, 0.14, 64);
  const hatchMat = new THREE.MeshStandardMaterial({ map: hatchTex, metalness: 0.55, roughness: 0.42 });
  hatchTex.anisotropy = 4;

  const holo = (color) => new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide, fog: false,
    uniforms: { uTime: SH_TIME, uColor: { value: col(color) } },
    vertexShader: /* glsl */`varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); }`,
    fragmentShader: /* glsl */`
      uniform float uTime; uniform vec3 uColor; varying vec2 vUv;
      void main(){
        float fade = pow(1.0 - vUv.y, 1.6);
        float scan = 0.55 + 0.45 * sin(vUv.y * 60.0 - uTime * 3.0);
        float stripe = 0.6 + 0.4 * step(0.5, fract(vUv.x * 36.0));
        float base = smoothstep(0.08, 0.0, vUv.y) * 1.2;
        gl_FragColor = vec4(uColor * (fade * scan * stripe * 0.55 + base), 1.0);
      }`,
  });
  const holoGeo = new THREE.CylinderGeometry(1.62, 1.62, 1.3, 64, 1, true).translate(0, 0.65, 0);

  // empty plot "plant here" pad
  const padMat = new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, fog: false,
    uniforms: { uTime: SH_TIME },
    vertexShader: /* glsl */`varying vec2 vP; void main(){ vP = position.xz; gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); }`,
    fragmentShader: /* glsl */`
      uniform float uTime; varying vec2 vP;
      void main(){
        float r = length(vP);
        float pulse = 0.5 + 0.5 * sin(uTime * 2.4);
        float ring1 = smoothstep(0.05, 0.0, abs(r - 1.3));
        float wave = smoothstep(0.08, 0.0, abs(r - fract(uTime * 0.45) * 1.3)) * (1.0 - fract(uTime * 0.45));
        float plus = (step(abs(vP.x), 0.07) * step(abs(vP.y), 0.38) + step(abs(vP.y), 0.07) * step(abs(vP.x), 0.38));
        plus = min(plus, 1.0);
        float fill = smoothstep(1.3, 0.0, r) * 0.12;
        vec3 c = vec3(0.3, 1.0, 0.85) * (ring1 * (0.6 + 0.4 * pulse) + wave * 0.6 + plus * (0.55 + 0.35 * pulse) + fill);
        gl_FragColor = vec4(c, 1.0);
      }`,
  });
  const padGeo = new THREE.CircleGeometry(1.45, 48).rotateX(-Math.PI / 2);

  // seedling (shared geometry, bud colour per rarity)
  const stemG = sweep({ path: (u) => new THREE.Vector3(Math.sin(u * 2.4) * 0.06, u * 0.62, 0), seg: 10, radial: 6, radius: (u) => 0.045 - u * 0.02, color: () => col('#2f9b4a') });
  const lp = leaf({ len: 0.42, width: 0.2, segL: 8, segW: 3, fold: 0.35, curl: 0.4, base: '#4fd25e', edge: '#23964a', rib: '#c5ff8a' });
  const leaves = merge([xf(lp, { p: [0.03, 0.32, 0], r: [1.0, Math.PI / 2, 0] }), xf(lp, { p: [0.03, 0.44, 0], r: [1.0, -Math.PI / 2, 0], s: 0.85 })]);
  const budG = ball({ r: 0.1, color: '#ffffff', detail: 2, sy: 1.25 });
  const mound = ball({ r: 0.45, color: '#5b3d2a', detail: 2, sy: 0.32 });
  const budMat = new Map();
  for (const [k, v] of Object.entries(RARITIES)) budMat.set(k, new THREE.MeshBasicMaterial({ color: v.led, toneMapped: false }));

  const hitGeo = new THREE.CylinderGeometry(SOCKET_RADIUS, SOCKET_RADIUS, 3, 12).translate(0, 1.5, 0);
  const hitMat = new THREE.MeshBasicMaterial({ visible: false });

  SH = { hatchGeo, hatchMat, holoGeo, holoNext: holo('#ffc34d'), holoLocked: holo('#5f8cff'), padMat, padGeo, stemG, leaves, budG, mound, budMat, hitGeo, hitMat};
  return SH;
}
const SH_TIME = { value: 0 };

// ------------------------------------------------------------------ plot
class Plot {
  constructor(layout, scene, labelLayer, opts) {
    Object.assign(this, { layout, scene, opts });
    this.n = layout.plot;
    this.root = new THREE.Group(); this.root.name = `plot-${this.n}`;
    this.root.position.set(layout.x, 0, layout.z);
    scene.add(this.root);
    const s = shared();
    this.hit = new THREE.Mesh(s.hitGeo, s.hitMat);
    this.hit.userData.plot = this.n;
    this.root.add(this.hit);
    this.visual = null; this.kind = null; this.key = '';
    this.label = document.createElement('div');
    this.label.className = 'plabel';
    labelLayer.appendChild(this.label);
    this._html = ''; this.anchorY = 1;
    this.pop = 1;
  }
  clearVisual() {
    if (this.display) { this.display.dispose(); this.display = null; }
    if (this.visual) { this.root.remove(this.visual); this.visual = null; }
    this.sprout = null;
  }
  /** data: {unlocked, fruit?, mutation?} + status: {state, ...} */
  sync(data, status, isNext) {
    const kind = !data.unlocked ? 'locked' : status.state;
    const key = `${kind}|${data.fruit || ''}|${data.mutation || ''}|${isNext ? 1 : 0}`;
    if (key !== this.key) {
      const wasGrowing = this.kind === 'growing' && kind === 'mature';
      this.key = key; this.kind = kind;
      this.clearVisual();
      this.build(kind, data, isNext);
      if (wasGrowing) this.pop = 0;
    }
    this.data = data; this.status = status; this.isNext = isNext;
  }
  build(kind, data, isNext) {
    const s = shared();
    const lite = this.opts.lite;
    const g = new THREE.Group();
    if (kind === 'locked') {
      const hatch = new THREE.Mesh(s.hatchGeo, s.hatchMat); hatch.position.y = 0.07; g.add(hatch);
      const holo = new THREE.Mesh(s.holoGeo, isNext ? s.holoNext : s.holoLocked); holo.position.y = 0.14; holo.renderOrder = 3; g.add(holo);
      this.anchorFront = false; this.anchorY = 1.15;
    } else if (kind === 'empty') {
      const pad = new THREE.Mesh(s.padGeo, s.padMat); pad.position.y = 0.05; pad.renderOrder = 3; g.add(pad);
      this.anchorFront = false; this.anchorY = 0.5;
    } else if (kind === 'growing') {
      const info = getFruitInfo(data.fruit);
      const plat = createPlatform(info.rarity, { lite }); plat.scale.setScalar(PLATFORM_SCALE);
      g.add(plat);
      const sp = new THREE.Group(); sp.position.y = PLATFORM_TOP * PLATFORM_SCALE; sp.scale.setScalar(1.3);
      const mound = new THREE.Mesh(s.mound, getMaterial('matte'));
      const plant = new THREE.Group();
      plant.add(new THREE.Mesh(s.stemG, getMaterial('stem')), new THREE.Mesh(s.leaves, getMaterial('leaf')));
      const bud = new THREE.Mesh(s.budG, s.budMat.get(info.rarity)); bud.position.set(Math.sin(2.4) * 0.06, 0.68, 0);
      plant.add(bud);
      plant.traverse((o) => { o.castShadow = true; });
      sp.add(mound, plant);
      g.add(sp);
      this.sprout = { plant, bud };
      this.anchorFront = true; this.anchorY = 0.25;
    } else if (kind === 'mature') {
      const d = this.display = new FruitDisplay(data.fruit, { lite, mutation: data.mutation || 'normal', hover: 0.42 });
      // bigger platform + bigger fruit than the gallery, so fruits read clearly from the garden camera
      d.root.scale.setScalar(PLATFORM_SCALE);
      const k = FRUIT_SCALE / PLATFORM_SCALE, h = d.fruit.userData.height;
      d.pivot.scale.setScalar(k);
      d.anim.baseY = PLATFORM_TOP + 0.42 + (h * k) / 2;
      d.fruitScale = k;
      d.fruit.traverse((o) => { if (o.isMesh) o.castShadow = true; });
      g.add(d.root);
      this.anchorFront = true; this.anchorY = 0.25;
    }
    this.root.add(g);
    this.visual = g;
  }
  update(dt, t) {
    if (this.display) {
      this.display.update(dt);
      if (this.pop < 1) {
        this.pop = Math.min(1, this.pop + dt * 1.6);
        const u = this.pop, k = 1 + Math.sin(u * Math.PI * 2.5) * (1 - u) * 0.35;
        this.display.pivot.scale.setScalar(this.display.fruitScale * Math.max(0.01, u < 0.25 ? u * 4 * k : k));
      }
    }
    if (this.sprout && this.status) {
      const p = Math.min(1, this.status.progress ?? 0);
      const sc = 0.35 + 0.75 * p;
      this.sprout.plant.scale.setScalar(sc);
      this.sprout.plant.rotation.z = Math.sin(t * 1.6 + this.n) * 0.06;
      this.sprout.bud.scale.setScalar(0.8 + 0.25 * Math.sin(t * 3 + this.n));
    }
    this.renderLabel();
  }
  renderLabel() {
    const st = this.status, k = this.kind;
    let cls = 'plabel ' + k, html = '';
    if (k === 'locked') {
      const price = GARDEN.unlockPrice[this.n];
      if (this.isNext) cls += ' next';
      html = `${icon('lock')}<b>Plot ${this.n}</b><span class="price">${icon('coin')}${fmtCoins(price, true)}</span>`;
    } else if (k === 'empty') {
      html = `${icon('plus')}<b>Plant</b>`;
    } else if (k === 'growing') {
      const p = Math.min(1, st.progress);
      const C = 2 * Math.PI * 15;
      html = `<svg class="ring" viewBox="0 0 36 36"><circle cx="18" cy="18" r="15"/><circle class="v" cx="18" cy="18" r="15" stroke-dasharray="${(C * p).toFixed(1)} ${C.toFixed(1)}"/></svg><span>${fmtTime(st.remainingSec)}</span>`;
      cls += ' r-' + st.rarity;
    } else if (k === 'mature') {
      if (st.pending > 0) cls += ' has';
      html = `${icon('coin')}<span>${st.pending > 0 ? '+' + fmtCoins(st.pending) : fmtCoins(st.rate) + '/10s'}</span>`;
    }
    if (cls !== this._cls) { this.label.className = cls; this._cls = cls; }
    if (html !== this._html) { this.label.innerHTML = html; this._html = html; this.labelW = 0; }
  }
  dispose() { this.clearVisual(); this.scene.remove(this.root); this.label.remove(); }
}

// ------------------------------------------------------------------ manager
export class PlotManager {
  constructor(scene, labelLayer, { lite = false } = {}) {
    this.scene = scene; this.labelLayer = labelLayer; this.lite = lite;
    this.plots = PLOTS.map((l) => new Plot(l, scene, labelLayer, { lite }));
    this._v = new THREE.Vector3();
  }
  get hitMeshes() { return this.plots.map((p) => p.hit); }
  /** data: array of 9 {plot, unlocked, fruit?, mutation?}; statusFn(plotData) -> status */
  sync(data, statusFn) {
    const nextLocked = data.find((d) => !d.unlocked)?.plot;
    for (const p of this.plots) {
      const d = data[p.n - 1];
      p.sync(d, d.unlocked ? statusFn(d) : { state: 'locked' }, p.n === nextLocked);
    }
  }
  setLite(lite) {
    if (lite === this.lite) return;
    this.lite = lite;
    for (const p of this.plots) { p.opts.lite = lite; p.key = ''; }
  }
  update(dt, t, camera, width, height) {
    SH_TIME.value = t;
    const v = this._v;
    for (const p of this.plots) {
      p.update(dt, t);
      this.anchor(p, camera, v).project(camera);
      const vis = v.z < 1 && Math.abs(v.x) < 1.2 && Math.abs(v.y) < 1.2;
      if (!p.labelW) p.labelW = p.label.offsetWidth;
      const half = p.labelW / 2 + 6;
      const x = Math.min(width - half, Math.max(half, (v.x * 0.5 + 0.5) * width)), y = (-v.y * 0.5 + 0.5) * height;
      // front-anchored labels sit centred on the platform rim, BELOW the floating fruit
      p.label.style.transform = `translate3d(${x.toFixed(1)}px, ${y.toFixed(1)}px, 0) translate(-50%, ${p.anchorFront ? '-30%' : '-100%'})`;
      // hide labels that would show through the Roll Panel's 3D stage window
      const o = this.occluder;
      const hidden = o && x > o.left - half && x < o.right + half && y > o.top - 20 && y < o.bottom + 20;
      p.label.style.opacity = vis && !hidden ? '' : '0';
    }
  }
  /** World point for a plot's label: platform front rim (toward the camera) or above the centre. */
  anchor(p, camera, out) {
    if (!p.anchorFront) return out.set(p.layout.x, p.anchorY, p.layout.z);
    const dx = camera.position.x - p.layout.x, dz = camera.position.z - p.layout.z, d = Math.hypot(dx, dz) || 1;
    const R = 1.62 * PLATFORM_SCALE;
    return out.set(p.layout.x + (dx / d) * R, p.anchorY, p.layout.z + (dz / d) * R);
  }
  screenPos(n, camera, width, height) {
    const p = this.plots[n - 1];
    const v = this.anchor(p, camera, this._v).project(camera);
    return { x: (v.x * 0.5 + 0.5) * width, y: (-v.y * 0.5 + 0.5) * height };
  }
  dispose() { for (const p of this.plots) p.dispose(); }
}
