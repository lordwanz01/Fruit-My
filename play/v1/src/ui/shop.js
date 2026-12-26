// FRUIT MY · Kedai: permanent upgrades and daily items (owner approved 2026-12-25).
// Game coins only. The server (private.shop_act) sets the items, prices and limits, takes the
// coins and gives the goods; this file only shows them. Closed (no garden.shop) = nothing here.
import { icon, fruitImg } from './icons.js';
import { fruitInfo } from '../fruitInfo.js';
import { fmtCoins } from './format.js';
import { sfx } from '../audio/sfx.js';
import { haptics } from '../haptics.js';
import { mutColor } from '../roll/RollPanel.js';
import { RARITIES } from '../../../fruitmy/src/core/rarity.js';
import { lang } from '../i18n.js';

const L = (ms, en) => (lang === 'en' ? en : ms);
const DAY = 864e5, KL = 8 * 36e5;
const shopOf = g => g.state?.garden?.shop || null;
const now = g => Date.now() + (g.clock || 0);
const klDay = g => new Date(now(g) + KL).toISOString().slice(0, 10);
const art = name => `<img alt="" draggable="false" src="${new URL('../../assets/kedai/' + name + '.webp', import.meta.url).href}">`;

const ZONE = [0, 8, 15, 27]; // from halfWidth() in jeti/catalog.js: 13 -> 14 / 15 / 16.5 for a Legendary
const UPS = {
  gudang: { n: ['Gudang', 'Barn'], d: h => L(`Kebun simpan coin sehingga ${h} jam semasa anda tiada`, `The garden keeps coins for up to ${h} hours while you are away`), base: 8, u: ['jam', 'hours'] },
  beliung: { n: ['Beliung', 'Pickaxe'], d: x => L(`${x} batu setiap hari di Gua Kristal`, `${x} rocks a day in the Crystal Cave`), base: 30, u: ['batu', 'rocks'] },
  joran: { n: ['Joran', 'Fishing Rod'], d: x => x ? L(`Zon ikan ${ZONE[x]}% lebih luas untuk Legendary ke atas${x > 1 ? ', tali lebih tahan' : ''}`, `Fish zone ${ZONE[x]}% wider for Legendary and rarer${x > 1 ? ', stronger line' : ''}`) : L('Ikan jarang lebih senang dikawal di Jeti Rimba', 'Rare fish are easier to control at the Jungle Jetty'), base: 0, next: x => L(`zon ikan +${ZONE[x]}%${x === 2 ? ', tali lebih tahan' : ''}`, `fish zone +${ZONE[x]}%${x === 2 ? ', stronger line' : ''}`) },
  kaunter: { n: ['Kaunter Gerai', 'Stall Counter'], d: x => L(`${x} pelanggan setiap hari di Gerai`, `${x} customers a day at the Stall`), base: 6, u: ['pelanggan', 'customers'] },
};

function itemView(g, it, s) {
  if (it.kind === 'seed') {
    const f = fruitInfo(it.fruit), have = g.state.seeds.get(it.fruit + '|normal')?.count || 0;
    return { img: fruitImg(it.fruit, 'normal'), rarity: f.rarity, name: `${L('Benih', 'Seed')} ${f.name}${it.n > 1 ? ' x' + it.n : ''}`, d: L(`Untuk resipi Gerai atau ditanam. Anda ada ${have}.`, `For Stall recipes or planting. You have ${have}.`) };
  }
  if (it.kind === 'feed') return { img: art(it.n > 1 ? 'baja-4' : 'baja-1'), name: `${L('Baja', 'Fertiliser')}${it.n > 1 ? ' x' + it.n : ''}`, d: L(`Satu pokok masak ${s.feedMin} minit lebih awal. Anda ada ${s.feed}.`, `One plant is ripe ${s.feedMin} minutes sooner. You have ${s.feed}.`) };
  const r = RARITIES[it.rarity];
  return { img: art('pek-' + it.rarity), rarity: it.rarity, name: `${L('Pek Benih', 'Seed Pack')} ${r.label}`, d: L(`${it.n} benih ${r.label} rawak, dengan peluang mutasi biasa.`, `${it.n} random ${r.label} seeds, with the normal mutation chance.`) };
}
const price = (g, coins, attr) => `<button class="pbtn ${g.state.coins >= coins ? 'gold' : 'alt'}" ${attr} data-price="${coins}" ${g.state.coins >= coins ? '' : 'disabled'}>${icon('coin')} ${fmtCoins(coins)}</button>`;

function daily(g, s) {
  return `<p class="lead shTime">${L('Barang bertukar dalam', 'New items in')} <b id="shClock"></b></p><div class="list">${s.items.map((it, i) => {
    const v = itemView(g, it, s), left = it.max - (s.bought[i] || 0);
    return `<div class="row shRow"${v.rarity ? ` style="--rc:${RARITIES[v.rarity].ui}"` : ''}><span class="shPic">${v.img}</span><span class="grow"><b>${v.name}</b><small>${v.d}</small><small class="shLeft">${left > 0 ? L(`Boleh beli ${left} kali lagi hari ini`, `${left} more today`) : L('Habis untuk hari ini', 'Sold out for today')}</small></span>${
      left > 0 ? price(g, it.price, `data-item="${i}"`) : `<button class="pbtn alt" disabled>${L('Habis', 'Sold out')}</button>`}</div>`;
  }).join('')}</div>`;
}
function upgrades(g, s) {
  return `<p class="lead">${L('Beli sekali, kekal selamanya.', 'Buy once, keep for ever.')}</p><div class="list">${Object.entries(UPS).filter(([k]) => s.upgrades[k]).map(([k, u]) => {
    const lv = s.up[k] || 0, cfg = s.upgrades[k], max = cfg.price.length, at = l => u.base + (l ? cfg.add[l - 1] : 0);
    return `<div class="row shRow shUp${lv ? ' own' : ''}" data-k="${k}"><span class="shPic">${art(k + '-' + Math.max(1, lv))}</span><span class="grow"><b>${L(...u.n)}</b><span class="shDots" role="img" aria-label="${L('Tahap', 'Level')} ${lv}/${max}">${cfg.price.map((_, i) => `<i class="${i < lv ? 'on' : ''}"></i>`).join('')}</span><small>${u.d(at(lv))}</small>${
      lv < max ? `<small class="shLeft">${L('Seterusnya', 'Next')}: ${u.next ? u.next(lv + 1) : `${at(lv)} → ${at(lv + 1)} ${L(...u.u)}`}</small>` : ''}</span>${
      lv < max ? price(g, cfg.price[lv], `data-up="${k}"`) : `<button class="pbtn alt" disabled>${L('Penuh', 'Max')}</button>`}</div>`;
  }).join('')}</div>`;
}

let tab = 'daily', asked = 0;
const HI = [['Selamat datang! Hari ini nak cari apa?', 'Welcome! What are you looking for today?'], ['Barang baharu sampai setiap malam!', 'New goods arrive every night!'], ['Naik taraf sikit, kebun makin hebat!', 'A small upgrade, a better garden!']];
/** Title of the Kedai panel: the shopkeeper's banner, or '' while the shop is closed. */
export function shopHead(g) {
  if (!shopOf(g)) return '';
  for (const k in UPS) for (const n of [1, 2, 3]) new Image().src = art(k + '-' + n).match(/src="([^"]+)/)[1];  // ready before the tab is opened
  return `<div class="shHero">${art('banner')}<div><h2>${L('Kedai', 'Shop')}</h2><p>${L(...HI[Math.floor(Math.random() * HI.length)])}</p></div></div>`;
}
/** The new part on top of the Kedai panel ('' while the shop is closed). */
export function shopHtml(g) {
  const s = shopOf(g);
  if (!s) return '';
  return `<div id="shBox">${s.open ? '' : `<p class="note shOwner">${L('Pemilik: ujian sahaja. Pemain lain belum nampak bahagian ini.', 'Owner: for testing. Other players cannot see this yet.')}</p>`}
    <div class="chips shTabs"><button class="chip" data-tab="daily" aria-pressed="${tab === 'daily'}">${L('Barang Harian', 'Daily Items')}</button><button class="chip" data-tab="up" aria-pressed="${tab === 'up'}">${L('Naik Taraf', 'Upgrades')}</button></div>
    ${tab === 'daily' ? daily(g, s) : upgrades(g, s)}</div>`;
}
export function bindShop(hud, el) {
  const g = hud.game, box = el.querySelector('#shBox');
  if (!box) return;
  const redraw = () => {
    const b = el.querySelector('#shBox');
    if (!b) return;
    b.outerHTML = shopHtml(g); bindShop(hud, el);
  };
  // After midnight the saved items are yesterday's: ask the server once for the new ones.
  const fresh = async () => { box.inert = true; await g.act('present'); if (box.isConnected) redraw(); };
  box.querySelectorAll('[data-tab]').forEach(b => b.onclick = () => { tab = b.dataset.tab; sfx.ui?.('tap'); redraw(); });
  box.querySelectorAll('[data-price]').forEach(b => {
    let armed = 0; const label = b.innerHTML;
    b.onclick = async () => {
      if (Date.now() > armed) {
        armed = Date.now() + 3000; b.classList.add('armed'); b.textContent = L('Tekan lagi', 'Tap again'); sfx.ui?.('tap');
        setTimeout(() => { if (b.isConnected && Date.now() > armed) { b.classList.remove('armed'); b.innerHTML = label; } }, 3100);
        return;
      }
      armed = Infinity; box.inert = true;
      const s = shopOf(g), k = b.dataset.up, items = s.items;
      const r = k ? await g.act('shopUpgrade', { key: k, level: (s.up[k] || 0) + 1 })
        : await g.act('shopBuy', { day: s.day, slot: Number(b.dataset.item), price: Number(b.dataset.price) });
      if (r) {
        sfx.ui?.('saved'); haptics.buzz([20, 40, 60]);
        if (k) { hud.toast(`${L(...UPS[k].n)} ${L('tahap', 'level')} ${r.level}!`); redraw(); el.querySelector(`.shUp[data-k=${k}]`)?.classList.add('new'); return; }
        else if (r.shop.kind === 'pack') { redraw(); return packOpen(hud, r.shop.seeds, items[Number(b.dataset.item)].rarity); }
        else hud.toast(L('Dibeli!', 'Bought!') + (r.shop.kind === 'feed' ? ' ' + L('Tekan petak yang sedang tumbuh untuk guna Baja.', 'Tap a growing plot to use it.') : ''));
      }
      redraw();
    };
  });
  const clock = box.querySelector('#shClock');
  if (!clock) return;
  const tick = () => {
    if (!clock.isConnected) return clearInterval(timer);
    if (klDay(g) !== shopOf(g)?.day) {
      clock.textContent = '00:00:00';
      if (Date.now() - asked > 30e3) { asked = Date.now(); clearInterval(timer); fresh(); }  // no answer: again after 30 s
      return;
    }
    const left = Math.ceil((DAY - (now(g) + KL) % DAY) / 1000), p = x => String(x).padStart(2, '0');
    clock.textContent = `${p(Math.floor(left / 3600))}:${p(Math.floor(left / 60) % 60)}:${p(left % 60)}`;
  };
  const timer = setInterval(tick, 1000); tick();
}
/** The pack shakes, bursts, and shows its seeds (they are already in the bag). A tap skips the shaking. */
function packOpen(hud, seeds, rarity) {
  const by = new Map();
  for (const x of seeds) { const k = x.fruit + '|' + x.mutation; by.set(k, { ...x, n: (by.get(k)?.n || 0) + x.n }); }
  hud.openSheet(`<h2>${icon('seeds')} ${L('Pek Benih', 'Seed Pack')} ${RARITIES[rarity].label}</h2><button type="button" class="shBurst" style="--rc:${RARITIES[rarity].ui}" aria-label="${L('Buka pek', 'Open the pack')}">${art('pek-' + rarity)}</button>
    <div class="shPack" hidden>${[...by.values()].map((x, i) => `<div style="--mc:${mutColor(x.mutation)};--i:${i}">${fruitImg(x.fruit, x.mutation)}<b>${fruitInfo(x.fruit).name}</b><small>${x.mutation === 'normal' ? '' : x.mutation[0].toUpperCase() + x.mutation.slice(1)}</small><em>x${x.n}</em></div>`).join('')}</div>
    <div class="btnrow shTake" hidden><button class="pbtn gold" id="shOk">${L('Ambil', 'Take')}</button></div>`, el => {
    const pack = el.querySelector('.shBurst');
    const open = () => {
      if (pack.hidden || !pack.isConnected) return;
      pack.hidden = true; el.querySelector('.shPack').hidden = false; el.querySelector('.shTake').hidden = false;
      sfx.ui?.('shine'); haptics.buzz([20, 40, 60]);
    };
    pack.onclick = open;
    if (document.body.classList.contains('lowfx') || matchMedia('(prefers-reduced-motion:reduce)').matches) open(); else setTimeout(open, 1150);
    el.querySelector('#shOk').onclick = () => hud.goBack();
  }, 'shoppack');
}

/** Plot card: use one Baja on a growing plant (hidden without Baja, or with under a minute left). */
export function feedRow(g, d, st) {
  const s = shopOf(g);
  if (!s?.feed || st.state !== 'growing' || st.remainingSec < 60) return '';
  return `<div class="gpRow shFeedRow">${art('baja-1')}<span class="grow"><b>${L('Baja', 'Fertiliser')}</b><small>${L(`Masak ${s.feedMin} minit lebih awal · anda ada ${s.feed}`, `Ripe ${s.feedMin} minutes sooner · you have ${s.feed}`)}</small></span><button class="pbtn" id="shFeed">${L('Guna', 'Use')}</button></div>`;
}
export function bindFeed(hud, el, n, d) {
  el.querySelector('#shFeed')?.addEventListener('click', async e => {
    e.currentTarget.disabled = true;
    const r = await hud.game.act('shopFeed', { plot: n, plantedAt: d.plantedAt });
    if (r) { sfx.ui?.('saved'); hud.toast(L(`Dibaja: masak ${Math.max(1, Math.round(r.cutMs / 60000))} minit lebih awal`, `Fertilised: ripe ${Math.max(1, Math.round(r.cutMs / 60000))} min sooner`)); }
    hud.refreshPlot(true);
  });
}
