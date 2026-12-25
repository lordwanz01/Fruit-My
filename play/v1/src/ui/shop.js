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
const pic = src => new URL('../../assets/' + src, import.meta.url).href;
const barn = '<svg viewBox="0 0 48 48" aria-hidden="true"><path d="M5 20 24 6l19 14v22H5z" fill="#c8452f" stroke="#6d1d12" stroke-width="2"/><path d="M3 21 24 5l21 16-3 4L24 11 6 25z" fill="#ffe2a6" stroke="#8a4b18" stroke-width="1.6"/><path d="M15 27h18v15H15z" fill="#7a2415" stroke="#ffe2a6" stroke-width="2"/><path d="m15 27 18 15m0-15L15 42" stroke="#ffe2a6" stroke-width="2"/><circle cx="24" cy="19" r="3.4" fill="#ffd257" stroke="#8a4b18" stroke-width="1.4"/></svg>';
const sack = '<svg class="gpIco" viewBox="0 0 48 48" aria-hidden="true"><path d="M14 13c-6 7-9 15-7 24 1 4 5 6 17 6s16-2 17-6c2-9-1-17-7-24z" fill="#d9a35c" stroke="#6b3f14" stroke-width="2"/><path d="M13 6c4 2 18 2 22 0l-2 8H15z" fill="#f0c485" stroke="#6b3f14" stroke-width="2"/><path d="M14 14h20" stroke="#2f7a2a" stroke-width="3.4" stroke-linecap="round"/><path d="M24 37V27m0 2c-1-5-5-6-9-6 0 5 4 7 9 6zm0-2c0-4 4-6 9-6 0 5-4 7-9 6z" fill="#5fd35a" stroke="#1f5a1c" stroke-width="1.8" stroke-linejoin="round"/></svg>';

const UPS = {
  gudang: { n: ['Gudang', 'Barn'], img: barn, d: h => L(`Kebun simpan coin sehingga ${h} jam semasa anda tiada`, `The garden keeps coins for up to ${h} hours while you are away`), base: 8, u: ['jam', 'hours'] },
  beliung: { n: ['Beliung', 'Pickaxe'], img: `<img alt="" src="${pic('cangkul.webp')}">`, d: x => L(`${x} batu setiap hari di Gua Kristal`, `${x} rocks a day in the Crystal Cave`), base: 30, u: ['batu', 'rocks'] },
  kaunter: { n: ['Kaunter Gerai', 'Stall Counter'], img: `<img alt="" src="${pic('gerai/ikon.webp')}">`, d: x => L(`${x} pelanggan setiap hari di Gerai`, `${x} customers a day at the Stall`), base: 6, u: ['pelanggan', 'customers'] },
};

function itemView(g, it, s) {
  if (it.kind === 'seed') {
    const f = fruitInfo(it.fruit), have = g.state.seeds.get(it.fruit + '|normal')?.count || 0;
    return { img: fruitImg(it.fruit, 'normal'), rarity: f.rarity, name: `${L('Benih', 'Seed')} ${f.name}${it.n > 1 ? ' x' + it.n : ''}`, d: L(`Untuk resipi Gerai atau ditanam. Anda ada ${have}.`, `For Stall recipes or planting. You have ${have}.`) };
  }
  if (it.kind === 'feed') return { img: sack, name: `${L('Baja', 'Fertiliser')}${it.n > 1 ? ' x' + it.n : ''}`, d: L(`Satu pokok masak ${s.feedMin} minit lebih awal. Anda ada ${s.feed}.`, `One plant is ripe ${s.feedMin} minutes sooner. You have ${s.feed}.`) };
  const r = RARITIES[it.rarity];
  return { img: icon('seeds'), rarity: it.rarity, name: `${L('Pek Benih', 'Seed Pack')} ${r.label}`, d: L(`${it.n} benih ${r.label} rawak, dengan peluang mutasi biasa.`, `${it.n} random ${r.label} seeds, with the normal mutation chance.`) };
}
const price = (g, coins, attr) => `<button class="pbtn ${g.state.coins >= coins ? 'gold' : 'alt'}" ${attr} data-price="${coins}" ${g.state.coins >= coins ? '' : 'disabled'}>${icon('coin')} ${fmtCoins(coins)}</button>`;

function daily(g, s) {
  return `<p class="lead">${L('Barang bertukar dalam', 'New items in')} <b id="shClock"></b></p><div class="list">${s.items.map((it, i) => {
    const v = itemView(g, it, s), left = it.max - (s.bought[i] || 0);
    return `<div class="row shRow"${v.rarity ? ` style="--rc:${RARITIES[v.rarity].ui}"` : ''}><span class="shPic">${v.img}</span><span class="grow"><b>${v.name}</b><small>${v.d}</small><small class="shLeft">${left > 0 ? L(`Boleh beli ${left} kali lagi hari ini`, `${left} more today`) : L('Habis untuk hari ini', 'Sold out for today')}</small></span>${
      left > 0 ? price(g, it.price, `data-item="${i}"`) : `<button class="pbtn alt" disabled>${L('Habis', 'Sold out')}</button>`}</div>`;
  }).join('')}</div>`;
}
function upgrades(g, s) {
  return `<p class="lead">${L('Beli sekali, kekal selamanya.', 'Buy once, keep for ever.')}</p><div class="list">${Object.entries(UPS).map(([k, u]) => {
    const lv = s.up[k] || 0, cfg = s.upgrades[k], max = cfg.price.length, at = l => u.base + (l ? cfg.add[l - 1] : 0);
    return `<div class="row shRow"><span class="shPic">${u.img}</span><span class="grow"><b>${L(...u.n)}</b><span class="shDots" role="img" aria-label="${L('Tahap', 'Level')} ${lv}/${max}">${cfg.price.map((_, i) => `<i class="${i < lv ? 'on' : ''}"></i>`).join('')}</span><small>${u.d(at(lv))}</small>${
      lv < max ? `<small class="shLeft">${L('Seterusnya', 'Next')}: ${at(lv)} → ${at(lv + 1)} ${L(...u.u)}</small>` : ''}</span>${
      lv < max ? price(g, cfg.price[lv], `data-up="${k}"`) : `<button class="pbtn alt" disabled>${L('Penuh', 'Max')}</button>`}</div>`;
  }).join('')}</div>`;
}

let tab = 'daily', asked = 0;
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
      const s = shopOf(g), k = b.dataset.up;
      const r = k ? await g.act('shopUpgrade', { key: k, level: (s.up[k] || 0) + 1 })
        : await g.act('shopBuy', { day: s.day, slot: Number(b.dataset.item), price: Number(b.dataset.price) });
      if (r) {
        sfx.ui?.('saved'); haptics.buzz([20, 40, 60]);
        if (k) hud.toast(`${L(...UPS[k].n)} ${L('tahap', 'level')} ${r.level}!`);
        else if (r.shop.kind === 'pack') { redraw(); return packOpen(hud, r.shop.seeds); }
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
/** What came out of a seed pack. */
function packOpen(hud, seeds) {
  const by = new Map();
  for (const x of seeds) { const k = x.fruit + '|' + x.mutation; by.set(k, { ...x, n: (by.get(k)?.n || 0) + x.n }); }
  hud.openSheet(`<h2>${icon('seeds')} ${L('Pek Benih dibuka!', 'Seed Pack opened!')}</h2><div class="shPack">${[...by.values()].map(x => `<div style="--mc:${mutColor(x.mutation)}">${fruitImg(x.fruit, x.mutation)}<b>${fruitInfo(x.fruit).name}</b><small>${x.mutation === 'normal' ? '' : x.mutation[0].toUpperCase() + x.mutation.slice(1)}</small><em>x${x.n}</em></div>`).join('')}</div>
    <div class="btnrow"><button class="pbtn gold" id="shOk">${L('Ambil', 'Take')}</button></div>`, el => { el.querySelector('#shOk').onclick = () => hud.goBack(); }, 'shoppack');
}

/** Plot card: use one Baja on a growing plant (hidden without Baja, or with under a minute left). */
export function feedRow(g, d, st) {
  const s = shopOf(g);
  if (!s?.feed || st.state !== 'growing' || st.remainingSec < 60) return '';
  return `<div class="gpRow">${sack}<span class="grow"><b>${L('Baja', 'Fertiliser')}</b><small>${L(`Masak ${s.feedMin} minit lebih awal · anda ada ${s.feed}`, `Ripe ${s.feedMin} minutes sooner · you have ${s.feed}`)}</small></span><button class="pbtn" id="shFeed">${L('Guna', 'Use')}</button></div>`;
}
export function bindFeed(hud, el, n, d) {
  el.querySelector('#shFeed')?.addEventListener('click', async e => {
    e.currentTarget.disabled = true;
    const r = await hud.game.act('shopFeed', { plot: n, plantedAt: d.plantedAt });
    if (r) { sfx.ui?.('saved'); hud.toast(L(`Dibaja: masak ${Math.max(1, Math.round(r.cutMs / 60000))} minit lebih awal`, `Fertilised: ripe ${Math.max(1, Math.round(r.cutMs / 60000))} min sooner`)); }
    hud.refreshPlot(true);
  });
}
