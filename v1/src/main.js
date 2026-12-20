// FRUIT MY V1 — Phase 1 garden prototype (visual only).
//
// Wires together: environment, plots (existing 3D fruits from /fruitmy/), placeholder
// character + pet, touch camera and the HUD. All gameplay data is TEMPORARY TEST DATA
// from src/dev/testData.js; growth/income are simulated locally by src/dev/localSim.js.
// Nothing is read from or written to Supabase in Phase 1.
import * as THREE from 'three';
import { createRenderer, getEnvironment } from '../../fruitmy/src/core/stage.js';
import { warmupMutations } from '../../fruitmy/src/mutations/MutationSystem.js';
import { prebuildFruit } from '../../fruitmy/src/fruits/FruitFactory.js';
import { createEnvironment, SKY } from './scene/environment.js';
import { PlotManager } from './scene/plots.js';
import { createCharacter, EMOTES } from './scene/character.js';
import { createPetPlaceholder } from './scene/pet.js';
import { GardenCamera } from './scene/GardenCamera.js';
import { Hud } from './ui/hud.js';
import { injectIconSprite, useIconFactory } from './ui/icons.js';
import { IconFactory, hydrateIcons } from './render/IconFactory.js';
import { RollPanel } from './roll/RollPanel.js';
import { getFruitInfo } from '../../fruitmy/src/fruits/catalog.js';
import { TEST_SCENARIOS, DEFAULT_SCENARIO, TEST_CHAT } from './dev/testData.js';
import { plotStatus, collectPlot } from './dev/localSim.js';
import { GARDEN, SEED_INVENTORY } from './config/gameConfig.js';
import { PLAZA_TOP } from './scene/layout.js';

const PREF_KEY = 'fruitmy_v1_prefs'; // UI preferences only (graphics, FPS) — not game data
const isMobile = matchMedia('(pointer: coarse)').matches || Math.min(screen.width, screen.height) < 820;
const loadBar = (p, text) => { document.getElementById('loadBar').style.width = `${Math.round(p * 100)}%`; if (text) document.getElementById('loadText').textContent = text; };
const frame = () => new Promise((r) => requestAnimationFrame(() => r()));

class Game {
  constructor() {
    const prefs = JSON.parse(localStorage.getItem(PREF_KEY) || '{}');
    this.quality = prefs.quality || 'auto';
    this.showFps = !!prefs.fps;
    this.scenarios = TEST_SCENARIOS;
    this.canvas = document.getElementById('garden');
  }
  get lite() { return this.quality === 'low' || (this.quality === 'auto' && isMobile); }
  get maxDpr() { return this.quality === 'high' ? 2 : this.quality === 'low' ? 1 : (isMobile ? 1.5 : 2); }

  async init() {
    injectIconSprite();
    loadBar(0.05);
    try { await document.fonts.load('600 40px Fredoka'); } catch { /* fallback font is fine */ }

    const r = this.renderer = createRenderer(this.canvas, { maxDpr: this.maxDpr });
    r.setClearColor(SKY.fog, 1);
    const scene = this.scene = new THREE.Scene();
    scene.fog = new THREE.Fog(SKY.fog, 80, 230);
    scene.environment = getEnvironment(r);
    scene.environmentIntensity = 0.5;
    // fixed V1 lighting: warm key sun with soft shadows, cool sky fill, gentle bounce
    const hemi = this.hemi = new THREE.HemisphereLight('#e4f4ff', '#6f7f5a', 1.0);
    const sun = this.sun = new THREE.DirectionalLight('#fff1da', 2.6);
    sun.position.copy(SKY.sunDir).multiplyScalar(30);
    sun.target.position.set(0, 0, 0);
    const sc = sun.shadow.camera; sc.left = -17; sc.right = 17; sc.top = 17; sc.bottom = -17; sc.near = 5; sc.far = 70;
    sun.shadow.bias = -0.0006; sun.shadow.normalBias = 0.03; sun.shadow.radius = 4;
    const fill = new THREE.DirectionalLight('#bcdcff', 0.5); fill.position.set(-12, 8, 14);
    scene.add(hemi, sun, sun.target, fill);
    this.applyShadows();
    this.camera = new THREE.PerspectiveCamera(38, 1, 0.1, 900);
    loadBar(0.1, 'Sculpting icons…'); await frame();
    // sculpted 3D HUD icons, rendered once into images
    this.icons = new IconFactory().build();
    useIconFactory(this.icons);
    hydrateIcons(this.icons);
    loadBar(0.18, 'Shaping the island…'); await frame();

    this.envQ = this.lite ? 'lite' : 'high';
    this.env = createEnvironment({ quality: this.envQ });
    scene.add(this.env.root);
    loadBar(0.45, 'Planting palms…'); await frame();

    this.plots = new PlotManager(scene, document.getElementById('labels'), { lite: this.lite });
    this.cam = new GardenCamera(this.camera, this.canvas, {
      onTap: (x, y) => this.tap(x, y),
      onInteract: () => {},
    });
    this.hud = new Hud(this);
    this.hud.setChat(TEST_CHAT);
    this.roll = new RollPanel(this);
    hydrateIcons(this.icons);
    this.raycaster = new THREE.Raycaster();
    this.ndc = new THREE.Vector2();

    this.loadScenario(DEFAULT_SCENARIO, true);
    loadBar(0.7, 'Ripening fruits…'); await frame();

    addEventListener('resize', () => this.resize());
    this.resize();
    this.cam.dist = this.cam.homeDist * 1.25; this.cam.tDist = this.cam.homeDist; // gentle intro dolly
    this.cam.az = -0.5;

    // pre-compile shaders (incl. all mutation FX) so nothing hitches during play
    this.tick(performance.now());
    warmupMutations(r, scene, this.camera);
    r.compile(scene, this.camera);
    r.compile(this.roll.stage.scene, this.roll.stage.camera);
    loadBar(1, 'Welcome to your garden!');
    await frame();
    document.getElementById('loading').classList.add('done');
    document.getElementById('fps').classList.toggle('on', this.showFps);

    this.last = performance.now();
    const loop = (now) => { this.tick(now); requestAnimationFrame(loop); };
    requestAnimationFrame(loop);
    window.__FRUITMY_V1__ = this; // debug hook for testing
  }

  // ------------------------------------------------------------ test data
  loadScenario(key, first = false) {
    const s = this.scenarios[key];
    this.scenarioKey = key;
    const now = Date.now();
    this.state = {
      __TEST__: true,
      player: { ...s.player },
      coins: s.player.coins,
      character: structuredClone(s.character),
      pet: s.pet ? { ...s.pet } : null,
      rolls: 0,
      testFastRoll: false,
      seeds: new Map(),
      plots: Array.from({ length: GARDEN.maxPlots }, (_, i) => {
        const n = i + 1, d = s.plots.find((p) => p.plot === n);
        return { plot: n, unlocked: n <= s.unlockedPlots, fruit: d?.fruit || null, mutation: d?.mutation || null,
          plantedAt: d ? now - d.plantedAgoSec * 1000 : 0, collectedAt: null };
      }),
    };
    for (const p of this.state.plots) if (p.fruit) prebuildFruit(p.fruit);
    for (const [fruit, mutation, count] of s.seeds || []) this._seedEntry(fruit, mutation).count = count;
    // character + pet
    if (this.character) this.scene.remove(this.character.root);
    if (this.pet) this.scene.remove(this.pet.root);
    this.character = createCharacter(this.state.character);
    this.character.root.position.y = PLAZA_TOP;
    this.character.root.scale.setScalar(1.3); // hero-sized for the garden composition
    this.scene.add(this.character.root);
    this.pet = this.state.pet ? createPetPlaceholder({ scale: 1.7 }) : null;
    if (this.pet) this.scene.add(this.pet.root);
    // only the bigger shapes cast shadows (small details would just add draw calls)
    for (const r of [this.character.root, this.pet?.root]) r?.traverse((o) => {
      if (!o.isMesh || !o.castShadow) return;
      o.geometry.computeBoundingSphere();
      if (o.geometry.boundingSphere.radius * Math.max(o.scale.x, o.scale.y, o.scale.z) < 0.16) o.castShadow = false;
    });
    this.hud.setPlayer(this.state.player);
    this.hud.setAvatar(this.icons.portrait(this.character.root, 'portrait:' + key));
    this.hud.closeSheet();
    if (!first) this.hud.toast(`Loaded test scenario: ${s.label}`);
  }
  // ------------------------------------------------------------ TEST seed inventory
  _seedEntry(fruit, mutation) {
    const key = `${fruit}|${mutation}`;
    let e = this.state.seeds.get(key);
    if (!e) {
      const info = getFruitInfo(fruit);
      e = { __TEST__: true, key, fruit, mutation, rarity: info.rarity, name: info.name, count: 0, locked: false, at: 0 };
      this.state.seeds.set(key, e);
    }
    return e;
  }
  /** Every rolled seed goes straight to the inventory. Returns { ok:false } if that stack is full (999). */
  addSeed(res) {
    const e = this._seedEntry(res.fruit, res.mutation);
    if (e.count >= SEED_INVENTORY.maxStack) return { ok: false, count: e.count };
    e.count++; e.at = Date.now();
    this.state.rolls++;
    this.hud.refreshSeeds();
    return { ok: true, count: e.count };
  }
  plantSeed(n, key) {
    const d = this.state.plots[n - 1], e = this.state.seeds.get(key);
    if (!d?.unlocked || d.fruit || !e || e.count <= 0) return false;
    e.count--;
    Object.assign(d, { fruit: e.fruit, mutation: e.mutation, plantedAt: Date.now(), collectedAt: null });
    prebuildFruit(e.fruit);
    this.character.emote('cheer');
    this.hud.toast(`Planted ${e.name} (${e.mutation}) in plot ${n} · TEST`);
    return true;
  }
  statusOf(d) { return d.unlocked ? plotStatus(d, Date.now()) : { state: 'locked' }; }

  // ------------------------------------------------------------ actions (local test sim)
  collectPlot(n, quiet = false) {
    const d = this.state.plots[n - 1];
    const gained = collectPlot(d, Date.now());
    if (gained > 0) {
      this.state.coins += gained;
      const { width, height } = this.size;
      this.hud.flyCoins(this.plots.screenPos(n, this.camera, width, height), gained);
      if (!quiet) this.character.emote('cheer');
    }
    return gained;
  }
  collectAll() {
    let total = 0;
    for (const p of this.state.plots) if (p.unlocked) total += this.collectPlot(p.plot, true);
    if (total > 0) this.character.emote('cheer');
    else this.hud.toast('No coins to collect yet. Mature fruits earn coins every 10 seconds.');
  }
  emote() { this._em = ((this._em ?? -1) + 1) % EMOTES.length; this.character.emote(EMOTES[this._em]); }

  tap(x, y) {
    this.ndc.set((x / this.size.width) * 2 - 1, -(y / this.size.height) * 2 + 1);
    this.raycaster.setFromCamera(this.ndc, this.camera);
    const hits = this.raycaster.intersectObjects([this.character.hit, ...this.plots.hitMeshes], false);
    if (!hits.length) return;
    const o = hits[0].object;
    if (o === this.character.hit) this.emote();
    else if (o.userData.plot) this.hud.openPlot(o.userData.plot);
  }

  // ------------------------------------------------------------ settings
  savePrefs() { localStorage.setItem(PREF_KEY, JSON.stringify({ quality: this.quality, fps: this.showFps })); }
  setQuality(q) {
    this.quality = q; this.savePrefs();
    this.renderer.setPixelRatio(Math.min(devicePixelRatio || 1, this.maxDpr));
    this.plots.setLite(this.lite);
    // rebuild the environment at the new detail level (geometry is unique to it, so free it)
    const envQ = this.lite ? 'lite' : 'high';
    if (envQ !== this.envQ) {
      this.envQ = envQ;
      this.scene.remove(this.env.root);
      this.env.root.traverse((o) => o.geometry?.dispose());
      this.env = createEnvironment({ quality: envQ });
      this.scene.add(this.env.root);
    }
    this.applyShadows();
    this.resize();
  }
  // soft shadow maps: off in Battery saver, 1024 on phones, 2048 on desktop/High
  applyShadows() {
    const r = this.renderer, on = this.quality !== 'low';
    r.shadowMap.enabled = on;
    r.shadowMap.type = THREE.PCFShadowMap;
    this.sun.castShadow = on;
    const size = this.quality === 'high' || !isMobile ? 2048 : 1024;
    if (this.sun.shadow.mapSize.x !== size) { this.sun.shadow.mapSize.set(size, size); this.sun.shadow.map?.dispose(); this.sun.shadow.map = null; }
    r.shadowMap.needsUpdate = true;
    this.scene.traverse((o) => { if (o.material) [].concat(o.material).forEach((m) => { m.needsUpdate = true; }); });
  }
  toggleFps() { this.showFps = !this.showFps; this.savePrefs(); document.getElementById('fps').classList.toggle('on', this.showFps); }

  resize() {
    const w = innerWidth, h = innerHeight;
    this.size = { width: w, height: h };
    this.renderer.setSize(w, h, false);
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
    this.cam.fit(w / h);
  }

  // ------------------------------------------------------------ frame
  tick(now) {
    const dt = Math.min(0.05, Math.max(0, (now - (this.last ?? now)) / 1000));
    this.last = now;
    const t = now / 1000;
    this.env.update(t);
    // wide screens: slide the garden left while the Roll Panel is open on the right
    if (this.roll) {
      const W = this.size.width, panel = this.roll.state === 'expanded' && W >= 900 && W / this.size.height > 1.2;
      this.cam.tShiftX = panel ? Math.min(0.4, 2 * 250 / W) : 0;
    }
    this.cam.update(dt);
    // character turns gently toward the camera; pet wanders around it
    const ch = this.character.root;
    const want = this.cam.az;
    ch.rotation.y += Math.atan2(Math.sin(want - ch.rotation.y), Math.cos(want - ch.rotation.y)) * Math.min(1, dt * 1.5);
    this.pet?.update(dt, t, ch.position);
    let petDir = null;
    if (this.pet) {
      const pp = this.pet.root.position, a = Math.atan2(pp.x - ch.position.x, pp.z - ch.position.z) - ch.rotation.y;
      petDir = Math.atan2(Math.sin(a), Math.cos(a));
    }
    this.character.update(dt, t, { petDir });

    const wall = Date.now();
    this.plots.sync(this.state.plots, (d) => plotStatus(d, wall));
    this.plots.update(dt, t, this.camera, this.size.width, this.size.height);
    this.roll.tick(now, dt);
    this.renderer.render(this.scene, this.camera);
    // Seed Roll Panel reveal stage (drawn into the same canvas, inside the panel's window)
    this.plots.occluder = this.roll.render(this.renderer, this.size.height);

    if (!this._hudT || now - this._hudT > 250) {
      this._hudT = now;
      let rate = 0, pending = 0;
      for (const p of this.state.plots) {
        if (!p.unlocked) continue;
        const s = plotStatus(p, wall);
        if (s.state === 'mature') { rate += s.rate; pending += s.pending; }
      }
      this.hud.setCoins(this.state.coins, rate);
      this.hud.setPending(pending);
      this.hud.refreshPlot();
    }
    if (this.showFps) this.fpsMeter(now);
  }
  fpsMeter(now) {
    this._fc = (this._fc || 0) + 1;
    if (!this._ft) this._ft = now;
    if (now - this._ft >= 1000) {
      const info = this.renderer.info.render;
      document.getElementById('fps').textContent = `${Math.round(this._fc * 1000 / (now - this._ft))} fps\n${info.calls} calls\n${(info.triangles / 1000).toFixed(0)}k tris\nDPR ${this.renderer.getPixelRatio()}`;
      this._fc = 0; this._ft = now;
    }
  }
}

new Game().init().catch((e) => {
  console.error(e);
  document.getElementById('loadText').textContent = 'Could not start the 3D garden: ' + e.message;
});
