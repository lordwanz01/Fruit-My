// FRUIT MY V1 — HUD controller: top bar, side buttons, bottom actions, chat, sheets
// (Seeds, Pets, Index, Visit, Leaderboard, Shop, Settings, Roll settings, Profile, Plot),
// toasts, rare-find banner and coin effects. Pure DOM; knows nothing about Three.js.
import { icon, fruitImg } from './icons.js';
import { fmtCoins, fmtTime, fmtPct } from './format.js';
import {
  ROLL, FRUIT_RARITY_ODDS, MUTATIONS, MUTATION_ORDER, RARITY_ORDER, GROWTH, SEED_SELL, SEED_INVENTORY, EGGS, PET_RARITY_ODDS,
  PETS, PET_SELL, PRODUCTS, GARDEN, SHINY,
} from '../config/gameConfig.js';
import { CATALOG, getFruitInfo } from '../../../fruitmy/src/fruits/catalog.js';
import { RARITIES } from '../../../fruitmy/src/core/rarity.js';
import { ROLL_SETTINGS, mutColor } from '../roll/RollPanel.js';
import { sfx } from '../audio/sfx.js';

const $ = (id) => document.getElementById(id);
const cap = (s) => s[0].toUpperCase() + s.slice(1);
const rchip = (r) => `<span class="chip r" style="--rc:${RARITIES[r].ui}">${RARITIES[r].label}</span>`;
const mchip = (m) => `<span class="chip r" style="--rc:${mutColor(m)}">${cap(m)} ×${MUTATIONS[m].income}</span>`;
const SOON = (phase = 'Phase 2') => `<span class="soon">COMING IN ${phase.toUpperCase()}</span>`;
const tog = (id, label, desc, on) => `<button class="tog" role="switch" id="${id}" aria-checked="${on}"><span class="grow"><b>${label}</b><small>${desc}</small></span><i class="sw-t"></i></button>`;
const sellText = (r) => { const s = SEED_SELL[r]; return s.batch > 1 ? `${s.batch} seeds = ${s.coins} coin` : `${s.coins} coin${s.coins > 1 ? 's' : ''} each`; };

export class Hud {
  constructor(game) {
    this.game = game;
    this.coinsShown = -1;
    this.seedView = { rarity: 'all', mutation: 'all', sort: 'rarity', sel: null, qty: 1 };
    this._bindStatic();
  }
  get roll() { return this.game.roll; }
  fruitThumb(id, mut) { return this.game.icons?.fruit(id, mut) || ''; }

  _bindStatic() {
    const g = this.game;
    const click = (el, fn) => { el.addEventListener('click', (e) => { sfx.unlock(); fn(e); }); };
    click($('btnSettings'), () => { sfx.click(); this.openSettings(); });
    click($('btnProfile'), () => { sfx.click(); this.openProfile(); });
    document.querySelectorAll('.side .medal').forEach((b) => click(b, () => { sfx.click(); this.openPanel(b.dataset.panel); }));
    click($('btnCollect'), () => g.collectAll());
    click($('btnRoll'), () => { if (this.roll.state === 'expanded') this.roll.manualRoll(); else { sfx.click(); this.roll.open(); } });
    click($('btnAuto'), () => { sfx.click(); this.roll.setAuto(!this.roll.auto); });
    click($('chatToggle'), () => {
      const c = $('chat'); const open = !c.classList.contains('open');
      c.classList.toggle('open', open); $('chatToggle').setAttribute('aria-expanded', open);
      if (open) $('chatMsgs').scrollTop = 1e6;
    });
    // ignore the synthetic click that follows the tap which opened the sheet (ghost click)
    // (compare the click's own timestamp: building a sheet can take a while on slow phones)
    $('scrim').onclick = (e) => { if (e.timeStamp > this._openedAt + 450) this.closeSheet(); };
    $('sheetClose').onclick = () => this.closeSheet();
    $('chatForm').onsubmit = (e) => e.preventDefault();
  }

  // ------------------------------------------------------------ top bar
  setPlayer(p) {
    $('pName').textContent = p.username;
    const tag = $('pTag');
    tag.textContent = p.guest ? 'Guest · test account' : 'Google · test account';
    tag.className = p.guest ? '' : 'google';
  }
  setAvatar(url) { if (url) $('avatarImg').src = url; }
  setCoins(n, ratePer10s) {
    if (n !== this.coinsShown) {
      $('coinVal').textContent = fmtCoins(n);
      if (this.coinsShown >= 0 && n > this.coinsShown) { const c = $('coins'); c.classList.remove('bump'); void c.offsetWidth; c.classList.add('bump'); }
      this.coinsShown = n;
    }
    const r = '+' + fmtCoins(ratePer10s);
    if ($('coinRate').textContent !== r) $('coinRate').textContent = r;
  }
  setPending(total) {
    const t = total > 0 ? `+${fmtCoins(total)}` : 'Nothing yet';
    if ($('collectSub').textContent !== t) $('collectSub').textContent = t;
    $('btnCollect').classList.toggle('ready', total > 0);
  }

  // ------------------------------------------------------------ roll controls (bottom bar)
  setRollCooldown(p, leftMs) {
    const C = 2 * Math.PI * 46;
    $('rollRing').style.strokeDasharray = leftMs > 0 ? `${(C * p).toFixed(1)} ${C.toFixed(1)}` : '0 999';
    $('btnRoll').classList.toggle('cooling', leftMs > 0);
    const sub = leftMs > 0 ? (leftMs / 1000).toFixed(1) + 's' : 'FREE';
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
    b.innerHTML = `<img src="${this.fruitThumb(res.fruit, res.mutation)}" alt=""><span class="t"><small>${R.label.toUpperCase()} SEED!</small><b>${esc(info.name)} · ${cap(res.mutation)}</b></span>`;
    void b.offsetWidth; b.classList.add('on');
    clearTimeout(this._bt); this._bt = setTimeout(() => b.classList.remove('on'), 3600);
  }
  flyCoins(from, amount) {
    const fx = $('fx'), dest = $('coins').querySelector('.ic').getBoundingClientRect();
    const tx = dest.left + dest.width / 2, ty = dest.top + dest.height / 2;
    const n = Math.min(8, 2 + Math.floor(Math.log10(amount + 1) * 2));
    sfx.coin();
    for (let i = 0; i < n; i++) {
      const el = document.createElement('div'); el.className = 'coinfly'; el.innerHTML = icon('coin');
      fx.appendChild(el);
      const sx = from.x + (Math.random() - 0.5) * 40, sy = from.y + (Math.random() - 0.5) * 20;
      const mx = sx + (Math.random() - 0.5) * 90, my = sy - 50 - Math.random() * 60;
      el.animate([
        { transform: `translate(${sx}px, ${sy}px) scale(.4)`, opacity: 0 },
        { transform: `translate(${mx}px, ${my}px) scale(1.1)`, opacity: 1, offset: 0.35 },
        { transform: `translate(${tx}px, ${ty}px) scale(.6)`, opacity: 0.9 },
      ], { duration: 750 + i * 70, easing: 'cubic-bezier(.4,0,.6,1)', delay: i * 40, fill: 'forwards' }).onfinish = () => el.remove();
    }
    const num = document.createElement('div'); num.className = 'popnum'; num.textContent = '+' + fmtCoins(amount);
    fx.appendChild(num);
    num.animate([
      { transform: `translate(${from.x}px, ${from.y}px) translate(-50%,-50%) scale(.6)`, opacity: 0 },
      { transform: `translate(${from.x}px, ${from.y - 30}px) translate(-50%,-50%) scale(1.15)`, opacity: 1, offset: 0.25 },
      { transform: `translate(${from.x}px, ${from.y - 70}px) translate(-50%,-50%) scale(1)`, opacity: 0 },
    ], { duration: 1100, easing: 'ease-out', fill: 'forwards' }).onfinish = () => num.remove();
  }

  // ------------------------------------------------------------ sheets
  openSheet(html, onMount, key = null) {
    $('sheetBody').innerHTML = html;
    $('sheet').classList.add('on'); $('sheet').setAttribute('aria-hidden', 'false');
    $('scrim').classList.add('on');
    if (!this.sheetOpen) this._openedAt = performance.now();
    this.sheetOpen = true; this.sheetKey = key;
    onMount?.($('sheetBody'));
  }
  closeSheet() {
    $('sheet').classList.remove('on'); $('sheet').setAttribute('aria-hidden', 'true');
    $('scrim').classList.remove('on');
    this.sheetOpen = false; this.plotCard = null; this.sheetKey = null;
  }

  openPanel(name) {
    if (name === 'seeds') return this.openSeeds();
    const g = this.game;
    const P = {
      pets: () => `
        <h2>${icon('pets')} Pets ${SOON()}</h2>
        <p class="lead">Hatch pets with coins. One equipped pet, one active ability, no stacking.</p>
        <div class="row">${icon('pets')}<span class="grow"><b>${g.state.pet ? esc(g.state.pet.name) : 'No pet equipped'}</b><br><small>${g.state.pet ? 'Equipped · placeholder model (TEST DATA)' : 'Hatch an egg to get your first pet'}</small></span></div>
        <div class="stats">${Object.values(EGGS).map((e) => `<div class="stat">${icon('egg')}<b>${e.name}</b><small>${icon('coin', 'inl')} ${fmtCoins(e.price)} coins</small></div>`).join('')}</div>
        <h4>Hatch chances (both eggs)</h4>
        <div class="list">${RARITY_ORDER.map((r) => `<div class="row">${rchip(r)}<span class="grow"><small>${PETS.filter((p) => p.rarity === r).map((p) => p.name).join(' · ')}</small></span><b>${fmtPct(PET_RARITY_ODDS[r])}</b></div>`).join('')}</div>
        <p class="note">Shiny chance ${fmtPct(SHINY.shiny)} on any hatch (cosmetic only). Pet sell prices: ${RARITY_ORDER.map((r) => `${RARITIES[r].label} ${fmtCoins(PET_SELL[r])}`).join(', ')}.</p>`,
      index: () => `
        <h2>${icon('index')} Collection Index ${SOON()}</h2>
        <div class="stats">
          <div class="stat"><small>Fruits</small><b>${CATALOG.length}</b></div>
          <div class="stat"><small>Fruit + mutation</small><b>${CATALOG.length * MUTATION_ORDER.length}</b></div>
          <div class="stat"><small>Pets</small><b>${PETS.length}</b></div>
          <div class="stat"><small>Pet variations</small><b>${PETS.length * 2}</b></div>
        </div>
        <h4>Fruit rarity</h4>
        <div class="list">${RARITY_ORDER.map((r) => `<div class="row">${rchip(r)}<span class="grow"><small>${CATALOG.filter((f) => f.rarity === r).length} fruits · grows ${fmtTime(GROWTH[r].growthSec)} · ${GROWTH[r].coinsPer10s}/10s</small></span><b>${fmtPct(FRUIT_RARITY_ODDS[r])}</b></div>`).join('')}</div>
        <h4>Mutations</h4>
        <div class="list">${MUTATION_ORDER.map((m) => `<div class="row">${mchip(m)}<span class="grow"></span><b>${fmtPct(MUTATIONS[m].odds)}</b></div>`).join('')}</div>`,
      visit: () => `
        <h2>${icon('visit')} Visit Gardens ${SOON('Phase 3')}</h2>
        <p class="lead">Visit friends and top players, see who is online and leave Garden Likes. Visitors can look around but can never collect or steal coins.</p>`,
      leaderboard: () => `
        <h2>${icon('trophy')} Leaderboard ${SOON('Phase 3')}</h2>
        <div class="list">${['Best Garden (income rate)', 'Most Rolls', 'Rarest Collection', 'Pet Collector', 'Richest Player'].map((t, i) => `<div class="row"><b>${i + 1}</b><span class="grow">${t}</span></div>`).join('')}</div>
        <p class="note">Requires a Google account. Admin-granted items are excluded from rankings. Tap a player to visit their garden.</p>`,
      shop: () => `
        <h2>${icon('shop')} Shop ${SOON('a later phase')}</h2>
        <div class="list">
          <div class="row">${icon('roll')}<span class="grow"><b>${PRODUCTS.fastRoll.name}</b><br><small>Permanent ${ROLL.fastRollCooldownMs / 1000}-second roll cooldown · one-time</small></span><b>${PRODUCTS.fastRoll.price}</b></div>
          <div class="row">${icon('sparkle')}<span class="grow"><b>${PRODUCTS.vip.name}</b><br><small>${PRODUCTS.vip.periodDays} days · cosmetic rewards · VIP level up to ${PRODUCTS.vip.maxLevel}</small></span><b>${PRODUCTS.vip.price}</b></div>
        </div>
        <p class="note">No paid coins, no paid luck and no paid exclusive rarities. Payments are verified on the server and are not part of this preview.</p>`,
    };
    this.openSheet(P[name](), null, name);
  }

  // ------------------------------------------------------------ seed inventory (TEST DATA)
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
    };
    list.sort(sorters[v.sort]);
    const total = all.reduce((n, s) => n + s.count, 0);
    const sel = v.sel && g.state.seeds.get(v.sel);
    if (!sel || sel.count <= 0) v.sel = null;
    const fchip = (kind, val, label, rc) => `<button class="chip${rc ? ' r' : ''}${v[kind] === val ? ' on' : ''}" data-f="${kind}" data-v="${val}" ${rc ? `style="--rc:${rc}"` : ''}>${label}</button>`;
    const empty = g.state.plots.find((p) => p.unlocked && !p.fruit);
    const s = v.sel && g.state.seeds.get(v.sel);
    if (s) v.qty = Math.max(1, Math.min(v.qty, s.count));
    const html = `
      <h2>${icon('seeds')} Seeds <span class="soon">TEST DATA</span></h2>
      <p class="lead">${total} seeds · ${all.length} stacks · max ${SEED_INVENTORY.maxStack} per fruit + mutation. Rolled seeds arrive here automatically.</p>
      <div class="filters">${fchip('rarity', 'all', 'All rarities')}${RARITY_ORDER.map((r) => fchip('rarity', r, RARITIES[r].label, RARITIES[r].ui)).join('')}</div>
      <div class="filters">${fchip('mutation', 'all', 'All mutations')}${MUTATION_ORDER.map((m) => fchip('mutation', m, cap(m), mutColor(m))).join('')}</div>
      <div class="seg" id="sortSeg">${[['rarity', 'Rarity'], ['name', 'Name'], ['amount', 'Amount'], ['newest', 'Newest']].map(([k, l]) => `<button data-v="${k}" class="${v.sort === k ? 'on' : ''}">Sort: ${l}</button>`).join('')}</div>
      ${list.length ? `<div class="seeds">${list.map((x) => `
        <button class="seed${v.sel === x.key ? ' sel' : ''}" data-k="${x.key}" style="--rc:${RARITIES[x.rarity].ui};--mc:${mutColor(x.mutation)}">
          ${x.locked ? `<span class="lk">${icon('lock')}</span>` : ''}<span class="qty">×${x.count}</span>
          ${fruitImg(x.fruit, x.mutation)}<b>${esc(x.name)}</b><small>${cap(x.mutation)}</small>
        </button>`).join('')}</div>` : `<div class="empty-note">No seeds match these filters. Roll for more!</div>`}
      ${s ? `<div class="seedbar">
          <div class="grow" style="flex:1;min-width:140px"><b>${esc(s.name)}</b> ${rchip(s.rarity)} ${mchip(s.mutation)}<br><small style="color:var(--muted)">Sell: ${sellText(s.rarity)} · mutation does not change the price</small></div>
          <div class="qtysel"><button id="qMinus">−</button><b id="qVal">${v.qty}</b><button id="qPlus">+</button></div>
          <div class="btnrow" style="width:100%;margin-top:4px">
            <button class="pbtn" id="sPlant" ${empty ? '' : 'disabled'}>${icon('plus')} ${empty ? `Plant in plot ${empty.plot}` : 'No empty plot'}</button>
            <button class="pbtn alt" id="sLock">${icon('lock')} ${s.locked ? 'Unlock' : 'Lock'}</button>
            <button class="pbtn gold" disabled>${icon('coin')} Sell ×${v.qty} (Phase 2)</button>
          </div></div>` : ''}`;
    this.openSheet(html, (el) => {
      el.querySelectorAll('[data-f]').forEach((b) => { b.onclick = () => { v[b.dataset.f] = b.dataset.v; this.openSeeds(); }; });
      el.querySelectorAll('#sortSeg button').forEach((b) => { b.onclick = () => { v.sort = b.dataset.v; this.openSeeds(); }; });
      el.querySelectorAll('.seed').forEach((b) => { b.onclick = () => { sfx.click(); v.sel = v.sel === b.dataset.k ? null : b.dataset.k; v.qty = 1; this.openSeeds(); }; });
      if (s) {
        el.querySelector('#qMinus').onclick = () => { v.qty = Math.max(1, v.qty - 1); el.querySelector('#qVal').textContent = v.qty; this._qtyLabel(el); };
        el.querySelector('#qPlus').onclick = () => { v.qty = Math.min(s.count, v.qty + 1); el.querySelector('#qVal').textContent = v.qty; this._qtyLabel(el); };
        el.querySelector('#sLock').onclick = () => { s.locked = !s.locked; this.openSeeds(); };
        el.querySelector('#sPlant').onclick = () => { if (empty) { g.plantSeed(empty.plot, s.key); this.closeSheet(); } };
      }
    }, 'seeds');
  }
  _qtyLabel(el) { const b = el.querySelector('.pbtn.gold'); if (b) b.innerHTML = `${icon('coin')} Sell ×${this.seedView.qty} (Phase 2)`; }
  refreshSeeds() { if (this.sheetKey === 'seeds') { const y = $('sheet').scrollTop; this.openSeeds(); $('sheet').scrollTop = y; } }

  // ------------------------------------------------------------ settings
  openSettings() {
    const g = this.game;
    const seg = (id, opts, cur) => `<div class="seg" id="${id}">${opts.map(([v, l]) => `<button data-v="${v}" class="${v === cur ? 'on' : ''}">${l}</button>`).join('')}</div>`;
    this.openSheet(`
      <h2>${icon('settings')} Settings</h2>
      <h4>Graphics</h4>
      ${seg('qSeg', [['auto', 'Auto'], ['high', 'High'], ['low', 'Battery saver']], g.quality)}
      <div class="seg"><button id="fpsBtn" class="${g.showFps ? 'on' : ''}">Show FPS</button><button id="camReset">Reset camera</button></div>
      <h4>Seed Roll</h4>
      <button class="pbtn alt" id="rollSet">${icon('roll')} Roll settings</button>
      <h4>Test tools <span class="soon">TEST DATA</span></h4>
      ${seg('scSeg', Object.entries(g.scenarios).map(([k, v]) => [k, v.label]), g.scenarioKey)}
      ${tog('fastTog', 'Fast Roll owned (test)', `Preview the ${ROLL.fastRollCooldownMs / 1000}-second cooldown. No purchase is made.`, !!g.state.testFastRoll)}
      <p class="note">Camera: drag to rotate, pinch or scroll to zoom, double-tap to reset. Tap a plot to inspect it, tap your farmer for an emote.</p>`, (el) => {
      el.querySelectorAll('#qSeg button').forEach((b) => { b.onclick = () => { g.setQuality(b.dataset.v); this.openSettings(); }; });
      el.querySelectorAll('#scSeg button').forEach((b) => { b.onclick = () => { g.loadScenario(b.dataset.v); this.closeSheet(); }; });
      el.querySelector('#fpsBtn').onclick = () => { g.toggleFps(); this.openSettings(); };
      el.querySelector('#camReset').onclick = () => { g.cam.reset(); this.closeSheet(); };
      el.querySelector('#rollSet').onclick = () => this.openRollSettings();
      el.querySelector('#fastTog').onclick = () => { g.state.testFastRoll = !g.state.testFastRoll; this.openSettings(); };
    }, 'settings');
  }

  openRollSettings() {
    const r = this.roll;
    this.openSheet(`
      <h2>${icon('roll')} Roll settings</h2>
      <div class="list">${ROLL_SETTINGS.map(([k, l, d]) => tog('rs-' + k, l, d, !!r.settings[k])).join('')}</div>
      <p class="note">Rolling is always free · cooldown ${ROLL.cooldownMs / 1000}s (Fast Roll ${ROLL.fastRollCooldownMs / 1000}s). Auto Roll keeps going while the panel is minimized or closed, and stops if your seed storage is full. Tap the reveal to skip any animation.</p>
      <h4>Preview reveal animations <span class="soon">TEST</span></h4>
      <p class="lead">Plays a rarity's real reveal in the Roll Panel. Odds are unchanged and no seed is added.</p>
      <div class="pv">${RARITY_ORDER.map((k) => `<button data-r="${k}" style="--rc:${RARITIES[k].ui}">${RARITIES[k].label}</button>`).join('')}</div>`, (el) => {
      ROLL_SETTINGS.forEach(([k]) => {
        const b = el.querySelector('#rs-' + k);
        b.onclick = () => { r.setSetting(k, !r.settings[k]); b.setAttribute('aria-checked', !!r.settings[k]); sfx.click(); };
      });
      el.querySelectorAll('.pv button').forEach((b) => { b.onclick = () => { this.closeSheet(); r.preview(b.dataset.r); }; });
    }, 'roll');
  }

  openProfile() {
    const g = this.game, p = g.state.player, c = g.state.character;
    this.openSheet(`
      <h2><span class="avatar" style="width:46px;height:46px"><img src="${$('avatarImg').src}" alt=""></span> ${esc(p.username)}</h2>
      <div class="chips"><span class="chip">${p.guest ? 'Guest account' : 'Google account'}</span><span class="chip">TEST DATA</span></div>
      <div class="stats">
        <div class="stat"><small>Coins</small><b>${icon('coin')}${fmtCoins(g.state.coins)}</b></div>
        <div class="stat"><small>Plots</small><b>${g.state.plots.filter((x) => x.unlocked).length} / ${GARDEN.maxPlots}</b></div>
        <div class="stat"><small>Rolls (this session)</small><b>${g.state.rolls}</b></div>
      </div>
      <h4>Character colours</h4>
      <div class="list">${Object.entries(c.colors).map(([k, v]) => `<div class="row"><span class="grow">${cap(k)}</span><span class="sw" style="background:${v}"></span></div>`).join('')}</div>
      <div class="btnrow">
        <button class="pbtn alt" disabled>Link Google account</button>
        <button class="pbtn" id="emoteBtn">${icon('sparkle')} Emote</button>
      </div>
      <p class="note">Login, guest-to-Google linking, username and character customisation are built in Phase 2.</p>`, (el) => {
      el.querySelector('#emoteBtn').onclick = () => { g.emote(); this.closeSheet(); };
    }, 'profile');
  }

  // ------------------------------------------------------------ plot card
  openPlot(n) {
    this.plotCard = n;
    this._plotHtml = null;
    this.openSheet('<div id="plotCard"></div>', null, 'plot');
    this.plotCard = n;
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
      html = `<h2>${icon('lock')} Plot ${n}</h2>
        <p class="lead">${next ? 'Next plot to unlock.' : `Unlock plot ${n - 1} first.`} Unlocking is validated on the server.</p>
        <div class="stats"><div class="stat"><small>Unlock price</small><b>${icon('coin')} ${fmtCoins(price)}</b></div><div class="stat"><small>Your coins</small><b>${fmtCoins(g.state.coins)}</b></div></div>
        <div class="btnrow"><button class="pbtn gold" disabled>${icon('lock')} Unlock (Phase 2)</button></div>`;
    } else if (st.state === 'empty') {
      const seeds = [...g.state.seeds.values()].filter((s) => s.count > 0)
        .sort((a, b) => RARITIES[b.rarity].order - RARITIES[a.rarity].order || MUTATION_ORDER.indexOf(b.mutation) - MUTATION_ORDER.indexOf(a.mutation));
      html = `<h2>${icon('plus')} Plot ${n} · Plant a seed</h2>
        <p class="lead">Choose a seed from your inventory (TEST DATA). Growth starts right away; income starts when the fruit is mature.</p>
        ${seeds.length ? `<div class="seeds">${seeds.map((x) => `
          <button class="seed" data-k="${x.key}" style="--rc:${RARITIES[x.rarity].ui};--mc:${mutColor(x.mutation)}">
            <span class="qty">×${x.count}</span>${fruitImg(x.fruit, x.mutation)}<b>${esc(x.name)}</b><small>${cap(x.mutation)} · ${fmtTime(GROWTH[x.rarity].growthSec)}</small>
          </button>`).join('')}</div>` : `<div class="empty-note">No seeds yet. Tap ROLL to get free seeds.</div>`}`;
    } else {
      const info = getFruitInfo(d.fruit);
      const mut = d.mutation || 'normal';
      const head = `<h2>${fruitImg(d.fruit, mut, 'ico')} ${esc(info.name)}</h2><div class="chips">${rchip(info.rarity)}${mchip(mut)}<span class="chip">Plot ${n}</span></div><p class="lead">${esc(info.lore)}</p>`;
      if (st.state === 'growing') {
        html = `${head}<div class="stats">
          <div class="stat"><small>Growing</small><b>${Math.floor(st.progress * 100)}%</b></div>
          <div class="stat"><small>Ready in</small><b>${fmtTime(st.remainingSec)}</b></div>
          <div class="stat"><small>Income when mature</small><b>${fmtCoins(st.rate)} / 10s</b></div></div>
          <p class="note">Income starts only after the fruit is mature.</p>`;
      } else {
        html = `${head}<div class="stats">
          <div class="stat"><small>Income</small><b>${fmtCoins(st.rate)} / 10s</b></div>
          <div class="stat"><small>Ready to collect</small><b>${icon('coin')}${fmtCoins(st.pending)}</b></div>
          <div class="stat"><small>Base × mutation</small><b>${GROWTH[info.rarity].coinsPer10s} × ${MUTATIONS[mut].income}</b></div></div>
          <div class="btnrow">
            <button class="pbtn gold" id="collectOne" ${st.pending > 0 ? '' : 'disabled'}>${icon('coin')} Collect</button>
            <button class="pbtn alt" disabled>Move</button><button class="pbtn alt" disabled>Remove</button>
          </div>
          <p class="note">Collecting never removes the fruit. Pending income is capped at 8 hours. Move/Remove arrive in Phase 2.</p>`;
      }
    }
    if (!force && html === this._plotHtml) return;
    this._plotHtml = html;
    el.innerHTML = html;
    el.querySelector('#collectOne')?.addEventListener('click', () => g.collectPlot(n));
    el.querySelectorAll('.seed').forEach((b) => { b.onclick = () => { g.plantSeed(n, b.dataset.k); this.closeSheet(); }; });
  }
}

function esc(s) { return String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]); }
