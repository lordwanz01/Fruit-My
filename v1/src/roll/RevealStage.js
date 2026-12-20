// FRUIT MY V1 — 3D seed reveal stage for the Seed Roll Panel.
//
// A small separate scene drawn into the MAIN canvas through a scissor rectangle that
// matches the panel's transparent "stage" window (no second WebGL context, no extra
// canvas). Shows the real fruit model on its rarity platform with its mutation, plus a
// rarity-specific reveal:
//   common     clean pop + soft white flash
//   uncommon   subtle green glow
//   rare       blue energy ring + blue particles
//   epic       purple energy burst (rays + particles + ring)
//   legendary  golden cinematic (charge, flash, light beams, gold particles)
//   mythic     crimson cinematic with lightning and camera shake
//   secret     black & white cinematic: darkness, white energy, shockwave, white particles
//              (the fruit itself keeps its original colours)
// Mutation effects come from the shared mutation system and play independently of the
// rarity reveal. Every reveal can be skipped (tap), shortened or disabled (settings).
import * as THREE from 'three';
import { FruitDisplay } from '../../../fruitmy/src/FruitDisplay.js';
import { PLATFORM_TOP } from '../../../fruitmy/src/platform/Platform.js';

export const THEMES = {
  common:    { a: '#2d5866', b: '#0d2530', fx: '#ffffff', key: '#fff6ea' },
  uncommon:  { a: '#1f6e52', b: '#0a2a22', fx: '#4dffa0', key: '#f2fff4' },
  rare:      { a: '#1d55a8', b: '#08193a', fx: '#4aa8ff', key: '#eaf4ff' },
  epic:      { a: '#5d2aa6', b: '#170a32', fx: '#c46dff', key: '#f5ecff' },
  legendary: { a: '#a8730f', b: '#2a1803', fx: '#ffd34a', key: '#fff1cf' },
  mythic:    { a: '#990f26', b: '#22030a', fx: '#ff3550', key: '#ffe4e4' },
  secret:    { a: '#262626', b: '#000000', fx: '#ffffff', key: '#ffffff' },
};
export const CINEMATIC = new Set(['legendary', 'mythic', 'secret']);
export const CHARGE = { legendary: 1.5, mythic: 1.7, secret: 2.0 };
const col = (c) => new THREE.Color(c);
const easeBack = (x) => { const c1 = 1.9, c3 = c1 + 1; return 1 + c3 * Math.pow(x - 1, 3) + c1 * Math.pow(x - 1, 2); };

// ------------------------------------------------------------------ shaders
function backdropMaterial() {
  return new THREE.ShaderMaterial({
    depthTest: false, depthWrite: false, toneMapped: false,
    uniforms: {
      uA: { value: col('#2d5866') }, uB: { value: col('#0d2530') }, uFx: { value: col('#fff') },
      uT: { value: 0 }, uRays: { value: 0 }, uGlow: { value: 0.3 }, uFlash: { value: 0 }, uDim: { value: 1 },
      uAspect: { value: 1 }, uMono: { value: 0 }, uStars: { value: 0 },
    },
    vertexShader: /* glsl */`varying vec2 vUv; void main(){ vUv = uv; gl_Position = vec4(position.xy, 0.9999, 1.0); }`,
    fragmentShader: /* glsl */`
      uniform vec3 uA, uB, uFx; uniform float uT, uRays, uGlow, uFlash, uDim, uAspect, uMono, uStars; varying vec2 vUv;
      float h21(vec2 p){ p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }
      void main(){
        vec2 p = (vUv - vec2(0.5, 0.56)) * vec2(uAspect, 1.0);
        float r = length(p), a = atan(p.y, p.x);
        vec3 c = mix(uA, uB, smoothstep(0.0, 0.95, r));
        float rays = pow(max(0.0, sin(a * 9.0 + uT * 0.6)), 6.0) * 0.6 + pow(max(0.0, sin(a * 5.0 - uT * 0.35 + 1.3)), 10.0) * 0.5;
        c += uFx * rays * smoothstep(1.1, 0.08, r) * uRays * 0.55;
        c += uFx * exp(-r * r * 7.0) * uGlow;
        // tiny twinkling specks (cinematic backgrounds)
        vec2 g = vUv * vec2(uAspect, 1.0) * 46.0; vec2 id = floor(g); float s = h21(id);
        float tw = step(0.965, s) * smoothstep(0.35, 0.0, length(fract(g) - 0.5)) * (0.5 + 0.5 * sin(uT * 3.0 + s * 40.0));
        c += uFx * tw * uStars * 0.8;
        c *= uDim;
        c *= 1.0 - smoothstep(0.55, 1.15, length((vUv - 0.5) * vec2(uAspect, 1.0)) * 1.35) * 0.55;
        c = mix(c, vec3(1.0), clamp(uFlash, 0.0, 1.0));
        gl_FragColor = vec4(c, 1.0);
      }`,
  });
}
function glowMaterial() {
  return new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, toneMapped: false,
    uniforms: { uC: { value: col('#fff') }, uI: { value: 0 } },
    vertexShader: /* glsl */`varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`,
    fragmentShader: /* glsl */`uniform vec3 uC; uniform float uI; varying vec2 vUv;
      void main(){ float r = length(vUv - 0.5) * 2.0; float g = exp(-r * r * 4.0) * (1.0 - r); gl_FragColor = vec4(uC * max(g, 0.0) * uI, 1.0); }`,
  });
}
function ringMaterial() {
  return new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, toneMapped: false, side: THREE.DoubleSide,
    uniforms: { uC: { value: col('#fff') }, uI: { value: 0 }, uW: { value: 0.05 } },
    vertexShader: /* glsl */`varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`,
    fragmentShader: /* glsl */`uniform vec3 uC; uniform float uI, uW; varying vec2 vUv;
      void main(){ float r = length(vUv - 0.5) * 2.0; float k = smoothstep(uW, 0.0, abs(r - 0.92)) + smoothstep(uW * 4.0, 0.0, abs(r - 0.9)) * 0.35;
        gl_FragColor = vec4(uC * k * uI, 1.0); }`,
  });
}
/** Particle cloud; mode 0 = burst outward, 1 = implode (charge), 2 = slow rising sparkles (loop). */
function particles(n, mode) {
  const g = new THREE.BufferGeometry();
  const dir = new Float32Array(n * 3), seed = new Float32Array(n);
  for (let i = 0; i < n; i++) {
    const u = Math.random() * 2 - 1, a = Math.random() * Math.PI * 2, s = Math.sqrt(1 - u * u);
    dir.set([Math.cos(a) * s, u * 0.75 + 0.2, Math.sin(a) * s], i * 3);
    seed[i] = Math.random();
  }
  g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(n * 3), 3));
  g.setAttribute('aDir', new THREE.BufferAttribute(dir, 3));
  g.setAttribute('aSeed', new THREE.BufferAttribute(seed, 1));
  const m = new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, toneMapped: false,
    uniforms: { uT: { value: 0 }, uC: { value: col('#fff') }, uI: { value: 0 }, uSize: { value: 26 }, uMode: { value: mode }, uCenter: { value: new THREE.Vector3(0, 1, 0) }, uSpread: { value: 2.6 } },
    vertexShader: /* glsl */`
      attribute vec3 aDir; attribute float aSeed; uniform float uT, uSize, uMode, uSpread; uniform vec3 uCenter; varying float vA;
      void main(){
        vec3 p; float a;
        if (uMode < 0.5) {           // burst
          float sp = uSpread * (0.45 + aSeed * 0.75);
          float k = 1.0 - exp(-uT * (2.6 + aSeed * 2.0));
          p = uCenter + aDir * sp * k + vec3(0.0, -0.35 * uT * uT, 0.0);
          a = clamp(1.0 - uT / (1.1 + aSeed * 0.9), 0.0, 1.0);
        } else if (uMode < 1.5) {    // implode toward the centre
          float f = fract(aSeed + uT * (0.55 + aSeed * 0.4));
          p = uCenter + aDir * (1.0 - f) * uSpread * (0.6 + aSeed * 0.5);
          a = smoothstep(0.0, 0.3, f) * (1.0 - smoothstep(0.85, 1.0, f));
        } else {                      // rising sparkles around the fruit
          float f = fract(aSeed * 7.13 + uT * (0.08 + aSeed * 0.06));
          float ang = aSeed * 40.0 + uT * 0.3;
          float rr = 0.9 + aSeed * 0.9;
          p = vec3(cos(ang) * rr, -0.1 + f * 2.8, sin(ang) * rr * 0.6);
          a = sin(f * 3.14159) * (0.5 + 0.5 * sin(uT * 4.0 + aSeed * 30.0));
        }
        vA = a;
        vec4 mv = modelViewMatrix * vec4(p, 1.0);
        gl_PointSize = uSize * (0.5 + aSeed) / max(0.5, -mv.z);
        gl_Position = projectionMatrix * mv;
      }`,
    fragmentShader: /* glsl */`uniform vec3 uC; uniform float uI; varying float vA;
      void main(){ vec2 q = gl_PointCoord - 0.5; float d = length(q);
        float core = smoothstep(0.5, 0.0, d); float star = max(smoothstep(0.08, 0.0, abs(q.x)) , smoothstep(0.08, 0.0, abs(q.y))) * smoothstep(0.5, 0.1, d);
        float k = core * core + star * 0.6; gl_FragColor = vec4(mix(uC, vec3(1.0), core * core * 0.5) * k * vA * uI, 1.0); }`,
  });
  const pts = new THREE.Points(g, m);
  pts.frustumCulled = false;
  return pts;
}
/** Jagged lightning ribbons (rebuilt a few times per second while active). */
class Lightning {
  constructor(n = 3, segs = 14) {
    this.n = n; this.segs = segs;
    const verts = n * (segs + 1) * 2;
    this.geo = new THREE.BufferGeometry();
    this.geo.setAttribute('position', new THREE.BufferAttribute(new Float32Array(verts * 3), 3));
    this.geo.setAttribute('aEdge', new THREE.BufferAttribute(new Float32Array(verts).map((_, i) => (i % 2 ? 1 : -1)), 1));
    const idx = [];
    for (let b = 0; b < n; b++) for (let s = 0; s < segs; s++) { const k = (b * (segs + 1) + s) * 2; idx.push(k, k + 1, k + 2, k + 1, k + 3, k + 2); }
    this.geo.setIndex(idx);
    this.mat = new THREE.ShaderMaterial({
      transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, toneMapped: false, side: THREE.DoubleSide,
      uniforms: { uC: { value: col('#ff3550') }, uI: { value: 0 } },
      vertexShader: /* glsl */`attribute float aEdge; varying float vE; void main(){ vE = aEdge; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`,
      fragmentShader: /* glsl */`uniform vec3 uC; uniform float uI; varying float vE;
        void main(){ float e = 1.0 - abs(vE); gl_FragColor = vec4(mix(uC, vec3(1.0), pow(e, 3.0)) * e * uI, 1.0); }`,
    });
    this.mesh = new THREE.Mesh(this.geo, this.mat);
    this.mesh.frustumCulled = false;
    this.timer = 0;
  }
  rebuild(target) {
    const p = this.geo.attributes.position.array;
    let o = 0;
    for (let b = 0; b < this.n; b++) {
      const sx = (Math.random() - 0.5) * 5, start = new THREE.Vector3(sx, 3.6, -1 - Math.random());
      const end = target.clone().add(new THREE.Vector3((Math.random() - 0.5) * 0.4, 0, 0));
      for (let s = 0; s <= this.segs; s++) {
        const u = s / this.segs, j = s === 0 || s === this.segs ? 0 : (Math.random() - 0.5) * 0.55;
        const x = THREE.MathUtils.lerp(start.x, end.x, u) + j, y = THREE.MathUtils.lerp(start.y, end.y, u), z = THREE.MathUtils.lerp(start.z, end.z, u);
        const w = 0.05 * (1 - u * 0.6);
        p[o++] = x - w; p[o++] = y; p[o++] = z; p[o++] = x + w; p[o++] = y; p[o++] = z;
      }
    }
    this.geo.attributes.position.needsUpdate = true;
  }
  update(dt, target, active) {
    this.timer -= dt;
    if (this.timer <= 0) { this.rebuild(target); this.timer = 0.06 + Math.random() * 0.1; this.flick = Math.random(); }
    this.mat.uniforms.uI.value = active * (this.flick > 0.35 ? 1.3 : 0.3);
  }
}

// ------------------------------------------------------------------ stage
export class RevealStage {
  constructor({ lite = false } = {}) {
    this.lite = lite;
    const scene = this.scene = new THREE.Scene();
    this.camera = new THREE.PerspectiveCamera(30, 1, 0.1, 60);
    this.hemi = new THREE.HemisphereLight('#ffffff', '#40506a', 1.0);
    this.key = new THREE.DirectionalLight('#fff6ea', 2.4); this.key.position.set(2.2, 4, 4);
    this.rim = new THREE.DirectionalLight('#ffffff', 1.8); this.rim.position.set(-3, 2.5, -3.5);
    this.fill = new THREE.PointLight('#ffffff', 0, 8, 1.5); this.fill.position.set(0, 0.4, 1.8);
    scene.add(this.hemi, this.key, this.rim, this.fill);

    this.backdrop = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), backdropMaterial());
    this.backdrop.frustumCulled = false; this.backdrop.renderOrder = -10;
    scene.add(this.backdrop);
    this.glow = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), glowMaterial());
    this.glow.position.set(0, 1.0, -0.8); this.glow.renderOrder = 1;
    this.ring = new THREE.Mesh(new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2), ringMaterial());
    this.ring.position.y = PLATFORM_TOP + 0.05; this.ring.renderOrder = 3;
    this.ring2 = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), ringMaterial());
    this.ring2.position.set(0, 1.0, 0.4); this.ring2.renderOrder = 3;
    this.burst = particles(lite ? 110 : 200, 0);
    this.charge = particles(lite ? 50 : 90, 1);
    this.sparkles = particles(lite ? 30 : 55, 2);
    this.bolts = new Lightning(lite ? 2 : 3);
    scene.add(this.glow, this.ring, this.ring2, this.burst, this.charge, this.sparkles, this.bolts.mesh);

    // the "seed" that charges up before a cinematic reveal
    const seedGeo = new THREE.LatheGeometry([[0, -0.42], [0.2, -0.34], [0.31, -0.12], [0.31, 0.08], [0.22, 0.26], [0.1, 0.36], [0, 0.4]].map(([a, b]) => new THREE.Vector2(a, b)), 40);
    this.seedMat = new THREE.MeshPhysicalMaterial({ color: '#3fe08f', roughness: 0.2, clearcoat: 1, emissive: '#000000' });
    this.seed = new THREE.Mesh(seedGeo, this.seedMat);
    this.seed.position.y = 1.0;
    scene.add(this.seed);

    this.display = null;
    this.t = 0; this.state = 'idle'; this.time = 0;
    this.drag = null;
    this._setTheme('common');
    this._apply(1e3);
  }

  _setTheme(rarity) {
    const th = THEMES[rarity];
    const u = this.backdrop.material.uniforms;
    u.uA.value.set(th.a); u.uB.value.set(th.b); u.uFx.value.set(th.fx);
    u.uMono.value = rarity === 'secret' ? 1 : 0;
    for (const o of [this.glow, this.ring, this.ring2, this.burst, this.charge, this.sparkles]) o.material.uniforms.uC.value.set(th.fx);
    this.bolts.mat.uniforms.uC.value.set(rarity === 'secret' ? '#ffffff' : th.fx);
    this.rim.color.set(th.fx); this.key.color.set(th.key);
    this.seedMat.color.set(rarity === 'secret' ? '#101010' : th.fx).lerp(new THREE.Color('#ffffff'), rarity === 'secret' ? 0 : 0.25);
    this.seedMat.emissive.set(th.fx);
  }

  /**
   * Show a roll result. mode: 'instant' (no animation), 'short' (≈1 s rarity reveal),
   * 'cinematic' (legendary+ only, ≈3.5 s).
   */
  show(result, mode = 'short') {
    if (this.display) { this.display.dispose(); this.display = null; }
    const d = this.display = new FruitDisplay(result.fruit, { lite: this.lite, mutation: result.mutation, spinSpeed: 0.55, floatAmp: 0.06, hover: 0.34 });
    const r = d.fruit.userData.radius || 0.6, h = d.fruit.userData.height || 1;
    const k = THREE.MathUtils.clamp(0.72 / r, 0.75, 1.6);
    d.pivot.scale.setScalar(k);
    d.anim.baseY = PLATFORM_TOP + 0.34 + (h * k) / 2;
    this.fruitK = k; this.fruitY = d.anim.baseY;
    this.scene.add(d.root);
    this.result = result;
    this.rarity = result.rarity;
    this.mode = CINEMATIC.has(result.rarity) && mode === 'cinematic' ? 'cinematic' : mode;
    this.chargeT = this.mode === 'cinematic' ? CHARGE[result.rarity] : 0;
    this.dur = this.mode === 'cinematic' ? this.chargeT + 2.0 : this.mode === 'short' ? 1.0 : 0;
    this._setTheme(result.rarity);
    this.t = this.mode === 'instant' ? 1e3 : 0;
    this.state = this.mode === 'instant' ? 'done' : 'playing';
    this.seed.position.y = this.fruitY;
    this.glow.position.y = this.fruitY; this.ring2.position.y = this.fruitY;
    this.burst.material.uniforms.uCenter.value.set(0, this.fruitY, 0);
    this.charge.material.uniforms.uCenter.value.set(0, this.fruitY, 0);
    this._apply(0);
    this.onPhase?.(this.mode === 'cinematic' ? 'charge' : 'reveal', this.result);
  }
  /** Before the first roll: an idle glowing seed waiting on the stage. */
  showIdle() {
    if (this.display) { this.display.dispose(); this.display = null; }
    this.rarity = 'common'; this.mode = 'instant'; this.state = 'empty'; this.t = 1e3;
    this._setTheme('common');
    this.seedMat.color.set('#3fe08f'); this.seedMat.emissive.set('#1fbf6a');
    this.fruitY = 1.0;
    this._apply(0);
  }
  get playing() { return this.state === 'playing'; }
  get cinematicPlaying() { return this.playing && this.mode === 'cinematic'; }
  skip() { if (this.state === 'playing') { this.t = 1e3; this._apply(0); } }

  // per-frame timeline
  _apply(dt) {
    const R = this.rarity || 'common', t = this.t, cine = this.mode === 'cinematic';
    const tier = { common: 0, uncommon: 1, rare: 2, epic: 3, legendary: 4, mythic: 5, secret: 6 }[R];
    const bu = this.backdrop.material.uniforms;
    const tr = cine ? t - this.chargeT : t; // time since the fruit appears
    // ---- fruit pop
    const d = this.display;
    if (d) {
      const pop = tr <= 0 ? 0 : Math.min(1, tr / (cine ? 0.55 : 0.42));
      const s = this.state === 'idle' || this.mode === 'instant' ? 1 : easeBack(pop);
      d.pivot.scale.setScalar(this.fruitK * Math.max(0.001, s));
      d.pivot.visible = pop > 0 || this.mode === 'instant';
    }
    // ---- cinematic charge (seed + implosion + lightning)
    const charging = cine && t < this.chargeT;
    const cu = charging ? t / this.chargeT : 0;
    this.seed.visible = charging || this.state === 'empty';
    if (this.state === 'empty') {
      this.seed.position.set(0, 1.0 + Math.sin(this.time * 1.6) * 0.08, 0);
      this.seed.rotation.set(0.2, this.time * 0.8, -0.25);
      this.seed.scale.setScalar(1.25);
      this.seedMat.emissiveIntensity = 0.25 + Math.sin(this.time * 2) * 0.1;
    } else if (charging) {
      const sh = cu * cu * 0.06;
      this.seed.position.set((Math.random() - 0.5) * sh, this.fruitY + Math.sin(t * 3) * 0.05, (Math.random() - 0.5) * sh);
      this.seed.rotation.y += dt * (2 + cu * 14);
      this.seed.scale.setScalar(0.9 + cu * 0.5 + Math.sin(t * 30) * 0.03 * cu);
      this.seedMat.emissiveIntensity = 0.2 + cu * 2.2;
    }
    this.charge.material.uniforms.uI.value = charging ? Math.min(1, cu * 3) : 0;
    this.charge.material.uniforms.uT.value = t;
    this.bolts.update(dt, new THREE.Vector3(0, this.fruitY, 0), (R === 'mythic' && (charging ? cu > 0.25 : tr < 1.2)) ? 1 : (R === 'secret' && charging && cu > 0.6 ? 0.6 : 0));
    // ---- flash
    const flashPeak = cine ? 1.0 : [0.25, 0.3, 0.35, 0.5][Math.min(3, tier)];
    bu.uFlash.value = this.state === 'idle' ? 0 : tr >= 0 ? flashPeak * Math.exp(-tr * (cine ? 3.5 : 7)) : 0;
    // ---- backdrop mood
    const dimTarget = cine ? (charging ? 0.35 + 0.25 * Math.sin(t * 8) * cu : 1) : 1;
    bu.uDim.value = dimTarget;
    const raysBase = { common: 0, uncommon: 0.15, rare: 0.25, epic: 0.6, legendary: 1, mythic: 0.9, secret: 1 }[R];
    bu.uRays.value = tr < 0 ? 0 : raysBase * (cine ? 1 + Math.max(0, 1 - tr) : 0.6 + 0.4 * Math.exp(-tr * 2));
    bu.uGlow.value = 0.18 + tier * 0.04 + (tr >= 0 ? Math.exp(-tr * 2) * 0.35 : cu * 0.4);
    bu.uStars.value = tier >= 4 ? 1 : tier >= 3 ? 0.4 : 0;
    // ---- glow behind fruit
    const gi = [0.25, 0.55, 0.6, 0.85, 1.1, 1.1, 1.2][tier];
    this.glow.material.uniforms.uI.value = (tr >= 0 ? gi * (0.75 + 0.25 * Math.sin(this.time * 2)) + Math.exp(-tr * 3) * 0.8 : cu * 1.2);
    this.glow.scale.setScalar(2.6 + (tr >= 0 ? Math.exp(-tr * 3) * 1.5 : 0));
    // ---- shockwave rings
    const showRing = tier >= 2 || cine;
    const ru = tr >= 0 ? tr / (cine ? 1.2 : 0.8) : 1;
    this.ring.visible = showRing && ru < 1;
    this.ring.scale.setScalar(0.5 + ru * (cine ? 9 : 5));
    this.ring.material.uniforms.uI.value = (1 - ru) * (cine ? 2.2 : 1.4);
    this.ring2.visible = (tier >= 3 || cine) && ru < 1;
    this.ring2.scale.setScalar(0.3 + ru * (cine ? 7 : 4));
    this.ring2.material.uniforms.uI.value = (1 - ru) * (cine ? 1.6 : 0.9);
    this.ring2.material.uniforms.uW.value = cine ? 0.04 : 0.06;
    // ---- particles
    const burstOn = tier >= 2 || cine;
    this.burst.material.uniforms.uT.value = Math.max(0, tr);
    this.burst.material.uniforms.uI.value = burstOn && tr >= 0 && tr < 2.2 ? (cine ? 1.6 : 1.1) : 0;
    this.burst.material.uniforms.uSpread.value = cine ? 3.4 : tier >= 3 ? 2.8 : 2.0;
    this.sparkles.material.uniforms.uT.value = this.time;
    this.sparkles.material.uniforms.uI.value = tier >= 3 && tr >= 0 ? Math.min(1, tr) * (tier >= 4 ? 1 : 0.6) : 0;
    // ---- lights
    this.fill.color.copy(this.rim.color);
    this.fill.intensity = tr >= 0 ? Math.exp(-tr * 2.5) * (cine ? 30 : 8) : cu * 6;
    this.rim.intensity = 1.2 + tier * 0.25;
    // ---- camera (slow dolly during cinematics, gentle sway otherwise)
    const cs = cine && tr < 0 ? (R === 'mythic' ? 0.05 : 0.025) * cu : 0;
    this.camShake = cs;
    if (this.state === 'playing' && t >= this.dur) { this.state = 'done'; this.onPhase?.('done', this.result); }
    if (cine && tr >= 0 && !this._burstSent) { this._burstSent = true; this.onPhase?.('burst', this.result); }
    if (tr < 0) this._burstSent = false;
  }

  /** Drag-to-rotate the fruit inside the stage. */
  grab() { this.display?.anim.grab(); }
  rotateBy(dx) { this.display?.anim.rotateBy(dx * 0.012); }
  release() { this.display?.anim.release(); }

  update(dt) {
    this.time += dt;
    if (this.state === 'playing') this.t += dt;
    this._apply(dt);
    this.display?.update(dt);
  }

  /** Draw into the main renderer inside `rect` (CSS px, from getBoundingClientRect). */
  render(renderer, rect, viewH) {
    if (rect.width < 4 || rect.height < 4) return;
    const x = rect.left, y = viewH - rect.bottom, w = rect.width, h = rect.height;
    const cam = this.camera, aspect = w / h;
    cam.aspect = aspect;
    const tanH = Math.tan(THREE.MathUtils.degToRad(cam.fov / 2));
    const dist = Math.max(1.7 / tanH, 1.95 / (tanH * aspect));
    const cy = 0.95;
    cam.position.set(Math.sin(this.time * 0.25) * 0.25 + (Math.random() - 0.5) * this.camShake, cy + dist * 0.18 + (Math.random() - 0.5) * this.camShake, dist);
    cam.lookAt(0, cy, 0);
    cam.updateProjectionMatrix();
    this.backdrop.material.uniforms.uAspect.value = aspect;
    this.backdrop.material.uniforms.uT.value = this.time;
    this.glow.quaternion.copy(cam.quaternion); this.ring2.quaternion.copy(cam.quaternion);
    renderer.setScissorTest(true);
    renderer.setScissor(x, y, w, h); renderer.setViewport(x, y, w, h);
    renderer.render(this.scene, cam);
    renderer.setScissorTest(false);
    const s = renderer.getSize(new THREE.Vector2());
    renderer.setViewport(0, 0, s.x, s.y);
  }
  dispose() { this.display?.dispose(); this.display = null; }
}
