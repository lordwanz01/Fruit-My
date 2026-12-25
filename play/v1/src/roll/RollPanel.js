import {setAura} from '../ui/aura.js';
import {readPrefs,writePrefs} from '../preferences.js';
import { ROLL, FRUIT_RARITY_ODDS, MUTATIONS } from '../config/gameConfig.js';
import { testRoll } from '../dev/testRng.js';
import { fruitInfo as getFruitInfo } from '../fruitInfo.js';
import { RARITIES } from '../../../fruitmy/src/core/rarity.js';
import {playReveal,CINEMATIC} from './SpecialReveal.js';
import { sfx } from '../audio/sfx.js';
import { lang } from '../i18n.js';
const en = lang === 'en';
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
const AFK_MS = 30 * 60e3;     // no touch for 30 min: Auto Roll asks "Masih di sana?"
const PRESENT_MS = 10 * 60e3; // tells the server the player is here, at most every 10 min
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
    this.settings = { ...DEFAULTS, ...readPrefs(PREF_KEY) };
    this.settings.autoRoll = false; // Auto Roll never resumes by itself after a reload
    sfx.rollOn = this.settings.sound;
    this.state = 'closed';
    this.readyAt = 0; this.cdMs = ROLL.cooldownMs;
    this.last = null;
    this.stage = game.flatStage;
    this.stage.onPhase = (ph, r) => this._phase(ph, r);
    this.stage.showIdle();
    this.stageVisible = false;
    this._bind();
    this._renderInfo();
    this.setState('closed');
    // Auto Roll only during active play: any touch or key press counts as present.
    this.lastTouch = this.presentAt = performance.now();
    const touched = () => { this.lastTouch = performance.now(); };
    for (const ev of ['pointerdown', 'keydown']) document.addEventListener(ev, touched, {capture: true, passive: true});
  }

  /** "Masih di sana?" — after AFK_MS without a touch (or when the server asks), Auto Roll pauses. */
  afkPrompt() {
    if (this.settings.autoRoll) { this.settings.autoRoll = false; this.game.hud.syncRoll(); this._lastTxt = null; }
    if (document.querySelector('.afkAsk')) return;
    const el = document.createElement('div');
    el.className = 'afkAsk'; el.setAttribute('role', 'alertdialog');
    el.innerHTML = `<div class="afkCard"><h2>Masih di sana?</h2>
      <p>Auto Roll dihentikan sementara kerana tiada sentuhan selama 30 minit. Auto Roll hanya berjalan semasa anda bermain.</p>
      <button class="pbtn gold" data-afk="yes">Ya, teruskan Auto Roll</button>
      <button class="pbtn alt" data-afk="no">Tutup</button></div>`;
    document.body.append(el);
    el.onclick = async e => {
      const b = e.target.closest('[data-afk]'); if (!b) return;
      el.remove();
      if (b.dataset.afk !== 'yes') return;
      await this._present(true);
      this.setAuto(true);
    };
  }
  async _present(force = false) {
    const now = performance.now();
    if (!this.game.online) { this.presentAt = now; return; }
    if (!force && !(this.lastTouch > this.presentAt && now - this.presentAt > PRESENT_MS)) return;
    this.presentAt = now;
    await this.game.act('present');
  }
  get auto() { return this.settings.autoRoll; }
  get cooldownMs() { return this.game.state?.testFastRoll ? ROLL.fastRollCooldownMs : ROLL.cooldownMs; }
  savePrefs() { writePrefs(PREF_KEY, this.settings); }
  setSetting(k, v) {
    if (k === 'autoRoll') return this.setAuto(v);
    this.settings[k] = v; this.savePrefs();
    if (k === 'sound') sfx.rollOn = v;
  }

  // ------------------------------------------------------------ DOM
  _bind() {
    $('rpMin').onclick = () => { this.setState('minimized'); };
    $('rpClose').onclick = () => { this.setState('closed'); };
    $('rpRoll').onclick = () => this.manualRoll();
    $('rpAuto').onclick = () => { this.setAuto(!this.auto); };
    $('rpSettings').onclick = () => this.game.hud.openRollSettings();
    $('rmExpand').onclick = () => { this.setState('expanded'); };
    $('rmInfo').onclick = () => { this.setState('expanded'); };
    $('rmRoll').onclick = () => this.manualRoll();
    $('rmClose').onclick = () => { this.setState('closed'); };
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
      $('chat').classList.remove('open');
      $('chatToggle').setAttribute('aria-expanded','false');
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
    sfx.ui(on?'auto':'stop');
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
  async doRoll(source, force = null) {
    if(this.busy||this.endReveal)return;
    let res;
    if(force)res=testRoll({...force,ability:this.game.state.pet?.ability});
    else{
      this.busy=true;
      this.startedAt=performance.now();
      this._renderButtons(this.startedAt);
      let d;
      try {
        await this._present();
        d=await this.game.act('roll');
        if(d?.roll && (this.state!=='closed'||CINEMATIC.has(d.roll.rarity)))await this.stage?.prepare?.(d.roll,this.state==='expanded');
      }
      finally {
        this.busy=false;
        this._renderButtons(performance.now());
      }
      if(!d||d.full){
        if(this.auto)this.setAuto(false);
        if(d?.full)this.game.hud.toast('Seed stack full. Sell or plant first.');
        return;
      }
      res=d.roll;this.game.hud.refreshSeeds(d.delta?.seed);
    }
    this.last = res;
    const quiet=source==='auto' && this.state!=='expanded';
    const cine = CINEMATIC.has(res.rarity);
    const special = cine && (force || (!this.settings.skipAnim && this.settings.rareCinematic));
    if(!quiet&&!special)sfx.roll();
    // Online Mythic/Secret: the finder number (#1, #2 ...) is added to the cinematic once known.
    if (cine && !force && this.game.online && (res.rarity === 'mythic' || res.rarity === 'secret'))
      res.fdr = import('../ui/finders.js').then(f => f.fresh(f.key('fruit', res.fruit))).catch(() => 0);
    if (special) this.present(res,force?'Preview':'Seed obtained');
    if (this.state === 'expanded') {
      this.stage.show(res, this.settings.skipAnim || special ? 'instant' : 'short');
    } else {
      if (RARITIES[res.rarity].order >= 3) {
        this.mini.classList.add('flash');
        this.mini.addEventListener('animationend',()=>this.mini.classList.remove('flash'),{once:true});
        this.mini.style.setProperty('--rc', RARITIES[res.rarity].ui);
      }
      if (cine && !special) this.game.hud.rareBanner(res);
    }
    if(!special)sfx.reveal(res.rarity,0,false,quiet);
    if(RARITIES[res.rarity].order>=2)this.game.petReact?.('rare',RARITIES[res.rarity].ui);
    this._renderInfo();
    if (!force) import('../ui/help.js').then(m => m.mutationOnce(this.game, res)).catch(() => {});
    return res;
  }
  present(seed,label) {
    if(this.endReveal || document.hidden){
      this.queuedReveal={seed,label};
      return;
    }
    this.endReveal=playReveal(seed,label,seed.pet?'#ffffff':mutColor(seed.mutation),()=>{
      this.endReveal=null;
      this.showQueued();
    });
  }
  showQueued() {
    if(!this.queuedReveal||document.hidden||this.endReveal)return;
    const {seed,label}=this.queuedReveal;
    this.queuedReveal=null;
    this.present(seed,label);
  }
  replay(key) {
    const seed=this.game.state.seeds.get(key);
    if(this.endReveal || !seed || !(seed.count>0) || !CINEMATIC.has(seed.rarity))return;
    this.present(seed,'Replay');
  }
  /** Settings preview of a rarity reveal: plays the real animation without adding a seed. */
  preview(rarity) {
    if(CINEMATIC.has(rarity)){
      if(!this.endReveal)this.present(testRoll({forceRarity:rarity,forceMutation:'normal'}),'Preview');
      return;
    }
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
    set('rpChips', `<span class="chip r" style="--rc:${R.ui}">${R.label}</span><span class="chip r" style="--rc:${mutColor(r.mutation)}">${cap(r.mutation)}${r.mutation === 'normal' ? '' : ` · coin ×${MUTATIONS[r.mutation].income}`}</span>`);
    set('rpChance', `${oneIn(r.chance)}<small>${fmtPct(r.chance * 100)}</small>`);
    set('rpRarityPct', fmtPct(r.rarityPct??FRUIT_RARITY_ODDS[r.rarity]));
    set('rpMutPct', fmtPct(r.mutationPct??MUTATIONS[r.mutation].odds));
    set('rpAdded', r.preview ? '<b class="warn">PREVIEW</b> · reveal test only, no seed added'
      : r.mutation !== 'normal' ? `<b class="mut" style="color:${mutColor(r.mutation)}">${en ? `${cap(r.mutation)} mutation!` : `Mutasi ${cap(r.mutation)}!`}</b> ${en ? `This fruit makes ${MUTATIONS[r.mutation].income}× the coins` : `Buah ini beri ${MUTATIONS[r.mutation].income}× ganda coin`}`
      : `<b>+1</b> ${info.name} seed → Seed Inventory <span class="cnt">×${r.count}</span>`);
    this.el.style.setProperty('--rc', R.ui);
    this.mini.style.setProperty('--rc', R.ui);
    const img = hud.fruitThumb(r.fruit, r.mutation);
    setAura($('rmImg'),r.mutation);
    if ($('rmImg').getAttribute('src') !== img) $('rmImg').src = img;
    set('rmName', info.name);
    set('rmSub', `<span style="color:${R.ui}">${R.label}</span> · <span style="color:${mutColor(r.mutation)}">${cap(r.mutation)}</span>`);
  }
  _renderButtons(now) {
    const left = Math.max(0, this.readyAt - now), cd = this.cooldownMs, p = left > 0 ? 1 - left / cd : 1;
    const pending=!!this.busy;
    const txt = pending ? (now-this.startedAt>1800?'Syncing…':'Rolling…') : left > 0 ? `${(left / 1000).toFixed(1)}s` : 'Ready';
    if(this.game.flat && this._lastTxt===txt+this.auto+cd && (pending||!left))return;
    if (this._lastTxt !== txt + this.auto + cd) {
      this._lastTxt = txt + this.auto + cd;
      this.el.setAttribute('aria-busy',String(pending));
      this.mini.setAttribute('aria-busy',String(pending));
      $('rpRoll').disabled=$('rmRoll').disabled=pending;
      $('rpRoll').querySelector('b').textContent=pending?'•••':'ROLL';
      $('rpCdText').textContent = pending ? txt : left > 0 ? `Next roll in ${txt}` : 'Ready to roll';
      $('rpRollSub').textContent = pending ? txt : left > 0 ? txt : `Free · ${cd / 1000}s`;
      $('rpAuto').setAttribute('aria-pressed', this.auto);
      $('rpAutoSub').textContent = this.auto ? 'ON' : 'OFF';
      $('rmAuto').textContent = this.auto ? 'AUTO ON' : 'AUTO OFF';
      $('rmAuto').classList.toggle('on', this.auto);
      $('rpRoll').classList.toggle('cooling', left > 0);
      $('rmRoll').classList.toggle('cooling', left > 0);
    }
    $('rpCdBar').style.transform = `scaleX(${p.toFixed(3)})`;
    $('rmBar').style.transform = `scaleX(${p.toFixed(3)})`;
    this.game.hud.setRollCooldown(p,left,pending);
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
    this.showQueued();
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
    if (this.auto && now - this.lastTouch > AFK_MS) this.afkPrompt();
    if (!this.endReveal && !this.busy && this.auto && now >= this.readyAt && !document.hidden && !(this.state === 'expanded' && this.stage.cinematicPlaying)) this.doRoll('auto');
    this._renderButtons(now);
    if (this.stageVisible) this.stage.update(dt);
  }
}
