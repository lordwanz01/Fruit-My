// Rankings (online mode). All numbers come from the server's public.leaderboard,
// which leaves out test accounts, banned players and admin-granted coins.
import {icon} from './icons.js';
import {titleTag} from './achievements.js';
import {nameHtml} from './cosmetics.js';
import {sfx} from '../audio/sfx.js';
import {lang} from '../i18n.js';
import {names as FISH, kg} from '../../jeti/catalog.js';

const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({'&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'})[c]);
const EN = lang === 'en';
const T = EN ? {
  title: 'Rankings', you: 'You', unranked: 'Not ranked yet', loading: 'Loading…', empty: 'No players on this board yet.',
  note: 'Verified server data. Test accounts, banned players and admin-granted coins are not counted. Updated every minute.',
  ends: 'Week ends in', champ: 'The heaviest fish of the week earns the "Juara Mingguan" badge.', fruits: 'fruits', pets: 'pets', d: 'd', h: 'h',
} : {
  title: 'Ranking', you: 'Anda', unranked: 'Belum tersenarai', loading: 'Memuatkan…', empty: 'Belum ada pemain dalam ranking ini.',
  note: 'Data disahkan oleh server. Akaun ujian, pemain diban dan coin pemberian admin tidak dikira. Dikemas kini setiap minit.',
  ends: 'Minggu tamat dalam', champ: 'Ikan paling berat minggu ini dapat lencana "Juara Mingguan".', fruits: 'buah', pets: 'pet', d: 'h', h: 'j',
};
export const BOARDS = EN ? [
  ['income', 'Garden', 'Highest garden income now (mature fruit, coins per 5 s)'],
  ['rolls', 'Rolls', 'Most seed rolls'],
  ['collection', 'Collection', 'Rarest fruit collection (rarer fruit score more)'],
  ['pets', 'Pets', 'Most different pets'],
  ['richest', 'Richest', 'Most coins earned in play'],
  ['jetty', 'Jeti', 'Heaviest fish this week (Malaysia time, from Monday)'],
] : [
  ['income', 'Kebun', 'Pendapatan kebun tertinggi sekarang (buah masak, coin setiap 5 s)'],
  ['rolls', 'Roll', 'Paling banyak roll benih'],
  ['collection', 'Koleksi', 'Koleksi buah paling jarang (buah jarang lebih banyak mata)'],
  ['pets', 'Pet', 'Paling banyak jenis pet'],
  ['richest', 'Terkaya', 'Paling banyak coin hasil bermain'],
  ['jetty', 'Jeti', 'Ikan paling berat minggu ini (waktu Malaysia, mula Isnin)'],
];
const num = v => Number(v || 0).toLocaleString('en-US', {maximumFractionDigits: 2});
function value(board, v, x) {
  if (v == null) return '-';
  if (board === 'income') return num(v / 2) + ' /5s';
  if (board === 'collection') return num(v) + (x?.fruits ? ` · ${x.fruits} ${T.fruits}` : '');
  if (board === 'pets') return num(v) + ' ' + T.pets + (x?.shiny ? ` · ✦${x.shiny}` : '');
  if (board === 'richest') return num(v) + ' coin';
  if (board === 'jetty') return kg(v) + (x?.item != null ? ' · ' + esc(FISH[x.item]) : '');
  return num(v);
}
function left(ms) {
  const s = Math.max(0, ms - Date.now()) / 1000, d = Math.floor(s / 86400), h = Math.floor(s % 86400 / 3600);
  return `${d}${T.d} ${h}${T.h}`;
}
const cache = new Map();

export function openRanking(hud, board = 'income') {
  const S = hud.game.social;
  hud.openSheet(`
    <div class="raw rk">
    <h2>${icon('trophy')} ${T.title}</h2>
    <div class="seg rk-tabs" id="rkTabs">${BOARDS.map(([k, l]) => `<button data-b="${k}" class="${k === board ? 'on' : ''}">${l}</button>`).join('')}</div>
    <p class="lead rk-desc" id="rkDesc"></p>
    <div class="list rk-list" id="rkList"><p class="lead">${T.loading}</p></div>
    <div class="rk-me" id="rkMe"></div>
    <p class="note">${T.note}</p></div>`, el => {
    const list = el.querySelector('#rkList'), me = el.querySelector('#rkMe'), desc = el.querySelector('#rkDesc');
    let current = board;
    const paint = (k, r) => {
      if (k !== current) return;
      if (!r || r.error) { list.innerHTML = `<p class="lead">${esc(r?.error || 'Server unavailable.')}</p>`; me.innerHTML = ''; return; }
      desc.innerHTML = esc(BOARDS.find(b => b[0] === k)[2]) + (k === 'jetty' && r.weekEnds ? `<br><small>${T.ends} ${left(r.weekEnds)} · ${T.champ}</small>` : '');
      list.innerHTML = r.rows.length ? r.rows.map(x => `
        <button class="row rk-row${x.self ? ' self' : ''}" data-pid="${x.publicId}">
          <b class="rk-n${x.rank <= 3 ? ' top' + x.rank : ''}">${x.rank}</b>
          <span class="grow">${nameHtml(esc(x.username), x.nameColor)}${titleTag(x.title)}<small>ID ${x.publicId}</small></span>
          <span class="rk-v">${value(k, x.value, x.extra)}</span></button>`).join('') : `<p class="lead">${T.empty}</p>`;
      me.innerHTML = `<b>${T.you}</b><span>${r.me?.rank ? '#' + r.me.rank : T.unranked}</span><span class="rk-v">${value(k, r.me?.value, r.me?.extra)}</span>`;
      list.querySelectorAll('.rk-row').forEach(b => b.onclick = () => {
        sfx.ui('open');
        import('./social.js').then(m => m.openGarden(hud, +b.dataset.pid, () => openRanking(hud, k)));
      });
    };
    const show = async k => {
      current = k;
      el.querySelectorAll('#rkTabs button').forEach(b => b.classList.toggle('on', b.dataset.b === k));
      const hit = cache.get(k);
      if (hit && Date.now() - hit.at < 30000) return paint(k, hit.r);
      list.innerHTML = `<p class="lead">${T.loading}</p>`;
      let r; try { r = await S.ranking(k); } catch (e) { r = {error: e.message}; }
      if (r && !r.error) cache.set(k, {at: Date.now(), r});
      paint(k, r);
    };
    el.querySelectorAll('#rkTabs button').forEach(b => b.onclick = () => { sfx.ui('open'); show(b.dataset.b); });
    show(board);
  }, 'leaderboard');
}
