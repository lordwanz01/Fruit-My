// Resipi dan Gerai: 6 customers a day come to the counter one at a time, each with one order.
// Cook it from seeds in three steps (tap, hold and let go, tap). Good steps are stars, stars
// are the tip and the customer's hearts.
// The server (public.stall) chooses the orders, takes the seeds, judges the steps and pays.
// This file shows it. Online only. Players see it once cfg 'stall' is open; until then the owner.
import {sideTiles} from './ui/sideTiles.js';
import {lang, t} from './i18n.js';
import {sfx} from './audio/sfx.js';
import {haptics} from './haptics.js';
import {fruitArt, fruitInfo} from './fruitInfo.js';
import {helpButton} from './ui/help.js';

const L = (ms, en) => lang === 'en' ? en : ms;
const num = v => Number(v).toLocaleString('en-US');
const esc = s => String(s).replace(/[&<>"']/g, c => '&#' + c.charCodeAt(0) + ';');
const uuid = () => crypto.randomUUID?.() || ([1e7] + -1e3 + -4e3 + -8e3 + -1e11).replace(/[018]/g, c => (c ^ crypto.getRandomValues(new Uint8Array(1))[0] & 15 >> c / 4).toString(16));
const wait = ms => new Promise(r => setTimeout(r, ms));
// Same rules as the server. 'sweep': 0 -> 100 -> 0 once per period. 'hold': 0 -> 100 while pressed.
const place = (st, ms) => {
  if (st.mode === 'hold') return Math.min(100, ms * 100 / st.period);
  const x = ms % st.period / st.period; return x < .5 ? 200 * x : 200 * (1 - x);
};

const file = n => './v1/assets/gerai/' + n + '.webp';
const guestArt = n => file('pelanggan-' + (n + 1));
const dishArt = id => file('hidangan-' + id);

// The three steps of each kind of dish. The middle one is always "hold and let go".
const DRINK = [['Potong', 'Slice'], ['Kisar', 'Blend'], ['Tuang', 'Pour']];
const BOWL = [['Potong', 'Slice'], ['Gaul', 'Toss'], ['Hidang', 'Serve']];
const JAR = [['Potong', 'Slice'], ['Masak', 'Simmer'], ['Isi balang', 'Fill the jar']];
const DISHES = {
  'jus-pisang': ['Jus Pisang', 'Banana Juice', DRINK], 'jus-tembikai': ['Jus Tembikai', 'Watermelon Juice', DRINK],
  'jus-oren': ['Jus Oren', 'Orange Juice', DRINK], 'air-kelapa': ['Air Kelapa', 'Coconut Water', [['Tebuk', 'Open'], ['Sejukkan', 'Chill'], ['Hidang', 'Serve']]],
  'jus-epal': ['Jus Epal', 'Apple Juice', DRINK], 'jus-jambu-batu': ['Jus Jambu Batu', 'Guava Juice', DRINK],
  'rojak-buah': ['Rojak Buah', 'Fruit Rojak', BOWL], 'salad-buah': ['Salad Buah', 'Fruit Salad', BOWL],
  'abc-buah': ['ABC Buah', 'Fruit Shaved Ice', [['Potong', 'Slice'], ['Kisar ais', 'Shave the ice'], ['Hidang', 'Serve']]],
  'jem-nangka': ['Jem Nangka', 'Jackfruit Jam', JAR], 'laici-kang': ['Laici Kang', 'Lychee Kang', [['Kupas', 'Peel'], ['Rebus', 'Boil'], ['Hidang', 'Serve']]],
  'asam-kedondong': ['Asam Kedondong', 'Pickled Ambarella', JAR],
  'sirap-rambutan': ['Sirap Rambutan', 'Rambutan Syrup', [['Kupas', 'Peel'], ['Masak', 'Simmer'], ['Tuang', 'Pour']]],
  'jus-durian-belanda': ['Jus Durian Belanda', 'Soursop Juice', DRINK],
  'sambal-binjai': ['Sambal Binjai', 'Binjai Sambal', [['Potong', 'Slice'], ['Tumbuk', 'Pound'], ['Hidang', 'Serve']]],
  'jeruk-cermai': ['Jeruk Cermai', 'Pickled Cermai', [['Basuh', 'Wash'], ['Masak', 'Simmer'], ['Isi balang', 'Fill the jar']]],
  'aiskrim-cempedak': ['Aiskrim Cempedak', 'Cempedak Ice Cream', [['Kupas', 'Peel'], ['Putar', 'Churn'], ['Cedok', 'Scoop']]],
  'dabai-masin': ['Dabai Masin', 'Salted Dabai', [['Basuh', 'Wash'], ['Rendam', 'Soak'], ['Hidang', 'Serve']]],
  'jeruk-bambangan': ['Jeruk Bambangan', 'Pickled Bambangan', [['Potong', 'Slice'], ['Gaul', 'Toss'], ['Hidang', 'Serve']]],
  'cekodok-tarap': ['Cekodok Tarap', 'Tarap Fritters', [['Bancuh', 'Mix'], ['Goreng', 'Fry'], ['Angkat', 'Lift out']]],
};
const dishName = id => DISHES[id] ? L(...DISHES[id]) : id;
const verb = (id, k) => L(...(DISHES[id]?.[2] || BOWL)[k]);

// The five customers: name, greetings, greeting of a good friend, words for 3 stars and for less.
const GUESTS = [
  {n: ['Nek Som', 'Nek Som'], hi: [['Assalamualaikum, cu. Tekak nenek kering ni.', 'Hello, dear. Grandma is thirsty.'], ['Buat elok-elok ya, cu.', 'Make it nicely, dear.'], ['Sedap baunya gerai kamu ni.', 'Your stall smells so good.']],
    pal: ['Cucu kesayangan nenek! Macam biasa ya.', 'My favourite dear! The usual, please.'], top: ['Sedapnya! Macam masakan nenek dulu.', 'Lovely! Just like I used to make.'], ok: ['Terima kasih, cu. Sedap juga.', 'Thank you, dear. Quite nice.']},
  {n: ['Haziq', 'Haziq'], hi: [['Saya baru balik sekolah. Lapar!', 'I just got back from school. Hungry!'], ['Cepat sikit ya, bas nak sampai!', 'Quickly please, my bus is coming!'], ['Kawan kata gerai ni paling best.', 'My friends say this stall is the best.']],
    pal: ['Saya datang lagi! Gerai ni memang port saya.', 'Me again! This is my favourite spot.'], top: ['Fuh, padu! Esok saya bawa kawan.', 'Wow, awesome! I will bring friends tomorrow.'], ok: ['Boleh tahan. Terima kasih!', 'Not bad. Thanks!']},
  {n: ['Kak Lina', 'Lina'], hi: [['Hai! Saya nak yang segar-segar.', 'Hi! Something fresh, please.'], ['Rehat pejabat kejap je ni.', 'I am on a short office break.'], ['Boleh saya ambil gambar dulu?', 'May I take a photo first?']],
    pal: ['Hai, awak! Rindu dengan gerai ni.', 'Hey you! I missed this stall.'], top: ['Cantiknya! Mesti masuk story ni.', 'So pretty! This goes in my story.'], ok: ['Okey, sedap. Terima kasih ya!', 'Okay, tasty. Thank you!']},
  {n: ['Pak Din', 'Pak Din'], hi: [['Bos! Bagi satu yang padu.', 'Boss! Give me a good one.'], ['Panas betul hari ni, kan?', 'Hot day today, isn\'t it?'], ['Pak Din dah lama teringin ni.', 'I have been craving this.']],
    pal: ['Bos! Pak Din tak pergi gerai lain dah.', 'Boss! I never go to another stall now.'], top: ['Terbaik, bos! Tip untuk kamu.', 'The best, boss! A tip for you.'], ok: ['Boleh la, bos. Kenyang juga.', 'That will do, boss. I am full.']},
  {n: ['Mia', 'Mia'], hi: [['Nak satu! Yang warna cantik tu!', 'One please! The pretty one!'], ['Mak kata Mia boleh pilih sendiri.', 'Mum said I can choose myself.'], ['Wah, banyaknya buah!', 'Wow, so many fruits!']],
    pal: ['Yeay! Mia nak duduk sini hari-hari!', 'Yay! I want to be here every day!'], top: ['Sedapnyaaa! Nak lagi!', 'Yummyyy! More please!'], ok: ['Sedap. Terima kasih!', 'Yummy. Thank you!']},
];
// Hearts needed for each friendship level. It only changes the words.
const PALS = [[0, 'Kenalan', 'Acquaintance'], [10, 'Kawan', 'Friend'], [30, 'Kawan Baik', 'Good Friend'], [70, 'Pelanggan Setia', 'Loyal Customer'], [150, 'Macam Keluarga', 'Like Family']];
const pal = h => PALS.findLastIndex ? PALS.findLastIndex(p => h >= p[0]) : PALS.filter(p => h >= p[0]).length - 1;
const HEART = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 21C5 15.5 2 12 2 8a5.2 5.2 0 0 1 10-2.2A5.2 5.2 0 0 1 22 8c0 4-3 7.5-10 13z"/></svg>';
const STAR = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 1.8l3.1 6.5 7.1.9-5.2 5 1.3 7.1L12 17.8l-6.3 3.5L7 14.2l-5.2-5 7.1-.9z"/></svg>';
const TICK = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M5 12.5l4.5 4.5L19 7.5" fill="none" stroke="currentColor" stroke-width="4" stroke-linecap="round" stroke-linejoin="round"/></svg>';

export async function start(g) {
  const bar = document.querySelector('#hud .bottom');
  if (!g.online || !g.social?.stallVisible || !bar || document.getElementById('fmStall')) return;
  if (!await g.social.stallVisible().catch(() => false)) return;
  const {stall: api} = await import('./online/backend.js');
  const tile = document.createElement('button');
  tile.id = 'fmStall'; tile.className = 'stallEnter raw'; tile.type = 'button';
  tile.innerHTML = `<img alt="" src="${file('ikon')}"><span>${L('Gerai', 'Stall')}</span>`;
  tile.setAttribute('aria-label', L('Resipi dan Gerai', 'Recipes and Stall'));
  sideTiles().append(tile);
  const d = document.createElement('dialog'); d.className = 'stall raw'; document.body.append(d);
  const $ = s => d.querySelector(s);

  // phase: 'load', 'list' (a customer waits), 'prep' (next step is coming), 'play' (the step runs),
  // 'hold' (the button is down), 'judge', 'wait' (server), 'down' (no answer), 'dish' (result)
  let s = null, phase = 'load', slot = 0, step = 0, at = [], hits = 0, from = 0, last = 0, frame = 0, visit = 0, pending = null, busy = false, noteTimer = 0;

  function build() {
    if (d.firstChild) return;
    d.innerHTML = `<div class="stStage">
      <div class="stScene"><i class="stBg"></i><div class="stGuest" hidden><img alt=""></div><i class="stBg front"></i>
        <div class="stSay" hidden></div>
        <div class="stWork" hidden><div class="stTool"></div><div class="stBits"></div><img class="stDish" alt=""><i class="stFlash"></i></div>
        <div class="stFx"></div></div>
      <header><button type="button" id="stBack" aria-label="${L('Kembali ke kebun', 'Back to the garden')}"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M15 5l-7 7 7 7" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"/></svg></button>
        <h2>${L('Gerai Buah', 'Fruit Stall')} ${helpButton('stall')}</h2><button type="button" id="stBook">${L('Resipi', 'Recipes')}</button></header>
      <nav class="stQueue" aria-label="${L('Pelanggan hari ini', 'Today\'s customers')}"></nav>
      <div class="stPanel"><main></main>
        <div class="stCook" hidden><div class="stSteps"></div>
          <div class="stBar"><i class="stZone"></i><i class="stFill"></i><i class="stMark"></i></div>
          <button type="button" id="stLift"></button><small aria-live="polite"></small></div></div>
      <section hidden></section></div>`;
    $('#stBack').onclick = () => {
      if (!$('section').hidden) return shut();
      if (['prep', 'play', 'hold', 'judge'].includes(phase)) return list();  // nothing was used yet
      d.close();
    };
    $('#stBook').onclick = () => { sfx.ui('open'); if ($('section').hidden) book(); else shut(); };
    $('.stQueue').onclick = e => {
      const b = e.target.closest('button'); if (!b || busy || phase !== 'list' || +b.dataset.i === slot) return;
      sfx.ui('tap'); slot = +b.dataset.i; list(true);
    };
    // The moment counts when the finger lands (tap) or leaves (hold).
    const lift = $('#stLift');
    lift.onpointerdown = e => { if (e.button) return; e.preventDefault(); try { lift.setPointerCapture(e.pointerId); } catch {} press(e.timeStamp); };
    lift.onpointerup = lift.onpointercancel = e => release(e.timeStamp);
    lift.oncontextmenu = e => e.preventDefault();
    lift.onkeydown = e => { if ((e.key === ' ' || e.key === 'Enter') && !e.repeat) { e.preventDefault(); press(e.timeStamp); } };
    lift.onkeyup = e => { if (e.key === ' ' || e.key === 'Enter') { e.preventDefault(); release(e.timeStamp); } };
    // A screen reader sends a click only: the first one presses, the next one lets go.
    lift.onclick = e => { if (e.detail || e.pointerType) return; if (phase === 'hold') release(); else press(); };
    $('main').onclick = e => {
      const b = e.target.closest('button'); if (!b || busy) return;
      if (b.id === 'stCookIt') cook();
      else if (b.id === 'stSwap') ask('swap', order());
      else if (b.id === 'stRenew') ask('renew');
      else if (b.id === 'stRoll') { d.close(); document.getElementById('btnRoll')?.click(); }
      else if (b.id === 'stRetry') read();
    };
  }
  const now = () => s.orders[slot];
  const order = () => ({day: s.day, slot, recipe: now().recipe});
  const enough = o => o.need.every(x => x.have >= x.n && !x.locked);
  const hearts = n => s.friends?.[n] || 0;
  const chip = x => `<span class="stNeed${x.have < x.n || x.locked ? ' no' : ''}"><img alt="" src="${fruitArt(x.fruit)}">${esc(fruitInfo(x.fruit).name)} <b>${Math.min(x.have, 999)}/${x.n}</b>${x.locked ? ' · ' + L('dikunci', 'locked') : ''}</span>`;
  const stars = (n, cls = '') => `<span class="stStars ${cls}" role="img" aria-label="${n}/3">${[1, 2, 3].map(i => `<i class="${i <= n ? 'on' : ''}">${STAR}</i>`).join('')}</span>`;
  const say = (text, name) => { const x = $('.stSay'); x.hidden = !text; x.innerHTML = text ? `<b>${esc(name)}</b>${esc(text)}` : ''; };
  const tell = (text, warn) => { const x = $('.stCook small'); x.textContent = text; x.classList.toggle('warn', !!warn); };

  function queue() {
    $('.stQueue').innerHTML = s.orders.map((o, i) => `<button type="button" data-i="${i}" class="${i === slot ? 'on' : ''}${o.done ? ' done' : enough(o) ? ' ready' : ''}" aria-label="${esc(L(...GUESTS[o.guest].n) + ', ' + dishName(o.recipe) + (o.done ? L(', siap', ', served') : ''))}"><img alt="" src="${guestArt(o.guest)}">${o.done ? `<i>${TICK}</i>` : ''}</button>`).join('');
    const q = $('.stQueue'), on = q.children[slot]; q.classList.toggle('many', s.orders.length > 6);
    if (on) q.scrollLeft = on.offsetLeft - (q.clientWidth - on.offsetWidth) / 2;
  }
  // The customer walks in from the side; the same customer just stays.
  function seat(o, move) {
    const box = $('.stGuest'), img = box.firstChild, src = guestArt(o.guest);
    box.hidden = false; box.classList.remove('happy', 'glad', 'in');
    if (img.getAttribute('src') !== src) { img.src = src; move = true; }
    if (move) { void box.offsetWidth; box.classList.add('in'); }
  }
  function list(move) {
    cancelAnimationFrame(frame); phase = 'list'; $('.stCook').hidden = true; $('.stWork').hidden = true; $('main').hidden = false; $('.stFx').textContent = '';
    d.classList.remove('cooking');
    queue();
    const done = s.orders.filter(o => o.done).length, all = done === s.orders.length, o = now(), who = GUESTS[o.guest], name = L(...who.n), h = hearts(o.guest), p = pal(h);
    const pct = s.next ? (s.served - s.floor) / (s.next - s.floor) * 100 : 100;
    const top = `${s.owner ? `<p class="stOwner">${L('Pemilik: ujian sahaja', 'Owner: for testing')}<button type="button" id="stRenew">${L('Pesanan baharu', 'New orders')}</button></p>` : ''}
      <div class="stTop"><b>${L('Tahap', 'Level')} ${s.level}</b><span class="stProg"><i style="width:${pct}%"></i><em>${s.next ? L(`${num(s.served)} / ${num(s.next)} pelanggan`, `${num(s.served)} / ${num(s.next)} customers`) : L(`${num(s.served)} pelanggan`, `${num(s.served)} customers`)}</em></span><b>${done}/${s.orders.length}</b></div>`;
    if (o.done) {
      seat(o, move); $('.stGuest').classList.add('glad');
      say(L(...(o.stars === 3 ? who.top : who.ok)), name);
      const sum = s.orders.reduce((n, x) => n + (x.done ? x.pay + x.tip : 0), 0);
      $('main').innerHTML = top + (all ? `<div class="stAll"><b>${L('Semua pelanggan gembira!', 'Every customer is happy!')}</b><span>${L(`Jualan hari ini: ${num(sum)} coin`, `Today's sales: ${num(sum)} coins`)}</span><small>${L('Pelanggan baharu datang jam 12 malam.', 'New customers come at midnight, Malaysia time.')}</small></div>`
        : `<div class="stCard"><img alt="" src="${dishArt(o.recipe)}"><div><h3>${esc(dishName(o.recipe))}</h3>${stars(o.stars || 0)}</div><span class="stPay"><b>${num(o.pay + o.tip)}</b> coin</span></div><p class="stHint">${L('Sudah dihidang. Pilih pelanggan lain di atas.', 'Already served. Choose another customer above.')}</p>`);
      return;
    }
    seat(o, move);
    say(L(...(p >= 2 ? who.pal : who.hi[(+s.day.replaceAll('-', '') + slot) % who.hi.length])), name);
    const ok = enough(o);
    $('main').innerHTML = top + `<div class="stCard"><img alt="" src="${dishArt(o.recipe)}"><div><h3>${esc(dishName(o.recipe))}</h3><span class="stPal">${HEART}${h} · ${L(PALS[p][1], PALS[p][2])}</span></div><span class="stPay"><b>${num(o.pay)}</b> coin</span></div>
      <div class="stNeeds">${o.need.map(chip).join('')}</div>
      <div class="stGo">${s.swap ? `<button type="button" class="alt" id="stSwap">${L('Tukar', 'Swap')}</button>` : ''}${ok ? `<button type="button" id="stCookIt">${L('Masak', 'Cook')}</button>` : `<button type="button" id="stRoll">${L('Kurang benih. Pergi Roll', 'Need seeds. Go Roll')}</button>`}</div>`;
  }
  function shut() { $('section').hidden = true; $('#stBook').textContent = L('Resipi', 'Recipes'); }
  function book() {
    if (!s || phase !== 'list') return;
    $('section').innerHTML = `<h3>${L('Pelanggan Anda', 'Your Customers')}</h3><div class="stPals">${GUESTS.map((w, n) => {
      const h = hearts(n), p = pal(h), a = PALS[p][0], b = PALS[p + 1]?.[0];
      return `<figure><img alt="" src="${guestArt(n)}"><b>${esc(L(...w.n))}</b><small>${L(PALS[p][1], PALS[p][2])}</small><i><em style="width:${b ? (h - a) / (b - a) * 100 : 100}%"></em></i><span>${HEART}${b ? h + '/' + b : h}</span></figure>`;
    }).join('')}</div>
      <h3>${L('Buku Resipi', 'Recipe Book')} · ${s.book.filter(r => r.made).length}/${s.book.length}</h3><div class="stGrid">${s.book.map(r => {
      const no = r.lvl > s.level, need = Object.entries(r.need);
      return `<figure class="${no ? 'lock' : r.made ? 'made' : ''}"><img alt="" loading="lazy" src="${dishArt(r.id)}"><b>${no ? '???' : esc(dishName(r.id))}</b><small>${no ? L('Buka di Tahap ', 'Opens at Level ') + r.lvl : need.map(([f, n]) => `<span>${n} ${esc(fruitInfo(f).name)}</span>`).join(', ')}</small><em>${no ? '' : r.made ? L('Dimasak ', 'Cooked ') + '×' + num(r.made) : num(r.pay) + ' coin'}</em></figure>`;
    }).join('')}</div>
      <p class="stHint">${L('Benih biasa sahaja digunakan. Benih bermutasi dan benih berkunci selamat. Satu pesanan boleh ditukar percuma setiap hari.', 'Only Normal seeds are used. Mutated and locked seeds are safe. One free swap a day.')}</p>`;
    $('section').hidden = false; $('section').scrollTop = 0; $('#stBook').textContent = L('Tutup', 'Close');
  }

  // ---- cooking
  function cook() {
    if (phase !== 'list' || now().done || !enough(now())) return;
    const o = now(); pending = null; at = []; hits = 0; visit++; sfx.ui('seed');
    $('main').hidden = true; $('.stCook').hidden = false; $('.stCook').className = 'stCook'; d.classList.add('cooking'); say('');
    $('.stWork').hidden = false; $('.stDish').src = dishArt(o.recipe);
    const total = o.need.length > 1 ? o.need.map(x => x.fruit) : Array(3).fill(o.need[0].fruit);
    // each fruit is two halves, so a slice can part them
    $('.stBits').innerHTML = total.map(f => `<span><i style="background-image:url(${fruitArt(f)})"></i><i style="background-image:url(${fruitArt(f)})"></i></span>`).join('');
    prepare(0);
  }
  function prepare(k) {
    const o = now(), st = s.steps[k], id = visit, lift = $('#stLift');
    step = k; phase = 'prep';
    $('.stWork').className = 'stWork s' + k;
    $('.stSteps').innerHTML = s.steps.map((_, i) => `<span class="${i < k ? at[i].hit ? 'hit' : 'miss' : i === k ? 'on' : ''}">${i < k ? STAR : i + 1}<b>${verb(o.recipe, i)}</b></span>`).join('');
    const zone = o.zones[k];
    $('.stBar').className = 'stBar ' + st.mode;
    $('.stZone').style.left = zone - st.window + '%'; $('.stZone').style.width = st.window * 2 + '%';
    draw(0);
    lift.disabled = true; lift.textContent = L('Sedia…', 'Ready…');
    tell(st.mode === 'hold' ? L('Tekan dan tahan. Lepaskan di zon emas.', 'Press and hold. Let go in the gold zone.') : L('Tekan bila penanda masuk zon emas.', 'Tap when the marker is in the gold zone.'));
    setTimeout(() => {
      if (id !== visit || phase !== 'prep' || step !== k) return;
      phase = 'play'; lift.disabled = false; lift.textContent = (st.mode === 'hold' ? L('TAHAN: ', 'HOLD: ') : '') + verb(o.recipe, k).toUpperCase();
      from = performance.now();
      if (st.mode === 'sweep') run();
    }, k ? 480 : 700);
  }
  function draw(x) {
    $('.stMark').style.left = x + '%'; $('.stFill').style.transform = `scaleX(${x / 100})`;
  }
  function run() {
    const st = s.steps[step], id = visit;
    const tick = () => {
      if (id !== visit || !d.open || phase !== (st.mode === 'hold' ? 'hold' : 'play')) return;
      const ms = Math.max(0, performance.now() - from);
      draw(place(st, ms));
      if (st.mode === 'hold' && ms >= st.period) return finish(st.period);  // too long: it spills over
      frame = requestAnimationFrame(tick);
    };
    tick();
  }
  const moment = stamp => { const n = performance.now(); return stamp > 0 && stamp <= n && n - stamp < 1000 ? stamp : n; };
  function press(stamp) {
    const n = performance.now();
    if (phase === 'down') { if (n - last > 800) { last = n; send(); } return; }
    if (phase === 'dish') { if (n - last > 700) { sfx.ui('tap'); next(); } return; }
    if (phase !== 'play') return;
    if (s.steps[step].mode === 'hold') {
      phase = 'hold'; from = moment(stamp); $('.stWork').classList.add('busy'); $('#stLift').classList.add('down');
      sfx.stall?.('hold'); haptics.buzz(12); run();
    } else finish(moment(stamp) - from);
  }
  function release(stamp) { if (phase === 'hold') finish(moment(stamp) - from); }
  function finish(raw) {
    const st = s.steps[step], ms = Math.max(0, Math.round(raw)), x = place(st, ms), hit = Math.abs(x - now().zones[step]) <= st.window, id = visit;
    phase = 'judge'; cancelAnimationFrame(frame); draw(x); sfx.stall?.('stop');
    at[step] = {ms, hit}; if (hit) hits++;
    const lift = $('#stLift'), work = $('.stWork');
    lift.classList.remove('down'); lift.disabled = true; lift.textContent = hit ? L('KENA!', 'GREAT!') : L('Hampir!', 'Close!');
    work.classList.remove('busy'); work.classList.add('cut', hit ? 'hit' : 'miss');
    $('.stBar').classList.add(hit ? 'hit' : 'miss');
    $('.stSteps').children[step].className = hit ? 'hit' : 'miss'; $('.stSteps').children[step].firstChild.replaceWith(document.createRange().createContextualFragment(STAR));
    sfx.stall?.(['chop', 'mix', 'serve'][step], hit); haptics.buzz(hit ? [18, 25, 30] : 18);
    last = performance.now();
    if (step < s.steps.length - 1) return void setTimeout(() => { if (id === visit && phase === 'judge') prepare(step + 1); }, 520);
    pending = {...order(), at: at.map(a => a.ms), request: uuid()};
    send();
  }
  async function send() {
    const id = visit, lift = $('#stLift'); phase = 'wait'; lift.disabled = true;
    const slow = setTimeout(() => { if (id === visit) tell(L('Menghidang…', 'Serving…')); }, 1100);
    const [r] = await Promise.all([api('cook', pending).catch(e => ({error: t(e.message), net: true})), wait(620)]);
    clearTimeout(slow);
    if (id !== visit) { if (r?.dish) g.reloadJettyBalance?.(); return; }
    lift.disabled = false;
    if (!r || r.net) { phase = 'down'; lift.textContent = L('Cuba lagi', 'Try again'); return tell(r?.error || L('Sambungan terganggu.', 'Connection lost.'), true); }
    pending = null;
    if (!r.orders) { list(); return note(r.error || L('Sambungan terganggu. Cuba lagi.', 'Connection lost. Try again.')); }
    const before = s; s = r;
    if (!r.dish) { slot = Math.min(slot, s.orders.length - 1); list(true); return note(r.error); }
    result(r.dish, before);
  }
  function result(x, before) {
    phase = 'dish'; last = performance.now();
    const {pay, tip, first, levelUp, recipe, guest} = x, who = GUESTS[guest], best = x.stars === 3;
    const was = pal(before.friends?.[guest] || 0), is = pal(hearts(guest));
    queue();
    $('.stCook').classList.add('done'); $('.stWork').className = 'stWork served' + (best ? ' best' : '');
    seat(now(), false); $('.stGuest').classList.add(best ? 'happy' : 'glad');
    say(L(...(best ? who.top : who.ok)), L(...who.n));
    $('.stSteps').innerHTML = `<div class="stResult">${stars(x.stars, 'big')}<b class="stBig">${best ? L('SEMPURNA!', 'PERFECT!') : x.stars === 2 ? L('Sedap!', 'Tasty!') : L('Siap!', 'Ready!')}</b><span class="stCoins">+${num(pay + tip)} coin</span>${first ? `<i class="stNew">${L('RESIPI BAHARU', 'NEW RECIPE')}</i>` : ''}</div>`;
    const news = [];
    if (tip) news.push(L(`Termasuk tip ${tip} coin`, `Including a ${tip} coin tip`)); else news.push(L('Tepat di zon emas untuk dapat tip.', 'Hit the gold zone to earn a tip.'));
    if (is > was) news.unshift(L(`${L(...who.n)} kini ${PALS[is][1]} anda!`, `${L(...who.n)}: ${PALS[is][2]}!`));
    if (levelUp) news.unshift(L(`Gerai naik ke Tahap ${s.level}! Resipi baharu dibuka.`, `Stall Level ${s.level}! A new recipe is open.`));
    tell(news.slice(0, 2).join(' · '));
    $('.stFx').innerHTML = Array.from({length: x.hearts}, (_, i) => `<i class="stLove" style="--x:${(i - (x.hearts - 1) / 2) * 34}px;animation-delay:${.15 + i * .12}s">${HEART}</i>`).join('');
    $('#stLift').textContent = s.orders.every(o => o.done) ? L('Tutup gerai hari ini', 'Close up for today') : L('Pelanggan seterusnya', 'Next customer');
    if (best) sfx.fishing('catch', levelUp ? 4 : 2); else sfx.ui('sell');
    haptics.buzz(best ? [25, 30, 50] : 30);
    g.reloadJettyBalance?.(); g.checkAchievements?.();
  }
  // The next customer who can be served, else the next one who waits, else stay.
  function next() {
    const n = s.orders.length, after = [...Array(n).keys()].map(i => (slot + 1 + i) % n);
    slot = after.find(i => !s.orders[i].done && enough(s.orders[i])) ?? after.find(i => !s.orders[i].done) ?? slot;
    list(true);
  }
  async function ask(action, args = {}) {
    if (busy) return;
    busy = true; const id = visit; sfx.ui('tap');
    const r = await api(action, {...args, request: uuid()}).catch(e => ({error: t(e.message)}));
    busy = false; if (id !== visit) return;
    if (r?.orders) { s = r; if (action === 'renew') slot = first(); list(action === 'renew'); }
    if (r?.error) note(r.error);
  }
  const first = () => { const i = s.orders.findIndex(o => !o.done && enough(o)), j = s.orders.findIndex(o => !o.done); return i >= 0 ? i : j >= 0 ? j : 0; };
  function note(text) {
    $('.stNote')?.remove(); clearTimeout(noteTimer);
    const n = document.createElement('div'); n.className = 'stNote'; n.setAttribute('role', 'status'); n.textContent = text;
    $('.stStage').append(n); noteTimer = setTimeout(() => n.remove(), 2600);
  }
  const ready = src => { const i = new Image(); i.src = src; return i.decode().catch(() => {}); };
  async function read() {
    const id = visit; phase = 'load'; s = null; $('.stCook').hidden = true; $('.stWork').hidden = true; $('.stGuest').hidden = true; $('.stQueue').textContent = ''; $('.stFx').textContent = ''; say(''); $('main').hidden = false; d.classList.remove('cooking');
    $('main').innerHTML = `<div class="stAll">${L('Membuka gerai…', 'Opening the stall…')}</div>`;
    const back = ready(file('latar')), r = await api('load').catch(e => ({error: t(e.message)}));
    if (id !== visit) return;
    if (!r?.orders) {
      $('main').innerHTML = `<div class="stAll">${esc(r?.error || L('Gerai belum dibuka.', 'The stall is not open yet.'))}<button type="button" id="stRetry">${L('Cuba lagi', 'Try again')}</button></div>`;
      return;
    }
    s = r; slot = first();
    await Promise.race([Promise.all([back, ready(guestArt(now().guest)), ready(dishArt(now().recipe))]), wait(2500)]);
    if (id !== visit) return;
    list(true);
    s.orders.forEach(o => { new Image().src = guestArt(o.guest); new Image().src = dishArt(o.recipe); });
  }
  tile.onclick = () => {
    if (d.open) return;
    if (g.roll?.auto) g.roll.setAuto(false);  // a rare-roll cinematic must not start behind this screen
    g.roll?.setState('closed');
    build(); sfx.ui('open'); visit++; pending = null; busy = false; shut();
    d.showModal(); document.body.classList.add('jettyOpen');  // the garden rests behind it
    read();
  };
  d.addEventListener('close', () => { visit++; phase = 'load'; cancelAnimationFrame(frame); sfx.stall?.('stop'); document.body.classList.remove('jettyOpen'); });
}
