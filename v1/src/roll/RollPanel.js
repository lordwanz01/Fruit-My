// FRUIT MY V1 — floating Seed Roll Panel (expanded / minimized / closed) + roll loop.
//
// • ROLL (bottom bar) opens the panel. The player never leaves the garden.
// • Expanded: big live 3D reveal (RevealStage), fruit name, rarity, mutation, actual
//   probability, cooldown, Manual Roll, Auto Roll, minimize, close.
// • Minimized: compact bar near the bottom (latest fruit, rarity, mutation, auto status,
//   cooldown progress, expand). Auto Roll keeps running while minimized OR closed and
//   the panel never re-opens by itself.
// • Every rolled seed goes straight into the Seed Inventory (here: TEST inventory).
// • Settings: Auto Minimize, Skip Animation, Rare Cinematic, Roll Sound, Auto Roll.
//
// Phase 1: results come from src/dev/testRng.js (approved odds, browser-side, TEST only).
// Phase 2: doRoll() will call the server instead; everything else stays the same.
import { ROLL, FRUIT_RARITY_ODDS, MUTATIONS } from '../config/gameConfig.js';
import { testRoll } from '../dev/testRng.js';
import { getFruitInfo } from '../../../fruitmy/src/fruits/catalog.js';
import { RARITIES } from '../../../fruitmy/src/core/rarity.js';
import { RevealStage, CINEMATIC, CHARGE } from './RevealStage.js';
import { sfx } from '../audio/sfx.js';
import { fmtPct } from '../ui/format.js';

const PREF_KEY = 'fruitmy_v1_rollprefs'; // UI preferences only (not game data)
export const ROLL_SETTINGS = [
  ['autoMinimize', 'Auto Minimize', 'Minimize the panel when Auto Roll starts.'],
  ['skipAnim', 'Skip Animation', 'Show results instantly, without reveal animations.'],
  ['rareCinematic', 'Rare Cinematic', 'Play the cinematic for Legendary, Mythic and Secret seeds.'],
  ['sound', 'Roll Sound', 'Roll and reveal sound effects.'],
  ['autoRoll', 'Auto Roll', 'Roll automatically while the game is open. Never offline.'],
];
const DEFAULTS = { autoMinimize: true, skipAnim: false, rareCinematic: true, sound: true, autoRoll: false };
const $ = (id) => document.getElementById(id);
const MUT_UI = { normal: '#cfe3e6', gold: '#ffd23f', rainbow: '#ff8ad8', diamond: '#a8ecff', toxic: '#8dff5a', galaxy: '#a88bff', void: '#c77dff' };
export const mutColor = (m) => MUT_UI[m] || '#fff';
const cap = (s) => s[0].toUpperCase() + s.slice(1);
const oneIn = (p) => {
  const n = 1 / p;
  return n < 1000 ? `1 in ${Math.round(n).toLocaleString('en-US')}` : n < 1e6 ? `1 in ${(n / 1000).toFixed(n < 1e4 ? 1 : 0)}K` : `1 in ${(n / 1e6).toFixed(n < 1e7 ? 2 : 1)}M`;
};

export class RollPanel {
  constructor(game) {
    this.game = game;
    this.el = $('rollPanel'); this.mini = $('rollMini'); this.stageEl = $('rpStage');
    this.settings = { ...DEFAULTS, ...JSON.parse(localStorage.getItem(PREF_KEY) || '{}') };
    this.settings.autoRoll = false; // Auto Roll never resumes by itself after a reload
    sfx.rollOn = this.settings.sound;
    this.state = 'closed';
    this.readyAt = 0; this.cdMs = ROLL.cooldownMs;
    this.last = null;
    this.stage = new RevealStage({ lite: game.lite });
    this.stage.onPhase = (ph, r) => this._phase(ph, r);
    this.stage.showIdle();
    this.stageVisible = false;
    this._bind();
    this._renderInfo();
    this.setState('closed');
  }
  get auto() { return this.settings.autoRoll; }
  get cooldownMs() { return this.game.state?.testFastRoll ? ROLL.fastRollCooldownMs : ROLL.cooldownMs; }
  savePrefs() { localStorage.setItem(PREF_KEY, JSON.stringify(this.settings)); }
  setSetting(k, v) {
    if (k === 'autoRoll') return this.setAuto(v);
    this.settings[k] = v; this.savePrefs();
    if (k === 'sound') sfx.rollOn = v;
  }

  // ------------------------------------------------------------ DOM
  _bind() {
    $('rpMin').onclick = () => { sfx.click(); this.setState('minimized'); };
    $('rpClose').onclick = () => { sfx.click(); this.setState('closed'); };
    $('rpRoll').onclick = () => this.manualRoll();
    $('rpAuto').onclick = () => { sfx.click(); this.setAuto(!this.auto); };
    $('rpSettings').onclick = () => this.game.hud.openRollSettings();
    $('rmExpand').onclick = () => { sfx.click(); this.setState('expanded'); };
    $('rmInfo').onclick = () => { sfx.click(); this.setState('expanded'); };
    $('rmRoll').onclick = () => this.manualRoll();
    $('rmClose').onclick = () => { sfx.click(); this.setState('closed'); };
    // stage: drag to rotate the fruit, tap to skip the reveal
    const st = this.stageEl;
    let down = null;
    st.addEventListener('pointerdown', (e) => { down = { x: e.clientX, y: e.clientY, lx: e.clientX, t: performance.now() }; try { st.setPointerCapture(e.pointerId); } catch { /* synthetic pointer */ } this.stage.grab(); });
    st.addEventListener('pointermove', (e) => { if (!down) return; this.stage.rotateBy(e.clientX - down.lx); down.lx = e.clientX; });
    const up = (e) => {
      if (!down) return;
      const tap = Math.hypot(e.clientX - down.x, e.clientY - down.y) < 10 && performance.now() - down.t < 400;
      down = null; this.stage.release();
      if (tap && this.stage.playing) this.stage.skip();
    };
    st.addEventListener('pointerup', up); st.addEventListener('pointercancel', up);
  }

  /** 'expanded' | 'minimized' | 'closed' */
  setState(s) {
    const prev = this.state;
    this.state = s;
    document.body.dataset.roll = s;
    this.el.dataset.state = s;
    this.el.setAttribute('aria-hidden', s !== 'expanded');
    this.mini.dataset.state = s;
    clearTimeout(this._hideT);
    if (s === 'expanded') {
      this.stageVisible = true;
      // show whatever was rolled while minimized, without replaying its animation
      if (this.last && this.stage.result !== this.last) this.stage.show(this.last, 'instant');
      $('rpBanner').className = 'rp-banner';
    } else if (prev === 'expanded') {
      this.stage.skip();
      this._hideT = setTimeout(() => { if (this.state !== 'expanded') this.stageVisible = false; }, 320);
    }
    this.game.hud?.syncRoll();
  }
  open() { this.setState('expanded'); }

  setAuto(on) {
    this.resumeAuto = false;
    this.settings.autoRoll = on;
    this.savePrefs();
    if (on) {
      if (this.state === 'expanded' && this.settings.autoMinimize) this.setState('minimized');
      else if (this.state === 'closed') this.setState('minimized');
      this.game.hud.toast('Auto Roll ON · rolls only while the game is open', 1800);
    }
    this.game.hud.syncRoll();
    this._renderButtons(performance.now());
  }

  // ------------------------------------------------------------ rolling
  manualRoll() {
    sfx.unlock();
    if (performance.now() < this.readyAt) { sfx.error(); this._nudge(); return; }
    if (this.stage.cinematicPlaying) { this.stage.skip(); return; }
    this.doRoll('manual');
  }
  _nudge() { for (const b of [$('rpRoll'), $('rmRoll'), $('btnRoll')]) { b.classList.remove('nudge'); void b.offsetWidth; b.classList.add('nudge'); } }

  /** One roll (TEST RNG). `force` = settings preview of a rarity reveal (not added to inventory). */
  doRoll(source, force = null) {
    const now = performance.now();
    const res = force ? testRoll(force) : testRoll();
    if (!force) {
      const added = this.game.addSeed(res);
      if (!added.ok) {
        // storage cannot accept the result: stop rolling, never destroy items silently
        if (this.auto) this.setAuto(false);
        this.game.hud.toast(`Seed storage full for ${getFruitInfo(res.fruit).name} (${cap(res.mutation)}) · 999 max. Sell or plant seeds to continue.`, 3800);
        sfx.error();
        this.readyAt = now + this.cooldownMs;
        return null;
      }
      res.count = added.count;
      this.readyAt = now + this.cooldownMs;
    }
    this.last = res;
    sfx.roll();
    const cine = CINEMATIC.has(res.rarity);
    const mode = this.settings.skipAnim ? 'instant' : cine && this.settings.rareCinematic ? 'cinematic' : 'short';
    if (this.state === 'expanded') {
      this.stage.show(res, mode);
      sfx.reveal(res.rarity, mode === 'cinematic' ? CHARGE[res.rarity] : 0);
    } else {
      // minimized / closed: never auto-expand; flash the mini bar and announce rare finds
      if (RARITIES[res.rarity].order >= 3) {
        this.mini.classList.remove('flash'); void this.mini.offsetWidth; this.mini.classList.add('flash');
        this.mini.style.setProperty('--rc', RARITIES[res.rarity].ui);
      }
      if (cine) this.game.hud.rareBanner(res);
      sfx.reveal(res.rarity);
    }
    this._renderInfo();
    return res;
  }
  /** Settings preview of a rarity reveal: plays the real animation without adding a seed. */
  preview(rarity) {
    this.setState('expanded');
    this.doRoll('preview', { forceRarity: rarity, forceMutation: 'normal' });
  }

  _phase(ph, r) {
    const b = $('rpBanner');
    if (ph === 'charge') { b.className = `rp-banner charge r-${r.rarity}`; b.innerHTML = `<span>${r.rarity === 'secret' ? '? ? ?' : 'Something rare…'}</span>`; }
    else if (ph === 'burst') { b.className = `rp-banner burst r-${r.rarity}`; b.innerHTML = `<span>${RARITIES[r.rarity].label.toUpperCase()}!</span>`; }
    else if (ph === 'reveal') { b.className = 'rp-banner'; }
    else if (ph === 'done') { b.classList.add('out'); }
    $('rpHint').classList.toggle('on', ph === 'charge');
  }

  // ------------------------------------------------------------ rendering
  _renderInfo() {
    const r = this.last, hud = this.game.hud;
    const set = (id, html) => { const e = $(id); if (e && e.innerHTML !== html) e.innerHTML = html; };
    $('rpEmpty').classList.toggle('on', !r);
    if (!r) {
      set('rpName', 'Ready to roll'); set('rpChips', '<span class="chip">Free · every ' + this.cooldownMs / 1000 + 's</span>');
      set('rpChance', '—'); set('rpRarityPct', '—'); set('rpMutPct', '—'); set('rpAdded', 'Every seed you roll goes straight to your Seed Inventory.');
      set('rmName', 'No seed yet'); set('rmSub', 'Tap to open the roll panel');
      return;
    }
    const info = getFruitInfo(r.fruit), R = RARITIES[r.rarity];
    set('rpName', info.name);
    set('rpChips', `<span class="chip r" style="--rc:${R.ui}">${R.label}</span><span class="chip r" style="--rc:${mutColor(r.mutation)}">${cap(r.mutation)} ×${MUTATIONS[r.mutation].income}</span>`);
    set('rpChance', `${oneIn(r.chance)}<small>${fmtPct(r.chance * 100)}</small>`);
    set('rpRarityPct', fmtPct(FRUIT_RARITY_ODDS[r.rarity]));
    set('rpMutPct', fmtPct(MUTATIONS[r.mutation].odds));
    set('rpAdded', r.preview ? '<b class="warn">PREVIEW</b> · reveal test only, no seed added'
      : `<b>+1</b> ${info.name} seed → Seed Inventory <span class="cnt">×${r.count}</span>`);
    this.el.style.setProperty('--rc', R.ui);
    this.mini.style.setProperty('--rc', R.ui);
    const img = hud.fruitThumb(r.fruit, r.mutation);
    if ($('rmImg').getAttribute('src') !== img) $('rmImg').src = img;
    set('rmName', info.name);
    set('rmSub', `<span style="color:${R.ui}">${R.label}</span> · <span style="color:${mutColor(r.mutation)}">${cap(r.mutation)}</span>`);
  }
  _renderButtons(now) {
    const left = Math.max(0, this.readyAt - now), cd = this.cooldownMs, p = left > 0 ? 1 - left / cd : 1;
    const txt = left > 0 ? `${(left / 1000).toFixed(1)}s` : 'Ready';
    if (this._lastTxt !== txt + this.auto + cd) {
      this._lastTxt = txt + this.auto + cd;
      $('rpCdText').textContent = left > 0 ? `Next roll in ${txt}` : 'Ready to roll';
      $('rpRollSub').textContent = left > 0 ? txt : `Free · ${cd / 1000}s`;
      $('rpAuto').setAttribute('aria-pressed', this.auto);
      $('rpAutoSub').textContent = this.auto ? 'ON' : 'OFF';
      $('rmAuto').textContent = this.auto ? 'AUTO ON' : 'AUTO OFF';
      $('rmAuto').classList.toggle('on', this.auto);
      $('rpRoll').classList.toggle('cooling', left > 0);
      $('rmRoll').classList.toggle('cooling', left > 0);
    }
    $('rpCdBar').style.transform = `scaleX(${p.toFixed(3)})`;
    $('rmBar').style.transform = `scaleX(${p.toFixed(3)})`;
    this.game.hud.setRollCooldown(p, left);
  }

  // ------------------------------------------------------------ browser hidden / visible
  // Auto Roll only runs during active play: it pauses while the tab is hidden and resumes
  // (if it was ON) with a fresh cooldown. Nothing is rolled or granted for the hidden time.
  onHidden() {
    this.resumeAuto = this.auto || this.resumeAuto;
    if (this.settings.autoRoll) { this.settings.autoRoll = false; this.game.hud.syncRoll(); }
    if (this.stage.playing) this.stage.skip();
  }
  onVisible() {
    if (!this.resumeAuto) return;
    this.resumeAuto = false;
    this.settings.autoRoll = true;
    this.readyAt = Math.max(this.readyAt, performance.now() + this.cooldownMs);
    this.game.hud.syncRoll();
    this._lastTxt = null;
    this.game.hud.toast('Welcome back · Auto Roll resumed (no rolls while away)', 2200);
  }

  // ------------------------------------------------------------ frame
  tick(now, dt) {
    if (this.auto && now >= this.readyAt && !document.hidden && !(this.state === 'expanded' && this.stage.cinematicPlaying)) this.doRoll('auto');
    this._renderButtons(now);
    if (this.stageVisible) this.stage.update(dt);
  }
  render(renderer, viewH) {
    if (!this.stageVisible) { if (this._occ) this._setOccluded(null); return null; }
    const rect = this.stageEl.getBoundingClientRect();
    this.stage.render(renderer, rect, viewH);
    // HUD elements lying under the transparent stage window would show through it: hide them
    const k = `${rect.left | 0},${rect.top | 0},${rect.width | 0},${rect.height | 0}`;
    if (k !== this._occK || performance.now() - (this._occT || 0) > 600) { this._occK = k; this._occT = performance.now(); this._setOccluded(rect); }
    return rect;
  }
  _setOccluded(rect) {
    this._occ = !!rect;
    for (const el of document.querySelectorAll('.hud .medal, .hud .testflag, .hud .pill, .hud .profile, .hud .chat, .hud .rollmini, .hud .act, .hud .rollbtn')) {
      el.classList.remove('under-stage');
      if (!rect) continue;
      const r = el.getBoundingClientRect();
      const hit = r.width && r.right > rect.left && r.left < rect.right && r.bottom > rect.top && r.top < rect.bottom;
      el.classList.toggle('under-stage', !!hit);
    }
  }
}
