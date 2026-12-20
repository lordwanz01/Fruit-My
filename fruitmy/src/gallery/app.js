// FRUIT MY — interactive 3D fruit gallery (mobile first).
import * as THREE from 'three';
import { CATALOG } from '../fruits/catalog.js';
import { createFruit, getFruitStats } from '../fruits/FruitFactory.js';
import { RARITIES, RARITY_ORDER } from '../core/rarity.js';
import { FruitDisplay } from '../FruitDisplay.js';
import { TouchInspect } from '../controls/TouchInspect.js';
import { createRenderer, addStudioLights } from '../core/stage.js';
import { MUTATIONS, getMutationInfo, formatOdds, rollMutation } from '../mutations/config.js';
import { warmupMutations } from '../mutations/MutationSystem.js';
import { rng } from '../core/math.js';

const $ = (id) => document.getElementById(id);
const canvas = $('view');
const stage = $('stage');
const renderer = createRenderer(canvas, { maxDpr: 2 });

// ---------------------------------------------------------------- scenes
const scene = new THREE.Scene();
addStudioLights(scene, renderer);
const camera = new THREE.PerspectiveCamera(34, 1, 0.1, 200);

const thumbScene = new THREE.Scene();
addStudioLights(thumbScene, renderer);
const thumbCam = new THREE.PerspectiveCamera(30, 1, 0.1, 20);
thumbCam.position.set(0, 0.55, 4.3);
thumbCam.lookAt(0, -0.02, 0);

// futuristic garden floor (garden mode only)
const floor = (() => {
  const S = 512, c = document.createElement('canvas'); c.width = c.height = S;
  const x = c.getContext('2d');
  const g = x.createRadialGradient(S / 2, S / 2, 0, S / 2, S / 2, S / 2);
  g.addColorStop(0, 'rgba(40,60,120,0.55)'); g.addColorStop(0.7, 'rgba(15,22,50,0.35)'); g.addColorStop(1, 'rgba(5,8,20,0)');
  x.fillStyle = g; x.fillRect(0, 0, S, S);
  x.strokeStyle = 'rgba(120,170,255,0.18)'; x.lineWidth = 1;
  for (let i = 0; i <= S; i += 16) { x.beginPath(); x.moveTo(i, 0); x.lineTo(i, S); x.stroke(); x.beginPath(); x.moveTo(0, i); x.lineTo(S, i); x.stroke(); }
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace;
  const m = new THREE.Mesh(new THREE.CircleGeometry(1, 64).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ map: t, transparent: true, depthWrite: false, toneMapped: false }));
  m.position.y = -0.36;
  m.renderOrder = -1;
  return m;
})();

// ---------------------------------------------------------------- state
const state = {
  mutation: 'normal', gardenRandom: false, gardenSeed: 1,
  mode: 'inspect', filter: 'all', query: '', current: CATALOG[0].id,
  autoSpin: true, dist: 6.4, distTarget: 6.4, gardenYaw: 0, gardenYawVel: 0, holding: false, gardenIdle: 0,
};
let display = null;      // inspect mode FruitDisplay
let garden = null;       // { group, displays[] }
const filtered = () => CATALOG.filter((f) => (state.filter === 'all' || f.rarity === state.filter) && f.name.toLowerCase().includes(state.query));

// ---------------------------------------------------------------- UI build
const counts = Object.fromEntries(RARITY_ORDER.map((r) => [r, CATALOG.filter((f) => f.rarity === r).length]));
const filtersEl = $('filters');
const chipDefs = [{ key: 'all', label: 'All', c: '#9fb4ff', n: CATALOG.length }, ...RARITY_ORDER.map((r) => ({ key: r, label: RARITIES[r].label, c: RARITIES[r].ui, n: counts[r] }))];
for (const d of chipDefs) {
  const b = document.createElement('button');
  b.className = 'chip' + (d.key === 'all' ? ' on' : '') + (d.key === 'secret' ? ' secret' : '');
  b.style.setProperty('--c', d.c);
  b.dataset.key = d.key;
  b.innerHTML = `<i></i>${d.label} <small>${d.n}</small>`;
  b.onclick = () => { state.filter = d.key; refreshList(); };
  filtersEl.appendChild(b);
}
$('search').addEventListener('input', (e) => { state.query = e.target.value.trim().toLowerCase(); refreshList(); });

// ---------------------------------------------------------------- mutation selector
const mutEl = $('mutchips');
const grad = (m) => (m.gradient.length > 2 ? `conic-gradient(${m.gradient.join(',')},${m.gradient[0]})` : `radial-gradient(circle at 35% 30%, ${m.gradient[0]}, ${m.gradient[1]})`);
for (const m of MUTATIONS) {
  const b = document.createElement('button');
  b.className = 'mchip' + (m.key === 'normal' ? ' on' : '');
  b.dataset.key = m.key;
  b.style.setProperty('--mc', m.color);
  b.style.setProperty('--mg', grad(m));
  b.innerHTML = `<i></i><span>${m.label}<small>${formatOdds(m.probability)}</small></span>`;
  b.onclick = () => setMutation(m.key);
  mutEl.appendChild(b);
}
{
  const b = document.createElement('button');
  b.className = 'mchip random';
  b.dataset.key = 'random';
  b.style.setProperty('--mc', '#9fd0ff');
  b.style.setProperty('--mg', 'conic-gradient(#cfd6e6 0 70%, #ffc83a 0 85%, #ff6ad5 0 92%, #9ff0ff 0 96%, #7dff3a 0 98%, #a97bff 0 99.5%, #b13bff 0)');
  b.innerHTML = '<i></i><span>Random<small>roll by odds</small></span>';
  b.onclick = () => { state.gardenRandom = true; state.gardenSeed++; applyMutationToGarden(); refreshMutationUI(); };
  mutEl.appendChild(b);
}

function setMutation(key) {
  state.mutation = key;
  state.gardenRandom = false;
  if (state.mode === 'inspect') display?.setMutation(key);   // swaps only this fruit's materials/effects
  else applyMutationToGarden();
  refreshMutationUI();
}
function applyMutationToGarden() {
  if (!garden) return;
  const r = rng(state.gardenSeed * 9973);
  const tally = {};
  for (const d of garden.displays) {
    const k = state.gardenRandom ? rollMutation(r) : state.mutation;
    d.setMutation(k);
    tally[k] = (tally[k] || 0) + 1;
  }
  const parts = MUTATIONS.filter((m) => tally[m.key]).map((m) => `${tally[m.key]} ${m.label}`);
  $('gardenMeta').textContent = `${garden.displays.length} fruits · ${parts.join(' · ')} · tap one to inspect`;
}
function refreshMutationUI() {
  for (const b of mutEl.children) b.classList.toggle('on', state.gardenRandom && state.mode === 'garden' ? b.dataset.key === 'random' : b.dataset.key === state.mutation);
  const m = getMutationInfo(state.mutation);
  const mb = $('mbadge');
  mb.hidden = m.key === 'normal';
  mb.textContent = m.label.toUpperCase();
  mb.style.setProperty('--mg', m.gradient.length > 2 ? `linear-gradient(90deg,${m.gradient.join(',')})` : `linear-gradient(90deg,${m.gradient[0]},${m.gradient[1]})`);
  mb.style.setProperty('--mc', m.color);
  mb.classList.toggle('dark', m.key === 'void');
  const f = CATALOG.find((x) => x.id === state.current);
  if (f) $('fmeta').textContent = `#${String(f.index).padStart(2, '0')} of 48 · ${m.label} mutation · ${formatOdds(m.probability)} odds`;
}

const grid = $('grid');
const cards = new Map();
const thumbQueue = [];
for (const f of CATALOG) {
  const R = RARITIES[f.rarity];
  const el = document.createElement('button');
  el.className = 'card' + (f.rarity === 'secret' ? ' secret' : '');
  el.style.setProperty('--c', R.ui);
  el.innerHTML = `<span class="num">#${String(f.index).padStart(2, '0')}</span><canvas width="192" height="192"></canvas><div class="n">${f.name}</div><div class="r">${R.label}</div>`;
  el.onclick = () => { select(f.id); if (state.mode === 'garden') setMode('inspect'); if (window.innerWidth < 1000) window.scrollTo({ top: 0, behavior: 'smooth' }); };
  grid.appendChild(el);
  cards.set(f.id, el);
  thumbQueue.push(f.id);
}

function refreshList() {
  const list = filtered();
  const ids = new Set(list.map((f) => f.id));
  for (const [id, el] of cards) el.hidden = !ids.has(id);
  for (const b of filtersEl.children) b.classList.toggle('on', b.dataset.key === state.filter);
  $('count').textContent = list.length;
  if (state.mode === 'garden') buildGarden();
  else if (list.length && !ids.has(state.current)) select(list[0].id);
}

// ---------------------------------------------------------------- inspect mode
function select(id) {
  state.current = id;
  for (const [cid, el] of cards) el.classList.toggle('on', cid === id);
  const f = CATALOG.find((x) => x.id === id);
  const R = RARITIES[f.rarity];
  document.documentElement.style.setProperty('--rc', R.ui);
  document.body.classList.toggle('secret', f.rarity === 'secret');
  $('badge').textContent = R.label.toUpperCase();
  $('fname').textContent = f.name;
  refreshMutationUI();
  $('flore').textContent = f.lore;
  if (location.hash !== '#' + id) history.replaceState(null, '', '#' + id);
  if (state.mode !== 'inspect') return;
  $('loading').classList.add('on');
  // build on next frame so the "growing" label can paint
  requestAnimationFrame(() => setTimeout(() => {
    if (state.current !== id) return;
    const prevYaw = display ? display.pivot.rotation.y : -0.6;
    display?.dispose();
    display = new FruitDisplay(id, { spinSpeed: 0.45, mutation: state.mutation });
    display.pivot.rotation.y = prevYaw;
    display.anim.spinSpeed = state.autoSpin ? 0.45 : 0;
    scene.add(display.root);
    const s = getFruitStats(id);
    $('spec').textContent = `${s.tris.toLocaleString()} tris · ${s.drawCalls} draw calls`;
    $('loading').classList.remove('on');
  }, 0));
}
function step(dir) {
  const list = filtered();
  if (!list.length) return;
  const i = list.findIndex((f) => f.id === state.current);
  select(list[(i + dir + list.length) % list.length].id);
}
$('prev').onclick = () => step(-1);
$('next').onclick = () => step(1);
window.addEventListener('keydown', (e) => { if (e.target.tagName === 'INPUT') return; if (e.key === 'ArrowLeft') step(-1); if (e.key === 'ArrowRight') step(1); });

// ---------------------------------------------------------------- garden mode
function clearGarden() {
  if (!garden) return;
  garden.displays.forEach((d) => d.dispose());
  garden.group.removeFromParent();
  garden = null;
}
function buildGarden() {
  clearGarden();
  const list = filtered();
  const group = new THREE.Group();
  const aspect = THREE.MathUtils.clamp(camera.aspect || 1, 0.5, 2.2);
  const cols = Math.max(1, Math.round(Math.sqrt(list.length * aspect * 0.85)));
  const rows = Math.ceil(list.length / cols);
  const sp = 3.3;
  const displays = list.map((f, i) => {
    const d = new FruitDisplay(f.id, { lite: list.length > 12, spinSpeed: 0.35 });
    const c = i % cols, r = Math.floor(i / cols);
    d.root.position.set((c - (cols - 1) / 2) * sp, 0, (r - (rows - 1) / 2) * sp);
    d.anim.spinSpeed = state.autoSpin ? 0.35 : 0;
    group.add(d.root);
    return d;
  });
  const ext = Math.max(cols, rows) * sp;
  floor.scale.setScalar(ext * 0.85 + 3);
  group.add(floor);
  scene.add(group);
  garden = { group, displays, ext, cols, rows, sp };
  state.distTarget = state.dist = gardenDist(garden);
  applyMutationToGarden();
}

function gardenDist(g) {
  const vf = THREE.MathUtils.degToRad(camera.fov) / 2;
  const hf = Math.atan(Math.tan(vf) * camera.aspect);
  const w = (g.cols * g.sp) / 2 + 0.8, d = (g.rows * g.sp) / 2 + 0.8;
  return Math.max(w / Math.tan(hf), (d * 0.8) / Math.tan(vf), 6) * 0.92;
}
function inspectDist() { return camera.aspect < 0.9 ? 7.3 : 6.4; }

function setMode(mode) {
  state.mode = mode;
  document.body.classList.toggle('garden', mode === 'garden');
  $('modeInspect').classList.toggle('on', mode === 'inspect');
  $('modeGarden').classList.toggle('on', mode === 'garden');
  $('hud').hidden = mode !== 'inspect';
  $('gardenHud').hidden = mode !== 'garden';
  if (mode === 'garden') {
    display?.dispose(); display = null;
    $('spec').textContent = '';
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 1.5));
    buildGarden();
    $('hint').textContent = 'Swipe to turn the garden · Pinch to zoom · Tap a fruit';
  } else {
    clearGarden();
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    state.distTarget = state.dist = inspectDist();
    select(state.current);
    $('hint').textContent = 'Swipe to rotate · Pinch to zoom';
  }
  refreshMutationUI();
  resize();
}
$('modeInspect').onclick = () => setMode('inspect');
$('modeGarden').onclick = () => setMode('garden');
$('resetView').onclick = () => {
  state.distTarget = state.mode === 'garden' ? gardenDist(garden) : inspectDist();
  state.gardenYaw = 0; state.gardenYawVel = 0;
  if (display) { display.pivot.rotation.y = -0.6; display.anim.yawVelocity = 0; }
};
$('toggleSpin').onclick = () => {
  state.autoSpin = !state.autoSpin;
  $('toggleSpin').textContent = `Auto-spin: ${state.autoSpin ? 'on' : 'off'}`;
  if (display) display.anim.spinSpeed = state.autoSpin ? 0.45 : 0;
  garden?.displays.forEach((d) => (d.anim.spinSpeed = state.autoSpin ? 0.35 : 0));
};

// ---------------------------------------------------------------- input
const ray = new THREE.Raycaster();
new TouchInspect(canvas, {
  onStart: () => { state.holding = true; display?.anim.grab(); state.gardenYawVel = 0; $('hint').style.opacity = 0; },
  onEnd: () => { state.holding = false; display?.anim.release(); state.gardenIdle = 0; },
  onRotate: (d, dt) => {
    if (state.mode === 'inspect') display?.anim.rotateBy(d, dt);
    else { state.gardenYaw += d * 0.6; state.gardenYawVel = (d * 0.6) / Math.max(dt, 1 / 120); }
  },
  onZoom: (f) => {
    const [mn, mx] = state.mode === 'inspect' ? [3.4, 11] : [4, garden ? gardenDist(garden) * 1.6 : 40];
    state.distTarget = THREE.MathUtils.clamp(state.distTarget * f, mn, mx);
  },
  onTap: (x, y) => {
    if (state.mode !== 'garden' || !garden) return;
    const r = canvas.getBoundingClientRect();
    ray.setFromCamera(new THREE.Vector2(((x - r.left) / r.width) * 2 - 1, -((y - r.top) / r.height) * 2 + 1), camera);
    const hit = ray.intersectObjects(garden.displays.map((d) => d.fruit), true)[0];
    if (hit) {
      const id = hit.object.userData.fruitId;
      const d = garden.displays.find((x) => x.fruit.userData.id === id);
      state.current = id;
      if (d) state.mutation = d.mutationKey;   // inspect it with the mutation it had in the garden
      state.gardenRandom = false;
      setMode('inspect');
    }
  },
});

// ---------------------------------------------------------------- render loop
function resize() {
  const w = stage.clientWidth, h = stage.clientHeight;
  renderer.setSize(w, h, false);
  camera.aspect = w / h;
  camera.updateProjectionMatrix();
}
new ResizeObserver(resize).observe(stage);

function renderThumb() {
  if (!thumbQueue.length) return;
  const id = thumbQueue.shift();
  const el = cards.get(id);
  const fruit = createFruit(id);
  fruit.rotation.y = -0.55;
  thumbScene.add(fruit);
  const size = Math.min(256, canvas.height, canvas.width);
  renderer.setViewport(0, 0, size / renderer.getPixelRatio(), size / renderer.getPixelRatio());
  renderer.setScissor(0, 0, size / renderer.getPixelRatio(), size / renderer.getPixelRatio());
  renderer.setScissorTest(true);
  renderer.setClearColor(0x000000, 0);
  renderer.clear();
  renderer.render(thumbScene, thumbCam);
  const ctx = el.querySelector('canvas').getContext('2d');
  ctx.clearRect(0, 0, 192, 192);
  ctx.drawImage(canvas, 0, canvas.height - size, size, size, 0, 0, 192, 192);
  thumbScene.remove(fruit);
  renderer.setScissorTest(false);
  renderer.setViewport(0, 0, canvas.clientWidth, canvas.clientHeight);
}

let warmed = false;
let lastT = performance.now();
function frame() {
  const nowT = performance.now();
  const dt = Math.min((nowT - lastT) / 1000, 0.05);
  lastT = nowT;
  // thumbnails are rendered from the real 3D models, one per frame (lazy, non-blocking)
  if (thumbQueue.length && canvas.width > 0) renderThumb();
  else if (!warmed && canvas.width > 0) { warmed = true; setTimeout(() => warmupMutations(renderer, scene, camera), 300); }

  state.dist += (state.distTarget - state.dist) * Math.min(1, dt * 8);
  if (state.mode === 'inspect') {
    display?.update(dt);
    const ty = 1.12;
    const portrait = camera.aspect < 0.9;
    camera.position.set(0, ty + state.dist * 0.17, state.dist);
    camera.lookAt(0, ty + (portrait ? 0.32 : 0.05), 0);
  } else if (garden) {
    if (!state.holding) {
      state.gardenYaw += state.gardenYawVel * dt;
      state.gardenYawVel *= Math.exp(-4 * dt);
      state.gardenIdle += dt;
      if (state.autoSpin && state.gardenIdle > 2) state.gardenYaw += 0.06 * dt;
    }
    garden.group.rotation.y = state.gardenYaw;
    garden.displays.forEach((d) => d.update(dt));
    camera.position.set(0, state.dist * 0.62, state.dist * 0.78);
    camera.lookAt(0, 0.4, 0);
  }
  renderer.render(scene, camera);
  requestAnimationFrame(frame);
}

// ---------------------------------------------------------------- boot
const start = location.hash.slice(1);
resize();
state.dist = state.distTarget = inspectDist();
select(CATALOG.some((f) => f.id === start) ? start : CATALOG[0].id);
requestAnimationFrame(frame);
setTimeout(() => ($('hint').style.opacity = 0.0), 6000);
window.__FRUITMY_READY__ = true;
window.__FRUITMY_DEBUG__ = { renderer, get garden() { return garden; }, get display() { return display; }, setMutation };
