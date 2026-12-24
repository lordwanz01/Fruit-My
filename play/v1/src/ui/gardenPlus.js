// FRUIT MY · garden extras on the garden screen (owner request 2026-12-23):
// Plant all, better-seed swap, watering, visiting animals, decorations, red dots.
// Every change is a server action (g.act); this file only draws and asks.
import { DECOR, DECOR_SHOP_OPEN, DECOR_SLOTS, EGGS, petRate } from '../config/gameConfig.js';
import { RARITIES } from '../../../fruitmy/src/core/rarity.js';
import { decorSrc, visitorSrc } from './gardenArt.js';
import { icon } from './icons.js';
import { fmtCoins, fmtRate } from './format.js';
import { sfx } from '../audio/sfx.js';
import { haptics } from '../haptics.js';
import { readPrefs, writePrefs } from '../preferences.js';

const $ = id => document.getElementById(id);
const esc = s => String(s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
const PLOTS = [[130, 429], [290, 429], [61, 358], [358, 358], [56, 264], [364, 264], [105, 191], [314, 191], [210, 165]];
const SPOTS = [[210, 392], [128, 312], [292, 312], [210, 228]];  // where a visitor lands (free floor)
const WIDE = new Set(['buaian', 'pancut', 'gerbang']);
const VISITOR_NAMES = ['Rama-rama', 'Burung Raja Udang', 'Pepatung'];
const mytDay = () => new Date().toLocaleDateString('en-CA', { timeZone: 'Asia/Kuala_Lumpur' });
const tutorialOn = () => !!document.querySelector('#hud .tutorial');

const garden = g => g.state.garden || { waterUsed: 0, waterMax: 0, visitorLeft: 0, decor: [] };
const now = g => Date.now() + (g.clock || 0);
const rateOf = (g, x) => petRate(x.rarity, x.mutation, g.state.pet?.ability);  // per 10 s
const plantable = g => [...g.state.seeds.values()].filter(x => x.count > 0 && !x.locked);
const bestSeed = g => plantable(g).sort((a, b) => rateOf(g, b) - rateOf(g, a) || RARITIES[b.rarity].order - RARITIES[a.rarity].order)[0];
const emptyPlots = g => g.state.plots.filter(p => p.unlocked && !p.fruit);

/** The better seed for a planted plot, if there is one. */
export function upgradeFor(g, p) {
  if (!p?.fruit) return null;
  const best = bestSeed(g), cur = g.statusOf(p).rate;
  return best && rateOf(g, best) > cur * 1.0001 && best.key !== p.fruit + '|' + p.mutation ? best : null;
}

export function startGardenPlus(g) {
  const terrace = document.querySelector('.terrace');
  if (!terrace || g._gardenPlus) return;
  g._gardenPlus = true;
  const hud = g.hud;

  // ------------------------------------------------------------ decorations
  const decorLayer = document.createElement('div'); decorLayer.className = 'gDecorLayer'; terrace.prepend(decorLayer);
  let decorKey = '';
  function drawDecor() {
    const list = DECOR_SHOP_OPEN ? garden(g).decor.filter(x => x.slot) : [];
    const key = list.map(x => x.id + x.slot).join();
    if (key === decorKey) return; decorKey = key;
    decorLayer.innerHTML = list.map(x => {
      const s = DECOR_SLOTS[x.slot - 1];
      return `<img class="gDecor${WIDE.has(x.id) ? ' wide' : ''}" data-id="${x.id}" data-slot="${x.slot}" alt="" src="${decorSrc(x.id)}" style="left:${s.x / 4.2}%;top:${s.y / 6.3}%">`;
    }).join('');
  }

  // ------------------------------------------------------------ plot badges (better seed, water)
  const badges = PLOTS.map(([x, y], i) => {
    const b = document.createElement('div'); b.className = 'gBadge'; b.style.left = x / 4.2 + '%'; b.style.top = y / 6.3 + '%';
    b.innerHTML = `<button class="gWater" aria-label="Siram" hidden>${dropIcon}</button><span class="gUp" hidden>${upIcon}</span>`;
    b.querySelector('.gWater').onclick = e => { e.stopPropagation(); water(i + 1); };
    terrace.append(b); return b;
  });
  async function water(n) {
    const p = g.state.plots[n - 1];
    if (!p?.fruit || p.watered) return;
    const badge = badges[n - 1].querySelector('.gWater'); badge.hidden = true;
    splash(n);
    const r = await g.act('water', { plot: n });
    if (!r) return;
    sfx.ui?.('saved'); haptics.buzz(20);
    hud.toast(`Disiram: matang ${Math.round(r.cutMs / 1000) >= 60 ? Math.round(r.cutMs / 60000) + ' minit' : Math.round(r.cutMs / 1000) + ' saat'} lebih awal`);
  }
  function splash(n) {
    const [x, y] = PLOTS[n - 1], s = document.createElement('div');
    s.className = 'gSplash'; s.style.left = x / 4.2 + '%'; s.style.top = y / 6.3 + '%';
    s.innerHTML = '<i></i><i></i><i></i><i></i><i></i>';
    terrace.append(s); setTimeout(() => s.remove(), 900);
  }

  // ------------------------------------------------------------ Plant all
  const pill = document.createElement('button'); pill.className = 'gPlantAll'; pill.hidden = true;
  document.querySelector('#hud .bottom')?.prepend(pill);
  pill.onclick = () => plantAll();
  async function plantAll() {
    pill.disabled = true;
    const r = await g.act('plantAll');
    pill.disabled = false;
    if (!r) return;
    g.character?.emote?.('cheer'); sfx.plant?.(); haptics.buzz([20, 40, 20]);
    hud.toast(`${r.planted} benih ditanam (pendapatan tertinggi dahulu)`);
    if (hud.sheetKey === 'plot') hud.closeSheet();
  }
  hud.plantAll = plantAll;

  // ------------------------------------------------------------ visitor
  const vis = document.createElement('button'); vis.className = 'gVisitor'; vis.hidden = true; vis.setAttribute('aria-label', 'Pelawat');
  terrace.append(vis);
  let visKey = '', busy = false;
  function drawVisitor() {
    const gd = garden(g), due = gd.visitorLeft > 0 && gd.visitorAt && now(g) >= gd.visitorAt
      && !tutorialOn() && !document.body.classList.contains('jettyOpen');
    if (!due || busy) { if (!busy) vis.hidden = true; return; }
    const key = gd.visitorAt + ':' + gd.visitorKind;
    if (key !== visKey) {
      visKey = key;
      const [x, y] = SPOTS[Math.abs(gd.visitorAt / 1000 | 0) % SPOTS.length];
      vis.style.left = x / 4.2 + '%'; vis.style.top = y / 6.3 + '%';
      vis.dataset.kind = gd.visitorKind;
      vis.innerHTML = `<img alt="" src="${visitorSrc(gd.visitorKind)}"><span class="gTapMe">Tekan!</span>`;
      vis.classList.remove('leave'); vis.classList.add('arrive');
    }
    vis.hidden = false;
  }
  vis.onclick = async () => {
    if (busy) return; busy = true;
    const kind = Number(vis.dataset.kind) || 0, r = await g.act('visitor');
    vis.classList.remove('arrive'); vis.classList.add('leave');
    setTimeout(() => { vis.hidden = true; vis.classList.remove('leave'); busy = false; }, 700);
    if (!r?.visitor) return;
    haptics.buzz([15, 30, 15]);
    if (r.visitor.coins) {
      const b = vis.getBoundingClientRect();
      hud.flyCoins?.({ x: b.left + b.width / 2, y: b.top + b.height / 2 }, r.visitor.coins, {});
      sfx.collect?.();
      hud.toast(`${VISITOR_NAMES[kind]} membawa +${fmtCoins(r.visitor.coins)} coin`);
    } else if (r.visitor.seed) {
      sfx.ui?.('saved');
      hud.toast(`${VISITOR_NAMES[kind]} membawa 1 benih ${esc(g.state.seeds.get(r.visitor.seed + '|normal')?.name || r.visitor.seed)}`);
    }
  };

  // ------------------------------------------------------------ red dots on the dock
  const medal = p => document.querySelector(`.side .medal[data-panel="${p}"]`);
  const dot = (el, on) => { if (!el) return; let d = el.querySelector('.mDot'); if (on && !d) { d = document.createElement('i'); d.className = 'mDot'; el.append(d); } else if (!on && d) d.remove(); };
  if (!readPrefs('seeds_seen').at) writePrefs('seeds_seen', { at: Date.now() });
  medal('seeds')?.addEventListener('click', () => writePrefs('seeds_seen', { at: Date.now() + (g.clock || 0) }), true);
  medal('pets')?.addEventListener('click', () => writePrefs('egg_seen', { coins: g.state.coins }), true);
  medal('shop')?.addEventListener('click', () => writePrefs('decor_seen', { on: true }), true);
  function drawDots() {
    const seen = readPrefs('seeds_seen').at || 0;
    dot(medal('seeds'), [...g.state.seeds.values()].some(x => x.count > 0 && (x.at || 0) > seen && RARITIES[x.rarity].order >= 2));
    const price = Math.min(...Object.values(EGGS).map(e => e.price)), egg = readPrefs('egg_seen');
    dot(medal('pets'), !!g.state.freeEgg || (g.state.coins >= price && !(egg.coins >= price)));
    const ev = garden(g).event, evNew = ev && !readPrefs('event_seen')[ev.id] && !garden(g).decor.some(x => DECOR.find(d => d.id === x.id)?.event === ev.id);
    dot(medal('shop'), DECOR_SHOP_OPEN && g.online !== false && ((!readPrefs('decor_seen').on && g.state.coins >= DECOR[0].price) || !!evNew));
  }

  // ------------------------------------------------------------ seasonal event (cosmetic)
  const evLayer = document.createElement('div'); evLayer.className = 'gEvent'; evLayer.setAttribute('aria-hidden', 'true');
  terrace.append(evLayer);
  let evKey = '';
  function drawEvent() {
    const ev = garden(g).event, id = ev?.id || '';
    if (id === evKey) return; evKey = id;
    evLayer.className = 'gEvent' + (id ? ' ev-' + id : '');
    evLayer.innerHTML = id ? Array.from({ length: 9 }, (_, i) => `<i style="--i:${i};--y:${(i * 7) % 18}"></i>`).join('') : '';
    if (id && !tutorialOn() && readPrefs('event_toast').id !== id + mytDay()) {
      writePrefs('event_toast', { id: id + mytDay() });
      setTimeout(() => hud.toast(DECOR_SHOP_OPEN ? `${ev.name}! Hiasan edisi terhad kini di Kedai.` : `Selamat menyambut ${ev.name}!`, 3600), 4000);
    }
  }

  // ------------------------------------------------------------ one loop for all of it
  let last;
  function tick() {
    if (document.hidden || !g.state) return;
    drawVisitor();
    tick.n = (tick.n || 0) + 1;
    if (last === g.state && tick.n % 4) return;  // redraw at least every 2 s (growth, timers)
    last = g.state;
    drawDecor(); drawDots(); drawEvent();
    const tut = tutorialOn(), gd = garden(g), canWater = gd.waterUsed < gd.waterMax;
    g.state.plots.forEach((p, i) => {
      const st = p.fruit ? g.statusOf(p) : null, b = badges[i];
      b.querySelector('.gWater').hidden = tut || !(st?.state === 'growing' && !p.watered && canWater);
      b.querySelector('.gUp').hidden = tut || !upgradeFor(g, p);
    });
    const empty = emptyPlots(g).length, seeds = plantable(g).length;
    const show = !tut && empty >= 2 && seeds > 0;
    pill.hidden = !show;
    if (show) { const n = Math.min(empty, plantable(g).reduce((t, x) => t + x.count, 0)); const txt = `${seedIcon} Tanam semua (${n})`; if (pill.dataset.t !== txt) { pill.dataset.t = txt; pill.innerHTML = txt; } }
  }
  tick(); setInterval(tick, 500);
}

// ------------------------------------------------------------ plot card extras
/** Extra controls in the plot card: Plant all, water, swap to a better seed. */
export function plotExtra(hud, n, d, st) {
  const g = hud.game, gd = garden(g);
  if (!d.unlocked) return '';
  if (st.state === 'empty') {
    const e = emptyPlots(g).length;
    return e >= 2 && plantable(g).length ? `<div class="btnrow"><button class="pbtn gold" id="gpAll">${seedIcon} Tanam semua petak kosong (${e})</button></div>` : '';
  }
  let html = '';
  if (st.state === 'growing') {
    const left = gd.waterMax - gd.waterUsed;
    html += `<div class="gpRow">${dropIcon}<span class="grow"><b>Siram pokok</b><small>Matang ${gd.waterCut || 10}% lebih awal · sekali setiap tanaman · ${Math.max(0, left)}/${gd.waterMax} lagi hari ini</small></span>
      <button class="pbtn" id="gpWater" ${d.watered || left <= 0 ? 'disabled' : ''}>${d.watered ? 'Sudah disiram' : left <= 0 ? 'Habis' : 'Siram'}</button></div>`;
  }
  const up = upgradeFor(g, d);
  if (up) {
    const gain = rateOf(g, up) / 2 - st.rate / 2;
    html += `<div class="gpRow up">${upIcon}<span class="grow"><b>Benih lebih baik: ${esc(up.name)} ${up.mutation !== 'normal' ? esc(up.mutation[0].toUpperCase() + up.mutation.slice(1)) : ''}</b>
      <small>+${fmtRate(rateOf(g, up) / 2)} coin/5s (lebih ${fmtRate(gain)}/5s). Benih sekarang kembali ke inventori${st.state === 'growing' ? ' dan tumbesaran bermula semula' : ''}.</small></span>
      <button class="pbtn gold" id="gpSwap" data-k="${up.key}">Tukar</button></div>`;
  }
  return html;
}
export function bindPlotExtra(hud, el, n, d) {
  const g = hud.game;
  el.querySelector('#gpAll')?.addEventListener('click', () => hud.plantAll?.());
  el.querySelector('#gpWater')?.addEventListener('click', async e => {
    e.target.disabled = true;
    const r = await g.act('water', { plot: n });
    if (r) { sfx.ui?.('saved'); hud.toast(`Disiram: matang ${Math.round(r.cutMs / 60000) >= 1 ? Math.round(r.cutMs / 60000) + ' minit' : Math.round(r.cutMs / 1000) + ' saat'} lebih awal`); }
    hud.refreshPlot(true);  // also gives the button back when it was refused
  });
  el.querySelector('#gpSwap')?.addEventListener('click', async e => {
    e.target.disabled = true;
    const r = await g.act('swap', { plot: n, key: d.fruit + '|' + d.mutation, newKey: e.target.dataset.k, plantedAt: d.plantedAt });
    if (!r) return hud.refreshPlot(true);
    g.character?.emote?.('cheer'); sfx.plant?.(); haptics.buzz([20, 40]);
    if (r.gain) hud.flyCoins?.(g.plots.screenPos(n), r.gain, {});
    hud.toast(`Petak ${n} ditukar ke benih lebih baik`);
    hud.refreshPlot(true);
  });
}

// ------------------------------------------------------------ Shop: garden decorations
export function openShop(hud) {
  const g = hud.game, gd = garden(g);
  const own = new Map(gd.decor.map(x => [x.id, x]));
  const used = new Map(gd.decor.filter(x => x.slot).map(x => [x.slot, x.id]));
  const card = d => {
    const o = own.get(d.id), afford = g.state.coins >= d.price;
    return `<div class="gpDecor${o ? ' own' : ''}"><img alt="" src="${decorSrc(d.id)}"><b>${esc(d.name)}</b>
      ${o ? `<select data-place="${d.id}" aria-label="Tempat ${esc(d.name)}"><option value="0"${o.slot ? '' : ' selected'}>Disimpan</option>${DECOR_SLOTS.map((s, i) => `<option value="${i + 1}"${o.slot === i + 1 ? ' selected' : ''}>${esc(s.name)}${used.get(i + 1) && used.get(i + 1) !== d.id ? ' (ganti)' : ''}</option>`).join('')}</select>`
        : `<button class="pbtn ${afford ? 'gold' : 'alt'}" data-buy="${d.id}" ${afford ? '' : 'disabled'}>${icon('coin')} ${fmtCoins(d.price)}</button>`}</div>`;
  };
  const ev = gd.event;
  if (ev) writePrefs('event_seen', { ...readPrefs('event_seen'), [ev.id]: 1 });
  const evItems = DECOR.filter(d => d.event && (d.event === ev?.id || own.has(d.id)));
  const daysLeft = ev ? Math.max(1, Math.ceil((ev.endsAt - now(g)) / 864e5)) : 0;
  hud.openSheet(`<h2>${icon('shop')} Kedai</h2>
    ${evItems.length ? `<h4 class="gpEvH">${ev ? `Edisi Terhad: ${esc(ev.name)}` : 'Hiasan Acara Anda'}</h4>
    ${ev ? `<p class="lead">Dijual hanya semasa acara, tamat dalam ${daysLeft} hari. Hiasan yang dibeli kekal selama-lamanya.</p>` : ''}
    <div class="gpDecorGrid">${evItems.map(card).join('')}</div>` : ''}
    <h4>Hiasan Kebun</h4>
    <p class="lead">Hiasan kosmetik untuk kebun anda. Rakan yang melawat boleh melihatnya. Tiada bonus coin atau tuah. ${gd.decor.filter(x => x.slot).length}/6 tempat digunakan.</p>
    <div class="gpDecorGrid">${DECOR.filter(d => !d.event).map(card).join('')}</div>
    <h4>Pembelian (akan datang)</h4>
    <div class="list"><div class="row">${icon('roll')}<span class="grow"><b>Fast Roll</b><br><small>Roll setiap 2 saat · sekali beli</small></span><b>RM4.90</b></div>
    <div class="row">${icon('sparkle')}<span class="grow"><b>VIP</b><br><small>Bulanan · ganjaran kosmetik · tahap VIP sehingga 12</small></span><b>RM8.90</b></div></div>
    <p class="note">Tiada coin berbayar, tiada tuah berbayar. Pembayaran belum dibuka.</p>`, el => {
    el.querySelectorAll('[data-buy]').forEach(b => b.onclick = async () => {
      const d = DECOR.find(x => x.id === b.dataset.buy);
      if (b.dataset.armed !== '1') { b.dataset.armed = '1'; b.innerHTML = 'Beli? Tekan lagi'; setTimeout(() => { if (b.isConnected) { b.dataset.armed = ''; b.innerHTML = `${icon('coin')} ${fmtCoins(d.price)}`; } }, 3000); return; }
      b.disabled = true;
      const r = await g.act('decorBuy', { id: d.id });
      if (!r) { b.disabled = false; return; }
      sfx.ui?.('saved'); haptics.buzz([20, 40, 60]);
      hud.toast(r.slot ? `${d.name} diletakkan di ${DECOR_SLOTS[r.slot - 1].name}` : `${d.name} dibeli. Pilih tempatnya.`);
      openShop(hud);
    });
    el.querySelectorAll('[data-place]').forEach(s => s.onchange = async () => {
      const r = await g.act('decorPlace', { id: s.dataset.place, slot: Number(s.value) });
      if (r) { sfx.ui?.('tap'); openShop(hud); }
    });
  }, 'shop');
}

/** Decorations in a visited garden (read-only). */
export function decorStrip(list) {
  const placed = DECOR_SHOP_OPEN ? (list || []).filter(x => x.slot) : [];
  if (!placed.length) return '';
  return `<b class="raw">Hiasan</b><div class="gpVisitDecor">${placed.map(x => `<span><img alt="" src="${decorSrc(x.id)}"><small>${esc(DECOR.find(d => d.id === x.id)?.name || x.id)}</small></span>`).join('')}</div>`;
}

const dropIcon = '<svg class="gpIco" viewBox="0 0 24 24"><path d="M12 2.5C9 7 5.5 10.6 5.5 14.6a6.5 6.5 0 0 0 13 0C18.5 10.6 15 7 12 2.5z" fill="#4fc8ff" stroke="#0b5f8a" stroke-width="1.6"/><path d="M9.2 15.2a3 3 0 0 0 2.6 2.8" fill="none" stroke="#e6fbff" stroke-width="1.6" stroke-linecap="round"/></svg>';
const upIcon = '<svg class="gpIco" viewBox="0 0 24 24"><circle cx="12" cy="12" r="10" fill="#2bd16b" stroke="#0c6b32" stroke-width="1.6"/><path d="M12 17V7M7.5 11.5 12 7l4.5 4.5" fill="none" stroke="#fff" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round"/></svg>';
const seedIcon = '<svg class="gpIco" viewBox="0 0 24 24"><path d="M12 21v-8" stroke="#2f7a2a" stroke-width="2.4" stroke-linecap="round"/><path d="M12 13C12 8 8 6 4 6c0 4 3 7 8 7zM12 11c0-4 3-6 8-6 0 4-3 6-8 6z" fill="#5fd35a" stroke="#1f5a1c" stroke-width="1.4"/></svg>';
