// =========================================================
// FRUIT MY — Pentas 3D (Three.js)
// - Buah terapung + berputar 360°
// - Magic circle berputar + platform
// - Aura, gelang tenaga & partikel ikut warna mutation
// - Skala SERAGAM sahaja (model tidak kemek / leper)
// - Nisbah kamera ikut saiz sebenar kanvas (ResizeObserver)
// =========================================================
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';

const TAU = Math.PI * 2;

function radialTexture(stops) {
  const c = document.createElement('canvas'); c.width = c.height = 256;
  const g = c.getContext('2d');
  const gr = g.createRadialGradient(128, 128, 0, 128, 128, 128);
  stops.forEach(([o, col]) => gr.addColorStop(o, col));
  g.fillStyle = gr; g.fillRect(0, 0, 256, 256);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t;
}

function magicCircleTexture() {
  const S = 1024, c = document.createElement('canvas'); c.width = c.height = S;
  const g = c.getContext('2d'); g.translate(S / 2, S / 2);
  g.strokeStyle = '#fff'; g.fillStyle = '#fff'; g.shadowColor = '#fff'; g.shadowBlur = 14;
  const ring = (r, w) => { g.lineWidth = w; g.beginPath(); g.arc(0, 0, r, 0, TAU); g.stroke(); };
  ring(496, 8); ring(470, 3); ring(392, 4); ring(372, 2); ring(250, 4); ring(120, 3);
  // tanda geometri di antara gelang (bukan tulisan — selamat pada semua telefon)
  for (let i = 0; i < 48; i++) {
    g.save(); g.rotate(i / 48 * TAU); g.translate(0, -431);
    const k = i % 4;
    g.lineWidth = 3;
    if (k === 0) { g.beginPath(); g.moveTo(0, -18); g.lineTo(10, 0); g.lineTo(0, 18); g.lineTo(-10, 0); g.closePath(); g.stroke(); }
    else if (k === 1) { g.beginPath(); g.arc(0, 0, 7, 0, TAU); g.fill(); }
    else if (k === 2) { g.beginPath(); g.moveTo(-12, -14); g.lineTo(12, 14); g.moveTo(12, -14); g.lineTo(-12, 14); g.stroke(); }
    else { g.beginPath(); g.moveTo(0, -18); g.lineTo(0, 18); g.moveTo(-9, -8); g.lineTo(9, -8); g.stroke(); }
    g.restore();
  }
  // bintang heksagram
  g.lineWidth = 4;
  for (let t = 0; t < 2; t++) {
    g.beginPath();
    for (let i = 0; i <= 3; i++) {
      const a = t * Math.PI / 3 + i * TAU / 3 - Math.PI / 2;
      const x = Math.cos(a) * 372, y = Math.sin(a) * 372;
      i ? g.lineTo(x, y) : g.moveTo(x, y);
    }
    g.stroke();
  }
  // titik di bucu
  for (let i = 0; i < 6; i++) {
    const a = i * TAU / 6 - Math.PI / 2;
    g.beginPath(); g.arc(Math.cos(a) * 372, Math.sin(a) * 372, 16, 0, TAU); g.stroke();
    g.beginPath(); g.arc(Math.cos(a) * 250, Math.sin(a) * 250, 8, 0, TAU); g.fill();
  }
  // jejari halus
  g.lineWidth = 2; g.globalAlpha = .6;
  for (let i = 0; i < 24; i++) { g.save(); g.rotate(i / 24 * TAU); g.beginPath(); g.moveTo(0, -120); g.lineTo(0, -250); g.stroke(); g.restore(); }
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4; return t;
}

function fruitSkinTexture(base, accent) {
  const W = 1024, H = 512, c = document.createElement('canvas'); c.width = W; c.height = H;
  const g = c.getContext('2d');
  const b = new THREE.Color(base), a = new THREE.Color(accent);
  const lighter = b.clone().lerp(new THREE.Color('#ffffff'), .35);
  const darker = b.clone().lerp(new THREE.Color('#000000'), .45);
  const grd = g.createLinearGradient(0, 0, 0, H);
  grd.addColorStop(0, '#' + lighter.getHexString());
  grd.addColorStop(.5, '#' + b.getHexString());
  grd.addColorStop(1, '#' + darker.getHexString());
  g.fillStyle = grd; g.fillRect(0, 0, W, H);
  // jalur menegak lembut
  for (let i = 0; i < 10; i++) {
    const x = i / 10 * W;
    const lg = g.createLinearGradient(x, 0, x + W / 10, 0);
    lg.addColorStop(0, 'rgba(0,0,0,0.18)'); lg.addColorStop(.5, 'rgba(255,255,255,0.05)'); lg.addColorStop(1, 'rgba(0,0,0,0.18)');
    g.fillStyle = lg; g.fillRect(x, 0, W / 10, H);
  }
  // bintik bercahaya warna aksen
  g.fillStyle = '#' + a.getHexString();
  let seed = 7; const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  for (let i = 0; i < 260; i++) {
    const x = rnd() * W, y = H * .12 + rnd() * H * .76, r = 1.5 + rnd() * 5;
    g.globalAlpha = .25 + rnd() * .5; g.beginPath(); g.arc(x, y, r, 0, TAU); g.fill();
  }
  g.globalAlpha = 1;
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.wrapS = THREE.RepeatWrapping; return t;
}

function makeLeaf(color = '#3ccf62') {
  const s = new THREE.Shape();
  s.moveTo(0, 0); s.quadraticCurveTo(.38, .28, 0, .95); s.quadraticCurveTo(-.38, .28, 0, 0);
  const geo = new THREE.ShapeGeometry(s, 16);
  const mat = new THREE.MeshStandardMaterial({ color, roughness: .45, side: THREE.DoubleSide, emissive: new THREE.Color(color).multiplyScalar(.15) });
  return new THREE.Mesh(geo, mat);
}

// Buah gantian (jika tiada model .glb). Sentiasa sfera seragam — tidak leper.
function makeProceduralFruit(fruit) {
  const base = fruit.color || '#9b5cff';
  const accent = fruit.color2 || '#ffffff';
  const group = new THREE.Group();
  const geo = new THREE.SphereGeometry(1, 96, 64);
  // alur menegak halus (bukan ubah nisbah keseluruhan)
  const pos = geo.attributes.position, v = new THREE.Vector3();
  for (let i = 0; i < pos.count; i++) {
    v.fromBufferAttribute(pos, i);
    const phi = Math.atan2(v.z, v.x);
    const lat = Math.abs(v.y);
    let k = 1 + .035 * Math.cos(phi * 8) * (1 - lat * lat);
    if (v.y > .82) k -= (v.y - .82) * .5; // lekuk kecil di atas seperti buah sebenar
    v.multiplyScalar(k); pos.setXYZ(i, v.x, v.y, v.z);
  }
  geo.computeVertexNormals();
  const tex = fruitSkinTexture(base, accent);
  const mat = new THREE.MeshPhysicalMaterial({
    map: tex, roughness: .28, metalness: .05, clearcoat: .8, clearcoatRoughness: .25,
    emissive: new THREE.Color(base), emissiveIntensity: .12,
  });
  const body = new THREE.Mesh(geo, mat); group.add(body);

  if (fruit.shape === 'spiky') {
    const cone = new THREE.ConeGeometry(.09, .26, 6);
    cone.translate(0, .13, 0);
    const n = 150;
    const im = new THREE.InstancedMesh(cone, new THREE.MeshStandardMaterial({ color: new THREE.Color(base).lerp(new THREE.Color(accent), .3), roughness: .5 }), n);
    const m = new THREE.Matrix4(), q = new THREE.Quaternion(), up = new THREE.Vector3(0, 1, 0), p = new THREE.Vector3(), one = new THREE.Vector3(1, 1, 1);
    const ga = Math.PI * (3 - Math.sqrt(5));
    for (let i = 0; i < n; i++) {
      const y = 1 - (i / (n - 1)) * 2, r = Math.sqrt(1 - y * y), th = ga * i;
      p.set(Math.cos(th) * r, y, Math.sin(th) * r);
      q.setFromUnitVectors(up, p.clone().normalize());
      m.compose(p.clone().multiplyScalar(.97), q, one); im.setMatrixAt(i, m);
    }
    group.add(im);
  }

  // tangkai melingkar + daun
  const curve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(0, .86, 0), new THREE.Vector3(.02, 1.15, 0), new THREE.Vector3(.14, 1.38, .04),
    new THREE.Vector3(.34, 1.42, .02), new THREE.Vector3(.4, 1.28, 0), new THREE.Vector3(.3, 1.2, 0),
  ]);
  const stem = new THREE.Mesh(new THREE.TubeGeometry(curve, 48, .045, 8), new THREE.MeshStandardMaterial({ color: '#2fae4e', roughness: .5 }));
  group.add(stem);
  const l1 = makeLeaf(); l1.position.set(0, 1.0, 0); l1.rotation.set(-.3, .4, -1.05); group.add(l1);
  const l2 = makeLeaf('#4ae07a'); l2.position.set(0, 1.0, 0); l2.rotation.set(.3, -.6, 1.15); l2.scale.setScalar(.85); group.add(l2);
  return group;
}

// Normalisasi model GLB: pusatkan & skala SERAGAM ke saiz sasaran.
function normalizeModel(obj, target = 2.1) {
  const box = new THREE.Box3().setFromObject(obj);
  const size = box.getSize(new THREE.Vector3());
  const center = box.getCenter(new THREE.Vector3());
  const max = Math.max(size.x, size.y, size.z) || 1;
  obj.position.sub(center);
  const wrap = new THREE.Group(); wrap.add(obj);
  wrap.scale.setScalar(target / max); // satu nilai untuk x,y,z — bentuk asal kekal
  return wrap;
}

export class FruitStage {
  constructor(canvas, container, { quality = 'HD', aura = true } = {}) {
    this.canvas = canvas; this.container = container;
    this.quality = quality; this.auraOn = aura;
    this.renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: true, powerPreference: 'high-performance' });
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.15;
    this.renderer.setClearColor(0x000000, 0);

    this.scene = new THREE.Scene();
    this.camera = new THREE.PerspectiveCamera(34, 1, .1, 100);

    // Cahaya
    this.scene.add(new THREE.HemisphereLight(0xcdb8ff, 0x1a0a40, 1.1));
    const key = new THREE.DirectionalLight(0xffffff, 1.6); key.position.set(2, 3, 4); this.scene.add(key);
    this.rimA = new THREE.PointLight(0xff4fd8, 18, 10); this.rimA.position.set(-2.5, 1, -1.5); this.scene.add(this.rimA);
    this.rimB = new THREE.PointLight(0x3fb6ff, 18, 10); this.rimB.position.set(2.5, .5, -1.5); this.scene.add(this.rimB);
    this.under = new THREE.PointLight(0x8b5cff, 10, 6); this.under.position.set(0, -1.2, .6); this.scene.add(this.under);

    this.root = new THREE.Group(); this.scene.add(this.root);
    this.holder = new THREE.Group(); this.root.add(this.holder);   // terapung + pop
    this.spinner = new THREE.Group(); this.holder.add(this.spinner); // putaran 360°

    this._buildPlatform();
    this._buildAura();
    this._buildParticles();

    this.loader = new GLTFLoader();
    this.cache = new Map();
    this.current = null;
    this.spin = 0; this.rolling = false; this.pop = 1; this.flare = 0;
    this.auraColor = new THREE.Color('#9b5cff'); this.targetColor = this.auraColor.clone();
    this.clock = new THREE.Clock(); this.t = 0;

    this.resize();
    this.ro = new ResizeObserver(() => this.resize()); this.ro.observe(container);
    window.addEventListener('orientationchange', () => setTimeout(() => this.resize(), 250));
    document.addEventListener('visibilitychange', () => { if (!document.hidden) this.clock.getDelta(); });
    this.setQuality(quality); this.setAura(aura);
    this._loop = this._loop.bind(this);
    this.running = true;
    requestAnimationFrame(this._loop);
  }

  _buildPlatform() {
    const y = -1.55;
    const stone = new THREE.Mesh(
      new THREE.CylinderGeometry(2.05, 2.25, .28, 72),
      new THREE.MeshStandardMaterial({ color: 0x241a4a, roughness: .7, metalness: .2, emissive: 0x1a0d40, emissiveIntensity: .4 })
    );
    stone.position.y = y - .16; this.root.add(stone);
    const edge = new THREE.Mesh(new THREE.TorusGeometry(2.08, .03, 8, 120),
      new THREE.MeshBasicMaterial({ color: 0x7fe0ff, transparent: true, opacity: .9, blending: THREE.AdditiveBlending }));
    edge.rotation.x = Math.PI / 2; edge.position.y = y - .02; this.root.add(edge); this.edge = edge;

    const tex = magicCircleTexture();
    const mk = (r, op) => new THREE.Mesh(new THREE.PlaneGeometry(r * 2, r * 2),
      new THREE.MeshBasicMaterial({ map: tex, color: 0x9fdcff, transparent: true, opacity: op, depthWrite: false, blending: THREE.AdditiveBlending }));
    this.circleA = mk(1.95, .95); this.circleA.rotation.x = -Math.PI / 2; this.circleA.position.y = y; this.root.add(this.circleA);
    this.circleB = mk(1.25, .7); this.circleB.rotation.x = -Math.PI / 2; this.circleB.position.y = y + .01; this.root.add(this.circleB);

    const glow = new THREE.Mesh(new THREE.PlaneGeometry(5, 5), new THREE.MeshBasicMaterial({
      map: radialTexture([[0, 'rgba(255,255,255,.9)'], [.25, 'rgba(160,200,255,.45)'], [1, 'rgba(0,0,0,0)']]),
      color: 0x7fb8ff, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending }));
    glow.rotation.x = -Math.PI / 2; glow.position.y = y - .01; this.root.add(glow); this.floorGlow = glow;

    // pancaran cahaya menegak
    const bc = document.createElement('canvas'); bc.width = 4; bc.height = 128;
    const bg = bc.getContext('2d'); const lg = bg.createLinearGradient(0, 0, 0, 128);
    lg.addColorStop(0, 'rgba(255,255,255,0)'); lg.addColorStop(1, 'rgba(255,255,255,.6)');
    bg.fillStyle = lg; bg.fillRect(0, 0, 4, 128);
    const beamTex = new THREE.CanvasTexture(bc);
    this.beam = new THREE.Mesh(new THREE.CylinderGeometry(1.25, 1.7, 2.6, 48, 1, true),
      new THREE.MeshBasicMaterial({ map: beamTex, color: 0x9b5cff, transparent: true, opacity: .35, side: THREE.DoubleSide, depthWrite: false, blending: THREE.AdditiveBlending }));
    this.beam.position.y = y + 1.3; this.root.add(this.beam);
  }

  _buildAura() {
    this.aura = new THREE.Group(); this.holder.add(this.aura);
    this.auraSprite = new THREE.Sprite(new THREE.SpriteMaterial({
      map: radialTexture([[0, 'rgba(255,255,255,.95)'], [.3, 'rgba(255,255,255,.35)'], [1, 'rgba(255,255,255,0)']]),
      color: 0x9b5cff, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending }));
    this.auraSprite.scale.setScalar(4.4); this.auraSprite.position.z = -.4; this.aura.add(this.auraSprite);

    this.rings = [];
    for (let i = 0; i < 4; i++) {
      const arc = TAU * (.45 + Math.random() * .25);
      const m = new THREE.Mesh(new THREE.TorusGeometry(1.32 + i * .09, .022 - i * .003, 8, 160, arc),
        new THREE.MeshBasicMaterial({ color: 0xffd34d, transparent: true, opacity: .9, depthWrite: false, blending: THREE.AdditiveBlending }));
      m.rotation.set(Math.PI / 2 + (Math.random() - .5) * 1.1, Math.random() * TAU, (Math.random() - .5) * .8);
      m.userData.speed = (i % 2 ? -1 : 1) * (1.2 + Math.random() * 1.2);
      this.aura.add(m); this.rings.push(m);
    }
  }

  _buildParticles() {
    this.maxParticles = 260;
    const geo = new THREE.BufferGeometry();
    this.pPos = new Float32Array(this.maxParticles * 3);
    this.pData = [];
    for (let i = 0; i < this.maxParticles; i++) {
      const d = { a: Math.random() * TAU, r: 1.05 + Math.random() * 1.0, y: -1.5 + Math.random() * 3.2, s: .25 + Math.random() * .8, w: (Math.random() - .5) * 1.6 };
      this.pData.push(d);
    }
    geo.setAttribute('position', new THREE.BufferAttribute(this.pPos, 3));
    this.pMat = new THREE.PointsMaterial({
      size: .09, map: radialTexture([[0, 'rgba(255,255,255,1)'], [.4, 'rgba(255,255,255,.5)'], [1, 'rgba(255,255,255,0)']]),
      color: 0xffd34d, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, sizeAttenuation: true });
    this.points = new THREE.Points(geo, this.pMat);
    this.points.frustumCulled = false;
    this.root.add(this.points);
  }

  resize() {
    const w = this.container.clientWidth, h = this.container.clientHeight;
    if (!w || !h) return;
    const pr = Math.min(window.devicePixelRatio || 1, this.quality === 'HD' ? 2 : 1);
    this.renderer.setPixelRatio(pr);
    this.renderer.setSize(w, h, false); // CSS kekal 100% — tiada regangan
    this.camera.aspect = w / h;          // nisbah sebenar → buah tidak kemek
    this.camera.updateProjectionMatrix();
    this._fitCamera();
    this.renderer.render(this.scene, this.camera);
  }

  _fitCamera() {
    const vt = Math.tan(THREE.MathUtils.degToRad(this.camera.fov / 2));
    const aspect = this.camera.aspect;
    // ruang menegak: buah+platform ±1.75 muat 78% separuh tinggi
    const dV = 1.75 / (vt * .78);
    // ruang mendatar: jejari aura 1.45 muat ~58% separuh lebar (butang sisi di tepi)
    const dH = 1.45 / (vt * aspect * .58);
    const d = Math.max(dV, dH);
    const halfH = d * vt;
    // anjak ke bawah supaya nama/rarity di atas tidak menutup buah
    const lookY = -.12 + halfH * .16;
    this.camera.position.set(0, lookY + d * .2, d);
    this.camera.lookAt(0, lookY, 0);
  }

  setQuality(q) {
    this.quality = q;
    this.activeParticles = q === 'HD' ? this.maxParticles : 70;
    this.points.geometry.setDrawRange(0, this.activeParticles);
    this.rings.forEach((r, i) => r.visible = this.auraOn && (q === 'HD' || i < 2));
    this.beam.visible = q === 'HD';
    this.resize();
  }

  setAura(on) {
    this.auraOn = on;
    this.aura.visible = on; this.points.visible = on;
    this.rings.forEach((r, i) => r.visible = on && (this.quality === 'HD' || i < 2));
  }

  setAuraColor(hex) { this.targetColor.set(hex || '#9b5cff'); }

  startRoll() { this.rolling = true; this.flare = 1; }
  stopRoll() { this.rolling = false; }

  async _getObject(fruit) {
    const key = fruit.id || fruit.name;
    if (this.cache.has(key)) return this.cache.get(key);
    let obj;
    if (fruit.model) {
      try {
        const gltf = await this.loader.loadAsync(fruit.model);
        obj = normalizeModel(gltf.scene);
      } catch (e) {
        console.warn('[FruitStage] Gagal muat model', fruit.model, e);
        obj = makeProceduralFruit(fruit);
      }
    } else {
      obj = makeProceduralFruit(fruit);
    }
    this.cache.set(key, obj);
    return obj;
  }

  async setFruit(fruit, auraHex) {
    const obj = await this._getObject(fruit);
    if (this.current) this.spinner.remove(this.current);
    this.current = obj; this.spinner.add(obj);
    this.pop = 0; this.flare = 1.4;
    this.setAuraColor(auraHex || fruit.color);
  }

  _loop() {
    if (!this.running) return;
    requestAnimationFrame(this._loop);
    if (document.hidden) return;
    const dt = Math.min(this.clock.getDelta(), .05);
    this.t += dt; const t = this.t;

    // putaran (laju semasa roll)
    const targetSpin = this.rolling ? 16 : 0;
    this.spin += (targetSpin - this.spin) * Math.min(1, dt * (this.rolling ? 4 : 2.2));
    this.spinner.rotation.y += dt * (.7 + this.spin);
    this.spinner.rotation.z = Math.sin(t * .8) * .06;

    // terapung
    this.holder.position.y = Math.sin(t * 1.7) * .11 + .05;

    // pop masuk — skala SERAGAM (easeOutBack)
    if (this.pop < 1) {
      this.pop = Math.min(1, this.pop + dt * 2.4);
      const p = this.pop, c1 = 1.9, c3 = c1 + 1;
      const s = 1 + c3 * Math.pow(p - 1, 3) + c1 * Math.pow(p - 1, 2);
      this.holder.scale.setScalar(Math.max(.01, s));
    } else this.holder.scale.setScalar(this.rolling ? 1 + Math.sin(t * 22) * .03 : 1);

    // warna aura licin
    this.auraColor.lerp(this.targetColor, Math.min(1, dt * 4));
    this.flare = Math.max(0, this.flare - dt * 1.2);
    const pulse = .75 + Math.sin(t * 3) * .12 + this.flare * .6;
    this.auraSprite.material.color.copy(this.auraColor).multiplyScalar(pulse);
    this.auraSprite.scale.setScalar(4.2 + Math.sin(t * 2.2) * .2 + this.flare * 1.2);
    this.rings.forEach(r => { r.material.color.copy(this.auraColor).lerp(new THREE.Color('#ffffff'), .25); r.rotation.z += dt * r.userData.speed * (1 + this.spin * .15); });
    this.pMat.color.copy(this.auraColor).lerp(new THREE.Color('#ffffff'), .2);
    this.beam.material.color.copy(this.auraColor);
    this.rimA.color.copy(this.auraColor);
    this.under.color.copy(this.auraColor);
    this.floorGlow.material.color.copy(this.auraColor).lerp(new THREE.Color('#7fb8ff'), .5);

    // magic circle
    const cs = 1 + this.spin * .35;
    this.circleA.rotation.z += dt * .22 * cs;
    this.circleB.rotation.z -= dt * .45 * cs;
    this.circleA.material.opacity = .8 + Math.sin(t * 2) * .15;
    this.edge.material.opacity = .6 + Math.sin(t * 3) * .3;

    // partikel spiral naik
    if (this.auraOn) {
      const n = this.activeParticles, P = this.pPos, sp = 1 + this.spin * .12;
      for (let i = 0; i < n; i++) {
        const d = this.pData[i];
        d.y += d.s * dt * sp; d.a += d.w * dt * sp;
        if (d.y > 1.9) { d.y = -1.5; d.a = Math.random() * TAU; }
        const rr = d.r * (1 - (d.y + 1.5) / 3.4 * .35);
        P[i * 3] = Math.cos(d.a) * rr; P[i * 3 + 1] = d.y + this.holder.position.y * .5; P[i * 3 + 2] = Math.sin(d.a) * rr;
      }
      this.points.geometry.attributes.position.needsUpdate = true;
    }

    this.renderer.render(this.scene, this.camera);
  }
}
