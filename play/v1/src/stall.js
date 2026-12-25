// Resipi dan Gerai: 6 customers a day, each with one order. Cook it from seeds, lift the dish
// while the marker is in the gold zone for a 10% tip.
// The server (public.stall) chooses the orders, takes the seeds, judges the moment and pays.
// This file shows it. Online only. Players see it once cfg 'stall' is open; until then the owner.
import {lang, t} from './i18n.js';
import {sfx} from './audio/sfx.js';
import {haptics} from './haptics.js';
import {fruitArt, fruitInfo} from './fruitInfo.js';

const L = (ms, en) => lang === 'en' ? en : ms;
const num = v => Number(v).toLocaleString('en-US');
const esc = s => String(s).replace(/[&<>"']/g, c => '&#' + c.charCodeAt(0) + ';');
const uuid = () => crypto.randomUUID?.() || ([1e7] + -1e3 + -4e3 + -8e3 + -1e11).replace(/[018]/g, c => (c ^ crypto.getRandomValues(new Uint8Array(1))[0] & 15 >> c / 4).toString(16));
const wait = ms => new Promise(r => setTimeout(r, ms));
// Same rule as the server: 0 -> 100 -> 0 once per period.
const place = (ms, period) => { const x = ms % period / period; return x < .5 ? 200 * x : 200 * (1 - x); };

// Set to true once play/v1/assets/gerai/ has: latar, ikon, pelanggan-1..5 and hidangan-<id>.
const ART = false;
const file = n => './v1/assets/gerai/' + n + '.webp';
const STAND_INS = ['banana-monkey', 'coconut-bunny', 'lychee-cat', 'pineapple-dino', 'watermelon-turtle'];
const guest = n => ART ? file('pelanggan-' + (n % 5 + 1)) : './v1/assets/pets/' + STAND_INS[n % 5] + '.webp';
const NAMES = {
  'jus-pisang': ['Jus Pisang', 'Banana Juice'], 'jus-tembikai': ['Jus Tembikai', 'Watermelon Juice'],
  'jus-oren': ['Jus Oren', 'Orange Juice'], 'air-kelapa': ['Air Kelapa', 'Coconut Water'],
  'jus-epal': ['Jus Epal', 'Apple Juice'], 'jus-jambu-batu': ['Jus Jambu Batu', 'Guava Juice'],
  'rojak-buah': ['Rojak Buah', 'Fruit Rojak'], 'salad-buah': ['Salad Buah', 'Fruit Salad'], 'abc-buah': ['ABC Buah', 'Fruit Shaved Ice'],
  'jem-nangka': ['Jem Nangka', 'Jackfruit Jam'], 'laici-kang': ['Laici Kang', 'Lychee Kang'],
  'asam-kedondong': ['Asam Kedondong', 'Pickled Ambarella'], 'sirap-rambutan': ['Sirap Rambutan', 'Rambutan Syrup'],
  'jus-durian-belanda': ['Jus Durian Belanda', 'Soursop Juice'], 'sambal-binjai': ['Sambal Binjai', 'Binjai Sambal'],
  'jeruk-cermai': ['Jeruk Cermai', 'Pickled Cermai'], 'aiskrim-cempedak': ['Aiskrim Cempedak', 'Cempedak Ice Cream'],
  'dabai-masin': ['Dabai Masin', 'Salted Dabai'], 'jeruk-bambangan': ['Jeruk Bambangan', 'Pickled Bambangan'],
  'cekodok-tarap': ['Cekodok Tarap', 'Tarap Fritters'],
};
const dishName = id => NAMES[id] ? L(...NAMES[id]) : id;
const dishArt = (id, fruit) => ART ? file('hidangan-' + id) : fruitArt(fruit);
const COOK_MS = 700;  // the pan heats up first, so a double tap on "Masak" never lifts the dish

export async function start(g) {
  const bar = document.querySelector('#hud .bottom');
  if (!g.online || !g.social?.stallVisible || !bar || document.getElementById('fmStall')) return;
  if (!await g.social.stallVisible().catch(() => false)) return;
  const {stall: api} = await import('./online/backend.js');
  const tile = document.createElement('button');
  tile.id = 'fmStall'; tile.className = 'stallEnter raw'; tile.type = 'button';
  tile.innerHTML = `<img alt="" src="${ART ? file('ikon') : './v1/assets/art/d5.webp'}"><span>${L('Gerai', 'Stall')}</span>`;
  tile.setAttribute('aria-label', L('Resipi dan Gerai', 'Recipes and Stall'));
  bar.append(tile);
  const d = document.createElement('dialog'); d.className = 'stall raw' + (ART ? ' stArt' : ''); document.body.append(d);
  const $ = s => d.querySelector(s);

  // phase: 'load', 'down' (no answer), 'list', 'heat' / 'cook' (marker runs), 'wait' (server), 'dish' (result)
  let s = null, phase = 'load', slot = 0, from = 0, last = 0, frame = 0, visit = 0, pending = null, busy = false;

  function build() {
    if (d.firstChild) return;
    d.innerHTML = `<div class="stStage"><i class="stRoof"></i><header><button type="button" id="stBack" aria-label="${L('Kembali ke kebun', 'Back to the garden')}">←</button><h2>${L('Gerai Buah', 'Fruit Stall')}</h2><button type="button" id="stBook">${L('Resipi', 'Recipes')}</button></header>
      <main></main>
      <div class="stCook" hidden><div class="stPan"><i></i><img alt=""></div><output aria-live="polite"></output>
        <div class="stBar"><i class="stZone"></i><i class="stMark"></i></div>
        <button type="button" id="stLift"></button><small></small></div>
      <section hidden></section></div>`;
    $('#stBack').onclick = () => { if (phase === 'heat' || phase === 'cook') return list(); d.close(); };
    $('#stBook').onclick = () => { sfx.ui('open'); if ($('section').hidden) book(); else shut(); };
    // pointerdown: the moment counts when the finger lands.
    const lift = $('#stLift');
    lift.onpointerdown = e => { if (e.button) return; e.preventDefault(); tap(e.timeStamp); };
    lift.onclick = e => { if (!e.detail) tap(); };
    $('main').onclick = e => {
      const b = e.target.closest('button'); if (!b || busy) return;
      if (b.dataset.cook) cook(+b.dataset.cook);
      else if (b.dataset.swap) ask('swap', order(+b.dataset.swap));
      else if (b.id === 'stRenew') ask('renew');
      else if (b.id === 'stRetry') read();
    };
  }
  const order = i => ({day: s.day, slot: i, recipe: s.orders[i].recipe});
  const chip = x => `<span class="stNeed${x.have < x.n || x.locked ? ' no' : ''}"><img alt="" src="${fruitArt(x.fruit)}">${esc(fruitInfo(x.fruit).name)} <b>${Math.min(x.have, 999)}/${x.n}</b>${x.locked ? ' · ' + L('dikunci', 'locked') : ''}</span>`;
  const enough = o => o.need.every(x => x.have >= x.n && !x.locked);

  function list() {
    cancelAnimationFrame(frame); phase = 'list'; $('.stCook').hidden = true; $('main').hidden = false;
    const done = s.orders.filter(o => o.done).length, seed = +s.day.replaceAll('-', '');
    const pct = s.next ? (s.served - s.floor) / (s.next - s.floor) * 100 : 100;
    $('main').innerHTML = `${s.owner ? `<p class="stOwner">${L('Pemilik: tekan untuk dapat 6 pesanan baharu (ujian).', 'Owner: tap for 6 new orders (testing).')}<button type="button" id="stRenew">${L('Pesanan baharu', 'New orders')}</button></p>` : ''}
      <div class="stTop"><b>${L('Tahap', 'Level')} ${s.level}</b><span class="stProg"><i style="width:${pct}%"></i><em>${s.next ? L(`${num(s.served)} / ${num(s.next)} pelanggan`, `${num(s.served)} / ${num(s.next)} customers`) : L(`${num(s.served)} pelanggan`, `${num(s.served)} customers`)}</em></span><b>${L('Hari ini', 'Today')} ${done}/${s.orders.length}</b></div>
      ${done === s.orders.length ? `<p class="stAll">${L('Semua pelanggan gembira! Pelanggan baharu datang jam 12 malam.', 'Every customer is happy! New customers come at midnight, Malaysia time.')}</p>` : ''}
      ${s.orders.map((o, i) => `<article class="stOrder${o.done ? ' done' : ''}"><img class="stGuest" alt="" src="${guest(seed + i)}"><div class="stInfo"><h3>${esc(dishName(o.recipe))}</h3><div class="stNeeds">${o.done ? `<em>${L('Terima kasih!', 'Thank you!')}</em>` : o.need.map(chip).join('')}</div>
        ${!o.done && s.swap ? `<button type="button" class="stSwap" data-swap="${i}">${L('Tukar pesanan', 'Swap order')}</button>` : ''}</div>
        <div class="stPay"><b>${num(o.pay + o.tip)}</b><small>coin</small>${o.done ? `<span class="stDone">${L('Siap', 'Served')}</span>` : `<button type="button" data-cook="${i}"${enough(o) ? '' : ' disabled'}>${enough(o) ? L('Masak', 'Cook') : L('Kurang', 'Need more')}</button>`}</div></article>`).join('')}
      <p class="stHint">${L('Benih biasa sahaja digunakan. Benih bermutasi dan benih berkunci selamat. Satu pesanan boleh ditukar percuma setiap hari.', 'Only Normal seeds are used. Mutated and locked seeds are safe. One free swap a day.')}</p>`;
  }
  function shut() { $('section').hidden = true; $('#stBook').textContent = L('Resipi', 'Recipes'); }
  function book() {
    if (!s || phase !== 'list') return;
    $('section').innerHTML = `<h3>${L('Buku Resipi', 'Recipe Book')} · ${s.book.filter(r => r.made).length}/${s.book.length}</h3><div class="stGrid">${s.book.map(r => {
      const shut = r.lvl > s.level, need = Object.entries(r.need);
      return `<figure class="${shut ? 'lock' : r.made ? 'made' : ''}"><img alt="" src="${dishArt(r.id, need[0][0])}"><b>${shut ? '???' : esc(dishName(r.id))}</b><small>${shut ? L('Buka di Tahap ', 'Opens at Level ') + r.lvl : need.map(([f, n]) => `<span>${n} ${esc(fruitInfo(f).name)}</span>`).join(', ')}</small><em>${shut ? '' : r.made ? L('Dimasak ', 'Cooked ') + '×' + num(r.made) : num(r.pay) + ' coin'}</em></figure>`;
    }).join('')}</div>`;
    $('section').hidden = false; $('section').scrollTop = 0; $('#stBook').textContent = L('Tutup', 'Close');
  }

  function cook(i) {
    if (phase !== 'list' || !enough(s.orders[i])) return;
    slot = i; pending = null; phase = 'heat'; sfx.ui('seed'); shut();
    const o = s.orders[i], box = $('.stCook'), id = ++visit;
    $('main').hidden = true; box.hidden = false; box.className = 'stCook';
    $('.stPan img').src = dishArt(o.recipe, o.need[0].fruit);
    $('.stCook output').innerHTML = `<b>${esc(dishName(o.recipe))}</b>`;
    $('.stZone').style.left = o.zone - s.window + '%'; $('.stZone').style.width = s.window * 2 + '%'; $('.stMark').style.left = '0%';
    $('#stLift').textContent = L('Panaskan…', 'Heating…'); $('#stLift').disabled = true;
    say(L('Angkat semasa penanda di zon emas untuk tip 10%', 'Lift while the marker is in the gold zone for a 10% tip'));
    setTimeout(() => {
      if (id !== visit || phase !== 'heat') return;
      phase = 'cook'; $('#stLift').disabled = false; $('#stLift').textContent = L('ANGKAT!', 'LIFT!');
      from = performance.now();
      const step = () => {
        if (phase !== 'cook' || !d.open) return;
        $('.stMark').style.left = place(Math.max(0, performance.now() - from), s.period) + '%';
        frame = requestAnimationFrame(step);
      };
      step();
    }, COOK_MS);
  }
  const say = (text, warn) => { const x = $('.stCook small'); x.textContent = text; x.classList.toggle('warn', !!warn); };
  function tap(at) {
    const now = performance.now(), when = at > 0 && at <= now && now - at < 1000 ? at : now;
    if (phase === 'down') { if (now - last > 800) { last = now; send(); } return; }
    if (phase === 'dish') { if (now - last > 600) { sfx.ui('tap'); list(); } return; }
    if (phase !== 'cook') return;
    const ms = Math.max(0, Math.round(when - from)); last = now;
    cancelAnimationFrame(frame); $('.stMark').style.left = place(ms, s.period) + '%';
    pending = {...order(slot), at: ms, request: uuid()};
    haptics.buzz(20); send();
  }
  async function send() {
    const id = visit; phase = 'wait'; $('#stLift').disabled = true;
    const slow = setTimeout(() => { if (id === visit) say(L('Menghidang…', 'Serving…')); }, 900);
    const [r] = await Promise.all([api('cook', pending).catch(e => ({error: t(e.message), net: true})), wait(260)]);
    clearTimeout(slow);
    if (id !== visit) { if (r?.dish) g.reloadJettyBalance?.(); return; }
    $('#stLift').disabled = false;
    if (!r || r.net) { phase = 'down'; $('#stLift').textContent = L('Cuba lagi', 'Try again'); return say(r?.error || L('Sambungan terganggu.', 'Connection lost.'), true); }
    pending = null;
    if (!r.orders) { list(); return note(r.error || L('Sambungan terganggu. Cuba lagi.', 'Connection lost. Try again.')); }
    s = r;
    if (!r.dish) { list(); return note(r.error); }
    phase = 'dish'; last = performance.now();
    const {pay, tip, first, levelUp, recipe} = r.dish;
    $('.stCook').classList.add('done', tip ? 'perfect' : 'fine');
    $('.stCook output').innerHTML = `<b class="stBig">${tip ? L('SEMPURNA!', 'PERFECT!') : L('Siap!', 'Ready!')}</b><b>${esc(dishName(recipe))}${first ? ` <i class="stNew">${L('RESIPI BAHARU', 'NEW RECIPE')}</i>` : ''}</b><b class="stCoins">+${num(pay + tip)} coin</b>`;
    say(levelUp ? L(`Gerai naik ke Tahap ${r.level}! Resipi baharu dibuka.`, `Stall Level ${r.level}! A new recipe is open.`) : tip ? L(`Termasuk tip ${tip} coin`, `Including a ${tip} coin tip`) : L('Pelanggan gembira. Tepat di zon emas untuk tip!', 'A happy customer. Hit the gold zone for a tip!'));
    $('#stLift').textContent = L('Pelanggan seterusnya', 'Next customer');
    if (tip) sfx.fishing('catch', levelUp ? 4 : 2); else sfx.ui('sell');
    haptics.buzz(tip ? [25, 30, 50] : 30);
    g.reloadJettyBalance?.(); g.checkAchievements?.();
  }
  async function ask(action, args = {}) {
    if (busy) return;
    busy = true; const id = visit; sfx.ui('tap');
    const r = await api(action, {...args, request: uuid()}).catch(e => ({error: t(e.message)}));
    busy = false; if (id !== visit) return;
    if (r?.orders) { s = r; list(); }
    if (r?.error) note(r.error);
  }
  function note(text) {
    $('.stNote')?.remove();
    const n = document.createElement('div'); n.className = 'stNote'; n.setAttribute('role', 'status'); n.textContent = text;
    $('.stStage').append(n); setTimeout(() => n.remove(), 2600);
  }
  async function read() {
    const id = visit; phase = 'load'; $('.stCook').hidden = true; $('main').hidden = false;
    $('main').innerHTML = `<p class="stAll">${L('Menyambung…', 'Connecting…')}</p>`;
    const r = await api('load').catch(e => ({error: t(e.message)}));
    if (id !== visit) return;
    if (!r?.orders) {
      $('main').innerHTML = `<p class="stAll">${esc(r?.error || L('Gerai belum dibuka.', 'The stall is not open yet.'))}<button type="button" id="stRetry">${L('Cuba lagi', 'Try again')}</button></p>`;
      return;
    }
    s = r; list();
  }
  tile.onclick = () => {
    if (d.open) return;
    if (g.roll?.auto) g.roll.setAuto(false);  // a rare-roll cinematic must not start behind this screen
    g.roll?.setState('closed');
    build(); sfx.ui('open'); visit++; pending = null; busy = false; shut();
    d.showModal(); document.body.classList.add('jettyOpen');  // the garden rests behind it
    read();
  };
  d.addEventListener('close', () => { visit++; phase = 'load'; cancelAnimationFrame(frame); document.body.classList.remove('jettyOpen'); });
}
