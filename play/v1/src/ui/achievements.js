// Achievements and titles (online). The server works out every achievement from verified
// data and records it once; nothing here can unlock one. This file only names them,
// shows progress, lets the player pick one unlocked title, and announces new ones.
import {lang} from '../i18n.js';
import {sfx} from '../audio/sfx.js';
import {haptics} from '../haptics.js';
import {icon} from './icons.js';

const L = (ms, en) => lang === 'en' ? en : ms;
const n = v => Number(v).toLocaleString('en-US');
// id: [name ms, name en, goal text ms, goal text en, title ms, title en]
const A = {
  roll_100: ['Roll Pertama', 'First Rolls', 'Roll 100 kali', 'Roll 100 times'],
  roll_1k: ['Tangan Panas', 'Hot Hands', 'Roll 1,000 kali', 'Roll 1,000 times'],
  roll_10k: ['Raja Roll', 'Roll King', 'Roll 10,000 kali', 'Roll 10,000 times', 'Raja Roll', 'Roll King'],
  plant_50: ['Petani Rajin', 'Busy Farmer', 'Tanam 50 kali', 'Plant 50 times'],
  collect_500: ['Tukang Kutip', 'Harvester', 'Kutip hasil 500 kali', 'Collect 500 times'],
  income_10k: ['Untung Pertama', 'First Profits', 'Dapat 10,000 coin dari kebun', 'Earn 10,000 coins from the garden'],
  income_1m: ['Jutawan Kebun', 'Garden Millionaire', 'Dapat 1,000,000 coin dari kebun', 'Earn 1,000,000 coins from the garden', 'Jutawan Kebun', 'Garden Millionaire'],
  plots_9: ['Tuan Tanah', 'Landowner', 'Buka semua 9 petak', 'Unlock all 9 plots', 'Tuan Tanah', 'Landowner'],
  level_10: ['Petani Berpengalaman', 'Seasoned Farmer', 'Capai level 10', 'Reach level 10'],
  fruits_24: ['Pengumpul Buah', 'Fruit Collector', 'Jumpa 24 jenis buah', 'Find 24 kinds of fruit'],
  fruits_48: ['Pakar Buah Malaysia', 'Malaysian Fruit Expert', 'Jumpa semua 48 buah', 'Find all 48 fruits', 'Pakar Buah', 'Fruit Expert'],
  fruit_legendary: ['Sentuhan Emas', 'Golden Touch', 'Dapat buah Legendary', 'Get a Legendary fruit'],
  fruit_mythic: ['Kilat Merah', 'Red Lightning', 'Dapat buah Mythic', 'Get a Mythic fruit'],
  fruit_secret: ['Pemburu Secret', 'Secret Hunter', 'Dapat buah Secret', 'Get a Secret fruit', 'Pemburu Secret', 'Secret Hunter'],
  mutations_7: ['Pelangi Mutasi', 'Mutation Spectrum', 'Jumpa semua 7 mutasi', 'Find all 7 mutations'],
  mutation_void: ['Penguasa Void', 'Void Master', 'Dapat buah bermutasi Void', 'Get a Void fruit', 'Penguasa Void', 'Void Master'],
  hatch_10: ['Penetas', 'Hatcher', 'Tetas 10 telur', 'Hatch 10 eggs'],
  hatch_100: ['Penjaga Pet', 'Pet Keeper', 'Tetas 100 telur', 'Hatch 100 eggs', 'Penjaga Pet', 'Pet Keeper'],
  pets_14: ['Pengumpul Pet', 'Pet Collector', 'Jumpa semua 14 jenis pet', 'Find all 14 kinds of pet', 'Pengumpul Pet', 'Pet Collector'],
  pet_legendary: ['Sahabat Legenda', 'Legendary Friend', 'Tetas pet Legendary', 'Hatch a Legendary pet'],
  pet_secret: ['Sahabat Secret', 'Secret Companion', 'Tetas pet Secret', 'Hatch a Secret pet', 'Sahabat Secret', 'Secret Companion'],
  pet_shiny: ['Bersinar', 'Shining', 'Tetas pet Shiny', 'Hatch a Shiny pet', 'Si Bersinar', 'The Shining'],
  album_nature: ['Album Alam', 'Nature Album', 'Lengkapkan 7 pet Nature Egg dalam album', 'Complete all 7 Nature Egg pets in the album', 'Penjaga Alam', 'Nature Keeper'],
  album_celestial: ['Album Cakerawala', 'Celestial Album', 'Lengkapkan 7 pet Celestial Egg dalam album', 'Complete all 7 Celestial Egg pets in the album', 'Penjaga Cakerawala', 'Celestial Keeper'],
  fish_10: ['Kaki Pancing', 'Angler', 'Tangkap 10 jenis ikan', 'Catch 10 kinds of fish'],
  fish_24: ['Pemancing Ulung', 'Master Angler', 'Tangkap semua 24 jenis ikan', 'Catch all 24 kinds of fish', 'Pemancing Ulung', 'Master Angler'],
  fish_rare: ['Tangkapan Agung', 'Great Catch', 'Tangkap ikan Legendary ke atas', 'Catch a Legendary or rarer fish'],
  fish_prize: ['Harta Jeti', 'Jetty Treasure', 'Dapat hadiah eksklusif Jeti Rimba', 'Win a Jeti Rimba exclusive', 'Penjaga Jeti', 'Jetty Keeper'],
  friends_5: ['Ramai Kawan', 'Good Company', 'Ada 5 rakan', 'Have 5 friends'],
  likes_50: ['Kebun Popular', 'Popular Garden', 'Dapat 50 Suka Kebun', 'Get 50 garden likes', 'Kebun Popular', 'Popular Garden'],
  boss_champion: ['Penakluk Bos', 'Boss Conqueror', 'Tempat pertama dalam Bos Ikan mingguan', 'First place against the weekly Boss Fish', 'Penakluk Bos', 'Boss Conqueror'],
  stall_10: ['Peniaga Baru', 'New Vendor', 'Layan 10 pelanggan di Gerai', 'Serve 10 customers at the Stall'],
  stall_100: ['Tauke Gerai', 'Stall Boss', 'Layan 100 pelanggan di Gerai', 'Serve 100 customers at the Stall', 'Tauke Gerai', 'Stall Boss'],
  recipes_20: ['Buku Resipi Lengkap', 'Full Recipe Book', 'Masak semua 20 resipi', 'Cook all 20 recipes', 'Chef Kampung', 'Village Chef'],
  streak_7: ['Setia', 'Loyal', 'Log masuk 7 hari berturut-turut', 'Log in 7 days in a row', 'Si Setia', 'The Loyal'],
  beta_pioneer: ['Perintis Beta', 'Beta Pioneer', 'Bermain semasa versi Beta. Gelaran ini kekal selepas launch rasmi.', 'Played during the Beta. This title stays after the official launch.', 'Perintis Beta', 'Beta Pioneer'],
};
const GROUPS = [
  ['Kebun', 'Garden', /^(roll|plant|collect|income|plots|level)/],
  ['Koleksi buah', 'Fruit collection', /^(fruit|mutation)/],
  ['Pet', 'Pets', /^(hatch|pets?_|album)/],
  ['Jeti Rimba', 'Jeti Rimba', /^fish/],
  ['Gerai', 'Stall', /^(stall|recipes)/],
  ['Sosial', 'Social', /^(friends|likes|streak)/],
  ['Istimewa', 'Special', /^beta/],
];
const esc = s => String(s).replace(/[&<>"']/g, c => '&#' + c.charCodeAt(0) + ';');
const name = id => A[id] ? L(A[id][0], A[id][1]) : id;
/** Title text for an achievement id (as stored by the server), or ''. */
export const titleText = id => (id && A[id]?.[4]) ? L(A[id][4], A[id][5]) : '';
/** Small gold title tag, for chat, rankings and cards. */
export const titleTag = id => titleText(id) ? `<i class="ttl">${esc(titleText(id))}</i>` : '';

let last = null;
async function fetchList(g) {
  const r = await g.social.achievements().catch(e => ({error: e.message}));
  if (!r || r.error) return null;
  last = r; g.state.title = r.title || null;
  return r;
}
const queue = [];
let telling = false;
function announce(g, ids) {
  // One at a time, and never over a cave film (which has its own sound).
  queue.push(...ids.filter(id => A[id]));
  if (telling) return;
  telling = true;
  const next = () => {
    if (document.querySelector('.cvSoon,.cvCinema')) return void setTimeout(next, 700);
    const id = queue.shift();
    if (!id) { telling = false; return; }
    sfx.ui('shine'); haptics.buzz([30, 50, 60]);
    g.hud.toast(L('Pencapaian baharu: ', 'New achievement: ') + name(id) + (A[id][4] ? L(' · gelaran dibuka', ' · title unlocked') : ''), 3600);
    setTimeout(next, 3800);
  };
  next();
}
/** Checks for newly reached achievements now and then while the game is open. */
export function watchAchievements(g) {
  if (!g.social) return;
  let busy = false, at = 0;
  const check = async () => {
    if (busy || document.hidden || Date.now() - at < 8000) return;
    busy = true; at = Date.now();
    try { const r = await fetchList(g); if (r?.new?.length) announce(g, r.new); } finally { busy = false; }
  };
  setTimeout(check, 4000);
  setInterval(check, 90e3);
  document.addEventListener('visibilitychange', () => { if (!document.hidden) check(); });
  // Soon after milestones (a hatch, a Rare+ roll, a catch) rather than waiting for the timer.
  g.checkAchievements = () => setTimeout(check, 1500);
}

export async function openAchievements(hud) {
  const g = hud.game;
  const r = await fetchList(g);
  if (!r) return hud.toast(L('Pencapaian tidak dapat dimuat. Cuba lagi.', 'Could not load achievements. Try again.'), 3000);
  if (r.new?.length) announce(g, r.new);
  const list = r.list || [], done = list.filter(x => x.at).length;
  const titles = list.filter(x => x.title && x.at);
  const card = x => {
    const pct = Math.round(100 * x.value / x.goal), t = A[x.id]?.[4];
    return `<div class="ach${x.at ? ' got' : ''}">
      <span class="achIco">${x.at ? '★' : '☆'}</span>
      <span class="grow"><b>${esc(name(x.id))}</b><small>${esc(A[x.id] ? L(A[x.id][2], A[x.id][3]) : x.metric + ' ' + n(x.goal))}</small>
        ${x.at ? `<small class="achAt">${L('Dibuka', 'Unlocked')} ${new Date(x.at).toLocaleDateString(lang === 'en' ? 'en-GB' : 'ms-MY')}</small>`
               : `<span class="achBar"><i style="width:${pct}%"></i></span><small>${n(x.value)} / ${n(x.goal)}</small>`}
        ${t ? `<em class="achTitle">${L('Gelaran', 'Title')}: ${esc(titleText(x.id))}</em>` : ''}</span></div>`;
  };
  hud.openSheet(`<div class="raw achs">
    <h2>${icon('trophy')} ${L('Pencapaian', 'Achievements')}</h2>
    <p class="lead">${L('Dibuka', 'Unlocked')} <b>${done} / ${list.length}</b>. ${L('Pencapaian dikira oleh server dan tidak memberi coin.', 'Worked out by the server. They never give coins.')}</p>
    <h4>${L('Gelaran anda', 'Your title')}</h4>
    <div class="achTitles"><button data-title="" aria-pressed="${!r.title}">${L('Tiada', 'None')}</button>${titles.map(x =>
      `<button data-title="${x.id}" aria-pressed="${r.title === x.id}">${esc(titleText(x.id))}</button>`).join('')}</div>
    ${titles.length ? `<p class="note">${L('Gelaran dipaparkan di chat, ranking dan bila rakan melawat.', 'Your title shows in chat, rankings and when friends visit.')}</p>`
                    : `<p class="note">${L('Buka pencapaian bertanda Gelaran untuk dapat gelaran.', 'Unlock an achievement marked Title to get a title.')}</p>`}
    ${GROUPS.map(([ms, en, re]) => {
      const items = list.filter(x => re.test(x.id));
      return items.length ? `<h4>${L(ms, en)} <small>${items.filter(x => x.at).length}/${items.length}</small></h4><div class="achList">${items.map(card).join('')}</div>` : '';
    }).join('')}</div>`, el => {
    el.querySelectorAll('[data-title]').forEach(b => b.onclick = async () => {
      const id = b.dataset.title || null;
      const res = await g.social.setTitle(id).catch(e => ({error: e.message}));
      if (res?.error) return hud.toast(res.error);
      g.state.title = id; sfx.ui('saved');
      el.querySelectorAll('[data-title]').forEach(x => x.setAttribute('aria-pressed', String((x.dataset.title || null) === id)));
      hud.toast(id ? L('Gelaran: ', 'Title: ') + titleText(id) : L('Gelaran dibuang', 'Title removed'));
    });
  }, 'achievements');
}
export const lastAchievements = () => last;
