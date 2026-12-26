// FRUIT MY · "Apa Yang Baharu" (owner request 2026-12-24).
// Shown once per update after the game opens (never during the tutorial or over
// another panel), and again from Settings. Each item can open its feature.
// Only the 5 newest updates, newest first (owner request 2026-12-25). For the next
// update: add it at the top of ITEMS, drop the last one and change ID.
import { readPrefs, writePrefs } from '../preferences.js';
import { icon } from './icons.js';
import { sfx } from '../audio/sfx.js';
import { lang } from '../i18n.js';

const EN = lang === 'en';
const L = (ms, en) => EN ? en : ms;

const ID = '2026-12-30';
const ITEMS = [
  { ic: 'sparkle', t: L('Mancing lebih lancar + Joran', 'Smoother fishing + Rods'), d: L('Tahan di mana-mana pada skrin untuk TARIK. Naik taraf Joran di Kedai supaya ikan Legendary, Mythic dan Secret lebih senang dikawal. Baru juga: tetas ×5 dan ×10 telur sekali gus, dan jual pet tanpa had 200.', 'Hold anywhere on the screen to PULL. Upgrade your Rod in the Shop to control Legendary, Mythic and Secret fish more easily. Also new: hatch ×5 or ×10 eggs at once, and sell pets without the 200 limit.'), go: 'jetty' },
  { ic: 'visit', t: L('Pengembaraan Laut', 'Sea Adventure'), d: L('Tekan Peta Laut di Jeti Rimba. Selam sampai 300 m di Laut Dalam, pasang bubu di Paya Bakau, dan cari 16 hidupan laut baharu! Dibuka dengan menangkap jenis ikan yang berlainan.', 'Tap Peta Laut (the sea map) at the Jungle Jetty. Dive to 300 m, set traps in the mangroves and find 16 new sea creatures! It opens as you catch different kinds of fish.'), go: 'jetty' },
  { ic: 'sparkle', t: L('Lebih mudah faham', 'Easier to understand'), d: L('Kad Matlamat di kebun tunjuk apa perlu dibuat seterusnya. Tekan butang ? di setiap skrin untuk cara main, dan ketahui apa itu mutasi.', 'The Goal card in your garden shows what to do next. Tap ? on any screen to learn how it works, and find out what a mutation is.') },
  { ic: 'shop', t: L('Kedai Baharu', 'New Shop'), d: L('Naik Taraf dibeli sekali dan kekal selamanya. Barang Harian (benih, Baja dan pek benih) bertukar setiap 12 tengah malam. Semuanya guna coin game!', 'Upgrades are bought once and last for ever. Daily Items (seeds, Fertiliser and seed packs) change every midnight, Malaysia time. All with game coins!'), go: 'shop' },
  { ic: 'collect', t: L('Resipi dan Gerai', 'Recipes and Stall'), d: L('Masak hidangan daripada benih buah dan layan 6 pelanggan setiap hari. Lebih tepat anda memasak, lebih banyak tip!', 'Cook dishes from your fruit seeds and serve 6 customers a day. The better you cook, the bigger the tip!'), go: 'stall' },
];

const GO_LABEL = () => L('Cuba sekarang', 'Try it now');

// The place opens with its own button, so everything it checks stays the same.
const PLACES = { shop: '[data-panel="shop"]', stall: '#fmStall', cave: '#fmCave', jetty: '.jEnter' };

export function openWhatsNew(hud) {
  writePrefs('news_seen', { id: ID });
  hud.openSheet(`
    <div class="wnHead"><span class="wnBadge">${L('BAHARU', 'NEW')}</span><h2>${icon('sparkle')} ${L('5 kemas kini terbaru', '5 latest updates')}</h2></div>
    <p class="lead">${L('Ini yang baharu dalam kebun anda:', 'Here is what is new in your garden:')}</p>
    <div class="list wnList">${ITEMS.map((x, i) => `
      <div class="row wnRow"><span class="wnIc">${icon(x.ic)}</span><span class="grow"><b>${x.t}</b><small>${x.d}</small></span>${document.querySelector(PLACES[x.go] || null) ? `<button class="pbtn alt wnGo" data-i="${i}">${GO_LABEL()}</button>` : ''}</div>`).join('')}
    </div>
    <div class="btnrow"><button class="pbtn gold" id="wnOk">${L('Best, jom main!', 'Great, let\'s play!')}</button></div>`, el => {
    el.querySelector('#wnOk').onclick = () => { sfx.ui?.('tap'); hud.closeSheet(); };
    el.querySelectorAll('.wnGo').forEach(b => b.onclick = () => { sfx.ui?.('tap'); hud.closeSheet(); document.querySelector(PLACES[ITEMS[+b.dataset.i].go])?.click(); });
  }, 'whatsNew');
}

/** Once per update: shown when the game is quiet, after the player has finished the tutorial. */
export function startWhatsNew(g) {
  const seen = readPrefs('news_seen');
  if (seen.id === ID || seen.off) return;  // off: never by itself (used by the browser tests)
  let tries = 0;
  const t = setInterval(() => {
    if (++tries > 90) return clearInterval(t);  // give up after 3 minutes; Settings still has it
    if (!g.state?.player || document.hidden) return;
    if (g.hud.sheetOpen || document.querySelector('#hud .tutorial, dialog[open], .afkAsk, .pushAsk, .sessionMoved, .away')
        || document.body.classList.contains('jettyOpen') || g.roll?.state === 'expanded') return;
    clearInterval(t);
    // A brand-new player has just seen everything in the tutorial: nothing is "new" to them.
    if ((g.state.rolls || 0) < 5) { writePrefs('news_seen', { id: ID }); return; }
    openWhatsNew(g.hud);
  }, 2000);
}
