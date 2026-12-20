// FRUIT MY — renders the master preview sheet (all 48 fruits on their platforms).
// Open preview.html in a browser, or run `node tools/render-preview.mjs` to save PNG.
import * as THREE from 'three';
import { CATALOG } from '../fruits/catalog.js';
import { RECIPES } from '../fruits/recipes/index.js';
import { RARITIES, RARITY_ORDER } from '../core/rarity.js';
import { FruitDisplay } from '../FruitDisplay.js';
import { createRenderer, addStudioLights } from '../core/stage.js';
import { MUTATIONS, getMutationInfo, formatOdds } from '../mutations/config.js';
import { MU } from '../mutations/shared.js';

const params = new URLSearchParams(location.search);
const TILE = +(params.get('tile') || 300);
const only = params.get('ids')?.split(',');
const fruits = CATALOG.filter((f) => RECIPES[f.id] && (!only || only.includes(f.id)));

// rows: Common | Uncommon | Rare | Epic + Legendary | Mythic + Secret
const groups = [['common'], ['uncommon'], ['rare'], ['epic', 'legendary'], ['mythic', 'secret']];
// ?mutation=gold          -> whole sheet in one mutation
// ?sheet=mutations&ids=a,b -> one row per fruit, one column per mutation
const sheetMut = params.get('mutation') || 'normal';
const mutSheet = params.get('sheet') === 'mutations';
let rows = groups.map((g) => fruits.filter((f) => g.includes(f.rarity))).filter((r) => r.length);
if (only) rows = [fruits];
if (mutSheet) rows = fruits.map((f) => MUTATIONS.map((m) => ({ ...f, _mut: m.key })));
rows = rows.map((r) => r.map((f) => ({ ...f, _mut: f._mut || sheetMut })));
const cols = Math.max(...rows.map((r) => r.length));
const fruitsCount = rows.flat().length;
const LABEL = 64, PAD = 24, HEADER = 190;
const W = cols * TILE + PAD * 2, H = HEADER + rows.length * (TILE + LABEL) + PAD * 2 + 30;

const sheet = document.getElementById('sheet');
sheet.width = W; sheet.height = H;
const ctx = sheet.getContext('2d');

// background
const bg = ctx.createLinearGradient(0, 0, 0, H);
bg.addColorStop(0, '#0d1430'); bg.addColorStop(0.5, '#0a0f22'); bg.addColorStop(1, '#05070f');
ctx.fillStyle = bg; ctx.fillRect(0, 0, W, H);
ctx.strokeStyle = 'rgba(120,160,255,0.05)'; ctx.lineWidth = 1;
for (let x = 0; x < W; x += 40) { ctx.beginPath(); ctx.moveTo(x, 0); ctx.lineTo(x, H); ctx.stroke(); }
for (let y = 0; y < H; y += 40) { ctx.beginPath(); ctx.moveTo(0, y); ctx.lineTo(W, y); ctx.stroke(); }

// header
ctx.textAlign = 'center';
const tg = ctx.createLinearGradient(W / 2 - 300, 0, W / 2 + 300, 0);
tg.addColorStop(0, '#7dffb2'); tg.addColorStop(0.5, '#ffe66b'); tg.addColorStop(1, '#ff7a9c');
ctx.fillStyle = tg;
ctx.font = '900 92px system-ui, Segoe UI, Roboto, sans-serif';
ctx.fillText('FRUIT MY', W / 2, 108);
ctx.fillStyle = 'rgba(220,230,255,0.75)';
ctx.font = '600 26px system-ui, Segoe UI, Roboto, sans-serif';
ctx.fillText(mutSheet ? 'MUTATIONS · NORMAL · GOLD · RAINBOW · DIAMOND · TOXIC · GALAXY · VOID' : `FRUIT CODEX · ${fruits.length} COLLECTIBLE FRUITS · ${getMutationInfo(sheetMut).label.toUpperCase()} MUTATION`, W / 2, 152);

const glCanvas = document.getElementById('gl');
const renderer = createRenderer(glCanvas, { preserve: true, maxDpr: 1 });
renderer.setPixelRatio(1);
renderer.setSize(TILE, TILE, false);
const scene = new THREE.Scene();
addStudioLights(scene, renderer);
const camera = new THREE.PerspectiveCamera(30, 1, 0.1, 50);
camera.position.set(0, 2.25, 6.3);
camera.lookAt(0, 0.88, 0);

const status = document.getElementById('status');
function roundRect(x, y, w, h, r) { ctx.beginPath(); ctx.roundRect(x, y, w, h, r); }

async function run() {
  let idx = 0;
  for (let r = 0; r < rows.length; r++) {
    const row = rows[r];
    const x0 = PAD + (cols - row.length) * TILE / 2;
    const y0 = HEADER + r * (TILE + LABEL);
    for (let i = 0; i < row.length; i++) {
      const f = row[i];
      const R = RARITIES[f.rarity];
      const x = x0 + i * TILE, y = y0;
      // card
      const cg = ctx.createLinearGradient(0, y, 0, y + TILE + LABEL - 8);
      cg.addColorStop(0, 'rgba(255,255,255,0.06)'); cg.addColorStop(1, 'rgba(255,255,255,0.015)');
      ctx.fillStyle = cg; roundRect(x + 6, y + 6, TILE - 12, TILE + LABEL - 12, 22); ctx.fill();
      ctx.strokeStyle = R.ui + '66'; ctx.lineWidth = 2; ctx.stroke();
      const glowG = ctx.createRadialGradient(x + TILE / 2, y + TILE * 0.78, 0, x + TILE / 2, y + TILE * 0.78, TILE * 0.5);
      glowG.addColorStop(0, R.led + '40'); glowG.addColorStop(1, R.led + '00');
      ctx.fillStyle = glowG; ctx.fillRect(x + 6, y + 6, TILE - 12, TILE - 6);
      // 3D render
      const d = new FruitDisplay(f.id, { mutation: f._mut });
      d.anim.enabled = false;
      d.pivot.rotation.y = -0.55;
      scene.add(d.root);
      d.update(0);
      MU.uTime.value = 3.35 + (f._mut === 'void' ? 0.02 : 0); // fixed moment for a deterministic sheet
      renderer.render(scene, camera);
      ctx.drawImage(glCanvas, x, y + 4, TILE, TILE);
      scene.remove(d.root);
      // label
      ctx.textAlign = 'center';
      ctx.fillStyle = '#ffffff';
      ctx.font = `800 ${Math.round(TILE * 0.085)}px system-ui, Segoe UI, Roboto, sans-serif`;
      ctx.fillText(f.name, x + TILE / 2, y + TILE + 18);
      ctx.fillStyle = R.ui;
      ctx.font = `700 ${Math.round(TILE * 0.05)}px system-ui, Segoe UI, Roboto, sans-serif`;
      if (f._mut !== 'normal' || mutSheet) {
        const M = getMutationInfo(f._mut);
        ctx.fillStyle = M.color;
        ctx.fillText(`${M.label.toUpperCase()} · ${formatOdds(M.probability)}`, x + TILE / 2, y + TILE + 44);
      } else ctx.fillText(`#${String(f.index).padStart(2, '0')} · ${R.label.toUpperCase()}`, x + TILE / 2, y + TILE + 44);
      status.textContent = `rendered ${++idx}/${fruits.length}`;
      await new Promise((res) => setTimeout(res, 0));
    }
  }
  ctx.fillStyle = 'rgba(200,210,240,0.45)';
  ctx.font = '500 18px system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText('Real-time Three.js models · LED platform colour = rarity tier (not fruit colour)', W / 2, H - 22);
  status.textContent = 'done';
  window.__PREVIEW_DONE__ = true;
}
run().catch((e) => { status.textContent = 'ERROR ' + e.message; console.error(e); window.__PREVIEW_ERROR__ = String(e.stack || e); });
