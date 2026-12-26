// FRUIT MY · Coin history for the player (owner request 2026-12-23).
// Read-only list from the server (public.coin_history): where coins came from and went.
import {lang} from '../i18n.js';
import {icon} from './icons.js';

const EN = lang === 'en';
const L = (ms, en) => EN ? en : ms;
const NAMES = {
  harvest: ['Kutip kebun', 'Garden harvest'], sell_seeds: ['Jual benih', 'Sold seeds'], hatch_egg: ['Beli telur', 'Bought an egg'],
  free_egg: ['Telur percuma', 'Free egg'], unlock_plot: ['Buka petak', 'Unlocked a plot'], tutorial: ['Ganjaran tutorial', 'Tutorial reward'],
  daily_login: ['Ganjaran harian', 'Daily reward'], jetty_sale: ['Jual ikan', 'Sold fish'], cave_sale: ['Jual kristal', 'Sold crystals'], stall_order: ['Pesanan Gerai', 'Stall order'], jetty_combo: ['Bonus combo Jeti', 'Jeti combo bonus'],
  boss: ['Ganjaran Bos Ikan', 'Boss Fish reward'], jetty_mission: ['Misi Jeti', 'Jeti mission'], sea_chest: ['Peti dasar laut', 'Sea floor chest'], sea_pearls: ['Mutiara', 'Pearls'], sea_night: ['Hadiah S Kelong Malam', 'Night Platform S prize'], sea_boat: ['Naik taraf bot', 'Boat upgrade'], garden_mission: ['Misi kebun', 'Garden mission'], visitor: ['Pelawat kebun', 'Garden visitor'],
  pet_sale: ['Jual pet', 'Sold a pet'], decor: ['Hiasan kebun', 'Garden decoration'], decor_refund: ['Pulangan hiasan', 'Decoration refund'],
  admin_grant: ['Hadiah pemilik game', 'Gift from the game owner'], test_grant: ['Hadiah pemilik game', 'Gift from the game owner'],
  admin_restore: ['Pemulihan akaun', 'Account restore'], cosmetic: ['Gaya pemain', 'Player style'], shop_item: ['Barang harian Kedai', 'Daily shop item'], shop_upgrade: ['Naik taraf Kedai', 'Shop upgrade'],
};
const name = r => (NAMES[r] || [r, r])[EN ? 1 : 0];
const num = v => Number(v).toLocaleString('en-US');
const when = ms => new Date(ms).toLocaleString(EN ? 'en-GB' : 'ms-MY', {day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit', timeZone: 'Asia/Kuala_Lumpur'});

export function openCoinHistory(hud) {
  const g = hud.game;
  let before = null, busy = false, done = false;
  hud.openSheet(`
    <h2>${icon('coin')} ${L('Sejarah Coin', 'Coin History')}</h2>
    <p class="lead">${L('Semua coin masuk dan keluar dari akaun anda, terbaru di atas.', 'Every coin in and out of your account, newest first.')}</p>
    <div class="list chList" id="chList"><p class="lead">${L('Memuatkan…', 'Loading…')}</p></div>
    <div class="btnrow" style="display:none"><button class="pbtn alt" id="chMore" hidden>${L('Lihat lagi', 'Show more')}</button></div>`, el => {
    const list = el.querySelector('#chList'), more = el.querySelector('#chMore');
    const load = async () => {
      if (busy || done) return; busy = true; more.disabled = true;
      let r; try { r = await g.social.coinHistory(before); } catch { r = null; }
      busy = false; more.disabled = false;
      if (!list.isConnected) return;
      if (!r || r.error) { if (before === null) list.innerHTML = `<p class="lead">${r?.error || L('Sejarah tidak dapat dimuatkan.', 'History unavailable.')}</p>`; else hud.toast(r?.error || L('Cuba lagi.', 'Try again.')); return; }
      if (before === null) list.innerHTML = r.list.length ? '' : `<p class="lead">${L('Belum ada sejarah coin.', 'No coin history yet.')}</p>`;
      list.insertAdjacentHTML('beforeend', r.list.map(x => `
        <div class="row chRow"><span class="grow"><b>${name(x.reason)}</b><small>${when(x.at)} · ${L('baki', 'balance')} ${num(x.balance)}</small></span>
        <b class="chAmt ${x.delta < 0 ? 'out' : 'in'}">${x.delta < 0 ? '−' : '+'}${num(Math.abs(x.delta))}</b></div>`).join(''));
      if (r.list.length) before = r.list[r.list.length - 1].id;
      done = r.list.length < 30; more.hidden = done; more.parentElement.style.display = done ? 'none' : '';
    };
    more.onclick = load; load();
  }, 'coinHistory');
}
