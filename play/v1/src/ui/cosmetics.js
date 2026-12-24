// FRUIT MY · Name colours and profile frames (owner request 2026-12-24).
// Cosmetic only: no income, luck or growth. Bought with coins on the server
// (game_action cosmeticBuy / cosmeticEquip); other players see them in chat,
// rankings and player cards.
import { COSMETICS } from '../config/gameConfig.js';
import { icon } from './icons.js';
import { sfx } from '../audio/sfx.js';
import { lang } from '../i18n.js';

const EN = lang === 'en';
const L = (ms, en) => EN ? en : ms;
const BY_ID = new Map(COSMETICS.map(c => [c.id, c]));
const safe = id => (id && BY_ID.has(id)) ? id : '';
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({'&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'})[c]);
const num = v => Number(v).toLocaleString('en-US');

/** Class for a coloured name ('' when none). */
export const nameCls = id => safe(id) ? `nc nc-${id}` : '';
/** Class for a framed avatar ('' when none). */
export const frameCls = id => safe(id) ? `fr fr-${id}` : '';
/** A player's name as HTML (text already escaped by the caller or plain). */
export const nameHtml = (html, id, tag = 'b') => `<${tag}${safe(id) ? ` class="${nameCls(id)}"` : ''}>${html}</${tag}>`;

const own = g => g.state?.garden?.cosmetics || { owned: [], name: null, frame: null };

/** The player's own top bar: name colour and avatar frame. */
export function applyOwn(g) {
  const c = own(g), n = document.getElementById('pName'), a = document.querySelector('#btnProfile .avatar');
  if (n) { n.className = nameCls(c.name); }
  if (a) { a.className = ('avatar ' + frameCls(c.frame)).trim(); }
}

export function openStyleShop(hud, tab = 'name') {
  const g = hud.game, c = own(g), owned = new Set(c.owned);
  const list = COSMETICS.filter(x => x.kind === tab);
  const worn = tab === 'name' ? c.name : c.frame;
  const p = g.state.player;
  const preview = x => tab === 'name'
    ? `<span class="csPrev"><b class="${nameCls(x.id)}">${esc(p.username)}</b></span>`
    : `<span class="csPrev"><span class="avatar ${frameCls(x.id)}"><img src="${document.getElementById('avatarImg')?.src || ''}" alt=""></span></span>`;
  hud.openSheet(`
    <h2>${icon('sparkle')} ${L('Gaya Pemain', 'Player Style')}</h2>
    <p class="lead">${L('Warna nama dan bingkai profil dilihat oleh pemain lain dalam chat, ranking dan semasa melawat. Kosmetik sahaja: tiada tambahan coin atau tuah.', 'Name colours and profile frames are seen by other players in chat, rankings and visits. Cosmetic only: no extra coins or luck.')}</p>
    <div class="chips csTabs"><button class="chip" data-tab="name" aria-pressed="${tab === 'name'}">${L('Warna nama', 'Name colour')}</button><button class="chip" data-tab="frame" aria-pressed="${tab === 'frame'}">${L('Bingkai profil', 'Profile frame')}</button></div>
    <div class="list csList">
      ${list.map(x => {
        const have = owned.has(x.id), on = worn === x.id;
        const btn = on ? `<button class="pbtn alt" data-off="1">${L('Tanggalkan', 'Take off')}</button>`
          : have ? `<button class="pbtn" data-wear="${x.id}">${L('Pakai', 'Wear')}</button>`
          : `<button class="pbtn gold" data-buy="${x.id}" ${g.state.coins >= x.price ? '' : 'disabled'}>${icon('coin')} ${num(x.price)}</button>`;
        return `<div class="row csRow${on ? ' on' : ''}">${preview(x)}<span class="grow"><b>${esc(x.name)}</b><small>${on ? L('Sedang dipakai', 'Wearing') : have ? L('Dimiliki', 'Owned') : L('Beli sekali, milik selamanya', 'Buy once, keep forever')}</small></span>${btn}</div>`;
      }).join('')}
    </div>`, el => {
    el.querySelectorAll('[data-tab]').forEach(b => b.onclick = () => { sfx.ui?.('tap'); openStyleShop(hud, b.dataset.tab); });
    const done = () => { applyOwn(g); openStyleShop(hud, tab); };
    el.querySelectorAll('[data-wear]').forEach(b => b.onclick = async () => {
      b.disabled = true; if (await g.act('cosmeticEquip', { kind: tab, id: b.dataset.wear })) { sfx.ui?.('saved'); done(); } else b.disabled = false; });
    el.querySelectorAll('[data-off]').forEach(b => b.onclick = async () => {
      b.disabled = true; if (await g.act('cosmeticEquip', { kind: tab, id: null })) { sfx.ui?.('tap'); done(); } else b.disabled = false; });
    el.querySelectorAll('[data-buy]').forEach(b => { let armed = 0; b.onclick = async () => {
      const x = BY_ID.get(b.dataset.buy);
      if (Date.now() > armed) { armed = Date.now() + 3000; b.classList.add('armed'); b.innerHTML = L('Tekan lagi untuk beli', 'Tap again to buy'); sfx.ui?.('tap');
        setTimeout(() => { if (b.isConnected && Date.now() > armed) { b.classList.remove('armed'); b.innerHTML = `${icon('coin')} ${num(x.price)}`; } }, 3100); return; }
      armed = 0; b.disabled = true;
      if (await g.act('cosmeticBuy', { id: x.id })) { sfx.ui?.('saved'); hud.toast(`${x.name} ${L('dibeli dan dipakai!', 'bought and worn!')}`); done(); } else b.disabled = false;
    }; });
  }, 'style');
}
