import {CINEMATIC} from '../roll/SpecialReveal.js';
import {nursery,petArt} from './pets.js';
import {setAura} from './aura.js';
// FRUIT MY V1 — HUD controller: top bar, side buttons, bottom actions, chat, sheets
// (Seeds, Pets, Index, Visit, Leaderboard, Shop, Settings, Roll settings, Profile, Plot),
// toasts, rare-find banner and coin effects. Pure DOM; knows nothing about Three.js.
import { icon, fruitImg } from './icons.js';
import { fmtCoins, fmtTime, fmtPct, fmtRate } from './format.js';
import {
  petOdds, growSeconds, petRate, ROLL, MUTATIONS, MUTATION_ORDER, RARITY_ORDER, GROWTH, SEED_SELL, SEED_INVENTORY, EGGS, eggName, PET_RARITY_ODDS,
  PETS, petSellPrice, PRODUCTS, GARDEN, SHINY, rollsForLevel, DECOR_SHOP_OPEN,
} from '../config/gameConfig.js';
import { CATALOG } from '../../../fruitmy/src/fruits/catalog.js';
import { fruitInfo as getFruitInfo } from '../fruitInfo.js';
import { RARITIES } from '../../../fruitmy/src/core/rarity.js';
import { ROLL_SETTINGS, mutColor } from '../roll/RollPanel.js';
import { sfx, audio } from '../audio/sfx.js';
import { fullscreen } from './fullscreen.js';
import { t, lang, LANGS, setLang } from '../i18n.js';
// Panels that never offer Back (first-time choices, confirmations shown on top).
const NO_BACK = new Set(['farmer', 'install', 'away', 'plot', 'remove-plant']);
const L = (ms, en) => (lang === 'en' ? en : ms);
import { haptics } from '../haptics.js';
import { OUTFITS, outfitOf, dressAttr, dressAsync, ORIGINAL_MAIN } from '../outfit.js';
import { titleTag as titleTagFn } from './achievements.js';
import { readPrefs, writePrefs } from '../preferences.js';
import {patchHtml} from './patch.js';
import * as finders from './finders.js';
import { lowfx } from '../lowfx.js';
import { mood } from './ambience.js';
import { hasHelp } from './help.js';
import { shopHead, shopHtml, bindShop } from './shop.js';
import { applyOwn, openStyleShop, nameHtml as styledName, frameCls } from './cosmetics.js';

const $ = (id) => document.getElementById(id);
const cap = (s) => s[0].toUpperCase() + s.slice(1);
const rchip = (r) => `<span class="chip r" style="--rc:${RARITIES[r].ui}">${RARITIES[r].label}</span>`;
const mchip = (m) => `<span class="chip r" style="--rc:${mutColor(m)}">${cap(m)}${m === 'normal' ? '' : ` · coin ×${MUTATIONS[m].income}`}</span>`;
const SOON = (phase = 'Phase 2') => `<span class="soon">COMING IN ${phase.toUpperCase()}</span>`;
const tog = (id, label, desc, on) => `<button class="tog" role="switch" id="${id}" aria-checked="${on}"><span class="grow"><b>${label}</b><small>${desc}</small></span><i class="sw-t"></i></button>`;
const sellText = (r) => { const s = SEED_SELL[r]; return s.batch > 1 ? `${s.batch} seeds = ${s.coins} coin` : `${s.coins} coin${s.coins > 1 ? 's' : ''} each`; };

export class Hud {
  constructor(game) {
    this.game = game;
    this.coinsShown = -1;
    this.seedView = { rarity: 'all', mutation: 'all', sort: 'rarity', sel: null, qty: 1, multi: false, picks: new Set() };
    this._bindStatic();
  }
  get roll() { return this.game.roll; }
  fruitThumb(id, mut) { return this.game.icons?.fruit(id, mut) || ''; }

  _bindStatic() {
    const g = this.game;
    const click = (el, fn) => { el.addEventListener('click', (e) => { sfx.unlock(); fn(e); }); };
    click($('btnSettings'), () => { this.openSettings(); });
    click($('sheetBack'), () => this.goBack());
    click($('btnProfile'), () => { this.openProfile(); });
    document.querySelectorAll('.side .medal[data-panel]').forEach((b) => click(b, () => { this.openPanel(b.dataset.panel); }));
    click($('btnCollect'), () => g.collectAll());
    click($('btnRoll'), () => { if (this.roll.state === 'expanded') this.roll.manualRoll(); else { this.roll.open(); } });
    click($('btnAuto'), () => { this.roll.setAuto(!this.roll.auto); });
    click($('chatToggle'), () => {
      const c = $('chat'); const open = !c.classList.contains('open');
      c.classList.toggle('open', open); $('chatToggle').setAttribute('aria-expanded', open);
      if (open) $('chatMsgs').scrollTop = 1e6;
    });
    // ignore the synthetic click that follows the tap which opened the sheet (ghost click)
    // (compare the click's own timestamp: building a sheet can take a while on slow phones)
    $('scrim').onclick = (e) => { if (e.timeStamp > this._openedAt + 450) {sfx.ui('close');this.closeSheet()} };
    $('sheetClose').onclick = () => this.closeSheet();
    $('chatForm').onsubmit = (e) => e.preventDefault();
  }

  // ------------------------------------------------------------ top bar
  setPlayer(p) {
    $('pName').textContent = p.username;
    const tag = $('pTag');
    tag.textContent=!this.game.online?'Guest · Local':p.guest===false?'Google · Cloud':'Guest · Cloud';
    document.querySelector('.avatar .lvl').textContent=p.level;
    tag.className = p.guest===false ? 'google' : '';
    applyOwn(this.game);
  }
  setAvatar(url) { if (url) $('avatarImg').src = url; }
  setCoins(n, ratePer10s) {
    if (n !== this.coinsShown) {
      this._countCoins(this.coinsShown, n);
      if (this.coinsShown >= 0 && n > this.coinsShown) { const c = $('coins'); c.classList.remove('bump'); void c.offsetWidth; c.classList.add('bump'); }
      this.coinsShown = n;
    }
    const r = '+' + fmtRate(ratePer10s / 2); // shown per 5 s (coins are paid every 5 s)
    if ($('coinRate').textContent !== r) $('coinRate').textContent = r;
  }
  /** The balance rolls up when coins come in; spending shows at once. */
  _countCoins(from, to) {
    const el = $('coinVal'); cancelAnimationFrame(this._cc);
    if (!(from >= 0) || to <= from || document.hidden || lowfx.on || matchMedia('(prefers-reduced-motion: reduce)').matches) { el.textContent = fmtCoins(to); return; }
    const t0 = performance.now(), step = now => {
      const p = Math.min(1, Math.max(0, now - t0) / 800);
      const txt = fmtCoins(p === 1 ? to : Math.floor(from + (to - from) * (1 - (1 - p) ** 3)));
      if (el.textContent !== txt) el.textContent = txt;
      if (p < 1) this._cc = requestAnimationFrame(step);
    };
    this._cc = requestAnimationFrame(step);
  }
  setPending(total) {
    const s = total > 0 ? `+${fmtCoins(total)}` : t('Nothing yet');
    if ($('collectSub').textContent !== s) $('collectSub').textContent = s;
    $('btnCollect').classList.toggle('ready', total > 0);
  }

  // ------------------------------------------------------------ roll controls (bottom bar)
  setRollCooldown(p, leftMs, pending=false) {
    const C = 2 * Math.PI * 46;
    $('rollRing').style.strokeDasharray = leftMs > 0 ? `${(C * p).toFixed(1)} ${C.toFixed(1)}` : '0 999';
    $('btnRoll').classList.toggle('cooling', leftMs > 0);
    const sub = pending ? t('ROLLING') : leftMs > 0 ? (leftMs / 1000).toFixed(1) + 's' : t('FREE');
    if ($('rollSub').textContent !== sub) $('rollSub').textContent = sub;
  }
  syncRoll() {
    const on = this.roll?.auto;
    $('btnAuto').setAttribute('aria-pressed', !!on);
    $('autoSub').textContent = on ? 'ON · rolling' : 'OFF';
  }

  // ------------------------------------------------------------ chat
  setChat(list) {
    $('chatMsgs').innerHTML = list.map((m) => {
      const cls = m.announce ? 'msg announce' : m.system ? 'msg system' : 'msg';
      return `<div class="${cls}"><b>${esc(m.user)}</b>${esc(m.text)}<span class="tag">TEST</span></div>`;
    }).join('');
    const last = list[list.length - 1];
    $('chatLast').innerHTML = `<b>${esc(last.user)}:</b> ${esc(last.text)}`;
  }

  // ------------------------------------------------------------ toasts, banner, coin fx
  toast(text, ms = 2800) {
    const t = $('toast');
    t.textContent = text; t.classList.add('on');
    clearTimeout(this._tt); this._tt = setTimeout(() => t.classList.remove('on'), ms);
  }
  /** Rare find while the Roll Panel is minimized/closed (never auto-expands the panel). */
  rareBanner(res) {
    const b = $('banner'), R = RARITIES[res.rarity], info = getFruitInfo(res.fruit);
    b.className = 'banner enamel' + (res.rarity === 'secret' ? ' secret' : '');
    b.style.setProperty('--rc', R.ui);
    b.innerHTML = `${fruitImg(res.fruit,res.mutation)}<span class="t"><small>${R.label.toUpperCase()} SEED!</small><b>${esc(info.name)} · ${cap(res.mutation)}</b></span>`;
    void b.offsetWidth; b.classList.add('on');
    clearTimeout(this._bt); this._bt = setTimeout(() => b.classList.remove('on'), 3600);
  }
  /** Coins burst off a platform and fly into the coin balance. Shares a particle budget
   *  with other bursts (Collect All) and never keeps more than ~28 coin sprites alive. */
  flyCoins(from, amount, { delay = 0, budget = null, quiet = false } = {}) {
    const fx = $('fx'), pill = $('coins'), dest = pill.querySelector('.ic').getBoundingClientRect();
    const tx = dest.left + dest.width / 2, ty = dest.top + dest.height / 2;
    let n = Math.min(7, 2 + Math.floor(Math.log10(amount + 1) * 1.6));
    if (budget) { n = Math.max(1, Math.min(n, budget.left)); budget.left -= n; }
    n = Math.max(0, Math.min(n, 28 - (this._liveCoins || 0)));
    const img = this.game.icons?.url('coin');
    for (let i = 0; i < n; i++) {
      const el = document.createElement('div'); el.className = 'coinfly';
      el.innerHTML = img ? `<img src="${img}" alt="">` : icon('coin');
      fx.appendChild(el);
      this._liveCoins = (this._liveCoins || 0) + 1;
      const a = (i / n) * Math.PI * 2 + Math.random() * 0.6;
      const sx = from.x, sy = from.y;
      const mx = sx + Math.cos(a) * (36 + Math.random() * 26), my = sy - 34 - Math.random() * 46 + Math.sin(a) * 14;
      const spin = (Math.random() - 0.5) * 160, bend = (sx < tx ? -1 : 1) * (24 + Math.random() * 34);
      const anim = el.animate([
        // Jump out of the platform, hang for a moment, then curve up into the balance.
        { transform: `translate(${sx}px, ${sy}px) scale(.35) rotate(0deg)`, opacity: 0, easing: 'cubic-bezier(.15,.7,.4,1)' },
        { transform: `translate(${mx}px, ${my}px) scale(1.25) rotate(${spin}deg)`, opacity: 1, offset: 0.34, easing: 'ease-in' },
        { transform: `translate(${mx + (tx - mx) * .22 + bend}px, ${my + (ty - my) * .3}px) scale(1.05) rotate(${spin * 2}deg)`, opacity: 1, offset: 0.62, easing: 'linear' },
        { transform: `translate(${mx + (tx - mx) * .62 + bend * .8}px, ${my + (ty - my) * .68}px) scale(.8) rotate(${spin * 3}deg)`, opacity: 1, offset: 0.82, easing: 'ease-out' },
        { transform: `translate(${tx}px, ${ty}px) scale(.5) rotate(${spin * 3.5}deg)`, opacity: 1 },
      ], { duration: 860 + i * 55, delay: delay + i * 45, fill: 'backwards' });
      anim.onfinish = () => {
        el.remove(); this._liveCoins--;
        sfx.coin(i);
        pill.classList.remove('bump'); void pill.offsetWidth; pill.classList.add('bump');
      };
    }
    if (quiet && budget && budget.noNumbers) return;
    const num = document.createElement('div'); num.className = 'popnum'; num.textContent = '+' + fmtCoins(amount);
    fx.appendChild(num);
    num.animate([
      { transform: `translate(${from.x}px, ${from.y}px) translate(-50%,-50%) scale(.6)`, opacity: 0 },
      { transform: `translate(${from.x}px, ${from.y - 34}px) translate(-50%,-50%) scale(1.15)`, opacity: 1, offset: 0.25 },
      { transform: `translate(${from.x}px, ${from.y - 74}px) translate(-50%,-50%) scale(1)`, opacity: 0 },
    ], { duration: 1100, easing: 'ease-out', delay, fill: 'backwards' }).onfinish = () => num.remove();
  }
  /** Collect All: golden sweep across the screen, glowing coin balance and a big total. */
  goldenCollect(total) {
    const fx = $('fx');
    const sweep = document.createElement('div'); sweep.className = 'goldsweep'; fx.appendChild(sweep);
    sweep.addEventListener('animationend', () => sweep.remove());
    const big = document.createElement('div'); big.className = 'goldtotal';
    big.innerHTML = `<small>COLLECT ALL</small><b>+${fmtCoins(total)}</b>`;
    fx.appendChild(big);
    big.addEventListener('animationend', () => big.remove());
    const pill = $('coins'); pill.classList.remove('golden'); void pill.offsetWidth; pill.classList.add('golden');
    clearTimeout(this._gT); this._gT = setTimeout(() => pill.classList.remove('golden'), 1800);
    const btn = $('btnCollect'); btn.classList.remove('flash'); void btn.offsetWidth; btn.classList.add('flash');
  }

  // ------------------------------------------------------------ sheets
  openSheet(html, onMount, key = null) {
    // Back: opening a different panel on top of an open one remembers the one below
    // (its screen as it was, or a fresh copy for panels that can redraw themselves).
    this._back ||= [];
    // A panel's own "Back" that reopens the panel below counts as going back.
    if (!this._goingBack && this._back.at(-1)?.key === key && key !== this.sheetKey) this._back.pop();
    else if (!this._goingBack && this.sheetOpen && this.sheetKey && key !== this.sheetKey && !NO_BACK.has(key) && !NO_BACK.has(this.sheetKey)) {
      const body = $('sheetBody');
      this._back.push({key: this.sheetKey, scroll: body.scrollTop, nodes: [...body.childNodes], petTab: this.petTab});
      if (this._back.length > 8) this._back.shift();
    }
    $('sheetBody').innerHTML = html;
    $('sheet').dataset.kind = key || '';
    $('sheet').classList.add('on'); $('sheet').setAttribute('aria-hidden', 'false');
    $('scrim').classList.add('on');
    if (!this.sheetOpen) this._openedAt = performance.now();
    this.sheetOpen = true; this.sheetKey = key;
    if (key && !['settings', 'feedback', 'profile'].includes(key)) this.lastSheet = key;  // for feedback reports
    this._syncBack();
    onMount?.($('sheetBody'));
  }
  _syncBack() {
    const q = $('sheetHelp'), k = this.sheetKey;
    if (q) { q.hidden = !(this.sheetOpen && hasHelp(k)); if (!q.hidden) q.dataset.help = k; }
    const b = $('sheetBack'); if (b) b.hidden = !(this.sheetOpen && this._back?.length);
  }
  goBack() {
    const last = this._back?.pop();
    if (!last) return this.closeSheet();
    sfx.ui?.('tap');
    // Panels whose content may have changed meanwhile are drawn again from the latest state.
    const redraw = {seeds: () => this.openSeeds(), pets: () => nursery(this, last.petTab || 'nature', last.scroll), profile: () => this.openProfile(), settings: () => this.openSettings()}[last.key];
    this._goingBack = true;
    try {
      if (redraw) redraw();
      else {
        const body = $('sheetBody');
        body.replaceChildren(...last.nodes);
        $('sheet').dataset.kind = last.key; this.sheetKey = last.key;
        body.scrollTop = last.scroll;
      }
    } finally { this._goingBack = false; }
    this._syncBack();
  }
  closeSheet() {
    this._back = [];
    $('sheetBack') && ($('sheetBack').hidden = true);
    $('sheet').classList.remove('on'); $('sheet').setAttribute('aria-hidden', 'true');
    $('scrim').classList.remove('on');
    this.sheetOpen = false; this.plotCard = null; this.sheetKey = null;
  }

  kennel(){nursery(this)}
  // Fruit Index: only fruits (and mutations) the player has really had are shown.
  // The rest are glowing silhouettes with "???", their rarity and its odds, to make
  // players wonder what they are. A fruit found since the Index was last opened is BAHARU.
  foundKeys(){
    const st=this.game.state,k=new Set(st.found||[]);
    for(const e of st.seeds.values())k.add(e.fruit+'|'+e.mutation);
    for(const p of st.plots)if(p.fruit)k.add(p.fruit+'|'+(p.mutation||'normal'));
    return k;
  }
  album(){
    const F=this.foundKeys(),on=f=>MUTATION_ORDER.some(m=>F.has(f.id+'|'+m));
    const seenPref=readPrefs('index_seen');
    // First visit after this update: everything already found counts as seen.
    if(!Array.isArray(seenPref.ids))writePrefs('index_seen',{ids:CATALOG.filter(on).map(f=>f.id)});
    const seen=new Set(readPrefs('index_seen').ids||[]);
    const n=CATALOG.filter(on).length,muts=CATALOG.reduce((a,f)=>a+MUTATION_ORDER.filter(m=>F.has(f.id+'|'+m)).length,0);
    const list=CATALOG.map((f,i)=>{
      const tone=RARITIES[f.rarity].led;
      if(!on(f))return `<button class="entry dexMystery" data-fruit="${i}" data-tier="${f.rarity}" style="--tone:${tone}"><span class="dexSil"><img loading="lazy" src="./v1/assets/art/f${i}.webp" alt="" draggable="false"><i>?</i></span><b>???</b><small>${RARITIES[f.rarity].label}</small></button>`;
      const fresh=!seen.has(f.id);
      return `<button class="entry${fresh?' dexNew':''}" data-fruit="${i}" style="--tone:${tone}">${fresh?'<em class="dexTag">BAHARU</em>':''}${finders.badgeFor('fruit:'+f.id)}<img loading="lazy" src="./v1/assets/art/f${i}.webp" alt=""><b>${esc(f.name)}</b><small>${RARITIES[f.rarity].label}</small></button>`;
    }).join('');
    const tab=r=>{
      if(r==='all')return `<button data-tier="all" class="on">${t('All')} ${n}/48</button>`;
      const all=CATALOG.filter(f=>f.rarity===r),k=all.filter(on).length;
      return `<button data-tier="${r}" class="${k===all.length?'dexDone':''}">${RARITIES[r].label} ${k}/${all.length}${k===all.length?' ✓':''}</button>`;
    };
    return `<div class="album"><div class="dexHead"><div class="dexRing" style="--p:${n/48}"><b>${n}</b><small>/ 48</small></div><div class="dexInfo"><b>${t('Fruits discovered')}</b><div class="dexBar"><i style="width:${(n/48*100).toFixed(1)}%"></i></div><small>${t('Mutations')} ${muts} / ${48*MUTATION_ORDER.length} · ${t((48-n)+' mystery fruits left')}</small></div></div>
      <div class="seg" id="sortFruit">${['all',...RARITY_ORDER].map(tab).join('')}</div><div id="fruitTiles">${list}</div></div>`;
  }
  bindAlbum(el,start,initial){
    el.scrollTop=0;
    const grid=el.querySelector('#fruitTiles'), tabs=el.querySelectorAll('[data-tier]:not(.entry)');
    const F=this.foundKeys(),on=f=>MUTATION_ORDER.some(m=>F.has(f.id+'|'+m));
    let group=CATALOG.map((_,i)=>i);
    for(const b of tabs)b.onclick=()=>{
      tabs.forEach(x=>x.classList.toggle('on',x===b));
      group=[];
      Array.from(grid.children).forEach((cell,i)=>{
        cell.hidden=b.dataset.tier!=='all'&&CATALOG[i].rarity!==b.dataset.tier;
        if(!cell.hidden)group.push(i);
      });
    };
    let chosen=initial??(start==null?"normal":"gold");
    const odds=()=>petOdds(this.game.state.pet?.ability);
    const inspect=i=>{
      const f=CATALOG[i],tier=RARITIES[f.rarity],idx=group.indexOf(i),known=on(f);
      const restore=el.scrollTop;
      const view=document.createElement('div');view.className='fruitLens'+(known?'':' dexLens');view.style.setProperty('--tone',tier.led);
      const nav=`<div class="btnrow"><button class="pbtn alt">Prev</button><button class="pbtn">Index</button><button class="pbtn alt">Next</button></div>`;
      if(!known){
        // A mystery fruit: its silhouette, rarity and odds only.
        view.innerHTML=`<h2>??? ${rchip(f.rarity)}</h2><div class="specimen dexSpecimen" data-tier="${f.rarity}"><span class="catalogNo">#${String(i+1).padStart(2,"0")} / 48</span><span class="dexRays"></span><img src="./v1/assets/art/f${i}.webp" alt="" draggable="false"><i class="dexBig">?</i></div>
          <p class="dexHint">${t('A mystery '+tier.label+' fruit.')} ${t('Each roll has a '+fmtPct(odds().fruit[f.rarity])+' chance of '+tier.label+'.')} ${t('Keep rolling to discover it!')}</p>
          ${finders.RANKED(f.rarity)&&this.game.online?`<p class="fdrLine">${finders.line('fruit:'+f.id,false)}</p>`:''}
          <div class="stats"><div class="stat"><small>Grow time</small><b>???</b></div><div class="stat"><small>Coins / 5s</small><b>???</b></div></div>${nav}`;
      }else{
        const have=m=>F.has(f.id+'|'+m);
        if(!have(chosen))chosen=MUTATION_ORDER.find(have)||'normal';
        view.innerHTML=`<h2>${esc(f.name)} ${rchip(f.rarity)}</h2><div class="specimen"><span class="catalogNo">#${String(i+1).padStart(2,"0")} / 48</span><img src="./v1/assets/art/f${i}.webp" alt="${esc(f.name)}"></div><div class="fxPick" aria-label="Aura preview">${MUTATION_ORDER.map(m=>have(m)?`<button data-choice="${m}" style="--tint:${mutColor(m)}">${cap(m)}</button>`:`<button class="dexLock" disabled style="--tint:${mutColor(m)}" title="???">?</button>`).join("")}</div><div class="fxSummary" aria-live="polite"></div><div class="stats"><div class="stat"><small>Grow time</small><b>${fmtTime(growSeconds(f.rarity,this.game.state.pet?.ability))}</b></div><div class="stat"><small>Coins / 5s</small><b data-rate aria-live="polite"></b></div></div><p class="note">${t('Mutations found')}: ${MUTATION_ORDER.filter(have).length} / ${MUTATION_ORDER.length}</p>${finders.RANKED(f.rarity)&&this.game.online?`<p class="fdrLine">${finders.line('fruit:'+f.id)}</p>`:''}${nav}`;
        const seen=readPrefs('index_seen');
        if(!(seen.ids||[]).includes(f.id)){writePrefs('index_seen',{ids:[...(seen.ids||[]),f.id]});grid.children[i]?.classList.remove('dexNew');grid.children[i]?.querySelector('.dexTag')?.remove()}
        const choices=view.querySelectorAll('[data-choice]');
        const show=m=>{
          chosen=m;
          choices.forEach(b=>b.setAttribute('aria-pressed',String(b.dataset.choice===m)));
          view.querySelector('.fxSummary').textContent=cap(m)+' · '+fmtPct(odds().mutation[m])+' · ×'+MUTATIONS[m].income;
          setAura(view.querySelector('.specimen img'),chosen);
          view.style.setProperty('--tone',chosen==='normal'?tier.led:mutColor(chosen));
          view.querySelector('[data-rate]').textContent=fmtRate(petRate(f.rarity,chosen,this.game.state.pet?.ability)/2);
        };
        choices.forEach(b=>b.onclick=()=>show(b.dataset.choice));show(chosen);
      }
      const old=document.createDocumentFragment();while(el.firstChild)old.append(el.firstChild);
      el.append(view);el.scrollTop=0;
      const back=()=>{view.remove();el.append(old);el.scrollTop=restore};
      const [prev,all,next]=view.querySelectorAll('.btnrow button');
      prev.onclick=()=>{back();inspect(group[(idx+group.length-1)%group.length])};
      all.onclick=back;
      next.onclick=()=>{back();inspect(group[(idx+1)%group.length])};
    };
    grid.querySelectorAll('button').forEach(b=>b.onclick=()=>inspect(Number(b.dataset.fruit)));
    if(start!=null)inspect(start);
  }
  openPanel(name) {
    if(name==='pets') return this.kennel();
    if (name === 'seeds') return this.openSeeds();
    if (name === 'shop' && this.gardenPlus && DECOR_SHOP_OPEN) return this.gardenPlus.openShop(this);
    const g = this.game;
    if (name === 'visit' && g.social) return import('./social.js').then(m => m.openVisit(this));
    if (name === 'leaderboard' && g.social) return import('./ranking.js').then(m => m.openRanking(this));
    const bonus=g.state.pet?.ability,odds=petOdds(bonus);
    const P = {
      index: () => `
        <h2>${icon('index')} Collection Index</h2>
        ${this.album()}
        <div class="stats">
          <div class="stat"><small>Fruits</small><b>${CATALOG.length}</b></div>
          <div class="stat"><small>Fruit + mutation</small><b>${CATALOG.length * MUTATION_ORDER.length}</b></div>
          <div class="stat"><small>Pets</small><b>${PETS.length}</b></div>
          <div class="stat"><small>Pet variations</small><b>${PETS.length * 2}</b></div>
        </div>
        <h4>Fruit rarity</h4>
        <div class="list">${RARITY_ORDER.map((r) => `<div class="row">${rchip(r)}<span class="grow"><small>${CATALOG.filter((f) => f.rarity === r).length} fruits · grows ${fmtTime(growSeconds(r,bonus))} · ${fmtRate(petRate(r,'normal',bonus)/2)}/5s</small></span><b>${fmtPct(odds.fruit[r])}</b></div>`).join('')}</div>
        <h4>Mutations</h4>
        <p class="lead">${L('Mutasi ialah bonus: buah yang sama beri lebih banyak coin. Di kanan ialah peluang setiap roll.', 'A mutation is a bonus: the same fruit makes more coins. On the right are the odds of each roll.')}</p>
        <div class="list">${MUTATION_ORDER.map((m) => `<div class="row">${mchip(m)}<span class="grow"></span><b>${fmtPct(odds.mutation[m])}</b></div>`).join('')}</div>`,
      visit: () => `
        <h2>${icon('visit')} Visit Gardens ${SOON('Phase 3')}</h2>
        <p class="lead">Visit friends and top players, see who is online and leave Garden Likes. Visitors can look around but can never collect or steal coins.</p>`,
      leaderboard: () => `
        <h2>${icon('trophy')} Leaderboard ${SOON('Phase 3')}</h2>
        <div class="list">${['Best Garden (income rate)', 'Most Rolls', 'Rarest Collection', 'Pet Collector', 'Richest Player'].map((t, i) => `<div class="row"><b>${i + 1}</b><span class="grow">${t}</span></div>`).join('')}</div>
        <p class="note">Rankings are unavailable in this guest playtest.</p>`,
      shop: () => `
        ${shopHead(g) || `<h2>${icon('shop')} Shop</h2>`}
        ${shopHtml(g)}
        ${g.online ? `<button class="tog raw csShopRow" id="styleShop"><span class="grow"><b>${L('Gaya Pemain', 'Player Style')}</b><small>${L('Warna nama dan bingkai profil · beli dengan coin', 'Name colours and profile frames · bought with coins')}</small></span>${icon('sparkle')}</button>` : ''}
        <h4>${L('Pembelian', 'Purchases')} ${SOON('a later phase')}</h4>
        <div class="list">
          <div class="row">${icon('roll')}<span class="grow"><b>${PRODUCTS.fastRoll.name}</b><br><small>Permanent ${ROLL.fastRollCooldownMs / 1000}-second roll cooldown · one-time</small></span><b>${PRODUCTS.fastRoll.price}</b></div>
          <div class="row">${icon('sparkle')}<span class="grow"><b>${PRODUCTS.vip.name}</b><br><small>${PRODUCTS.vip.periodDays} days · cosmetic rewards · VIP level up to ${PRODUCTS.vip.maxLevel}</small></span><b>${PRODUCTS.vip.price}</b></div>
        </div>
        <p class="note">No paid coins, no paid luck and no paid exclusive rarities. Purchases are disabled in this guest playtest.</p>`,
    };
    this.openSheet(P[name](),name==='index'?el=>this.bindAlbum(el):name==='shop'?el=>{bindShop(this,el);const b=el.querySelector('#styleShop');if(b)b.onclick=()=>openStyleShop(this)}:null,name);
  }

  // ------------------------------------------------------------ seed inventory
  // Layout: fixed header (title + close) · compact filter dropdowns · 3-column grid that
  // scrolls on its own · fixed detail/action bar. Nothing overlaps the fruit cards.
  openSeeds() {
    const g = this.game, v = this.seedView;
    const all = [...g.state.seeds.values()].filter((s) => s.count > 0);
    let list = all.filter((s) => (v.rarity === 'all' || s.rarity === v.rarity) && (v.mutation === 'all' || s.mutation === v.mutation));
    const ro = (s) => RARITIES[s.rarity].order, mo = (s) => MUTATION_ORDER.indexOf(s.mutation);
    const sorters = {
      rarity: (a, b) => ro(b) - ro(a) || mo(b) - mo(a) || a.name.localeCompare(b.name),
      name: (a, b) => a.name.localeCompare(b.name) || mo(a) - mo(b),
      amount: (a, b) => b.count - a.count || ro(b) - ro(a),
      newest: (a, b) => b.at - a.at,
      income: (a, b) => this._rate(b) - this._rate(a) || ro(b) - ro(a),
    };
    list.sort(sorters[v.sort]);
    const total = all.reduce((n, s) => n + s.count, 0);
    const sel = v.sel && g.state.seeds.get(v.sel);
    if (!sel || sel.count <= 0) v.sel = null;
    const empty = g.state.plots.find((p) => p.unlocked && !p.fruit);
    const s = !v.multi && v.sel && g.state.seeds.get(v.sel);
    if (s) v.qty = Math.max(1, Math.min(v.qty, s.count));
    // Multi-select: each chosen stack sells all of its whole batches (Common 10, Uncommon 5, …).
    const sellable = x => x && !x.locked && x.count >= SEED_SELL[x.rarity].batch;
    const sellQty = x => x.count - x.count % SEED_SELL[x.rarity].batch;
    for (const k of [...v.picks]) if (!sellable(g.state.seeds.get(k))) v.picks.delete(k);
    const picked = [...v.picks].map(k => g.state.seeds.get(k));
    const pickGain = picked.reduce((n, x) => n + sellQty(x) / SEED_SELL[x.rarity].batch * SEED_SELL[x.rarity].coins, 0);
    const pickSeeds = picked.reduce((n, x) => n + sellQty(x), 0);
    // Quick sell (owner request 2026-12-23): every unlocked Common and Uncommon seed
    // without a mutation, in whole batches. Mutated and rarer seeds are never included.
    const quick = all.filter(x => (x.rarity === 'common' || x.rarity === 'uncommon') && x.mutation === 'normal' && sellable(x));
    const quickGain = quick.reduce((n, x) => n + sellQty(x) / SEED_SELL[x.rarity].batch * SEED_SELL[x.rarity].coins, 0);
    const quickLabel = () => `${icon('coin')} ${L('Jual cepat', 'Quick sell')} · +${quickGain.toLocaleString('en-US')}`;
    const opt = (val, label, cur) => `<option value="${val}"${cur === val ? ' selected' : ''}>${label}</option>`;
    const dotR = v.rarity === 'all' ? 'transparent' : RARITIES[v.rarity].ui, dotM = v.mutation === 'all' ? 'transparent' : mutColor(v.mutation);
    const html = `
      <header class="inv-head">
        <h2>${icon('seeds')} Seed Inventory <span class="soon">${g.online ? 'Online' : 'Local'}</span></h2>
        <p class="inv-sub">${total.toLocaleString('en-US')} seeds · ${all.length} stacks · max ${SEED_INVENTORY.maxStack} per fruit + mutation</p>
      </header>
      <div class="inv-filters">
        <label class="dd" style="--dot:${dotR}"><i></i><select id="fRarity" aria-label="Rarity filter">${opt('all', 'All rarities', v.rarity)}${RARITY_ORDER.map((r) => opt(r, RARITIES[r].label, v.rarity)).join('')}</select></label>
        <label class="dd" style="--dot:${dotM}"><i></i><select id="fMut" aria-label="Mutation filter">${opt('all', 'All mutations', v.mutation)}${MUTATION_ORDER.map((m) => opt(m, cap(m), v.mutation)).join('')}</select></label>
        <label class="dd sort"><select id="fSort" aria-label="Sort">${[['income', L('Pendapatan', 'Income')], ['rarity', 'Rarity'], ['name', 'Name'], ['amount', 'Amount'], ['newest', 'Newest']].map(([k, l]) => opt(k, '↕ ' + l, v.sort)).join('')}</select></label>
        <button class="multiTog" id="fMulti" aria-pressed="${v.multi}"><svg viewBox="0 0 20 20" width="14" height="14" aria-hidden="true"><rect x="2" y="2" width="16" height="16" rx="4" fill="none" stroke="currentColor" stroke-width="2"/><path d="M6 10l3 3 5-6" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"/></svg><span>${L('Pilih','Select')}</span></button>
      </div>
      <div class="inv-grid${v.multi ? ' multi' : ''}" id="invGrid">${list.length ? `<div class="seeds three">${list.map((x) => this._seedCard(x, v.multi ? v.picks.has(x.key) : v.sel === x.key, '', v.multi && !sellable(x))).join('')}</div>`
        : `<div class="empty-note">${all.length ? 'No seeds match these filters.' : 'No seeds yet. Tap ROLL for free seeds!'}</div>`}</div>
      <div class="inv-detail">${v.multi ? `
        <p class="multiSum"><b>${picked.length} ${L('dipilih','chosen')}</b> · ${pickSeeds.toLocaleString('en-US')} ${L('benih','seeds')} · <b class="gain">+${pickGain.toLocaleString('en-US')} ${L('coin','coins')}</b></p>
        <div class="btnrow">
          <button class="pbtn alt" id="mAll">${L('Pilih semua','Select all')}</button>
          <button class="pbtn alt" id="mNone" ${picked.length ? '' : 'disabled'}>${L('Kosongkan','Clear')}</button>
          <button class="pbtn gold" id="mSell" ${picked.length ? '' : 'disabled'}>${icon('coin')} ${L('Jual pilihan','Sell chosen')}</button>
        </div>
        <p class="inv-hint">${L('Tekan benih untuk memilih. Setiap timbunan yang dipilih dijual dalam kelompok penuh (contoh Common 10 benih = 1 coin). Benih berkunci dan timbunan kurang daripada satu kelompok tidak boleh dipilih.','Tap seeds to choose them. Each chosen stack sells all its whole batches. Locked seeds and stacks below one batch cannot be chosen.')}</p>` : s ? `
        <div class="inv-sel">
          ${fruitImg(s.fruit, s.mutation, 'big')}
          <div class="grow"><b>${esc(s.name)} ${s.locked ? `<span class="lockchip">${icon('lock')} Locked</span>` : ''}</b>
            <div class="chips">${rchip(s.rarity)}${mchip(s.mutation)}</div>
            <small class="selRate">${icon('coin')} ${L('Pendapatan bila masak', 'Income when mature')}: <b>+${fmtRate(this._rate(s))} / 5s</b> · ${L('tumbuh', 'grows')} ${fmtTime(growSeconds(s.rarity, g.state.pet?.ability))}</small>
            <small>Sell: ${sellText(s.rarity)} · whole batches only</small></div>
          <div class="qtysel"><button id="qMinus" aria-label="Less">−</button><b id="qVal">${v.qty}</b><button id="qPlus" aria-label="More">+</button></div>
        </div>
        ${CINEMATIC.has(s.rarity) ? `<button id="sAnimation" style="--rimFx:${RARITIES[s.rarity].ui}"><svg width="18" height="18" viewBox="0 0 20 20" aria-hidden="true"><path d="M4 2L18 10L4 18Z"/></svg>Animation</button>` : ''}
        <div class="btnrow">
          <button class="pbtn" id="sPlant" ${empty && !s.locked ? '' : 'disabled'}>${icon('plus')} ${s.locked ? 'Locked' : empty ? `Plant · plot ${empty.plot}` : 'No empty plot'}</button>
          <button class="pbtn alt" id="sLock">${icon('lock')} ${s.locked ? 'Unlock' : 'Lock'}</button>
          <button class="pbtn gold" id="sSell" ${s.locked?"disabled":""}>${icon('coin')} Sell ×${v.qty}</button>
        </div>` : `<p class="inv-hint">Tap a seed to plant, lock or sell it. Locked seeds are protected from selling and planting.</p>
        <div class="btnrow"><button class="pbtn gold" id="qSell" ${quick.length ? '' : 'disabled'}>${quickLabel()}</button></div>
        <p class="inv-hint">${L('Jual cepat menjual semua benih Common dan Uncommon Normal yang tidak berkunci. Benih bermutasi dan rarity lebih tinggi tidak dijual.', 'Quick sell sells every unlocked Common and Uncommon Normal seed. Mutated and rarer seeds are kept.')}</p>`}</div>`;
    this.openSheet(html, (el) => {
      const set = (k) => (e) => { v[k] = e.target.value; sfx.click(); this.openSeeds(); };
      el.querySelector('#fRarity').onchange = set('rarity');
      el.querySelector('#fMut').onchange = set('mutation');
      el.querySelector('#fSort').onchange = set('sort');
      el.querySelector('#fMulti').onclick = () => { v.multi = !v.multi; v.picks.clear(); v.sel = null; sfx.ui('tap'); this._reSeeds(); };
      el.querySelectorAll('.seed').forEach((b) => { b.onclick = () => {
        if (v.multi) { const k = b.dataset.k; v.picks.has(k) ? v.picks.delete(k) : v.picks.add(k); sfx.click(); return this._reSeeds(); }
        v.sel = v.sel === b.dataset.k ? null : b.dataset.k; v.qty = 1; this.openSeeds(); }; });
      const qs = el.querySelector('#qSell');
      if (qs) { let armed = 0; qs.onclick = async () => {
        if (!quick.length) return;
        if (Date.now() > armed) { armed = Date.now() + 3000; qs.classList.add('armed'); qs.innerHTML = icon('coin') + ' ' + L('Tekan lagi untuk jual', 'Tap again to sell') + ' · ' + quick.reduce((n, x) => n + sellQty(x), 0).toLocaleString('en-US') + ' ' + L('benih', 'seeds'); sfx.ui('tap');
          setTimeout(() => { if (qs.isConnected && Date.now() > armed) { qs.classList.remove('armed'); qs.innerHTML = quickLabel(); } }, 3100); return; }
        armed = 0; qs.disabled = true;
        const d = await g.act('sellMany', {seeds: quick.map(x => ({key: x.key, qty: sellQty(x)}))});
        if (!d) { if (qs.isConnected) qs.disabled = false; return; }
        sfx.ui('sell'); haptics.buzz?.([20, 40, 30]); this._reSeeds();
        this.toast(L('Dijual','Sold') + ' ' + d.count + ' ' + L('jenis','stacks') + ' · +' + Number(d.gain).toLocaleString('en-US') + ' ' + L('coin','coins'));
      }; }
      if (v.multi) {
        el.querySelector('#mAll').onclick = () => { list.filter(sellable).forEach(x => v.picks.add(x.key)); sfx.click(); this._reSeeds(); };
        el.querySelector('#mNone').onclick = () => { v.picks.clear(); sfx.click(); this._reSeeds(); };
        const sell = el.querySelector('#mSell');
        let armed = 0;
        sell.onclick = async () => {
          if (!picked.length) return;
          // Two taps: the first shows the total for 3 s, the second sells.
          if (Date.now() > armed) { armed = Date.now() + 3000; sell.classList.add('armed'); sell.innerHTML = icon('coin') + ' ' + L('Tekan lagi','Tap again') + ' · +' + pickGain.toLocaleString('en-US'); sfx.ui('tap');
            setTimeout(() => { if (sell.isConnected && Date.now() > armed) { sell.classList.remove('armed'); sell.innerHTML = icon('coin') + ' ' + L('Jual pilihan','Sell chosen'); } }, 3100); return; }
          armed = 0; sell.disabled = true;
          const d = await g.act('sellMany', {seeds: picked.map(x => ({key: x.key, qty: sellQty(x)}))});
          if (!d) { if (sell.isConnected) sell.disabled = false; return; }
          v.picks.clear(); sfx.ui('sell'); haptics.buzz?.([20, 40, 30]); this._reSeeds();
          this.toast(L('Dijual','Sold') + ' ' + d.count + ' ' + L('jenis','stacks') + ' · +' + Number(d.gain).toLocaleString('en-US') + ' ' + L('coin','coins'));
        };
      }
      if (s) {
        const animation=el.querySelector('#sAnimation');
        if(animation)animation.onclick=()=>this.roll.replay(s.key);
        el.querySelector('#qMinus').onclick = () => { v.qty = Math.max(1, v.qty - 1); el.querySelector('#qVal').textContent = v.qty; this._qtyLabel(el); };
        el.querySelector('#qPlus').onclick = () => { v.qty = Math.min(s.count, v.qty + 1); el.querySelector('#qVal').textContent = v.qty; this._qtyLabel(el); };
        el.querySelector('#sSell').onclick=async()=>{
          const {batch,coins}=SEED_SELL[s.rarity];
          if(s.locked||v.qty>s.count||v.qty<1)return;
          if(v.qty%batch)return this.toast('Select a multiple of '+batch+' seeds');
          const d=await g.act('sell',{qty:v.qty,key:s.key});if(!d)return;const gain=d.gain;
          v.qty=1;v.sel=null;sfx.ui('sell');this.openSeeds();this.toast('Sold for '+gain+(gain===1?' coin':' coins'));
        };
        el.querySelector('#sLock').onclick = async () => { if(!await g.act('lock',{key:s.key,value:!s.locked}))return; sfx.ui(s.locked?'unlock':'lock');this.openSeeds(); };
        el.querySelector('#sPlant').onclick = async () => { if (empty && await g.plantSeed(empty.plot, s.key)) this.closeSheet(); };
      }
    }, 'seeds');
  }
  _reSeeds() { const y = $('invGrid')?.scrollTop || 0; this.openSeeds(); const gEl = $('invGrid'); if (gEl) gEl.scrollTop = y; }
  _seedCard(x, selected, extra = '', off = false) {
    return `<button class="seed${selected ? ' sel' : ''}${x.locked ? ' locked' : ''}" data-k="${x.key}" style="--rc:${RARITIES[x.rarity].ui};--mc:${mutColor(x.mutation)}" ${(x.locked && extra) || off ? 'disabled' : ''}>
      ${x.locked ? `<span class="lk" title="Locked">${icon('lock')}</span>` : ''}<span class="qty">×${x.count}</span>${finders.badgeFor('fruit:' + x.fruit)}
      ${fruitImg(x.fruit, x.mutation)}<b>${esc(x.name)}</b><small>${cap(x.mutation)}${extra}</small>
      <em class="seedRate">${icon('coin')}+${fmtRate(this._rate(x))}<i>/5s</i></em>
    </button>`;
  }
  // Coins per 5 s once mature: rarity × mutation × equipped coin pet (what the plot will earn).
  _rate(x) { return petRate(x.rarity, x.mutation, this.game.state.pet?.ability) / 2; }
  _qtyLabel(el) { const b = el.querySelector('.pbtn.gold'); if (b) b.innerHTML = `${icon('coin')} Sell ×${this.seedView.qty}`; }
  refreshSeeds(seed) {
    if (this.sheetKey !== 'seeds') return;
    const v=this.seedView;
    // Existing stacks keep their DOM, scroll position and selection when order is stable.
    if(seed && seed.count>1 && v.sel!==seed.key && ['name','rarity'].includes(v.sort)){
      const qty=$('invGrid')?.querySelector('[data-k="'+seed.key+'"] .qty');
      if(qty)qty.textContent='×'+seed.count;
      const all=[...this.game.state.seeds.values()].filter(s=>s.count>0);
      const total=all.reduce((n,s)=>n+s.count,0);
      $('sheetBody').querySelector('.inv-sub').textContent=total.toLocaleString('en-US')+' seeds · '+all.length+' stacks · max '+SEED_INVENTORY.maxStack+' per fruit + mutation';
      return;
    }
    const y = $('invGrid')?.scrollTop || 0;
    this.openSeeds();
    const gEl = $('invGrid'); if (gEl) gEl.scrollTop = y;
  }

  // ------------------------------------------------------------ settings
  openSettings() {
    const g = this.game;
    const fsOk = fullscreen.supported;
    this.openSheet(`
      <h2>${icon('settings')} Settings</h2>
      <h4>Audio</h4>
      <div class="list">
        ${tog('musTog', 'Music', 'Original FRUIT MY garden theme', audio.music)}
        ${tog('sfxTog', 'Sound Effects', 'Buttons, coins, planting and rare-find sounds', audio.sfx)}
        ${haptics.supported ? tog('vibTog', 'Vibration', 'Phone vibration while fishing', haptics.on) : ''}
      </div>
      <h4>Display</h4>
      <div class="list">
        ${tog('lowTog', L('Grafik rendah', 'Low graphics'), L('Kurangkan animasi dan kesan untuk telefon lama. Game jadi lebih lancar dan jimat bateri.', 'Fewer animations and effects for older phones: smoother and kinder to the battery.'), lowfx.on)}
        ${tog('moodTog', L('Suasana kebun', 'Garden mood'), L('Siang, senja, malam dan cuaca ikut waktu Malaysia.', 'Day, dusk, night and weather follow Malaysian time.'), mood.on)}
        ${tog('fsTog', 'Fullscreen', fsOk ? 'Hide the browser bars for a full game view' : 'Not supported by this browser · add the page to your Home Screen instead', fullscreen.active)}
      </div>
      ${g.online ? '<div class="list" id="pwaRow"></div><div class="list" id="pushRow"></div>' : ''}
      <h4>Language</h4>
      <div class="chips">${Object.entries(LANGS).map(([k, l]) => `<button class="chip" data-lang="${k}" aria-pressed="${lang === k}">${l}</button>`).join('')}</div>
      <div class="btnrow">
        <button class="pbtn alt" id="rollSet">${icon('roll')} Roll settings</button>
        ${g.online ? `<button class="pbtn alt" id="newsBtn">${icon('sparkle')} ${L('Apa Yang Baharu', 'What\'s New')}</button>` : ''}
      </div>
      ${g.online ? `<h4>${L('Maklum balas', 'Feedback')}</h4>
      <button class="tog raw fbRow" id="fbOpen"><span class="grow"><b>${L('Lapor pepijat, lag atau beri cadangan', 'Report a bug or lag, or send an idea')}</b><small>${L('Pemilik game membaca setiap mesej', 'The game owner reads every message')}</small></span>${icon('send')}</button>` : ''}



      <p class="note">Audio choices are saved on this device. Tap a plot, your farmer or your pet for details.</p>
      <p class="note legalLinks"><a href="./privacy.html" target="_blank" rel="noopener">${t('Privacy Policy')}</a> · <a href="./terms.html" target="_blank" rel="noopener">${t('Terms of Use')}</a></p>`, (el) => {
      el.querySelector('#musTog').onclick = (e) => { audio.setMusic(!audio.music); e.currentTarget.setAttribute('aria-checked', audio.music); };
      el.querySelector('#sfxTog').onclick = (e) => { audio.setSfx(!audio.sfx); e.currentTarget.setAttribute('aria-checked', audio.sfx); if(audio.sfx)sfx.ui('on'); };
      const vib = el.querySelector('#vibTog');
      if (vib) vib.onclick = (e) => { haptics.set(!haptics.on); e.currentTarget.setAttribute('aria-checked', haptics.on); };
      el.querySelector('#lowTog').onclick = (e) => { lowfx.set(!lowfx.on); e.currentTarget.setAttribute('aria-checked', lowfx.on); };
      el.querySelector('#moodTog').onclick = (e) => { mood.set(!mood.on); e.currentTarget.setAttribute('aria-checked', mood.on); };
      el.querySelector('#fsTog').onclick = async (e) => {
        const b = e.currentTarget;
        const r = await fullscreen.toggle();
        if (!r.ok) this.toast(r.reason === 'unsupported' ? 'Fullscreen is not supported in this browser. Tip: add FRUIT MY to your Home Screen.' : 'Fullscreen was blocked by the browser. The game keeps running normally.', 3200);
        setTimeout(() => b.setAttribute('aria-checked', fullscreen.active), 150);
      };
      el.querySelector('#rollSet').onclick = () => this.openRollSettings();
      const news = el.querySelector('#newsBtn');
      if (news) news.onclick = () => import('./whatsNew.js').then(m => m.openWhatsNew(this));
      const fb = el.querySelector('#fbOpen');
      if (fb) fb.onclick = () => import('./feedback.js').then(m => m.openFeedback(this));
      const pwa = el.querySelector('#pwaRow');
      if (pwa) import('./install.js').then(({T, installed, install}) => {
        const done = installed();
        pwa.innerHTML = `<button class="tog raw" id="pwaBtn"${done ? ' disabled' : ''}><span class="grow"><b>${T.row}</b><small>${done ? T.installed : T.rowSub}</small></span>${done ? '' : icon('plus')}</button>`;
        if (!done) pwa.firstChild.onclick = () => install(this);
      });
      el.querySelectorAll('[data-lang]').forEach((b) => { b.onclick = () => { if (b.dataset.lang !== lang) setLang(b.dataset.lang); }; });
      const pushRow = el.querySelector('#pushRow');
      if (pushRow) import('./push.js').then(async push => {
        const paint = async () => {
          const st = await push.state();
          const sub = {on: L('Buah Rare ke atas masak dan ganjaran harian. Tidak dihantar semasa anda bermain.', 'Rare+ fruit ripe and the daily reward. Never while you play.'),
            off: L('Diberitahu bila buah Rare ke atas masak dan ganjaran harian menunggu.', 'Get told when Rare+ fruit is ripe and the daily reward waits.'),
            blocked: L('Disekat dalam tetapan browser. Benarkan notifikasi untuk laman ini dahulu.', 'Blocked in the browser settings. Allow notifications for this site first.'),
            ios: L('Di iPhone: pasang FRUIT MY ke Skrin Utama, kemudian buka dari ikon itu.', 'On iPhone: add FRUIT MY to the Home Screen and open it from there.'),
            unsupported: L('Browser ini tidak menyokong notifikasi.', 'This browser does not support notifications.')}[st];
          const can = st === 'on' || st === 'off';
          pushRow.innerHTML = `<button class="tog" id="pushTog" role="switch" aria-checked="${st === 'on'}"${can ? '' : ' disabled'}><span class="grow"><b>${L('Notifikasi telefon', 'Phone notifications')}</b><small>${sub}</small></span><i class="sw-t"></i></button>`;
          if (can) pushRow.firstChild.onclick = async () => {
            pushRow.firstChild.disabled = true;
            const r = st === 'on' ? await push.disable(g) : await push.enable(g);
            if (r.error) this.toast(r.error, 3600);
            paint();
          };
        };
        paint();
      });

    }, 'settings');
  }
  syncFullscreen() { const b = document.getElementById('fsTog'); if (b) b.setAttribute('aria-checked', fullscreen.active); }

  openRollSettings() {
    const r = this.roll;
    this.openSheet(`
      <h2>${icon('roll')} Roll settings</h2>
      <div class="list">${ROLL_SETTINGS.map(([k, l, d]) => tog('rs-' + k, l, d, !!r.settings[k])).join('')}</div>
      <p class="note">Rolling is always free · cooldown ${ROLL.cooldownMs / 1000}s (Fast Roll ${ROLL.fastRollCooldownMs / 1000}s). Auto Roll keeps going while the panel is minimized or closed, and stops if your seed storage is full. Legendary, Mythic and Secret reveals pause Auto Roll until you tap to dismiss them.</p>
      ${this.game.online ? '' : `<h4>Preview reveal animations <span class="soon">TEST</span></h4>
      <p class="lead">Tap a rarity to preview its animation. No seed is added.</p>
      <div class="pv">${RARITY_ORDER.map((k) => `<button data-r="${k}" style="--rc:${RARITIES[k].ui}">${RARITIES[k].label}</button>`).join('')}</div>`}`, (el) => {
      ROLL_SETTINGS.forEach(([k]) => {
        const b = el.querySelector('#rs-' + k);
        b.onclick = () => { r.setSetting(k, !r.settings[k]); b.setAttribute('aria-checked', !!r.settings[k]); };
      });
      el.querySelectorAll('.pv button').forEach((b) => { b.onclick = () => { if(!CINEMATIC.has(b.dataset.r))this.closeSheet(); r.preview(b.dataset.r); }; });
    }, 'roll');
  }

  openProfile() {
    const g = this.game, p = g.state.player, c = g.state.character;
    this.openSheet(`
      <h2><span class="avatar ${frameCls(g.state.garden?.cosmetics?.frame)}" style="width:46px;height:46px"><img src="${$('avatarImg').src}" alt=""></span> ${styledName(esc(p.username), g.state.garden?.cosmetics?.name, 'span')}</h2>
      ${g.state.title ? `<p class="lead">${titleTagFn(g.state.title)}</p>` : ''}<div class="chips"><span class="chip">${!g.online?'Guest · This browser':p.guest===false?'Google account':'Guest · Online'}</span><span class="chip">Level ${p.level}</span>${p.publicId?`<span class="chip">ID ${p.publicId}</span>`:''}</div>
      <div class="stats">
        <div class="stat"><small>Coins</small><b>${icon('coin')}${fmtCoins(g.state.coins)}</b></div>
        <div class="stat"><small>Plots</small><b>${g.state.plots.filter((x) => x.unlocked).length} / ${GARDEN.maxPlots}</b></div>
        <div class="stat"><small>Rolls</small><b>${g.state.rolls}</b></div>
      </div>
      <p class="lead">${fmtCoins(rollsForLevel(p.level+1)-g.state.rolls)} rolls to level ${p.level+1}</p>
      <progress max="${rollsForLevel(p.level+1)-rollsForLevel(p.level)}" value="${g.state.rolls-rollsForLevel(p.level)}" style="width:100%;accent-color:#47dfaa"></progress>
      <h4>Farmer name</h4>
      <input id="farmerName" aria-label="Farmer name" maxlength="16" style="box-sizing:border-box;width:100%;padding:12px;font:inherit;border-radius:12px;background:#102a42;color:white;border:1px solid #479798">
      <div class="btnrow"><button class="pbtn" id="rename">Save name</button><button class="pbtn alt" id="charBtn">Change look</button><button class="pbtn alt" id="emoteBtn">Emote</button>${g.online ? `<button class="pbtn gold" id="styleBtn">${icon('sparkle')} ${L('Gaya', 'Style')}</button>` : ''}</div>
      ${g.social ? '<div class="btnrow" id="dailyRow"><button class="pbtn gold" id="dailyBtn">Daily Reward</button><button class="pbtn alt" id="achBtn">Achievements</button></div>' : ''}
      ${g.online ? `<div class="btnrow"><button class="pbtn alt" id="fbBtn">${icon('send')} ${L('Maklum balas / lapor masalah', 'Feedback / report a problem')}</button></div>` : ''}
      ${g.social ? `<h4>${L('Statistik', 'Statistics')}</h4><div id="pStats" class="pStats"><p class="lead">${L('Memuatkan…', 'Loading…')}</p></div>
      <div class="btnrow"><button class="pbtn alt" id="chBtn">${icon('coin')} ${L('Sejarah coin', 'Coin history')}</button></div>` : ''}
      ${g.online?`<h4>Account</h4><div id="acct"><p class="lead">Checking account…</p></div>`:''}
      <p class="note">${g.online?'Saved on the FRUIT MY server.':'Saved only in this browser. Clearing site data removes your progress.'} Mature fruit earns coins for up to 8 hours between collections. Tap Collect All when you return.</p>`, el=>{
      if(g.online)this.bindAccount(el.querySelector('#acct'));
      const chBtn = el.querySelector('#chBtn');
      if (chBtn) chBtn.onclick = () => import('./coinHistory.js').then(m => m.openCoinHistory(this));
      const statsBox = el.querySelector('#pStats');
      if (statsBox) import('./stats.js').then(m => m.fillStats(this, statsBox)).catch(() => { statsBox.innerHTML = ''; });
      el.querySelector('#farmerName').value=p.username;
      el.querySelector('#rename').onclick=async()=>{if(await g.act('name',{name:el.querySelector('#farmerName').value})){this.closeSheet();sfx.ui('saved');this.toast('Name saved')}};
      el.querySelector('#emoteBtn').onclick = () => { g.emote(); this.closeSheet(); };
      el.querySelector('#charBtn').onclick = () => this.openCharacter();
      const styleBtn = el.querySelector('#styleBtn');
      if (styleBtn) styleBtn.onclick = () => openStyleShop(this);
      // Owner only: the server says who is an admin, and checks again on every admin call.
      if (g.social) (g.isAdmin ??= g.social.admin('whoami').then(r => !!r?.admin, () => false)).then(ok => {
        const row = el.querySelector('#dailyRow'); if (!ok || !row?.isConnected) return;
        const b = document.createElement('button'); b.className = 'pbtn alt raw'; b.id = 'adminBtn'; b.textContent = 'Panel Admin';
        b.onclick = () => import('./admin.js').then(m => m.openAdmin(this)); row.append(b);
      });
      const fbb = el.querySelector('#fbBtn');
      if (fbb) fbb.onclick = () => import('./feedback.js').then(m => m.openFeedback(this));
      const ach = el.querySelector('#achBtn');
      if (ach) ach.onclick = () => import('./achievements.js').then(m => m.openAchievements(this));
      const daily = el.querySelector('#dailyBtn');
      if (daily) daily.onclick = async () => {
        const m = await import('./daily.js'); const r = await g.social.daily(false).catch(e => ({error: e.message}));
        if (!r || r.error) return this.toast(r?.error || 'Server unavailable.', 3000);
        m.openDaily(this, r);
      };
    }, 'profile');
  }

  // Online account: link a guest to Google, switch account, log out.
  async bindAccount(box){
    const a=this.game.account;let info;
    try{info=await a.info()}catch{box.innerHTML='<p class="lead">Account unavailable. Check your connection.</p>';return}
    if(!box.isConnected)return;
    box.innerHTML=info.guest
      ?`<p class="lead">Guest garden. Link Google to keep your progress if this browser is cleared, and to play on other devices.</p>
        <div class="btnrow"><button class="pbtn gold" data-a="link">Link Google account</button></div>
        <div class="btnrow"><button class="pbtn alt" data-a="google">Sign in with Google</button><button class="pbtn alt" data-a="out">Log out</button></div>`
      :`<p class="lead">Signed in with Google${info.email?' · '+esc(info.email):''}. Your garden is saved to this account on every device.</p>
        <div class="btnrow"><button class="pbtn alt" data-a="out">Log out</button></div>`;
    const run=fn=>async e=>{const b=e.currentTarget;b.disabled=true;try{await fn()}catch(err){this.toast(err.message,4000)}finally{b.disabled=false}};
    const on=(k,fn)=>{const b=box.querySelector(`[data-a="${k}"]`);if(b)b.onclick=run(fn)};
    on('link',()=>a.linkGoogle());
    on('google',async()=>{if(confirm('Open the garden saved in your Google account? This guest garden is not merged and stays on this browser only until you log out.'))await a.signInGoogle()});
    on('out',async()=>{if(!info.guest||confirm('Log out of this guest garden? Without a linked Google account it cannot be recovered.'))await a.logout()});
  }

  // ------------------------------------------------------------ character + pet info (tap them in the garden)
  openCharacter() {
    const g = this.game, p = g.state.player, c = g.state.character;
    this.openSheet(`
      <h2><span class="avatar" style="width:46px;height:46px"><img src="${$('avatarImg').src}" alt=""></span> ${esc(p.username)}</h2>
      <div class="chips"><button class="chip" data-gender="male" aria-pressed="${c.gender==='male'}">Male farmer</button><button class="chip" data-gender="female" aria-pressed="${c.gender==='female'}">Female farmer</button><span class="chip">${g.online?'Saved online':'Local'}</span></div>
      ${g.flat?'':`<p class="lead">Tap a colour to customise your farmer.</p>`}
      ${g.flat ? `<h4>${t('Outfit colour')}</h4><div class="outfits">${OUTFITS.map(o=>`<button class="outfit" data-outfit="${o.id}" aria-pressed="${outfitOf(c.colors?.main).id===o.id}"><img alt="" ${dressAttr('./v1/assets/art/hero'+Number(c.gender==='female')+'.webp',o.hex)}><b>${lang==='en'?o.en:o.ms}</b></button>`).join('')}</div><p class="note">${t('Free. Change it any time. Friends see it when they visit.')}</p><h4>Emote</h4>` : `<div class="swatches">${Object.entries(c.colors).map(([k, v]) => `<span title="${cap(k)}"><input type="color" data-part="${k}" value="${v}" aria-label="${cap(k)}">${cap(k)}</span>`).join('')}</div>`}
      <div class="btnrow">${['wave', 'jump', 'spin', 'cheer'].map((e) => `<button class="pbtn alt" data-em="${e}">${cap(e)}</button>`).join('')}</div>`, (el) => {
      el.querySelectorAll('[data-part]').forEach(b=>b.onchange=async()=>{
        if(!await g.act('color',{part:b.dataset.part,value:b.value}))return;
        g.character.setColors(g.state.character.colors);
        this.setAvatar(g.icons.portrait(g.character.root,'style'+Date.now()));this.openCharacter();
      });
      el.querySelectorAll('[data-outfit]').forEach(b=>b.onclick=async()=>{
        const o=OUTFITS.find(x=>x.id===b.dataset.outfit);
        if(outfitOf(g.state.character.colors?.main).id===o.id)return;
        b.disabled=true;
        try{
          if(!await g.act('color',{part:'main',value:o.hex||ORIGINAL_MAIN}))return;
          await dressAsync('./v1/assets/art/hero'+Number(g.state.character.gender==='female')+'.webp',g.state.character.colors?.main);
          sfx.ui('saved');haptics.buzz?.(15);g.drawFarmer();this.setAvatar(g.icons.portrait());this.openCharacter();
        }finally{b.disabled=false}
      });
      el.querySelectorAll('[data-gender]').forEach(b=>b.onclick=async()=>{
        if(b.dataset.gender===g.state.character.gender||!await g.act('gender',{value:b.dataset.gender}))return;
        sfx.ui('saved');g.drawFarmer();this.setAvatar(g.icons.portrait());this.openCharacter();
      });
      el.querySelectorAll('[data-em]').forEach((b) => { b.onclick = () => { this.closeSheet();setTimeout(()=>{g.character.emote(b.dataset.em);if(!g.flat&&b.dataset.em==='wave')g.pet?.come()},240); }; });
    }, 'character');
  }
  openPet() {
    const g = this.game, pet = g.state.pet; if (!pet) return;
    const def = PETS.find((x) => x.id === pet.id), R = RARITIES[pet.rarity];
    const ab = def?.ability, abText = !ab ? '' : ab.type === 'coin' ? `Coin +${ab.value}%` : ab.type === 'growth' ? `Growth time −${ab.value}%` : ab.type === 'mutationLuck' ? `Mutation Luck +${ab.value}%` : `Fruit Luck +${ab.value}%`;
    this.openSheet(`
      <h2>${icon('pets')} ${esc(pet.nick || pet.name)}${pet.nick ? ` <small>${esc(pet.name)}</small>` : ''}</h2>
      <div class="petFocus" data-tier-pet="${pet.rarity}">${petArt(pet)}</div>
      <div class="chips">${rchip(pet.rarity)}<span class="chip">${eggName(def?.egg)}</span>${pet.shiny ? '<span class="chip shiny">SHINY</span>' : ''}<span class="chip">Equipped</span></div>
      <div class="stats">
        <div class="stat"><small>Ability</small><b>${abText}</b></div>
        ${EGGS[def?.egg] ? `${EGGS[def?.egg] ? `<div class="stat"><small>Hatch chance</small><b>${fmtPct(PET_RARITY_ODDS[pet.rarity])}</b></div>` : ''}` : ''}
        <div class="stat"><small>Sell price</small><b>${icon('coin')}${fmtCoins(petSellPrice(pet))}</b></div>
      </div>
      <p class="lead">Ability active while equipped. Shiny changes appearance only.</p>
      <div class="btnrow"><button class="pbtn" id="callPet">Call pet</button><button class="pbtn alt" id="myPets">My pets</button></div>`, el=>{
        el.querySelector('#callPet').onclick=()=>{this.closeSheet();setTimeout(()=>{g.character.emote('wave');if(!g.flat)g.pet?.come()},240)};
        el.querySelector('#myPets').onclick=()=>this.kennel();
      }, 'pet');
  }

  // ------------------------------------------------------------ plot card
  confirmRemoval(n,d) {
    const g=this.game, name=esc(getFruitInfo(d.fruit).name);
    const key=d.fruit+'|'+d.mutation;
    this.plotCard=null;
    this.openSheet(`<h2>Clear plot ${n}?</h2>
      <p class="lead">${name} · ${cap(d.mutation)} will return to Seeds. Ready coins will be collected automatically. The plot stays unlocked.</p>
      <p class="note">Growth starts over when you replant.</p>
      <div class="btnrow"><button class="pbtn alt" id="keepPlant">Cancel</button><button class="pbtn" id="returnPlant">Remove plant</button></div>`,el=>{
      el.scrollTop=0;
      const keep=el.querySelector('#keepPlant'),remove=el.querySelector('#returnPlant');
      keep.onclick=()=>this.openPlot(n);
      remove.onclick=async()=>{
        remove.disabled=keep.disabled=true;
        try {
          const result=await g.act('removePlant',{plot:n,key,plantedAt:d.plantedAt});
          if(!result)return;
          sfx.ui("uproot");
          if(remove.isConnected && this.sheetOpen)this.openPlot(n);
          this.toast('Seed returned'+(result.gain?' · +'+fmtCoins(result.gain)+' coins':''));
        } finally {remove.disabled=keep.disabled=false}
      };
    },'remove-plant');
  }
  openPlot(n) {
    this.plotCard = n;
    this._plotHtml = null;
    this.openSheet('<div id="plotCard"></div>', null, 'plot');
    this.plotCard = n;
    $('sheetBody').scrollTop=0;
    this.refreshPlot(true);
  }
  refreshPlot(force) {
    const n = this.plotCard; if (!n) return;
    const g = this.game, d = g.state.plots[n - 1], st = g.statusOf(d);
    const el = $('plotCard'); if (!el) return;
    let html = '';
    if (!d.unlocked) {
      const price = GARDEN.unlockPrice[n];
      const next = g.state.plots.find((p) => !p.unlocked)?.plot === n;
      const afford = g.state.coins >= price;
      html = `<h2>${icon('lock')} Plot ${n} <span class="soon">LOCKED</span></h2>
        <p class="lead">${next ? 'This is the next plot you can unlock.' : `Unlock plot ${g.state.plots.find((p) => !p.unlocked).plot} first.`} Each new plot holds one more fruit.</p>
        <div class="stats"><div class="stat"><small>Unlock price</small><b>${icon('coin')} ${fmtCoins(price)}</b></div><div class="stat"><small>Your coins</small><b class="${afford ? '' : 'short'}">${fmtCoins(g.state.coins)}</b></div></div>
        <div class="btnrow"><button class="pbtn gold" id="unlockBtn" ${next && afford ? '' : 'disabled'}>${icon('lock')} ${!next ? 'Locked' : afford ? `Unlock for ${fmtCoins(price)}` : `Need ${fmtCoins(price - g.state.coins)} more`}</button></div>
        <p class="note">Unlocks are permanent.</p>`;
    } else if (st.state === 'empty') {
      const seeds = [...g.state.seeds.values()].filter((s) => s.count > 0)
        .sort((a, b) => this._rate(b) - this._rate(a) || RARITIES[b.rarity].order - RARITIES[a.rarity].order || MUTATION_ORDER.indexOf(b.mutation) - MUTATION_ORDER.indexOf(a.mutation));
      html = `<h2>${icon('plus')} Plot ${n} · Plant a seed</h2>
        <p class="lead">${L('Pilih benih. Disusun ikut pendapatan tertinggi (coin setiap 5 saat bila masak). Buah mula tumbuh serta-merta.', 'Choose a seed. Sorted by highest income (coins every 5 s when mature). Growth starts right away.')}</p>
        ${seeds.length ? `<div class="seeds three">${seeds.map((x) => this._seedCard(x, false, ` · ${fmtTime(growSeconds(x.rarity,g.state.pet?.ability))}`)).join('')}</div>` : `<div class="empty-note">No seeds yet. Tap ROLL to get free seeds.</div>`}`;
    } else {
      const info = getFruitInfo(d.fruit);
      const mut = d.mutation || 'normal';
      // Equipped pet bonus of the given ability type, and time until the 8 h cap.
      const pal = g.state.pals?.[g.state.equipped], pd = pal && PETS.find((x) => x.id === pal.id);
      const petStat = (type) => `<div class="stat"><small>Pet bonus</small><b>${pd?.ability?.type === type ? `+${pd.ability.value}% · ${esc(pd.name)}` : 'None'}</b></div>`;
      const capLeft = st.state === 'mature' ? Math.max(0, (d.capMs || 8 * 3600e3) / 1000 - ((Date.now() + (g.clock || 0)) - st.from) / 1000) : 0;
      const head = `<h2>${fruitImg(d.fruit, mut, 'ico')} ${esc(info.name)} ${finders.badgeFor('fruit:' + d.fruit)}</h2><div class="chips">${rchip(info.rarity)}${mchip(mut)}<span class="chip">Plot ${n}</span></div><p class="lead">${esc(info.lore)}</p>`;
      if (st.state === 'growing') {
        const stage = st.progress < 0.3 ? 'Seed' : 'Growing';
        html = `${head}<div class="stats">
          <div class="stat"><small>${stage}</small><b>${Math.floor(st.progress * 100)}%</b></div>
          <div class="stat"><small>Ready in</small><b>${fmtTime(st.remainingSec)}</b></div>
          <div class="stat"><small>Income when mature</small><b>${fmtRate(st.rate/2)} / 5s</b></div>
          ${petStat('growth')}</div>
          <p class="note">Income starts only after the fruit is mature.</p>
          <div class="btnrow"><button class="pbtn alt" id="removePlant">Remove plant</button></div>`;
      } else {
        html = `${head}<div class="stats">
          <div class="stat"><small>Income</small><b>${fmtRate(st.rate/2)} / 5s</b></div>
          <div class="stat"><small>Ready to collect</small><b>${icon('coin')}${fmtCoins(st.pending)}</b></div>
          <div class="stat"><small>Base × mutation</small><b>${fmtRate(GROWTH[info.rarity].coinsPer10s/2)} × ${MUTATIONS[mut].income}</b></div>
          ${petStat('coin')}
          <div class="stat"><small>${capLeft > 0 ? 'Full in' : 'Storage'}</small><b class="${capLeft > 0 ? '' : 'short'}">${capLeft > 0 ? fmtTime(capLeft) : 'Full · collect now'}</b></div></div>
          <div class="btnrow">
            <button class="pbtn gold" id="collectOne" ${st.pending > 0 ? '' : 'disabled'}>${icon('coin')} Collect</button>
            <button class="pbtn alt" id="removePlant">Remove plant</button>
          </div>
          <p class="note">${L('Mengutip tidak membuang buah. Pendapatan tertunggak dihadkan','Collecting never removes the fruit. Pending income is capped at')} ${+((d.capMs || 8 * 3600e3) / 3600e3).toFixed(1)} ${L('jam','hours')}.</p>`;
      }
    }
    // Garden extras: Plant all, water, swap to a better seed (ui/gardenPlus.js)
    if (this.gardenPlus) html += this.gardenPlus.plotExtra(this, n, d, st);
    if (!force && html === this._plotHtml) return;
    // The countdown changes every second. Keep the buttons in place and update only what
    // changed, so a tap in that moment is not lost; rebuild when the card itself changes.
    const key = [n, d.unlocked, st.state, d.fruit, d.mutation, d.plantedAt].join('|');
    const same = !force && key === this._plotKey && el.firstChild && patchHtml(el, this._plotHtml, html);
    this._plotHtml = html; this._plotKey = key;
    if (same) return;
    el.innerHTML = html;
    this.gardenPlus?.bindPlotExtra(this, el, n, d);
    el.querySelector('#removePlant')?.addEventListener('click',()=>this.confirmRemoval(n,d));
    el.querySelector('#collectOne')?.addEventListener('click', () => g.collectPlot(n));
    el.querySelector('#unlockBtn')?.addEventListener('click', async () => { if (await g.unlockPlot(n)) this.refreshPlot(true); });
    el.querySelectorAll('.seed').forEach((b) => { b.onclick = async () => { if(await g.plantSeed(n, b.dataset.k)) this.closeSheet(); }; });
  }
}

function esc(s) { return String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]); }
