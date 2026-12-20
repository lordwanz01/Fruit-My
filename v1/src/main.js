// FRUIT MY V1 — Phase 1 garden prototype (visual only).
//
// Wires together: environment, plots (existing 3D fruits from /fruitmy/), placeholder
// character + pet, touch camera and the HUD. All gameplay data is TEMPORARY TEST DATA
// from src/dev/testData.js; growth/income are simulated locally by src/dev/localSim.js.
// Nothing is read from or written to Supabase in Phase 1.
import * as THREE from 'three';
import { createRenderer } from '../../fruitmy/src/core/stage.js';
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
import { makeEnvMap } from './render/envMap.js';
import { RollPanel } from './roll/RollPanel.js';
import { getFruitInfo } from '../../fruitmy/src/fruits/catalog.js';
import { TEST_SCENARIOS, DEFAULT_SCENARIO, TEST_CHAT } from './dev/testData.js';
import { plotStatus, collectPlot } from './dev/localSim.js';
import { GARDEN, SEED_INVENTORY } from './config/gameConfig.js';
import { PLAZA_TOP } from './scene/layout.js';
import { sfx, audio } from './audio/sfx.js';
import { QUALITY_INFO as QUALITY } from './ui/qualityInfo.js';

const PREF_KEY = 'fruitmy_v1_prefs'; // UI preferences only (graphics, FPS) — not game data
const isMobile = matchMedia('(pointer: coarse)').matches || Math.min(screen.width, screen.height) < 820;
const loadBar = (p, text) => { document.getElementById('loadBar').style.width = `${Math.round(p * 100)}%`; if (text) document.getElementById('loadText').textContent = text; };
const frame = () => new Promise((r) => requestAnimationFrame(() => r()));

class Game {
  constructor() {
    const prefs = JSON.parse(localStorage.getItem(PREF_KEY) || '{}');
    this.quality = QUALITY[prefs.quality] ? prefs.quality : 'balanced'; // ('auto' from older builds → balanced)
    this.showFps = !!prefs.fps;
    this.scenarios = TEST_SCENARIOS;
    this.canvas = document.getElementById('garden');
    this.ctxLost = false;
    this.restores = 0;
    this.dprScale = 1; // Balanced: automatic resolution scale (1 → 0.67)
  }
  get lite() { return this.quality === 'low' || (this.quality === 'balanced' && isMobile); }
  get maxDpr() { return this.quality === 'high' ? 2 : this.quality === 'low' ? 1 : (isMobile ? 1.5 : 2) * this.dprScale; }

  async init() {
    injectIconSprite();
    loadBar(0.05);
    try { await document.fonts.load('600 40px Fredoka'); } catch { /* fallback font is fine */ }

    const r = this.renderer = createRenderer(this.canvas, { maxDpr: this.maxDpr });
    r.setClearColor(SKY.fog, 1);
    const scene = this.scene = new THREE.Scene();
    scene.fog = new THREE.Fog(SKY.fog, 80, 230);
    this.envTex = makeEnvMap(r);
    scene.environment = this.envTex;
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
    this.bindLifecycle();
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
    this.plots.onMature = () => sfx.mature();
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

    for (const ev of ['resize', 'orientationchange']) addEventListener(ev, () => this.requestResize());
    document.addEventListener('fullscreenchange', () => { this.requestResize(); this.hud.syncFullscreen(); });
    document.addEventListener('webkitfullscreenchange', () => { this.requestResize(); this.hud.syncFullscreen(); });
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
    document.body.classList.add('ready');
    document.getElementById('fps').classList.toggle('on', this.showFps);
    // audio can only start after the first touch (browser rule)
    const kick = () => { sfx.unlock(); removeEventListener('pointerdown', kick, true); };
    addEventListener('pointerdown', kick, true);

    this.last = this.lastFrame = performance.now();
    const loop = (now) => {
      requestAnimationFrame(loop); // schedule first: an error in one frame never stops the game loop
      const cap = QUALITY[this.quality].fps;
      if (cap && cap < 60 && now - this.lastFrame < 1000 / cap - 3) return; // Battery Saver: 30 FPS
      this.lastFrame = now;
      try { this.tick(now); } catch (e) { if (!this._loopErr) { this._loopErr = true; console.error('frame error', e); } }
    };
    requestAnimationFrame(loop);
    window.__FRUITMY_V1__ = this; // debug hook for testing
  }

  // ------------------------------------------------------------ Android background / WebGL lifecycle
  //
  // Leaving Chrome on Android can (1) drop the WebGL context, wiping every GPU-only
  // resource, and (2) fire resize events with temporary or zero viewport sizes while the
  // page is hidden. Previously (1) left the reflection map black (black platforms,
  // darker lighting) and (2) re-fitted the camera to a bogus viewport.
  bindLifecycle() {
    const c = this.canvas;
    c.addEventListener('webglcontextlost', (e) => { e.preventDefault(); this.ctxLost = true; }, false);
    // three.js re-initialises its own GL state first (its listener was added earlier)
    c.addEventListener('webglcontextrestored', () => this.onContextRestored(), false);
    document.addEventListener('visibilitychange', () => (document.hidden ? this.onHidden() : this.onVisible()));
    addEventListener('pagehide', () => this.onHidden());
    addEventListener('pageshow', (e) => { if (e.persisted || !document.hidden) this.onVisible(); });
  }
  onContextRestored() {
    // rebuild the GPU-only reflection environment and force shadow maps / materials to re-upload
    // (the old GPU objects died with the lost context: drop them, don't dispose them)
    this.envTex = makeEnvMap(this.renderer);
    this.scene.environment = this.envTex;
    this.sun.shadow.map = null;
    this.applyShadows();
    this.roll?.stage.scene.traverse((o) => { if (o.material) [].concat(o.material).forEach((m) => { m.needsUpdate = true; }); });
    this.ctxLost = false;
    this.restores++;
    this.resize();
  }
  onHidden() {
    if (this.isHidden) return;
    this.isHidden = true;
    this.camSnap = this.cam?.snapshot();
    this.roll?.onHidden();
    audio.suspend();
  }
  onVisible() {
    if (!this.isHidden || document.hidden) return;
    this.isHidden = false;
    this.last = this.lastFrame = performance.now(); // no giant time step after returning
    // the browser bars and viewport settle over a few frames after returning: re-fit, then
    // put the camera back exactly where the player left it
    const restore = () => { this.resize(); if (this.camSnap) this.cam.restore(this.camSnap); };
    restore(); requestAnimationFrame(restore); setTimeout(restore, 300); setTimeout(() => { restore(); this.camSnap = null; }, 900);
    this.roll?.onVisible();
    audio.resume();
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
    this.pet = this.state.pet ? createPetPlaceholder({ scale: 2.05 }) : null;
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
    if (e.locked) { this.hud.toast(`${e.name} seeds are locked. Unlock them in Seed Inventory to plant.`); sfx.error(); return false; }
    e.count--;
    Object.assign(d, { fruit: e.fruit, mutation: e.mutation, plantedAt: Date.now(), collectedAt: null });
    prebuildFruit(e.fruit);
    this.character.emote('cheer');
    sfx.plant();
    this.hud.toast(`Planted ${e.name} (${e.mutation}) in plot ${n} · TEST`);
    return true;
  }
  /** TEST ONLY: unlock the next plot with test coins (Phase 2: validated on the server). */
  unlockPlot(n) {
    const d = this.state.plots[n - 1], price = GARDEN.unlockPrice[n];
    const next = this.state.plots.find((p) => !p.unlocked);
    if (!d || d.unlocked) return false;
    if (next?.plot !== n) { this.hud.toast(`Unlock plot ${next.plot} first.`); sfx.error(); return false; }
    if (this.state.coins < price) { this.hud.toast('Not enough coins yet.'); sfx.error(); return false; }
    this.state.coins -= price;
    d.unlocked = true;
    this.plots.celebrate(n);
    this.character.emote('cheer');
    sfx.plotUnlock();
    this.hud.toast(`Plot ${n} unlocked · TEST coins only`);
    return true;
  }
  statusOf(d) { return d.unlocked ? plotStatus(d, Date.now()) : { state: 'locked' }; }

  // ------------------------------------------------------------ actions (local test sim)
  collectPlot(n, { quiet = false, delay = 0, budget } = {}) {
    const d = this.state.plots[n - 1];
    const gained = collectPlot(d, Date.now());
    if (gained > 0) {
      this.state.coins += gained;
      const { width, height } = this.size;
      this.hud.flyCoins(this.plots.screenPos(n, this.camera, width, height), gained, { delay, budget, quiet });
      this.plots.burst(n);
      if (!quiet) { this.character.emote('cheer'); sfx.collect(); }
    }
    return gained;
  }
  collectAll() {
    const ready = this.state.plots.filter((p) => p.unlocked && this.statusOf(p).pending > 0);
    if (!ready.length) { this.hud.toast('No coins to collect yet. Mature fruits earn coins every 10 seconds.'); sfx.error(); return; }
    // one shared coin budget for the whole burst, so 9 plots never spawn 9× the particles
    const budget = { left: 22 };
    let total = 0;
    ready.forEach((p, i) => { total += this.collectPlot(p.plot, { quiet: true, delay: i * 110, budget }); });
    this.character.emote('cheer');
    this.hud.goldenCollect(total);
    sfx.collectAll();
  }
  emote() { this._em = ((this._em ?? -1) + 1) % EMOTES.length; this.character.emote(EMOTES[this._em]); }

  tap(x, y) {
    this.ndc.set((x / this.size.width) * 2 - 1, -(y / this.size.height) * 2 + 1);
    this.raycaster.setFromCamera(this.ndc, this.camera);
    const targets = [this.character.hit, ...this.plots.hitMeshes];
    if (this.pet) targets.push(this.pet.hit);
    const hits = this.raycaster.intersectObjects(targets, false);
    if (!hits.length) return;
    // the small pet wins over the bigger farmer/plot targets behind or around it
    const o = (this.pet && hits.find((h) => h.object === this.pet.hit)?.object) || hits[0].object;
    sfx.click();
    if (o === this.character.hit) { this.emote(); this.hud.openCharacter(); }
    else if (this.pet && o === this.pet.hit) { this.pet.react(); sfx.pop(); this.hud.openPet(); }
    else if (o.userData.plot) this.hud.openPlot(o.userData.plot);
  }

  // ------------------------------------------------------------ settings
  savePrefs() { localStorage.setItem(PREF_KEY, JSON.stringify({ quality: this.quality, fps: this.showFps })); }
  setQuality(q) {
    if (!QUALITY[q]) return;
    this.quality = q; this.dprScale = 1; this._perf = null; this.savePrefs();
    this.renderer.setPixelRatio(Math.min(devicePixelRatio || 1, this.maxDpr));
    this.plots.setLite(this.lite);
    // rebuild the environment at the new detail level (geometry is unique to it, so free it)
    const envQ = this.lite ? 'lite' : 'high';
    if (envQ !== this.envQ) {
      this.envQ = envQ;
      this.scene.remove(this.env.root);
      // after a WebGL context restore, three.js still holds dispose hooks from the dead
      // context; disposing then only logs warnings, so let the GC drop that scenery instead
      if (!this.restores) this.env.root.traverse((o) => o.geometry?.dispose());
      this.env = createEnvironment({ quality: envQ });
      this.scene.add(this.env.root);
    }
    this.applyShadows();
    this.resize();
  }
  // soft shadow maps: off in Battery Saver, 1024 on phones (Balanced), 2048 on desktop/High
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

  requestResize() {
    this.resize();
    clearTimeout(this._rzT); this._rzT = setTimeout(() => this.resize(), 250); // Android reports the final size late
  }
  resize() {
    let w = innerWidth, h = innerHeight;
    // ignore the bogus sizes Android reports while the tab is hidden or being restored
    if (this.size && (document.hidden || w < 50 || h < 50)) return;
    w = Math.max(50, w); h = Math.max(50, h);
    this.size = { width: w, height: h };
    this.renderer.setPixelRatio(Math.min(devicePixelRatio || 1, this.maxDpr));
    this.renderer.setSize(w, h, false);
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
    this.cam.fit(w / h);
  }

  // Balanced: if the phone can't hold ~50 FPS, lower the render resolution a step at a time
  adaptPerformance(now) {
    if (this.quality !== 'balanced' || this.isHidden) return;
    const p = this._perf || (this._perf = { t0: now, n: 0 });
    p.n++;
    if (now - p.t0 < 2500) return;
    const fps = (p.n * 1000) / (now - p.t0);
    this._perf = { t0: now, n: 0 };
    if (fps < 45 && this.dprScale > 0.67) {
      this.dprScale = Math.max(0.67, this.dprScale - 0.17);
      this.renderer.setPixelRatio(Math.min(devicePixelRatio || 1, this.maxDpr));
      this.renderer.setSize(this.size.width, this.size.height, false);
    }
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
    // the farmer faces the camera (with a slight, natural three-quarter turn); the pet wanders
    const ch = this.character.root;
    const want = this.cam.az + 0.22 * Math.sin(t * 0.13);
    ch.rotation.y += Math.atan2(Math.sin(want - ch.rotation.y), Math.cos(want - ch.rotation.y)) * Math.min(1, dt * 1.5);
    this.pet?.update(dt, t, ch.position, this.camera.position);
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
    if (!this.ctxLost) {
      this.renderer.render(this.scene, this.camera);
      // Seed Roll Panel reveal stage (drawn into the same canvas, inside the panel's window)
      this.plots.occluder = this.roll.render(this.renderer, this.size.height);
    }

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
    this.adaptPerformance(now);
    if (this.showFps) this.fpsMeter(now);
  }
  fpsMeter(now) {
    this._fc = (this._fc || 0) + 1;
    if (!this._ft) this._ft = now;
    if (now - this._ft >= 1000) {
      const info = this.renderer.info.render;
      document.getElementById('fps').textContent = `${Math.round(this._fc * 1000 / (now - this._ft))} fps · ${QUALITY[this.quality].label}\n${info.calls} calls\n${(info.triangles / 1000).toFixed(0)}k tris\nDPR ${this.renderer.getPixelRatio().toFixed(2)}`;
      this._fc = 0; this._ft = now;
    }
  }
}

new Game().init().catch((e) => {
  console.error(e);
  document.getElementById('loadText').textContent = 'Could not start the 3D garden: ' + e.message;
});
