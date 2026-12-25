// FRUIT MY · "Apa Yang Baharu" (owner request 2026-12-24).
// Shown once per update after the game opens (never during the tutorial or over
// another panel), and again from Settings. Each item can open its feature.
// For the next update: add a new entry at the top of NEWS with a later id (a date).
// A player sees every entry they have not seen yet; Settings shows them all.
import { readPrefs, writePrefs } from '../preferences.js';
import { icon } from './icons.js';
import { sfx } from '../audio/sfx.js';
import { lang } from '../i18n.js';

const EN = lang === 'en';
const L = (ms, en) => EN ? en : ms;

const NEWS = [{
  id: '2026-12-26',
  title: L('Gerai kini dibuka!', 'The Stall is open!'),
  items: [
    { ic: 'shop', t: L('Resipi dan Gerai', 'Recipes and Stall'), d: L('Masak hidangan daripada benih buah anda dan layan pelanggan kampung. 20 resipi, 6 pesanan setiap hari, dan lebih tepat anda memasak, lebih banyak tip!', 'Cook dishes from your fruit seeds and serve the village customers. 20 recipes, 6 orders a day, and the better you cook, the bigger the tip!'), go: 'stall' },
    { ic: 'sparkle', t: L('Animasi Gua Kristal Full HD', 'Crystal Cave films in Full HD'), d: L('Hadiah Legendary, Mythic dan Secret dalam Gua kini memenuhi seluruh skrin.', 'Legendary, Mythic and Secret finds in the cave now fill the whole screen.'), go: 'cave' },
  ],
}, {
  id: '2026-12-25',
  title: L('Kemas kini FRUIT MY!', 'FRUIT MY update!'),
  items: [
    { ic: 'sparkle', t: L('Gua Kristal', 'Crystal Cave'), d: L('30 batu setiap hari! Ketuk tepat pada masanya untuk kristal berganda, dan cari buah serta pet eksklusif Gua.', '30 rocks a day! Hit at the right moment for double crystals, and find fruits and pets that live only in the cave.'), go: 'cave' },
    { ic: 'sparkle', t: L('Siang dan malam di kebun', 'Day and night in the garden'), d: L('Kebun anda kini ikut waktu Malaysia: pagi, senja, dan malam dengan bulan serta kelip-kelip. Kadang-kadang hujan dan pelangi muncul!', 'Your garden now follows Malaysian time: morning, dusk, and night with a moon and fireflies. Sometimes rain and a rainbow appear!'), go: 'settings' },
    { ic: 'seeds', t: L('Petak rare bercahaya', 'Glowing rare plots'), d: L('Petak Legendary, Mythic dan Secret ada cahaya sendiri, dan tanaman tumbuh dari tunas hingga berbuah.', 'Legendary, Mythic and Secret plots have their own light, and plants grow from sprout to fruit.') },
    { ic: 'sparkle', t: L('Gaya Pemain', 'Player Style'), d: L('Beli warna nama dan bingkai profil dengan coin: Emas, Pelangi, Gerhana dan banyak lagi. Semua orang nampak dalam chat dan ranking!', 'Buy name colours and profile frames with coins: Gold, Rainbow, Eclipse and more. Everyone sees them in chat and rankings!'), go: 'style' },
    { ic: 'coin', t: L('Kutip automatik', 'Auto collect'), d: L('Coin kebun dikutip sendiri setiap 3 minit semasa anda bermain.', 'Garden coins are collected for you every 3 minutes while you play.') },
    { ic: 'seeds', t: L('Jual cepat', 'Quick sell'), d: L('Jual semua benih Common dan Uncommon dengan satu butang di Inventori Benih.', 'Sell every Common and Uncommon seed with one button in the Seed Inventory.'), go: 'seeds' },
    { ic: 'trophy', t: L('Misi Harian Kebun', 'Daily Garden Missions'), d: L('3 misi setiap hari, dan bonus 1,000 coin bila siap semuanya.', '3 missions every day, plus a 1,000 coin bonus when all are done.'), go: 'daily' },
    { ic: 'index', t: L('Sejarah Coin dan Statistik', 'Coin History and Statistics'), d: L('Lihat dari mana coin anda datang, masa bermain dan rekod terbaik anda dalam profil.', 'See where your coins came from, your time played and your best finds in your profile.'), go: 'history' },
    { ic: 'settings', t: L('Grafik rendah', 'Low graphics'), d: L('Untuk telefon lama: kurang animasi, lebih lancar dan jimat bateri.', 'For older phones: fewer animations, smoother and kinder to the battery.'), go: 'settings' },
    { ic: 'send', t: L('Notifikasi telefon', 'Phone notifications'), d: L('Dapatkan pemberitahuan bila buah anda masak. Hidupkan di Tetapan.', 'Get told when your fruit is ripe. Turn it on in Settings.'), go: 'settings' },
  ],
}];

const GO_LABEL = () => L('Cuba sekarang', 'Try it now');

function open(hud, item) {
  const g = hud.game;
  if (item === 'style') return import('./cosmetics.js').then(m => m.openStyleShop(hud));
  if (item === 'cave') { hud.closeSheet(); return document.getElementById('fmCave')?.click(); }
  if (item === 'stall') { hud.closeSheet(); return document.getElementById('fmStall')?.click(); }
  if (item === 'seeds') return hud.openSeeds();
  if (item === 'history') return import('./coinHistory.js').then(m => m.openCoinHistory(hud));
  if (item === 'settings') return hud.openSettings();
  if (item === 'daily') return import('./daily.js').then(async m => {
    const r = await g.social.daily(false).catch(e => ({ error: e.message }));
    if (!r || r.error) return hud.toast(r?.error || 'Server unavailable.', 3000);
    m.openDaily(hud, r);
  });
}

export function openWhatsNew(hud, since = '') {
  const g = hud.game, n = NEWS[0], ev = g.state?.garden?.event?.id;
  writePrefs('news_seen', { id: n.id });
  const items = NEWS.filter(x => x.id > since).flatMap(x => x.items)
    .filter(x => (!x.event || x.event === ev) && (x.go !== 'stall' || document.getElementById('fmStall')));
  hud.openSheet(`
    <div class="wnHead"><span class="wnBadge">${L('BAHARU', 'NEW')}</span><h2>${icon('sparkle')} ${n.title}</h2></div>
    <p class="lead">${L('Ini yang baharu dalam kebun anda:', 'Here is what is new in your garden:')}</p>
    <div class="list wnList">${items.map((x, i) => `
      <div class="row wnRow"><span class="wnIc">${icon(x.ic)}</span><span class="grow"><b>${x.t}</b><small>${x.d}</small></span>${x.go && g.online ? `<button class="pbtn alt wnGo" data-i="${i}">${GO_LABEL()}</button>` : ''}</div>`).join('')}
    </div>
    <div class="btnrow"><button class="pbtn gold" id="wnOk">${L('Best, jom main!', 'Great, let\'s play!')}</button></div>`, el => {
    el.querySelector('#wnOk').onclick = () => { sfx.ui?.('tap'); hud.closeSheet(); };
    el.querySelectorAll('.wnGo').forEach(b => b.onclick = () => { sfx.ui?.('tap'); open(hud, items[+b.dataset.i].go); });
  }, 'whatsNew');
}

/** Once per update: shown when the game is quiet, after the player has finished the tutorial. */
export function startWhatsNew(g) {
  const n = NEWS[0];
  const seen = readPrefs('news_seen');
  if (seen.id === n.id || seen.off) return;  // off: never by itself (used by the browser tests)
  let tries = 0;
  const t = setInterval(() => {
    if (++tries > 90) return clearInterval(t);  // give up after 3 minutes; Settings still has it
    if (!g.state?.player || document.hidden) return;
    if (g.hud.sheetOpen || document.querySelector('#hud .tutorial, dialog[open], .afkAsk, .pushAsk, .sessionMoved, .away')
        || document.body.classList.contains('jettyOpen') || g.roll?.state === 'expanded') return;
    clearInterval(t);
    // A brand-new player has just seen everything in the tutorial: nothing is "new" to them.
    if ((g.state.rolls || 0) < 5) { writePrefs('news_seen', { id: n.id }); return; }
    openWhatsNew(g.hud, seen.id);
  }, 2000);
}
