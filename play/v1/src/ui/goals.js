// FRUIT MY · "Matlamat seterusnya" (owner approved 2026-12-25): one clear goal at a time in the
// garden, with a progress bar. Tapping it makes a hand point at the place. It only guides: no
// rewards, and everything it shows is read from the player's own state.
import {lang} from '../i18n.js';
import {icon, fruitImg} from './icons.js';
import {sfx} from '../audio/sfx.js';
import {readPrefs, writePrefs} from '../preferences.js';
import {GARDEN, EGGS, PETS} from '../config/gameConfig.js';
import {firsts} from './firsts.js';
import {HAND_SVG} from './tutorial.js';

const L = (ms, en) => (lang === 'en' ? en : ms);
const $ = s => document.querySelector(s);
const num = n => Math.floor(n).toLocaleString('en-US');
const medal = p => () => $(`.side .medal[data-panel="${p}"]`);
const pic = src => `<img alt="" src="./v1/${src}" draggable="false">`;

// n/max: progress. at: what the hand points at. how: one line of help after a tap.
function goals(g, f) {
  const s = g.state, fruits = new Set([...g.hud.foundKeys()].map(k => k.split('|')[0])).size;
  const pets = new Set((s.petsFound || []).map(p => p.id).filter(id => EGGS[PETS.find(p => p.id === id)?.egg])).size;
  const autoOn = g.roll?.auto && !readPrefs('goals').auto; if (autoOn) writePrefs('goals', {...readPrefs('goals'), auto: true});
  const auto = readPrefs('goals').auto || s.rolls >= 25 || (s.tutorial || []).includes('auto');
  const once = (id, ic, t, how, done, at) => ({id, ic, t, how, n: done ? 1 : 0, max: 1, at});
  const roll = () => $('#btnRoll');
  const plot = no => { const i = no - 1, price = GARDEN.unlockPrice[no]; return {id: 'plot' + no, ic: icon('coin'), t: L(`Petak ${no}: kumpul ${num(price)} coin`, `Plot ${no}: save ${num(price)} coins`),
    ready: L(`Coin cukup! Buka petak ${no}`, `Enough coins! Unlock plot ${no}`), how: L('Tanam buah paling tinggi, jual ikan dan layan pelanggan Gerai untuk coin lebih cepat.', 'Plant your best fruit, sell fish and serve the stall for faster coins.'),
    n: s.plots[i]?.unlocked ? price : Math.min(s.coins, price - .001), full: s.coins >= price, max: price, at: () => document.querySelectorAll('.terrace .plotBtn')[i]}; };
  const index = n => ({id: 'index' + n, ic: icon('index'), t: L(`Jumpa ${n} jenis buah`, `Find ${n} kinds of fruit`), how: L('Roll untuk jumpa buah baharu.', 'Roll to find new fruit.'), n: fruits, max: n, at: roll});
  const petKinds = n => ({id: 'pets' + n, ic: icon('pets'), t: L(`Kumpul ${n} jenis pet`, `Collect ${n} kinds of pets`), how: L('Kumpul coin, kemudian tetaskan telur di Pet.', 'Save coins, then hatch eggs in Pets.'), n: pets, max: n, at: medal('pets')});
  // The sea opens as different kinds of catch are found; shown only once the server tells the count.
  const jetty = () => $('.jEnter');
  const kinds = (n, place) => ({id: 'kinds' + n, ic: pic('jeti/art/16.webp'), t: L(`${n} jenis ikan: buka ${place}`, `${n} kinds of fish: open ${place}`), how: L('Tekan Mancing dan tangkap ikan yang belum ada.', 'Tap Fishing and catch kinds you do not have.'), n: f.kinds, max: n, at: jetty});
  const sea = (...x) => f.kinds >= 0 ? x : [];
  return [
    {id: 'roll5', ic: icon('roll'), t: L('Roll 5 kali (percuma)', 'Roll 5 times (free)'), how: L('Setiap roll beri 1 benih baharu.', 'Every roll gives 1 new seed.'), n: s.rolls, max: 5, at: roll},
    once('auto', icon('auto'), L('Cuba Auto Roll', 'Try Auto Roll'), L('Game akan roll sendiri untuk anda.', 'The game rolls by itself for you.'), auto, () => $('#btnAuto')),
    once('name', icon('user'), L('Pilih nama anda', 'Choose your name'), L('Tekan gambar profil, tulis nama, kemudian Simpan.', 'Tap your picture, type a name, then Save.'), !/^(Farmer\d+|Fruit Farmer)$/i.test(s.player.username || ''), () => $('#btnProfile')),
    ...(g.online ? [once('fish', pic('jeti/art/16.webp'), L('Tangkap ikan pertama', 'Catch your first fish'), L('Tekan Mancing.', 'Tap Fishing.'), f.fish, () => $('.jEnter'))] : []),
    index(8),
    once('cave', pic('assets/kristal-rare.webp'), L('Pecahkan batu di Gua', 'Break a rock in the Cave'), L('Tekan Gua.', 'Tap Cave.'), f.cave, () => $('#fmCave')),
    ...sea(kinds(3, 'Paya Bakau'), once('trap', pic('assets/laut/bubu.webp'), L('Pasang bubu di Paya Bakau', 'Set a trap at Paya Bakau'), L('Tekan Mancing, Peta Laut, kemudian Paya Bakau.', 'Tap Fishing, Peta Laut (map), then Paya Bakau.'), f.trap, jetty)),
    ...(g.online && $('#fmStall') ? [once('stall', pic('assets/gerai/ikon.webp'), L('Layan pelanggan Gerai', 'Serve a stall customer'), L('Tekan Gerai dan masak pesanan.', 'Tap the Stall and cook an order.'), f.stall, () => $('#fmStall'))] : []),
    petKinds(2),
    ...sea(kinds(6, 'Laut Dalam'), once('dive', pic('assets/laut/kail.webp'), L('Menyelam di Laut Dalam', 'Dive at Laut Dalam'), L('Tekan Mancing, Peta Laut, kemudian Laut Dalam.', 'Tap Fishing, Peta Laut (map), then Laut Dalam.'), f.dive, jetty)),
    index(15), plot(5), petKinds(4), plot(6), index(25), plot(7), index(35), plot(8), plot(9), index(48),
  ];
}

export function startGoals(g) {
  if (g.online && readPrefs('goals_off').on) return;   // browser tests of other features
  const card = document.createElement('button');
  card.type = 'button'; card.className = 'goalCard'; card.hidden = true;
  card.innerHTML = `<span class="goalIc"></span><span class="goalTx"><small>${L('Matlamat', 'Goal')}</small><b></b><i class="goalBar"><i></i></i></span><em></em>`;
  $('#hud .bottom')?.append(card);
  const q = s => card.querySelector(s);
  let f = null, asked = 0, away = false, now = null, busyUntil = 0, drawn = '', lastIc = '';
  const load = () => { asked = performance.now(); firsts(g).then(x => { f = x; draw(); }); };
  document.addEventListener('fm:catch', () => { firsts.done(g, 'fish'); if (f) f = {...f, fish: true}; });
  function draw() {
    if (document.hidden || !g.state?.player) return;
    if ($('#hud .tutorial')) { card.hidden = true; return; }
    if (!f) { if (!asked || performance.now() - asked > 15000) load(); return; }
    // Back from the cave or the stall: ask again what was done there.
    if ($('dialog[open]')) { away = true; return; }
    if (away) { away = false; if (now && ['fish', 'cave', 'stall', 'kinds3', 'kinds6', 'trap', 'dive'].includes(now.id)) load(); }
    if (performance.now() < busyUntil) return;
    const next = goals(g, f).find(x => x.n < x.max);
    if (now && next?.id !== now.id && goals(g, f).find(x => x.id === now.id)?.n >= now.max) {
      // The goal was reached: show it full for a moment, then the next one.
      busyUntil = performance.now() + 1800; now = null; drawn = '';
      card.classList.add('done'); q('b').textContent = L('Matlamat dicapai!', 'Goal reached!'); q('em').textContent = ''; q('.goalBar>i').style.transform = 'scaleX(1)';
      sfx.ui?.('sell');
      return;
    }
    now = next;
    card.hidden = !next;
    if (!next) return;
    const text = next.full ? next.ready : next.t, count = next.max === 1 || next.full ? '' : next.max >= 1000 ? Math.floor(next.n / next.max * 100) + '%' : num(next.n) + '/' + num(next.max);
    const sig = [next.id, text, count].join('|');
    if (sig === drawn) return;
    drawn = sig;
    card.classList.remove('done'); card.classList.toggle('full', !!next.full || next.max === 1);
    if (lastIc !== next.ic) { lastIc = next.ic; q('.goalIc').innerHTML = next.ic; }
    q('b').textContent = text; q('em').textContent = count || '';
    q('.goalBar').hidden = next.max === 1;
    q('.goalBar>i').style.transform = `scaleX(${Math.min(1, next.full ? 1 : next.n / next.max).toFixed(3)})`;
    card.setAttribute('aria-label', L('Matlamat: ', 'Goal: ') + text);
  }
  let hand, handT;
  const drop = () => { clearTimeout(handT); hand?.remove(); hand = null; };
  card.onclick = () => {
    if (!now) return;
    sfx.ui?.('tap'); g.view?.reset();
    if (now.how && !now.full) g.hud.toast(now.how, 3200);
    const goal = now;
    setTimeout(() => {
      const r = goal.at()?.getBoundingClientRect(); if (!r?.width) return;
      drop();
      hand = document.createElement('div'); hand.className = 'goalPoint';
      const below = r.top + r.height / 2 < innerHeight * .55;
      hand.innerHTML = `<i class="tutRing on" style="left:${r.left - 5}px;top:${r.top - 5}px;width:${r.width + 10}px;height:${r.height + 10}px"></i><i class="tutHand on${below ? '' : ' down'}" style="left:${r.left + r.width / 2}px;top:${below ? r.bottom - 6 : r.top + 6}px">${HAND_SVG}</i>`;
      document.body.append(hand);
      handT = setTimeout(drop, 5000);
      setTimeout(() => addEventListener('pointerdown', drop, {once: true, capture: true}), 50);
    }, 260);
  };
  draw(); setInterval(draw, 700);
}
